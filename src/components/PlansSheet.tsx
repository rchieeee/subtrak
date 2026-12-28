import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PAYMENT_CONFIG } from '../config/payments';
import { useToast } from '../context/ToastContext';
import { sendPayment, syncAccount } from '../lib/accountSync';
import { ACCOUNTS_ON, IS_PRACTICE, type PaymentRecord } from '../lib/backend';
import {
  FREE_ACTIVE_LIMIT,
  getPlanStatus,
  isFirstPurchase,
  PLAN_SUMMARY,
} from '../lib/entitlements';
import { formatFriendlyDate, getTodayLocalDateString } from '../lib/money';
import { formatOrderCode, makeOrderTail } from '../lib/orderCode';
import {
  canEnterLicenseKey,
  describePlanPrice,
  formatPeso,
  getAmountDue,
  getBuyerPrice,
  getLaunchOffer,
  isAnyPlanOnSale,
  PAID_PLANS,
  PLAN_NAMES,
} from '../lib/payments';
import { useAccountStore } from '../store/useAccountStore';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import { FONT_SANS, RADIUS, TABULAR_NUMS, useTheme } from '../theme/theme';
import type { PaidPlan } from '../types/subscription';
import { LicenseKeyForm } from './LicenseKeyForm';
import { AnimatedModalShell } from './ui/AnimatedModalShell';
import { AppIcon } from './ui/AppIcon';
import { Button } from './ui/Button';
import { HairlineDivider } from './ui/Surface';

const GCASH_QR = require('../../assets/payments/gcash-qr.png');

type SheetMode = 'plans' | 'pay' | 'key';

interface PlansSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Why the sheet opened, e.g. the free limit or a Pro feature. */
  reason?: string;
  /** Open straight on the license key form (Settings → Enter license key). */
  initialMode?: 'plans' | 'key';
  /** The plan picked when the sheet opens, e.g. Pro from Away mode. */
  initialPlan?: PaidPlan;
}

/**
 * The one place Plus and Pro are explained and sold.
 *
 * - plans: the two plans, their price this month (with the launch offer when
 *   it runs) and, for someone on a plan, its last day.
 * - pay: the GCash QR, then either
 *   - signed in (accounts on): the GCash reference number, checked by the
 *     owner, after which the plan turns on by itself; or
 *   - signed out: a ready-made receipt message with an order code to send on
 *     Messenger, then the license key that comes back.
 * - key: paste a license key.
 *
 * Not on sale (config/payments.ts incomplete): it says so and sells nothing.
 * It never asks for an email; signing in happens on the Account screen.
 */
