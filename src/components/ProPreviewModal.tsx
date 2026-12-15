import React, { useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PAYMENT_CONFIG } from '../config/payments';
import { FREE_ACTIVE_LIMIT, isPro, PRO_FEATURES } from '../lib/entitlements';
import { isProOnSale } from '../lib/payments';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import { FONT_SANS, RADIUS, useTheme } from '../theme/theme';
import { LicenseKeyForm } from './LicenseKeyForm';
import { AnimatedModalShell } from './ui/AnimatedModalShell';
import { AppIcon } from './ui/AppIcon';
import { Button } from './ui/Button';
import { HairlineDivider } from './ui/Surface';

const GCASH_QR = require('../../assets/payments/gcash-qr.png');

interface ProPreviewModalProps {
  visible: boolean;
  onClose: () => void;
  reason?: string;
  /** Open straight on the license key form (Settings → Enter license key). */
  initialMode?: 'buy' | 'key';
}

/**
 * The one place Pro is explained and sold.
 *
 * - Not on sale (config/payments.ts incomplete): says so, lists planned ideas.
 * - On sale: the price, the GCash QR, where to send the receipt, and a key form.
 *   Keys are made by hand (scripts/license.mjs) and checked on the device.
 * - Already Pro: says so.
 *
 * It never collects an email or anything else; there is no server.
 */
export function ProPreviewModal({
  visible,
  onClose,
  reason,
  initialMode = 'buy',
}: ProPreviewModalProps) {
  const { colors, isDark } = useTheme();
  // The sheet sits on surfaceElevated in dark mode, so inset fills step up once.
  const insetFill = isDark ? colors.surfaceStrong : colors.surfaceSubtle;
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const userIsPro = isPro(entitlement);
  const onSale = isProOnSale(PAYMENT_CONFIG);
  const price = PAYMENT_CONFIG.priceLabel.trim();
  const channel = PAYMENT_CONFIG.receiptChannel.trim();

  // Where the person moved to inside the sheet; null means "as opened".
  const [movedTo, setMovedTo] = useState<'buy' | 'key' | null>(null);
  const mode = movedTo ?? initialMode;
  const close = () => {
    setMovedTo(null);
    onClose();
  };

  let title = 'Subtrak Pro';
  let subtitle: string;
  if (userIsPro) {
    title = 'Subtrak Pro is on';
    subtitle = 'Thank you for buying Pro. Track as many subscriptions as you like.';
  } else if (!onSale) {
    subtitle =
      reason ||
      `Pro isn’t available yet. Until it is, the free plan tracks up to ${FREE_ACTIVE_LIMIT} active subscriptions.`;
  } else if (mode === 'key') {
    title = 'Enter license key';
    subtitle = 'Paste the key you got after paying. Use the same key on all your devices.';
  } else {
    subtitle = reason
      ? `${reason} Pro is ${price}, paid once.`
      : `Pro removes the ${FREE_ACTIVE_LIMIT}-subscription limit on all your devices. ${price}, paid once.`;
  }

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

      {userIsPro ? (
        <Button label="Done" variant="secondary" size="lg" fullWidth onPress={close} />
      ) : !onSale ? (
        <>
          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
            <Text style={[styles.listHeader, { color: colors.textSecondary }]}>Planned for Pro</Text>
            <View style={[styles.list, { backgroundColor: insetFill }]}>
              {PRO_FEATURES.map((feat, idx) => (
                <React.Fragment key={feat.id}>
                  {idx > 0 ? <HairlineDivider insetLeft={48} /> : null}
                  <View style={styles.row}>
                    <View style={styles.rowIcon}>
                      <AppIcon name={feat.icon} size={20} color={colors.textSecondary} />
                    </View>
                    <View style={styles.rowText}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>{feat.title}</Text>
                      <Text style={[styles.rowBody, { color: colors.textSecondary }]}>
                        {feat.description}
                      </Text>
                    </View>
                  </View>
                </React.Fragment>
              ))}
            </View>
          </ScrollView>
          <Button label="Done" variant="secondary" size="lg" fullWidth onPress={close} />
        </>
      ) : mode === 'key' ? (
        <>
          <LicenseKeyForm insetFill={insetFill} onActivated={close} />
          {initialMode === 'buy' ? (
            <TextButton label="Back to paying" onPress={() => setMovedTo('buy')} />
          ) : null}
        </>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.buyContent}
        >
          <Step number={1} title={`Pay ${price} with QR Ph`}>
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
              Include the reference number. Your license key comes back to you there.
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
            Paid once. It isn’t a subscription.
          </Text>
        </ScrollView>
      )}
    </AnimatedModalShell>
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
  buyContent: {
    gap: 22,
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
  listHeader: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    fontFamily: FONT_SANS,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  list: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowIcon: {
    width: 22,
    alignItems: 'center',
    paddingTop: 1,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  rowBody: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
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
