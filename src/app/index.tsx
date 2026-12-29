import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
import { CycleArcCard } from '../components/CycleArcCard';
import { InstallButton } from '../components/InstallButton';
import {
  CalendarVisual,
  KeptVisual,
  ListVisual,
  TrialVisual,
  WorthVisual,
} from '../components/landing/LandingVisuals';
import { HeroTrak } from '../components/landing/HeroTrak';
import { PlansSection } from '../components/landing/PlansSection';
import { PeekingTrak } from '../components/PeekingTrak';
import { QRCodeBox } from '../components/QRCodeBox';
import { ServiceBadge } from '../components/ServiceBadge';
import { AppIcon, type AppIconName } from '../components/ui/AppIcon';
import { Button } from '../components/ui/Button';
import { FrostedSurface } from '../components/ui/FrostedSurface';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { HairlineDivider } from '../components/ui/Surface';
import { usePwaInstall } from '../context/PwaInstallContext';
import { QUICK_CURRENCIES } from '../data/currencies';
import { SERVICE_TEMPLATES } from '../data/templates';
import { PAYMENT_CONFIG } from '../config/payments';
import { getInstallPromptCopy } from '../lib/appMode';
import { FREE_ACTIVE_LIMIT, getRemainingFreeSlots } from '../lib/entitlements';
import { isAnyPlanOnSale } from '../lib/payments';
import { tapFeedback } from '../lib/haptics';
import {
  calculateDashboardTotals,
  convertCurrency,
  formatCurrency,
  getTodayLocalDateString,
  normalizeToMonthly,
} from '../lib/money';
import {
  buildPreviewSubscriptions,
  getTrakOnboardingState,
  getTrakPokeReply,
} from '../lib/onboardingPreview';
import { getShareableAppUrl } from '../lib/pwa';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import {
  FONT_DISPLAY,
  FONT_SANS,
  getCardElevation,
  RADIUS,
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

type FeatureVisual = 'list' | 'trial' | 'calendar' | 'kept' | 'worth';

const FEATURES: { visual: FeatureVisual; title: string; body: string }[] = [
  {
    visual: 'list',
    title: 'Everything you pay for, in one list',
    body: `Pick from ${SERVICE_TEMPLATES.length} services with the price and cancel page already filled in, or add your own.`,
  },
  {
    visual: 'trial',
    title: 'Free trials, flagged early',
    body: 'A trial shows up days before it ends, with what it will charge once it does.',
  },
  {
    visual: 'calendar',
    title: 'A calendar of charges',
    body: 'See which days money leaves your account, and add a reminder to your own calendar.',
  },
  {
    visual: 'kept',
    title: 'Money you kept',
    body: 'Mark a plan as cancelled and Subtrak adds up what you no longer pay each year.',
  },
  {
    visual: 'worth',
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
    body: 'Your list is saved on this phone or in this browser. It’s never sent to a server.',
  },
  {
    icon: 'download-outline',
    title: 'Yours to keep',
    body: 'Export or restore a backup file in Settings whenever you like.',
  },
];

const POKE_MS = 3200;

/** Plus and Pro appear on the page only once they can be bought. */
const PLANS_ON_SALE = isAnyPlanOnSale(PAYMENT_CONFIG);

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
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const hydrated = useIsHydrated();
  const isWide = hydrated && width >= 768;
  // Dates in the demo and visuals come from the visitor's clock, never the build's.
  const today = hydrated ? getTodayLocalDateString() : null;
  const { isInstalled, isBrowserDemo, installState, openInstallModal } = usePwaInstall();
  const demoMode = hydrated && isBrowserDemo;
  const canInstall =
    Platform.OS === 'web' && !isInstalled && installState !== 'native-app';

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const setHomeCurrency = useSubscriptionStore((s) => s.setHomeCurrency);
  const addBulkFromTemplates = useSubscriptionStore(
    (s) => s.addBulkFromTemplates
  );

  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [picked, setPicked] = useState<string[]>(DEFAULT_PICKS);
  const [periodView, setPeriodView] = useState<'monthly' | 'yearly'>('monthly');
  const [pokeCount, setPokeCount] = useState(0);
  const [pokeActive, setPokeActive] = useState(false);
  const pokeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (pokeTimer.current) clearTimeout(pokeTimer.current);
    },
    []
  );

  const calculatorTemplates = useMemo(
    () =>
      CALCULATOR_IDS.map((id) =>
        SERVICE_TEMPLATES.find((t) => t.id === id)
      ).filter((t): t is NonNullable<typeof t> => Boolean(t)),
    []
  );
  const pickedTemplates = useMemo(
    () => calculatorTemplates.filter((t) => picked.includes(t.id)),
    [calculatorTemplates, picked]
  );

  const previewSubs = useMemo(
    () => (today ? buildPreviewSubscriptions(pickedTemplates, today) : []),
    [pickedTemplates, today]
  );
  const previewTotals = useMemo(
    () => calculateDashboardTotals(previewSubs, currency),
    [previewSubs, currency]
  );
  const monthlyUsd = useMemo(
    () =>
      pickedTemplates.reduce(
        (sum, t) =>
          sum +
          normalizeToMonthly(
            convertCurrency(t.defaultAmount, t.defaultCurrency, 'USD'),
            t.defaultCycleUnit,
            t.defaultCycleCount
          ),
        0
      ),
    [pickedTemplates]
  );
  const trak = getTrakOnboardingState({
    selectedCount: picked.length,
    monthlyTotal: previewTotals.monthlyTotal,
    yearlyTotal: previewTotals.yearlyTotal,
    homeCurrency: currency,
    monthlyUsdEquivalent: monthlyUsd,
  });
  const trakMessage = pokeActive
    ? getTrakPokeReply(picked.length, pokeCount)
    : trak.caption;

  const pokeTrak = () => {
    setPokeCount((n) => n + 1);
    setPokeActive(true);
    if (pokeTimer.current) clearTimeout(pokeTimer.current);
    pokeTimer.current = setTimeout(() => setPokeActive(false), POKE_MS);
  };

  const togglePick = (id: string) => {
    tapFeedback();
    setPokeActive(false);
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const activeCount = useMemo(
    () => subscriptions.filter((s) => s.status === 'active').length,
    [subscriptions]
  );
  const remainingSlots = hydrated
    ? getRemainingFreeSlots(activeCount, entitlement)
    : FREE_ACTIVE_LIMIT;

  const trackPicked = () => {
    if (demoMode) {
      openInstallModal(
        getInstallPromptCopy({
          count: Math.max(1, importCount || pickedTemplates.length),
        })
      );
      return;
    }
    setHomeCurrency(currency);
    const toImport = Number.isFinite(remainingSlots)
      ? pickedTemplates.slice(0, Math.max(0, remainingSlots))
      : pickedTemplates;
    if (toImport.length > 0) addBulkFromTemplates(toImport, currency);
    router.push('/app');
  };

  const openApp = () => router.push('/app');

  const card = [
    styles.card,
    { backgroundColor: colors.surface },
    getCardElevation(isDark),
  ];

  const heroMinHeight = hydrated
    ? Math.max(480, height - insets.top - 52 - 24)
    : undefined;

  const renderVisual = (visual: FeatureVisual) => {
    switch (visual) {
      case 'list':
        return <ListVisual />;
      case 'trial':
        return today ? <TrialVisual today={today} /> : <View style={styles.visualHold} />;
      case 'calendar':
        return today ? <CalendarVisual today={today} /> : <View style={styles.visualHold} />;
      case 'kept':
        return <KeptVisual />;
      case 'worth':
        return <WorthVisual />;
    }
  };

  const chips = (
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
            aria-checked={selected}
            accessibilityLabel={`${tpl.name}, ${price}`}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: selected ? colors.accent : colors.surface,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
              !selected && getCardElevation(isDark),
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
  );

  const preview = today ? (
    <PeekingTrak
      mood={trak.mood}
      pillText={trak.statusPill}
      message={trakMessage}
      tone={trak.tone}
      compact={!isWide}
      onInteract={pokeTrak}
    >
      <CycleArcCard
        subscriptions={previewSubs}
        totals={previewTotals}
        homeCurrency={currency}
        periodView={periodView}
        onChangePeriod={setPeriodView}
        isPreview
        compact={!isWide}
      />
    </PeekingTrak>
  ) : (
    <View style={styles.previewHold} />
  );

  const importCount = Number.isFinite(remainingSlots)
    ? Math.min(picked.length, Math.max(0, remainingSlots))
    : picked.length;
  const overFreeLimit =
    Number.isFinite(remainingSlots) && picked.length > remainingSlots;

  const trackButton = (
    <View style={styles.trackWrap}>
      <Button
        label={
          demoMode
            ? importCount === 0
              ? 'Install Subtrak'
              : `Install to track ${importCount === 1 ? 'this' : `these ${importCount}`}`
            : importCount === 0
            ? 'Open Subtrak'
            : overFreeLimit
            ? `Track first ${importCount} in Subtrak`
            : `Track ${importCount === 1 ? 'this' : `these ${importCount}`} in Subtrak`
        }
        variant="primary"
        size="lg"
        fullWidth
        onPress={trackPicked}
      />
      {demoMode ? (
        <Button
          label="Try interactive demo"
          variant="ghost"
          size="sm"
          fullWidth
          onPress={openApp}
        />
      ) : null}
      {overFreeLimit ? (
        <Text style={[styles.caption, { color: colors.textSecondary }]}>
          Free tracks {FREE_ACTIVE_LIMIT} active plans · Plus and Pro are unlimited.
        </Text>
      ) : null}
    </View>
  );

  const priceNote = (
    <Text style={[styles.caption, { color: colors.textSecondary }]}>
      Typical US prices; yours may differ. Other currencies use fixed exchange
      rates, not live ones.
    </Text>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <FrostedSurface
        variant="bar"
        borderEdges="bottom"
        style={[styles.navBar, { paddingTop: insets.top }]}
      >
        <View style={styles.navInner}>
          <BrandLogo size="sm" />
          <Button
            label={demoMode ? 'Try demo' : 'Open Subtrak'}
            variant="ghost"
            size="md"
            onPress={openApp}
          />
        </View>
      </FrostedSurface>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isWide && styles.scrollContentWide,
          { paddingTop: insets.top + 52, paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero: alone on the first screen */}
        <View style={[styles.hero, { minHeight: heroMinHeight }]}>
          <HeroTrak size={isWide ? 104 : 88} />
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
            {demoMode ? (
              <>
                <InstallButton
                  label="Install Subtrak"
                  variant="primary"
                  size="lg"
                  fullWidth={!isWide}
                  style={!isWide ? styles.fullWidth : undefined}
                />
                <Button
                  label="Try interactive demo"
                  variant="secondary"
                  size="lg"
                  fullWidth={!isWide}
                  onPress={openApp}
                />
              </>
            ) : (
              <>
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
              </>
            )}
          </View>
          <Text style={[styles.heroFootnote, { color: colors.textSecondary }]}>
            {demoMode
              ? 'Free for Android, iPhone & Desktop. No account needed.'
              : 'Free. No account needed.'}
          </Text>
        </View>

        {/* Try it: the app's own Trak and spending dial, driven by the chips */}
        <View style={styles.section}>
          <View style={[styles.sectionHead, isWide && styles.sectionHeadWide]}>
            <Text
              accessibilityRole="header"
              style={[
                styles.sectionTitle,
                isWide && styles.sectionTitleWide,
                { color: colors.text },
              ]}
            >
              What do you pay each month?
            </Text>
            <Text
              style={[
                styles.sectionBody,
                isWide && styles.sectionBodyWide,
                { color: colors.textSecondary },
              ]}
            >
              Tap the services you have. You can bring them straight into
              Subtrak.
            </Text>
          </View>

          {isWide ? (
            <View style={styles.demoWide}>
              <View style={styles.demoPicker}>
                <SegmentedControl
                  options={QUICK_CURRENCIES.map((code) => ({ key: code, label: code }))}
                  value={currency}
                  onChange={setCurrency}
                  ariaLabel="Currency"
                  size="sm"
                  fullWidth
                />
                {chips}
                {trackButton}
                {priceNote}
              </View>
              <View style={styles.demoPreview}>{preview}</View>
            </View>
          ) : (
            <View style={styles.demoStack}>
              {preview}
              <SegmentedControl
                options={QUICK_CURRENCIES.map((code) => ({ key: code, label: code }))}
                value={currency}
                onChange={setCurrency}
                ariaLabel="Currency"
                size="sm"
                fullWidth
              />
              {chips}
              {trackButton}
              {priceNote}
            </View>
          )}
        </View>

        {/* What it does: one row per feature, each with the real thing */}
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[
              styles.sectionTitle,
              isWide && styles.sectionTitleWide,
              isWide && styles.centered,
              { color: colors.text },
            ]}
          >
            What Subtrak does
          </Text>
          <View style={[styles.features, isWide && styles.featuresWide]}>
            {FEATURES.map((f, idx) => (
              <View
                key={f.title}
                style={[
                  styles.featureRow,
                  isWide && styles.featureRowWide,
                  isWide && idx % 2 === 1 && styles.featureRowReverse,
                ]}
              >
                <View style={[styles.featureCopy, isWide && styles.featureCopyWide]}>
                  <Text
                    accessibilityRole="header"
                    style={[
                      styles.featureTitle,
                      isWide && styles.featureTitleWide,
                      { color: colors.text },
                    ]}
                  >
                    {f.title}
                  </Text>
                  <Text
                    style={[
                      styles.featureBody,
                      isWide && styles.featureBodyWide,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {f.body}
                  </Text>
                </View>
                <View style={[styles.featureVisual, isWide && styles.featureVisualWide]}>
                  {renderVisual(f.visual)}
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Privacy */}
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[
              styles.sectionTitle,
              isWide && styles.sectionTitleWide,
              isWide && styles.centered,
              { color: colors.text },
            ]}
          >
            Private by design
          </Text>
          <View style={[isWide ? styles.privacyWide : card]}>
            {PRIVACY.map((p, idx) => (
              <React.Fragment key={p.title}>
                {!isWide && idx > 0 ? <HairlineDivider insetLeft={56} /> : null}
                <View
                  style={[
                    styles.privacyItem,
                    isWide && [styles.privacyItemWide, ...card],
                  ]}
                >
                  <View style={styles.privacyIcon}>
                    <AppIcon name={p.icon} size={22} color={colors.accent} />
                  </View>
                  <View style={styles.rowText}>
                    <Text style={[styles.privacyTitle, { color: colors.text }]}>
                      {p.title}
                    </Text>
                    <Text
                      style={[styles.privacyBody, { color: colors.textSecondary }]}
                    >
                      {p.body}
                    </Text>
                  </View>
                </View>
              </React.Fragment>
            ))}
          </View>
        </View>

        {PLANS_ON_SALE ? <PlansSection isWide={isWide} today={today} /> : null}

        {/* Closing */}
        <View style={[styles.closing, isWide && styles.closingWide]}>
          <View style={styles.closingCopy}>
            <Text
              accessibilityRole="header"
              style={[
                styles.closingTitle,
                isWide && styles.sectionTitleWide,
                { color: colors.text },
              ]}
            >
              {PLANS_ON_SALE
                ? 'Start with the free plan.'
                : `Free for up to ${FREE_ACTIVE_LIMIT} subscriptions.`}
            </Text>
            <Text style={[styles.closingBody, { color: colors.textSecondary }]}>
              {demoMode
                ? 'Install Subtrak on your phone to get alerted before subscriptions bill — with a direct link to cancel.'
                : 'Open it in your browser and add your first one. It takes about a minute.'}
            </Text>
            <View style={[styles.ctaRow, styles.ctaLeft, !isWide && styles.ctaColumn]}>
              {demoMode ? (
                <>
                  <InstallButton
                    label="Install Subtrak"
                    variant="primary"
                    size="lg"
                    fullWidth={!isWide}
                    style={!isWide ? styles.fullWidth : undefined}
                  />
                  <Button
                    label="Try interactive demo"
                    variant="secondary"
                    size="lg"
                    fullWidth={!isWide}
                    onPress={openApp}
                  />
                </>
              ) : (
                <Button
                  label="Open Subtrak"
                  variant="primary"
                  size="lg"
                  fullWidth={!isWide}
                  onPress={openApp}
                />
              )}
            </View>
          </View>
          {isWide ? (
            <View style={[styles.qrCard, ...card]}>
              <QRCodeBox value={getShareableAppUrl()} size={112} />
              <Text style={[styles.qrText, { color: colors.textSecondary }]}>
                Scan with your phone’s camera to open Subtrak there.
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.footer}>
          <HairlineDivider />
          <View style={styles.footerRow}>
            <Text style={[styles.footerText, { color: colors.textSecondary }]}>
              Subtrak. Service names and logos belong to their owners.
            </Text>
            <Pressable
              onPress={() => router.push('/privacy')}
              hitSlop={8}
              accessibilityRole="link"
              accessibilityLabel="Privacy"
              style={({ pressed }) => [styles.footerLink, { opacity: pressed ? 0.55 : 1 }]}
            >
              <Text style={[styles.footerLinkText, { color: colors.accent }]}>Privacy</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const MAX_WIDTH = 1040;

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
    gap: 72,
  },
  scrollContentWide: {
    paddingHorizontal: 32,
    gap: 120,
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  centered: {
    textAlign: 'center',
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },

  hero: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  heroTitle: {
    marginTop: 18,
    fontSize: 40,
    lineHeight: 44,
    fontWeight: '700',
    letterSpacing: Platform.OS === 'web' ? -0.6 : undefined,
    textAlign: 'center',
    maxWidth: 560,
  },
  heroTitleWide: {
    fontSize: 64,
    lineHeight: 68,
    letterSpacing: Platform.OS === 'web' ? -1.4 : undefined,
    maxWidth: 820,
  },
  heroBody: {
    marginTop: 16,
    fontSize: 17,
    lineHeight: 24,
    textAlign: 'center',
    fontFamily: FONT_SANS,
    maxWidth: 520,
  },
  heroBodyWide: {
    fontSize: 21,
    lineHeight: 29,
    maxWidth: 600,
  },
  ctaRow: {
    marginTop: 28,
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
  },
  ctaLeft: {
    justifyContent: 'flex-start',
  },
  ctaColumn: {
    flexDirection: 'column',
    alignSelf: 'stretch',
  },
  heroFootnote: {
    marginTop: 14,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },

  section: {
    gap: 20,
  },
  sectionHead: {
    gap: 8,
  },
  sectionHeadWide: {
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: Platform.OS === 'web' ? -0.3 : undefined,
    fontFamily: FONT_SANS,
  },
  sectionTitleWide: {
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: Platform.OS === 'web' ? -0.8 : undefined,
  },
  sectionBody: {
    fontSize: 17,
    lineHeight: 24,
    fontFamily: FONT_SANS,
  },
  sectionBodyWide: {
    fontSize: 19,
    lineHeight: 27,
    textAlign: 'center',
  },
  card: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  trackWrap: {
    gap: 8,
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },

  demoStack: {
    gap: 16,
  },
  demoWide: {
    flexDirection: 'row',
    gap: 40,
    alignItems: 'flex-start',
  },
  demoPicker: {
    flex: 1,
    gap: 16,
    paddingTop: 48,
  },
  demoPreview: {
    width: 420,
  },
  previewHold: {
    height: 470,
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

  features: {
    gap: 56,
  },
  featuresWide: {
    gap: 96,
    marginTop: 24,
  },
  featureRow: {
    gap: 20,
  },
  featureRowWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 64,
  },
  featureRowReverse: {
    flexDirection: 'row-reverse',
  },
  featureCopy: {
    gap: 8,
  },
  featureCopyWide: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  featureTitleWide: {
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: Platform.OS === 'web' ? -0.4 : undefined,
  },
  featureBody: {
    fontSize: 17,
    lineHeight: 24,
    fontFamily: FONT_SANS,
  },
  featureBodyWide: {
    fontSize: 19,
    lineHeight: 27,
  },
  featureVisual: {
    width: '100%',
  },
  featureVisualWide: {
    flex: 1,
    maxWidth: 440,
  },
  visualHold: {
    height: 240,
  },

  privacyWide: {
    flexDirection: 'row',
    gap: 16,
  },
  privacyItem: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  privacyItemWide: {
    flex: 1,
    flexDirection: 'column',
    padding: 20,
    gap: 14,
  },
  privacyIcon: {
    width: 28,
    paddingTop: 1,
  },
  privacyTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  privacyBody: {
    marginTop: 2,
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
    width: 208,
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
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  footerText: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
    flexShrink: 1,
  },
  footerLink: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  footerLinkText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: FONT_SANS,
  },
});
