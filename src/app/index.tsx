import { router } from 'expo-router';
import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandLogo } from '../components/BrandLogo';
import { InstallButton } from '../components/InstallButton';
import { QRCodeBox } from '../components/QRCodeBox';
import { ServiceBadge } from '../components/ServiceBadge';
import { SubtrakMascot } from '../components/SubtrakMascot';
import { AppIcon, type AppIconName } from '../components/ui/AppIcon';
import { Button } from '../components/ui/Button';
import { FrostedSurface } from '../components/ui/FrostedSurface';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { HairlineDivider } from '../components/ui/Surface';
import { usePwaInstall } from '../context/PwaInstallContext';
import { QUICK_CURRENCIES } from '../data/currencies';
import { SERVICE_TEMPLATES } from '../data/templates';
import { FREE_ACTIVE_LIMIT } from '../lib/entitlements';
import { tapFeedback } from '../lib/haptics';
import {
  convertCurrency,
  formatCurrency,
  normalizeToMonthly,
  normalizeToYearly,
} from '../lib/money';
import { getShareableAppUrl } from '../lib/pwa';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import {
  FONT_DISPLAY,
  FONT_NUMERIC,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
  Z_INDEX,
} from '../theme/theme';
import type { CurrencyCode } from '../types/subscription';

/** Services offered in the "what do you pay" picker, in display order. */
const CALCULATOR_IDS = [
  'netflix',
  'spotify',
  'youtube-premium',
  'chatgpt-plus',
  'claude-pro',
  'icloud-plus',
  'google-one',
  'disney-plus',
  'amazon-prime',
  'canva-pro',
  'notion',
  'cursor-pro',
  'xbox-game-pass',
  'discord-nitro',
  'duolingo-super',
];

const DEFAULT_PICKS = ['netflix', 'youtube-premium', 'icloud-plus'];

/** Sample rows for the preview card. Relative labels keep static export stable. */
const PREVIEW_ROWS: {
  templateId: string;
  when: string;
  isTrial?: boolean;
}[] = [
  { templateId: 'chatgpt-plus', when: 'Trial ends in 2 days', isTrial: true },
  { templateId: 'netflix', when: 'In 4 days' },
  { templateId: 'spotify', when: 'In 9 days' },
];

type Tone = 'neutral' | 'warning' | 'accent';

const FEATURES: { icon: AppIconName; tone: Tone; title: string; body: string }[] = [
  {
    icon: 'layers-outline',
    tone: 'neutral',
    title: 'Everything you pay for, in one list',
    body: `Pick from ${SERVICE_TEMPLATES.length} services with the price and cancel page already filled in, or add your own.`,
  },
  {
    icon: 'hourglass-outline',
    tone: 'warning',
    title: 'Free trials, flagged early',
    body: 'A trial shows up days before it ends, with what it will charge once it does.',
  },
  {
    icon: 'calendar-outline',
    tone: 'neutral',
    title: 'A calendar of charges',
    body: 'See which days money leaves your account. On the web, you can add a reminder to your own calendar.',
  },
  {
    icon: 'checkmark-circle-outline',
    tone: 'accent',
    title: 'Money you kept',
    body: 'Mark a plan as cancelled and Subtrak adds up what you no longer pay each year.',
  },
  {
    icon: 'speedometer-outline',
    tone: 'neutral',
    title: 'Is it worth it?',
    body: 'Log each time you use a service to see what every use really costs.',
  },
];

const PRIVACY: { icon: AppIconName; title: string; body: string }[] = [
  {
    icon: 'shield-checkmark-outline',
    title: 'No account, no bank login',
    body: 'You type in what you pay for. Subtrak never connects to your bank.',
  },
  {
    icon: 'cloud-outline',
    title: 'Stays on your device',
    body: 'Your list is saved on this phone or in this browser. Nothing is sent to a server.',
  },
  {
    icon: 'download-outline',
    title: 'Yours to keep',
    body: 'Download a backup file from Settings whenever you like.',
  },
];

const emptySubscribe = () => () => {};