export function PlansSheet({
  visible,
  onClose,
  reason,
  initialMode = 'plans',
  initialPlan,
}: PlansSheetProps) {
  const { colors, isDark } = useTheme();
  // The sheet sits on surfaceElevated in dark mode, so inset fills step up once.
  const insetFill = isDark ? colors.surfaceStrong : colors.surfaceSubtle;
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const today = getTodayLocalDateString();
  const status = getPlanStatus(entitlement, today);
  const onPlan = status.plan !== 'free';
  const firstPurchase = isFirstPurchase(entitlement);
  const onSale = isAnyPlanOnSale(PAYMENT_CONFIG);
  const keysAccepted = canEnterLicenseKey(PAYMENT_CONFIG);
  const offer = firstPurchase ? getLaunchOffer(PAYMENT_CONFIG.launchOffer, today) : null;
  const channel = PAYMENT_CONFIG.receiptChannel.trim();
  const hasReceiptLink = PAYMENT_CONFIG.receiptUrl.trim().length > 0;
  const { showToast } = useToast();
  const signedIn = useAccountStore((s) => Boolean(s.session));
  // Signed in, prices come from the server that checks the payment.
  const serverPrices = useAccountStore((s) => (s.session ? s.prices : null));
  const payments = useAccountStore((s) => s.payments);
  const pending = signedIn ? payments.find((p) => p.status === 'pending') ?? null : null;
  const lastRejected =
    signedIn && payments[0]?.status === 'rejected' ? payments[0] : null;
  const [reference, setReference] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  // The payment sent from this sheet, followed until it's checked, so an
  // approval shows as done instead of the pay form appearing again.
  const [sentId, setSentId] = useState<string | null>(null);
  const sent = sentId ? payments.find((p) => p.id === sentId) ?? null : null;

  // Where the person moved to inside the sheet; null means "as opened".
  const [movedTo, setMovedTo] = useState<SheetMode | null>(null);
  const [picked, setPicked] = useState<PaidPlan | null>(null);
  const mode: SheetMode = movedTo ?? initialMode;
  const selected: PaidPlan =
    picked ?? initialPlan ?? (status.plan === 'free' ? 'plus' : status.plan);
  const priceOf = (plan: PaidPlan) =>
    getBuyerPrice(PAYMENT_CONFIG, plan, today, firstPurchase, serverPrices);
  // Null: the server isn't selling this plan right now, so nobody should pay.
  const price = priceOf(selected);
  const planName = PLAN_NAMES[selected];
  const amountDue = price ? getAmountDue(price) : 0;
  // The order code names the plan and amount, so the owner can match the receipt.
  const [orderTail, setOrderTail] = useState(() => makeOrderTail());
  const orderCode = formatOrderCode(selected, amountDue, orderTail);
  const cleanReference = reference.replace(/[\s-]/g, '');
  const keySerial = entitlement.license?.serial;
  const receiptMessage = [
    `Hi! I paid ${formatPeso(amountDue)} for ${price?.firstMonth != null ? `my first month of Subtrak ${planName}` : `a month of Subtrak ${planName}`}.`,
    `Order: ${orderCode}`,
    ...(keySerial ? [`Current key: ${keySerial}`] : []),
  ].join('\n');

  // Ask the server for today's prices when the sheet opens and again just
  // before someone pays, in case they changed.
  useEffect(() => {
    if (visible && signedIn) void syncAccount();
  }, [visible, mode, signedIn]);

  // Start fresh each time the sheet opens. Resetting on close instead would
  // swap the content while the sheet is still sliding away. (React's pattern
  // for resetting state when a prop changes: during render, not in an effect.)
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setMovedTo(null);
      setPicked(null);
      setReference('');
      setSendError(null);
      setSentId(null);
      setOrderTail(makeOrderTail());
    }
  }

  const close = () => onClose();

  const goToAccount = () => {
    close();
    router.push('/app/account');
  };

  const copyMessage = async () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(receiptMessage);
        showToast({ message: 'Message copied', tone: 'success' });
      } catch {
        showToast({ message: 'Couldn’t copy. Select the message and copy it.', tone: 'warning' });
      }
      return;
    }
    try {
      await Share.share({ message: receiptMessage });
    } catch {
      showToast({ message: 'Couldn’t open the share sheet', tone: 'warning' });
    }
  };

  const submitReference = async () => {
    setSending(true);
    setSendError(null);
    try {
      const payment = await sendPayment(selected, reference);
      setSentId(payment.id);
      setReference('');
    } catch (e) {
      setSendError(e instanceof Error ? e.message : 'Couldn’t send it. Try again.');
    } finally {
      setSending(false);
    }
  };

  let title = 'Subtrak Plus and Pro';
  let subtitle: string;
  if (mode === 'key') {
    title = 'Enter license key';
    subtitle = 'Paste the key you got after paying. Use the same key on all your devices.';
  } else if (mode === 'pay' && sent?.status === 'approved') {
    title = `Subtrak ${PLAN_NAMES[sent.plan]} is on`;
    subtitle = sent.validUntil
      ? `Your payment was approved. ${PLAN_NAMES[sent.plan]} works through ${formatFriendlyDate(sent.validUntil, { weekday: true }, today)}.`
      : 'Your payment was approved.';
  } else if (mode === 'pay' && sent?.status === 'rejected') {
    title = 'Payment not approved';
    subtitle = `${sent.reason ? `${sent.reason.replace(/\.$/, '')}. ` : ''}Your plan hasn’t changed. Message us if you think that’s a mistake.`;
  } else if (mode === 'pay' && pending) {
    title = 'Payment sent';
    subtitle = 'You can close this. Your plan turns on by itself once the payment is checked.';
  } else if (mode === 'pay') {
    title = `Pay for ${planName}`;
    // Step 1 names the amount; this says what it buys, so no price shows twice.
    subtitle = !price
      ? `${planName} isn’t on sale right now, so there’s nothing to pay. Try again later.`
      : price.firstMonth !== null
      ? `Your first month of ${planName}, then ${formatPeso(price.monthly)} a month. Nothing is charged automatically.`
      : `One month of ${planName}. Nothing is charged automatically.`;
  } else if (onPlan && status.validUntil) {
    title = `Subtrak ${PLAN_NAMES[status.plan as PaidPlan]}`;
    subtitle = `Your ${status.source === 'account' ? 'plan' : 'key'} works through ${formatFriendlyDate(status.validUntil, { weekday: true }, today)}. Pay for another month before then to keep it going.`;
  } else if (!onSale) {
    subtitle =
      reason ||
      `Plus and Pro aren’t on sale yet. Until they are, the free plan tracks up to ${FREE_ACTIVE_LIMIT} active subscriptions.`;
  } else {
    subtitle =
      reason ||
      `Free tracks up to ${FREE_ACTIVE_LIMIT} subscriptions. Plus and Pro are paid a month at a time with GCash, Maya or your bank app.`;
  }

  const primaryLabel = !onPlan
    ? `Continue with ${planName}`
    : selected === status.plan
    ? `Pay for another month of ${planName}`
    : `Switch to ${planName}`;

  return (
    <AnimatedModalShell visible={visible} onClose={close} dismissLabel="Close" cardStyle={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerMeta}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {title}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        </View>
        <Pressable
          onPress={close}
          hitSlop={8}
          style={({ pressed }) => [
            styles.closeBtn,
            { backgroundColor: insetFill, opacity: pressed ? 0.6 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <AppIcon name="close" size={14} color={colors.textSecondary} />
        </Pressable>
      </View>

      {mode === 'key' ? (
        <>
          <LicenseKeyForm insetFill={insetFill} onActivated={close} />
          {initialMode === 'plans' ? (
            <TextButton label="Back to plans" onPress={() => setMovedTo('plans')} />
          ) : null}
        </>
      ) : mode === 'pay' && sent && sent.status !== 'pending' ? (
        <View style={styles.buyContent}>
          <Button label="Done" variant="primary" size="lg" fullWidth onPress={close} />
        </View>
      ) : mode === 'pay' && pending ? (
        <View style={styles.buyContent}>
          <PendingCard payment={pending} insetFill={insetFill} justSent />
          <Button label="Done" variant="primary" size="lg" fullWidth onPress={close} />
        </View>
      ) : mode === 'pay' && !price ? (
        <View style={styles.buyContent}>
          <Button label="Done" variant="primary" size="lg" fullWidth onPress={close} />
          <TextButton label="Change plan" onPress={() => setMovedTo('plans')} />
        </View>
      ) : mode === 'pay' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.buyContent}
        >
          <Step number={1} title={`Pay ${formatPeso(amountDue)} with QR Ph`}>
            <View style={styles.qrCard}>
              <Image
                source={GCASH_QR}
                style={styles.qr}
                resizeMode="contain"
                accessibilityLabel={`GCash QR code for ${PAYMENT_CONFIG.payeeName}`}
              />
            </View>
            <Text style={[styles.stepBody, { color: colors.textSecondary }]}>
              Scan with GCash, Maya or your bank app. On this phone? Take a screenshot, then
              upload it in your app’s QR scanner. The payee shows as {PAYMENT_CONFIG.payeeName}.
            </Text>
          </Step>

          {signedIn ? (
            <Step number={2} title="Enter the reference number">
              <Text style={[styles.stepBody, { color: colors.textSecondary }]}>
                It’s on your GCash receipt as Ref. No. Your payment is checked against it, then{' '}
                {planName} turns on by itself.
              </Text>
              <TextInput
                value={reference}
                onChangeText={(text) => {
                  setReference(text);
                  if (sendError) setSendError(null);
                }}
                placeholder="Reference number"
                placeholderTextColor={colors.textMuted}
                keyboardType="default"
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                returnKeyType="send"
                onSubmitEditing={() => cleanReference.length >= 6 && void submitReference()}
                accessibilityLabel="GCash reference number"
                style={[styles.input, { backgroundColor: insetFill, color: colors.text }]}
              />
              {sendError ? (
                <Text
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  style={[styles.stepBody, { color: colors.danger }]}
                >
                  {sendError}
                </Text>
              ) : null}
              <Button
                label={sending ? 'Sending…' : 'Send for checking'}
                variant="primary"
                size="lg"
                fullWidth
                disabled={sending || cleanReference.length < 6}
                onPress={() => void submitReference()}
              />
            </Step>
          ) : hasReceiptLink ? (
            <>
              <Step number={2} title="Send your receipt">
                <Text style={[styles.stepBody, { color: colors.textSecondary }]}>
                  Send this message with a screenshot of your receipt. Your license key comes
                  back to you there.
                </Text>
                <View style={[styles.message, { backgroundColor: insetFill }]}>
                  <Text selectable style={[styles.messageText, { color: colors.text }]}>
                    {receiptMessage}
                  </Text>
                </View>
                <Button
                  label={Platform.OS === 'web' ? 'Copy message' : 'Share message'}
                  variant="secondary"
                  size="lg"
                  fullWidth
                  onPress={() => void copyMessage()}
                />
                <Button
                  label={channel ? `Open ${channel}` : 'Send receipt'}
                  variant="primary"
                  size="lg"
                  fullWidth
                  onPress={() => void Linking.openURL(PAYMENT_CONFIG.receiptUrl)}
                />
              </Step>

              <Step number={3} title="Paste your key">
                <Button
                  label="Enter license key"
                  variant="secondary"
                  size="lg"
                  fullWidth
                  onPress={() => setMovedTo('key')}
                />
              </Step>
              {ACCOUNTS_ON ? (
                <TextButton label="Sign in instead of messaging" onPress={goToAccount} />
              ) : null}
            </>
          ) : (
            <Step number={2} title="Sign in to send your payment">
              <Text style={[styles.stepBody, { color: colors.textSecondary }]}>
                You’ll enter the reference number from your receipt. Once it’s checked, {planName}{' '}
                turns on wherever you’re signed in.
              </Text>
              <Button label="Sign in" variant="primary" size="lg" fullWidth onPress={goToAccount} />
            </Step>
          )}

          <Text style={[styles.fine, { color: colors.textSecondary }]}>
            {onPlan && selected !== status.plan
              ? selected === 'pro'
                ? signedIn
                  ? 'Pro starts the day your payment is approved. '
                  : 'Pro starts the day your new key is made. '
                : 'Plus starts when your Pro month ends. '
              : ''}
            {signedIn ? 'Each payment buys one month.' : 'Each key lasts one month.'} When it ends
            you’re back on Free, and every subscription you added stays.
          </Text>
          <TextButton label="Change plan" onPress={() => setMovedTo('plans')} />
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.plansContent}
        >
          <View
            style={[styles.list, { backgroundColor: insetFill }]}
            accessibilityRole={onSale ? 'radiogroup' : undefined}
          >
            {PAID_PLANS.map((plan, idx) => (
              <React.Fragment key={plan}>
                {idx > 0 ? <HairlineDivider insetLeft={16} /> : null}
                <PlanRow
                  plan={plan}
                  priceLine={onSale ? describeBuyerPrice(priceOf(plan)) : null}
                  selected={onSale && plan === selected}
                  onPress={onSale ? () => setPicked(plan) : undefined}
                />
              </React.Fragment>
            ))}
          </View>

          {onSale && offer ? (
            <Text style={[styles.fine, styles.offer, { color: colors.textSecondary }]}>
              <Text style={{ color: colors.accent, fontWeight: '600' }}>
                Launch offer: {offer.percentOff}% off your first month.
              </Text>{' '}
              {offer.daysLeft === 0
                ? 'Ends today.'
                : offer.daysLeft === 1
                ? 'Ends tomorrow.'
                : `Ends ${formatFriendlyDate(offer.endsOn, { weekday: true }, today)}.`}
              {offer.permitNumber ? ` Per DTI Fair Trade Permit No. ${offer.permitNumber}.` : ''}
            </Text>
          ) : null}

          {lastRejected ? (
            <Text style={[styles.fine, styles.offer, { color: colors.warning }]}>
              Your last payment wasn’t approved
              {lastRejected.reason ? `: ${lastRejected.reason.replace(/\.$/, '')}` : ''}. Message us if
              you think that’s a mistake.
            </Text>
          ) : null}

          {pending ? (
            <>
              <PendingCard payment={pending} insetFill={insetFill} />
              <Button label="Done" variant="secondary" size="lg" fullWidth onPress={close} />
            </>
          ) : onSale ? (
            <Button
              label={primaryLabel}
              variant="primary"
              size="lg"
              fullWidth
              disabled={!price}
              onPress={() => setMovedTo('pay')}
            />
          ) : (
            <Button label="Done" variant="secondary" size="lg" fullWidth onPress={close} />
          )}
          {keysAccepted && (onSale || onPlan) ? (
            <TextButton
              label={onPlan ? 'Enter a new key' : 'I have a license key'}
              onPress={() => setMovedTo('key')}
            />
          ) : null}
        </ScrollView>
      )}
    </AnimatedModalShell>
  );
}

