import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { POLAR_CONFIG } from '../config/polar';
import {
  FREE_ACTIVE_LIMIT,
  getProIncluded,
  isPro,
  PRO_FEATURES,
  type ProFeatureItem,
} from '../lib/entitlements';
import { getBillingNote, getBuyLabel, isProOnSale } from '../lib/polar';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import { FONT_SANS, RADIUS, useTheme } from '../theme/theme';
import { LICENSE_KEY_HELP, LicenseKeyForm } from './LicenseKeyForm';
import { AnimatedModalShell } from './ui/AnimatedModalShell';
import { AppIcon } from './ui/AppIcon';
import { Button } from './ui/Button';
import { HairlineDivider } from './ui/Surface';

interface ProPreviewModalProps {
  visible: boolean;
  onClose: () => void;
  reason?: string;
  /** Open straight on the license key form (Settings → Enter license key). */
  initialMode?: 'buy' | 'key';
}

/**
 * The one place Pro is explained.
 *
 * - Not on sale (Polar values empty): says so and lists what is planned.
 * - On sale: lists only what Pro does today, the price from config, and a
 *   button that opens Polar's checkout. Buyers then paste their key here.
 * - Already Pro: says so.
 *
 * It never collects an email; there is no server to send one to.
 */
export function ProPreviewModal({
  visible,
  onClose,
  reason,
  initialMode = 'buy',
}: ProPreviewModalProps) {
  const { colors, isDark } = useTheme();
  // The sheet itself sits on surfaceElevated in dark mode, so inset fills step up once.
  const insetFill = isDark ? colors.surfaceStrong : colors.surfaceSubtle;
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const userIsPro = isPro(entitlement);
  const onSale = isProOnSale(POLAR_CONFIG);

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
    subtitle = LICENSE_KEY_HELP;
  } else {
    subtitle =
      reason ||
      `The free plan tracks up to ${FREE_ACTIVE_LIMIT} active subscriptions. Pro removes the limit.`;
  }

  return (
    <AnimatedModalShell
      visible={visible}
      onClose={close}
      dismissLabel="Close"
      cardStyle={styles.card}
    >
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
            <FeatureList header="Planned for Pro" items={PRO_FEATURES} fill={insetFill} />
          </ScrollView>
          <Button label="Done" variant="secondary" size="lg" fullWidth onPress={close} />
        </>
      ) : mode === 'key' ? (
        <>
          <LicenseKeyForm insetFill={insetFill} showHelp={false} onActivated={close} />
          {initialMode === 'buy' ? (
            <TextButton label="Back to Pro" onPress={() => setMovedTo('buy')} />
          ) : null}
        </>
      ) : (
        <>
          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
            <FeatureList
              header="Included"
              items={getProIncluded(POLAR_CONFIG.activationLimit)}
              fill={insetFill}
            />
          </ScrollView>
          <View style={styles.buyBlock}>
            <Button
              label={getBuyLabel(POLAR_CONFIG)}
              variant="primary"
              size="lg"
              fullWidth
              accessibilityLabel={`${getBuyLabel(POLAR_CONFIG)}. Opens Polar checkout.`}
              onPress={() => void Linking.openURL(POLAR_CONFIG.checkoutUrl)}
            />
            <Text style={[styles.fine, { color: colors.textSecondary }]}>
              {getBillingNote(POLAR_CONFIG)} Polar handles the payment and any sales tax.
            </Text>
          </View>
          <TextButton label="I already have a key" onPress={() => setMovedTo('key')} />
        </>
      )}
    </AnimatedModalShell>
  );
}

function FeatureList({
  header,
  items,
  fill,
}: {
  header: string;
  items: ProFeatureItem[];
  fill: string;
}) {
  const { colors } = useTheme();
  return (
    <>
      <Text style={[styles.listHeader, { color: colors.textSecondary }]}>{header}</Text>
      <View style={[styles.list, { backgroundColor: fill }]}>
        {items.map((feat, idx) => (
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
    </>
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
  buyBlock: {
    gap: 8,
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
