import React, { useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PAYMENT_CONFIG } from '../config/payments';
import {
  FREE_ACTIVE_LIMIT,
  getPlanStatus,
  isFirstPurchase,
  PLAN_SUMMARY,
} from '../lib/entitlements';
import { formatFriendlyDate, getTodayLocalDateString } from '../lib/money';
import {
  canEnterLicenseKey,
  describePlanPrice,
  formatPeso,
  getAmountDue,
  getLaunchOffer,
  getPlanPrice,
  isAnyPlanOnSale,
  PAID_PLANS,
  PLAN_NAMES,
} from '../lib/payments';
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
 * - pay: the GCash QR, where to send the receipt, then the key.
 * - key: paste a license key.
 *
 * Not on sale (config/payments.ts incomplete): it says so and sells nothing.
 * It never collects an email or anything else; there is no server.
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

  // Where the person moved to inside the sheet; null means "as opened".
  const [movedTo, setMovedTo] = useState<SheetMode | null>(null);
  const [picked, setPicked] = useState<PaidPlan | null>(null);
  const mode: SheetMode = movedTo ?? initialMode;
  const selected: PaidPlan =
    picked ?? initialPlan ?? (status.plan === 'free' ? 'plus' : status.plan);
  const price = getPlanPrice(PAYMENT_CONFIG, selected, today, firstPurchase);
  const planName = PLAN_NAMES[selected];

  const close = () => {
    setMovedTo(null);
    setPicked(null);
    onClose();
  };

  let title = 'Subtrak Plus and Pro';
  let subtitle: string;
  if (mode === 'key') {
    title = 'Enter license key';
    subtitle = 'Paste the key you got after paying. Use the same key on all your devices.';
  } else if (mode === 'pay') {
    title = `Pay for ${planName}`;
    // Step 1 names the amount; this says what it buys, so no price shows twice.
    subtitle =
      price.firstMonth !== null
        ? `Your first month of ${planName}, then ${formatPeso(price.monthly)} a month. Nothing is charged automatically.`
        : `One month of ${planName}. Nothing is charged automatically.`;
  } else if (onPlan && status.validUntil) {
    title = `Subtrak ${PLAN_NAMES[status.plan as PaidPlan]}`;
    subtitle = `Your key works through ${formatFriendlyDate(status.validUntil, { weekday: true }, today)}. Pay for another month before then to keep it going.`;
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
      ) : mode === 'pay' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.buyContent}
        >
          <Step number={1} title={`Pay ${formatPeso(getAmountDue(price))} with QR Ph`}>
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
              upload it in your app’s QR scanner. The payee shows as {PAYMENT_CONFIG.payeeName}
            </Text>
          </Step>

          <Step number={2} title="Send your receipt">
            <Text style={[styles.stepBody, { color: colors.textSecondary }]}>
              Say it’s for {planName} and include the reference number. Your license key
              comes back to you there.
            </Text>
            <Button
              label={channel ? `Send receipt on ${channel}` : 'Send receipt'}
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

          <Text style={[styles.fine, { color: colors.textSecondary }]}>
            {onPlan && selected !== status.plan
              ? selected === 'pro'
                ? 'Pro starts the day your new key is made. '
                : 'Plus starts when your Pro month ends. '
              : ''}
            Each key lasts one month. When it ends you’re back on Free, and every
            subscription you added stays.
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
                  priceLine={
                    onSale
                      ? describePlanPrice(getPlanPrice(PAYMENT_CONFIG, plan, today, firstPurchase))
                      : null
                  }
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

          {onSale ? (
            <Button
              label={primaryLabel}
              variant="primary"
              size="lg"
              fullWidth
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