function describeBuyerPrice(price: ReturnType<typeof getBuyerPrice>): string {
  return price ? describePlanPrice(price) : 'Not on sale right now';
}

function PlanRow({
  plan,
  priceLine,
  selected,
  onPress,
}: {
  plan: PaidPlan;
  priceLine: string | null;
  selected: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const body = (
    <View style={styles.planRow}>
      <View style={styles.planText}>
        <Text style={[styles.planName, { color: colors.text }]}>{PLAN_NAMES[plan]}</Text>
        {priceLine ? (
          <Text style={[styles.planPrice, { color: colors.text }]}>{priceLine}</Text>
        ) : null}
        <Text style={[styles.planSummary, { color: colors.textSecondary }]}>
          {PLAN_SUMMARY[plan]}
        </Text>
      </View>
      {onPress ? (
        <View
          style={[
            styles.radio,
            selected
              ? { backgroundColor: colors.accent, borderColor: colors.accent }
              : { borderColor: colors.borderStrong },
          ]}
        >
          {selected ? <AppIcon name="checkmark" size={14} color={colors.surface} /> : null}
        </View>
      ) : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${PLAN_NAMES[plan]}, ${priceLine ?? ''}. ${PLAN_SUMMARY[plan]}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      {body}
    </Pressable>
  );
}

/**
 * A payment sent from the account, waiting for the owner to check it.
 * Right after sending, the sheet's own title says what happens next.
 */
function PendingCard({
  payment,
  insetFill,
  justSent = false,
}: {
  payment: PaymentRecord;
  insetFill: string;
  justSent?: boolean;
}) {
  const { colors } = useTheme();
  const next = justSent
    ? ''
    : ' Your plan turns on by itself once it’s approved.';
  return (
    <View style={[styles.pending, { backgroundColor: insetFill }]}>
      <AppIcon name="hourglass-outline" size={20} color={colors.warning} />
      <View style={styles.pendingText}>
        <Text style={[styles.planName, { color: colors.text }]}>
          {formatPeso(payment.amount)} for {PLAN_NAMES[payment.plan]}
          {justSent ? '' : ', being checked'}
        </Text>
        <Text style={[styles.planSummary, { color: colors.textSecondary }]}>
          Reference {payment.reference}.{next}{' '}
          {IS_PRACTICE
            ? 'Practice server: approve it in the admin page to try it.'
            : 'Payments are checked by hand, usually within a day.'}
        </Text>
      </View>
    </View>
  );
}

function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.step}>
      <Text accessibilityRole="header" style={[styles.stepTitle, { color: colors.text }]}>
        <Text style={{ color: colors.accent }}>{number}. </Text>
        {title}
      </Text>
      {children}
    </View>
  );
}