function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export default function LandingPage() {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const hydrated = useIsHydrated();
  const isWide = hydrated && width >= 768;
  const { isInstalled, installState } = usePwaInstall();
  const canInstall =
    Platform.OS === 'web' && !isInstalled && installState !== 'native-app';

  const setHomeCurrency = useSubscriptionStore((s) => s.setHomeCurrency);
  const addBulkFromTemplates = useSubscriptionStore(
    (s) => s.addBulkFromTemplates
  );

  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [picked, setPicked] = useState<string[]>(DEFAULT_PICKS);

  const calculatorTemplates = useMemo(
    () =>
      CALCULATOR_IDS.map((id) =>
        SERVICE_TEMPLATES.find((t) => t.id === id)
      ).filter((t): t is NonNullable<typeof t> => Boolean(t)),
    []
  );

  const previewRows = useMemo(
    () =>
      PREVIEW_ROWS.map((row) => {
        const tpl = SERVICE_TEMPLATES.find((t) => t.id === row.templateId);
        return tpl ? { ...row, tpl } : null;
      }).filter((r): r is NonNullable<typeof r> => Boolean(r)),
    []
  );
  const previewTotal = previewRows.reduce(
    (sum, r) => sum + r.tpl.defaultAmount,
    0
  );

  const totals = useMemo(() => {
    let monthly = 0;
    let yearly = 0;
    for (const tpl of calculatorTemplates) {
      if (!picked.includes(tpl.id)) continue;
      const amount = convertCurrency(
        tpl.defaultAmount,
        tpl.defaultCurrency,
        currency
      );
      monthly += normalizeToMonthly(
        amount,
        tpl.defaultCycleUnit,
        tpl.defaultCycleCount
      );
      yearly += normalizeToYearly(
        amount,
        tpl.defaultCycleUnit,
        tpl.defaultCycleCount
      );
    }
    return { monthly, yearly };
  }, [calculatorTemplates, picked, currency]);

  const togglePick = (id: string) => {
    tapFeedback();
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const trackPicked = () => {
    const chosen = calculatorTemplates.filter((t) => picked.includes(t.id));
    setHomeCurrency(currency);
    if (chosen.length > 0) addBulkFromTemplates(chosen, currency);
    router.push('/app');
  };

  const openApp = () => router.push('/app');

  const toneColor = (tone: Tone) =>
    tone === 'warning'
      ? colors.warning
      : tone === 'accent'
      ? colors.accent
      : colors.textSecondary;

  const card = [
    styles.card,
    { backgroundColor: colors.surface },
    getCardElevation(isDark),
  ];

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <FrostedSurface
        variant="bar"
        borderEdges="bottom"
        style={[styles.navBar, { paddingTop: insets.top }]}
      >
        <View style={styles.navInner}>
          <BrandLogo size="sm" />
          <Button label="Open Subtrak" variant="ghost" size="md" onPress={openApp} />
        </View>
      </FrostedSurface>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + 56, paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={[styles.hero, isWide && styles.heroWide]}>
          <SubtrakMascot
            mood="calm"
            size={isWide ? 96 : 84}
            interactive
            trackCursor
          />
          <Text
            accessibilityRole="header"
            style={[
              styles.heroTitle,
              isWide && styles.heroTitleWide,
              { color: colors.text, fontFamily: FONT_DISPLAY },
            ]}
          >
            Know before a subscription hits your card.
          </Text>
          <Text
            style={[
              styles.heroBody,
              isWide && styles.heroBodyWide,
              { color: colors.textSecondary },
            ]}
          >
            Subtrak keeps a list of what you pay for, shows what charges next,
            and flags free trials before they turn into bills.
          </Text>
          <View style={[styles.ctaRow, !isWide && styles.ctaColumn]}>
            <Button
              label="Open Subtrak"
              variant="primary"
              size="lg"
              fullWidth={!isWide}
              onPress={openApp}
            />
            {canInstall ? (
              <InstallButton
                label="Install the app"
                variant="secondary"
                size="lg"
                style={!isWide ? styles.fullWidth : undefined}
              />
            ) : null}
          </View>
          <Text style={[styles.heroFootnote, { color: colors.textSecondary }]}>
            Free. No account needed.
          </Text>
        </View>

        {/* Preview */}
        <View style={styles.section}>
          <View style={card}>
            {previewRows.map((row, idx) => (
              <React.Fragment key={row.templateId}>
                {idx > 0 ? <HairlineDivider insetLeft={60} /> : null}
                <View style={styles.row}>
                  <ServiceBadge
                    templateId={row.tpl.id}
                    iconText={row.tpl.monogram}
                    color={row.tpl.color}
                    name={row.tpl.name}
                    size={32}
                  />
                  <View style={styles.rowText}>
                    <Text
                      numberOfLines={1}
                      style={[styles.rowTitle, { color: colors.text }]}
                    >
                      {row.tpl.name}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.rowSub,
                        {
                          color: row.isTrial
                            ? colors.warning
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {row.when}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.rowAmount,
                      TABULAR_NUMS,
                      { color: colors.text, fontFamily: FONT_NUMERIC },
                    ]}
                  >
                    {formatCurrency(row.tpl.defaultAmount, 'USD')}
                  </Text>
                </View>
              </React.Fragment>
            ))}
            <HairlineDivider />
            <View style={styles.totalRow}>
              <Text style={[styles.totalLabel, { color: colors.textSecondary }]}>
                Next 10 days
              </Text>
              <Text
                style={[
                  styles.totalAmount,
                  TABULAR_NUMS,
                  { color: colors.text, fontFamily: FONT_NUMERIC },
                ]}
              >
                {formatCurrency(previewTotal, 'USD')}
              </Text>
            </View>
          </View>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            Sample data, shown the way Subtrak lists your next charges.
          </Text>
        </View>

        {/* Features */}
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[styles.sectionTitle, { color: colors.text }]}
          >
            What Subtrak does
          </Text>
          <View style={card}>
            {FEATURES.map((f, idx) => (
              <React.Fragment key={f.title}>
                {idx > 0 ? <HairlineDivider insetLeft={56} /> : null}
                <View style={styles.featureRow}>
                  <View style={styles.featureIcon}>
                    <AppIcon name={f.icon} size={22} color={toneColor(f.tone)} />
                  </View>
                  <View style={styles.rowText}>
                    <Text style={[styles.featureTitle, { color: colors.text }]}>
                      {f.title}
                    </Text>
                    <Text
                      style={[styles.featureBody, { color: colors.textSecondary }]}
                    >
                      {f.body}
                    </Text>
                  </View>
                </View>
              </React.Fragment>
            ))}
          </View>
        </View>

        {/* Calculator */}
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[styles.sectionTitle, { color: colors.text }]}
          >
            What do you pay each month?
          </Text>
          <Text style={[styles.sectionBody, { color: colors.textSecondary }]}>
            Tap the services you have. You can bring them straight into Subtrak.
          </Text>
          <View style={card}>
            <View style={styles.calcBody}>
              <SegmentedControl
                options={QUICK_CURRENCIES.map((code) => ({ key: code, label: code }))}
                value={currency}
                onChange={setCurrency}
                ariaLabel="Currency"
                size="sm"
                fullWidth
              />
              <View style={styles.chips}>
                {calculatorTemplates.map((tpl) => {
                  const selected = picked.includes(tpl.id);
                  const price = formatCurrency(
                    convertCurrency(tpl.defaultAmount, tpl.defaultCurrency, currency),
                    currency
                  );
                  return (
                    <Pressable
                      key={tpl.id}
                      onPress={() => togglePick(tpl.id)}
                      hitSlop={4}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={`${tpl.name}, ${price}`}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: selected
                            ? colors.accent
                            : colors.surfaceSubtle,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <ServiceBadge
                        templateId={tpl.id}
                        iconText={tpl.monogram}
                        color={tpl.color}
                        name={tpl.name}
                        size={20}
                      />
                      <Text
                        style={[
                          styles.chipName,
                          { color: selected ? colors.onAccent : colors.text },
                        ]}
                      >
                        {tpl.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <HairlineDivider />
            <View style={[styles.calcFooter, isWide && styles.calcFooterWide]}>
              <View accessibilityLiveRegion="polite">
                <Text
                  style={[
                    styles.calcMonthly,
                    TABULAR_NUMS,
                    { color: colors.text, fontFamily: FONT_NUMERIC },
                  ]}
                >
                  {formatCurrency(totals.monthly, currency)}
                  <Text style={[styles.calcUnit, { color: colors.textSecondary }]}>
                    {' '}a month
                  </Text>
                </Text>
                <Text
                  style={[
                    styles.calcYearly,
                    TABULAR_NUMS,
                    { color: colors.textSecondary },
                  ]}
                >
                  {formatCurrency(totals.yearly, currency)} a year
                </Text>
              </View>
              <Button
                label={
                  picked.length > 0
                    ? `Track ${picked.length === 1 ? 'this' : `these ${picked.length}`} in Subtrak`
                    : 'Open Subtrak'
                }
                variant="primary"
                size="lg"
                fullWidth={!isWide}
                onPress={trackPicked}
              />
            </View>
          </View>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            Typical US prices; yours may differ. Other currencies use fixed
            exchange rates, not live ones.
          </Text>
        </View>

        {/* Privacy */}
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[styles.sectionTitle, { color: colors.text }]}
          >
            Private by design
          </Text>
          <View style={card}>
            {PRIVACY.map((p, idx) => (
              <React.Fragment key={p.title}>
                {idx > 0 ? <HairlineDivider insetLeft={56} /> : null}
                <View style={styles.featureRow}>
                  <View style={styles.featureIcon}>
                    <AppIcon name={p.icon} size={22} color={colors.textSecondary} />
                  </View>
                  <View style={styles.rowText}>
                    <Text style={[styles.featureTitle, { color: colors.text }]}>
                      {p.title}
                    </Text>
                    <Text
                      style={[styles.featureBody, { color: colors.textSecondary }]}
                    >
                      {p.body}
                    </Text>
                  </View>
                </View>
              </React.Fragment>
            ))}
          </View>
        </View>

        {/* Closing */}
        <View style={[styles.closing, isWide && styles.closingWide]}>
          <View style={styles.closingCopy}>
            <Text
              accessibilityRole="header"
              style={[styles.closingTitle, { color: colors.text }]}
            >
              Free for up to {FREE_ACTIVE_LIMIT} subscriptions.
            </Text>
            <Text style={[styles.closingBody, { color: colors.textSecondary }]}>
              Open it in your browser and add your first one. It takes about a
              minute.
            </Text>
            <View style={[styles.ctaRow, !isWide && styles.ctaColumn]}>
              <Button
                label="Open Subtrak"
                variant="primary"
                size="lg"
                fullWidth={!isWide}
                onPress={openApp}
              />
            </View>
          </View>
          {isWide ? (
            <View style={[styles.qrCard, ...card]}>
              <QRCodeBox value={getShareableAppUrl()} size={104} />
              <Text style={[styles.qrText, { color: colors.textSecondary }]}>
                Scan with your phone’s camera to open Subtrak there.
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.footer}>
          <HairlineDivider />
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Subtrak. Service names and logos belong to their owners.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const MAX_WIDTH = 680;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  navBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: Z_INDEX.sticky,
  },
  navInner: {
    width: '100%',
    maxWidth: MAX_WIDTH + 40,
    alignSelf: 'center',
    height: 52,
    paddingLeft: 20,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: MAX_WIDTH + 40,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 40,
  },
  fullWidth: {
    alignSelf: 'stretch',
  },

  hero: {
    alignItems: 'center',
    paddingTop: 24,
  },
  heroWide: {
    paddingTop: 56,
  },
  heroTitle: {
    marginTop: 16,
    fontSize: 40,
    lineHeight: 44,
    fontWeight: '700',
    letterSpacing: Platform.OS === 'web' ? -0.6 : undefined,
    textAlign: 'center',
  },
  heroTitleWide: {
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: Platform.OS === 'web' ? -1 : undefined,
    maxWidth: 640,
  },
  heroBody: {
    marginTop: 14,
    fontSize: 17,
    lineHeight: 24,
    textAlign: 'center',
    fontFamily: FONT_SANS,
    maxWidth: 520,
  },
  heroBodyWide: {
    fontSize: 20,
    lineHeight: 28,
  },
  ctaRow: {
    marginTop: 24,
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
  },
  ctaColumn: {
    flexDirection: 'column',
    alignSelf: 'stretch',
  },
  heroFootnote: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },

  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontFamily: FONT_SANS,
    marginBottom: 4,
  },
  sectionBody: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
    marginTop: -4,
    marginBottom: 4,
  },
  card: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
    paddingHorizontal: 16,
  },

  row: {
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  rowSub: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: FONT_SANS,
  },
  rowAmount: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
  },
  totalRow: {
    minHeight: 48,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontSize: 15,
    fontFamily: FONT_SANS,
  },
  totalAmount: {
    fontSize: 17,
    fontWeight: '700',
  },

  featureRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  featureIcon: {
    width: 28,
    alignItems: 'center',
    paddingTop: 1,
  },
  featureTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  featureBody: {
    marginTop: 2,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },

  calcBody: {
    padding: 16,
    gap: 16,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    height: 36,
    borderRadius: 18,
    paddingLeft: 8,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipName: {
    fontSize: 15,
    fontWeight: '500',
    fontFamily: FONT_SANS,
  },
  calcFooter: {
    padding: 16,
    gap: 14,
  },
  calcFooterWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calcMonthly: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
  },
  calcUnit: {
    fontSize: 17,
    fontWeight: '400',
    fontFamily: FONT_SANS,
  },
  calcYearly: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },

  closing: {
    gap: 20,
    alignItems: 'stretch',
  },
  closingWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closingCopy: {
    flexShrink: 1,
  },
  closingTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  closingBody: {
    marginTop: 8,
    fontSize: 17,
    lineHeight: 24,
    fontFamily: FONT_SANS,
  },
  qrCard: {
    padding: 16,
    width: 200,
    alignItems: 'center',
    gap: 10,
  },
  qrText: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    fontFamily: FONT_SANS,
  },

  footer: {
    gap: 16,
  },
  footerText: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
});