function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.textBtn, { opacity: pressed ? 0.5 : 1 }]}
    >
      <Text style={[styles.textBtnLabel, { color: colors.accent }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    maxWidth: 420,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerMeta: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  plansContent: {
    gap: 14,
  },
  buyContent: {
    gap: 22,
  },
  list: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  planRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  planText: {
    flex: 1,
    gap: 2,
  },
  planName: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  planPrice: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
    ...TABULAR_NUMS,
  },
  planSummary: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offer: {
    textAlign: 'left',
    paddingHorizontal: 4,
  },
  step: {
    gap: 10,
  },
  stepTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  stepBody: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  // QR codes need a white ground and a quiet zone in both themes to scan.
  qrCard: {
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.outer,
    padding: 8,
  },
  qr: {
    width: 208,
    height: 208,
  },
  fine: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
    textAlign: 'center',
  },
  input: {
    minHeight: 50,
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    fontSize: 17,
    fontFamily: FONT_SANS,
    ...TABULAR_NUMS,
  },
  message: {
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 21,
    fontFamily: FONT_SANS,
    ...TABULAR_NUMS,
  },
  pending: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    borderRadius: RADIUS.outer,
    padding: 16,
  },
  pendingText: {
    flex: 1,
    gap: 4,
  },
  textBtn: {
    alignSelf: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  textBtnLabel: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
});
