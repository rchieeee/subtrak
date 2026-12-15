import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Animated,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandLogo } from '../components/BrandLogo';
import { InstallButton } from '../components/InstallButton';
import {
  LandingCycleBackdrop,
  MARGIN_STUBS,
} from '../components/LandingCycleBackdrop';
import { LandingPhoneStage } from '../components/LandingPhoneStage';
import { QRCodeBox } from '../components/QRCodeBox';
import { RenewalAlertShowcase } from '../components/RenewalAlertShowcase';
import { SubtrakMascot } from '../components/SubtrakMascot';
import { AppIcon, type AppIconName } from '../components/ui/AppIcon';
import { Button } from '../components/ui/Button';
import { CollapsibleSection } from '../components/ui/CollapsibleSection';
import { RollingNumber } from '../components/ui/RollingNumber';
import { HairlineDivider } from '../components/ui/Surface';
import { SymbolSwap } from '../components/ui/SymbolSwap';
import { usePwaInstall } from '../context/PwaInstallContext';
import { useToast } from '../context/ToastContext';
import { QUICK_CURRENCIES } from '../data/currencies';
import { SERVICE_TEMPLATES } from '../data/templates';
import { downloadRenewalReminder } from '../lib/calendarAlert';
import {
  addDaysToDateString,
  convertCurrency,
  formatCurrency,
  getTodayLocalDateString,
  normalizeToMonthly,
  normalizeToYearly,
} from '../lib/money';
import { getShareableAppUrl } from '../lib/pwa';
import { formatSavingsEquivalent } from '../lib/savingsCopy';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import {
  FONT_NUMERIC,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
  Z_INDEX,
} from '../theme/theme';
import type { CurrencyCode, Subscription } from '../types/subscription';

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

const PLATFORM_ICON_URIS: Record<string, string> = {
  netflix: '/icons/netflix.jpg',
  spotify: '/icons/spotify.jpg',
  'youtube-premium': '/icons/youtube.jpg',
  'chatgpt-plus': '/icons/chatgpt.jpg',
  'disney-plus': '/icons/disney-plus.jpg',
  'canva-pro': '/icons/canva.jpg',
};

const FEATURE_CELLS: {
  title: string;
  tag: string;
  description: string;
  icon: AppIconName;
  tint: string;
  softKey: 'warningSoft' | 'accentSoft' | 'surfaceSubtle' | 'dangerSoft';
}[] = [
  {
    title: 'Trial guardian',
    tag: 'before billing',
    description:
      'Flags active free trials days ahead and lets you set a 1-tap Calendar (.ics) alarm before auto-charge.',
    icon: 'hourglass-outline',
    tint: '#B45309',
    softKey: 'warningSoft',
  },
  {
    title: 'Savings counter',
    tag: 'yearly total',
    description:
      'Every cancelled plan adds straight to your annual savings stash so kept money stays visible.',
    icon: 'checkmark-circle-outline',
    tint: '#059669',
    softKey: 'accentSoft',
  },
  {
    title: '60+ instant templates',
    tag: '3-tap setup',
    description:
      'Pre-filled pricing, billing cycles, and direct step-by-step official cancel links ready out of the box.',
    icon: 'apps-outline',
    tint: '#141413',
    softKey: 'surfaceSubtle',
  },
  {
    title: 'Worth-it check-ins',
    tag: 'cost per use',
    description:
      'Log uses in one tap to surface forgotten subscriptions costing far more than they deliver.',
    icon: 'speedometer-outline',
    tint: '#DC2626',
    softKey: 'dangerSoft',
  },
];

const FREE_PREVIEW_ROWS = [
  {
    name: 'Netflix',
    due: '6d',
    amount: '$15.49',
    iconUri: '/icons/netflix.jpg',
  },
  {
    name: 'Spotify',
    due: '11d',
    amount: '$11.99',
    iconUri: '/icons/spotify.jpg',
  },
  {
    name: 'ChatGPT Plus',
    due: 'trial · 2d',
    amount: '$20.00',
    iconUri: '/icons/chatgpt.jpg',
  },
];

const PRO_PERKS = [
  'Unlimited active subscriptions',
  'Custom 1–14 day advance reminders',
  'Encrypted multi-device sync & family splits',
];

const TRUST_GROUPS = [
  ['Free up to 10 plans', 'No bank login'],
  ['Works offline', '1-tap .ics alarms'],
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
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const hydrated = useIsHydrated();
  const effectiveWidth = hydrated ? width : 0;
  const isWide = effectiveWidth >= 768;
  const isSplit = effectiveWidth >= 900;
  const { isInstalled, installState, triggerInstall } = usePwaInstall();
  const { showToast } = useToast();

  const setThemePreference = useSubscriptionStore((s) => s.setThemePreference);
  const setHomeCurrency = useSubscriptionStore((s) => s.setHomeCurrency);
  const addBulkFromTemplates = useSubscriptionStore(
    (s) => s.addBulkFromTemplates
  );
  const waitlistEmail = useSubscriptionStore((s) => s.waitlistEmail);
  const joinWaitlist = useSubscriptionStore((s) => s.joinWaitlist);

  const [scrollY] = useState(() => new Animated.Value(0));
  const [contentHeight, setContentHeight] = useState(3200);
  const [snippedStubIds, setSnippedStubIds] = useState<string[]>([]);
  const [sampleIcsNote, setSampleIcsNote] = useState('');
  const [sampleIcsSaved, setSampleIcsSaved] = useState(false);
  const icsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [calcCurrency, setCalcCurrency] = useState<CurrencyCode>('USD');
  const [selectedIds, setSelectedIds] = useState<string[]>([
    'netflix',
    'spotify',
    'chatgpt-plus',
  ]);
  const [qrOpen, setQrOpen] = useState(false);
  const [emailInput, setEmailInput] = useState(waitlistEmail ?? '');
  const [emailError, setEmailError] = useState('');
  const [themeHovered, setThemeHovered] = useState(false);
  const [leftCardHovered, setLeftCardHovered] = useState(false);
  const [hoveredChipId, setHoveredChipId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (icsTimerRef.current) clearTimeout(icsTimerRef.current);
    };
  }, []);

  const previewSnipped = snippedStubIds.includes('chatgpt-plus');
  const totalPreviewSaved = useMemo(
    () =>
      MARGIN_STUBS.reduce(
        (sum, s) => sum + (snippedStubIds.includes(s.id) ? s.yearlyAmount : 0),
        0
      ),
    [snippedStubIds]
  );
  const hasLiveSavings = totalPreviewSaved > 0;

  const calculatorTemplates = useMemo(
    () =>
      CALCULATOR_IDS.map((id) =>
        SERVICE_TEMPLATES.find((t) => t.id === id)
      ).filter((t): t is NonNullable<typeof t> => Boolean(t)),
    []
  );

  const calcTotals = useMemo(() => {
    let monthly = 0;
    let yearly = 0;
    for (const tpl of calculatorTemplates) {
      if (!selectedIds.includes(tpl.id)) continue;
      const converted = convertCurrency(
        tpl.defaultAmount,
        tpl.defaultCurrency,
        calcCurrency
      );
      monthly += normalizeToMonthly(
        converted,
        tpl.defaultCycleUnit,
        tpl.defaultCycleCount
      );
      yearly += normalizeToYearly(
        converted,
        tpl.defaultCycleUnit,
        tpl.defaultCycleCount
      );
    }
    return { monthly, yearly };
  }, [calculatorTemplates, selectedIds, calcCurrency]);

  const toggleCalcService = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleImportCalculatorToApp = () => {
    const picked = calculatorTemplates.filter((t) => selectedIds.includes(t.id));
    setHomeCurrency(calcCurrency);
    if (picked.length > 0) {
      addBulkFromTemplates(picked, calcCurrency);
    }
    router.push('/app');
  };

  const handleWaitlistSubmit = () => {
    const trimmed = emailInput.trim();
    if (!trimmed || !trimmed.includes('@') || !trimmed.includes('.')) {
      setEmailError('Enter a valid email address.');
      return;
    }
    setEmailError('');
    joinWaitlist(trimmed);
    showToast({
      message: 'Early-bird spot reserved',
      detail: trimmed.toLowerCase(),
      tone: 'success',
    });
  };

  const handleToggleStub = (id: string) => {
    setSnippedStubIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSnippedSync = (next: boolean) => {
    setSnippedStubIds((prev) => {
      if (next) {
        return prev.includes('chatgpt-plus') ? prev : [...prev, 'chatgpt-plus'];
      }
      return prev.filter((id) => id !== 'chatgpt-plus');
    });
  };

  const handleDownloadSampleIcs = () => {
    const today = getTodayLocalDateString();
    const trialDate = addDaysToDateString(today, 3);
    const sampleSub: Subscription = {
      id: 'sample-chatgpt-trial',
      templateId: 'chatgpt-plus',
      name: 'ChatGPT Plus',
      amount: 20,
      currency: 'USD',
      cycleUnit: 'month',
      cycleCount: 1,
      nextBillingDate: trialDate,
      trialEndsAt: trialDate,
      categoryId: 'ai_productivity',
      paymentMethod: 'Visa',
      reminderDaysBefore: 3,
      isTrial: true,
      status: 'active',
      color: '#10A37F',
      iconText: 'GP',
      cancelUrl: 'https://chatgpt.com/#settings/Subscription',
      priceHistory: [],
      usageCheckins: [],
      createdAt: today,
      updatedAt: today,
    };

    const result = downloadRenewalReminder(sampleSub, trialDate, '$20.00');
    setSampleIcsSaved(true);
    if (icsTimerRef.current) clearTimeout(icsTimerRef.current);
    icsTimerRef.current = setTimeout(() => setSampleIcsSaved(false), 2400);

    if (result.ok) {
      setSampleIcsNote(
        `Saved ${result.filename} — open it to add a 3-day calendar alarm.`
      );
      showToast({
        message: 'Sample calendar alarm ready',
        detail: result.filename,
        tone: 'success',
      });
    } else {
      setSampleIcsNote(
        'Sample alarm previewed — open Subtrak on web to download .ics files.'
      );
      showToast({
        message: 'Sample alarm previewed',
        detail: 'Open on web to download .ics files.',
        tone: 'info',
      });
    }
  };

  const appUrl = getShareableAppUrl();
  const showStickyMobileBar =
    hydrated &&
    Platform.OS === 'web' &&
    width < 768 &&
    !isInstalled &&
    installState !== 'native-app';

  const calcSavingsCut = calcTotals.yearly * 0.35;
  const calcEquiv = formatSavingsEquivalent(calcSavingsCut, calcCurrency);

  const handleScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    { useNativeDriver: false }
  );

  const webGlassNavStyle: ViewStyle | undefined =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
        } as unknown as ViewStyle)
      : undefined;

  const scrollRange = Math.max(1200, contentHeight - Math.max(600, height - 60));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      {/* Desktop Interactive Margin Bill Stubs with Real Platform Icons */}
      <LandingCycleBackdrop
        scrollY={scrollY}
        scrollRange={scrollRange}
        snippedIds={snippedStubIds}
        onToggleStub={handleToggleStub}
      />

      {/* Pinned Floating Minimal Navbar */}
      <View
        style={[
          styles.navWrap,
          {
            backgroundColor: isDark
              ? 'rgba(14, 14, 13, 0.86)'
              : 'rgba(247, 246, 243, 0.86)',
            borderBottomColor: colors.border,
          },
          webGlassNavStyle,
        ]}
      >
        <View style={styles.navInner}>
          <BrandLogo size="sm" />

          {effectiveWidth >= 820 ? (
            <View
              style={[
                styles.navCenterPill,
                {
                  backgroundColor: hasLiveSavings
                    ? colors.accentSoft
                    : colors.surface,
                  borderColor: hasLiveSavings
                    ? colors.accentBorder
                    : colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.navStatusDot,
                  {
                    backgroundColor: hasLiveSavings
                      ? colors.accent
                      : colors.textMuted,
                  },
                ]}
              />
              {hasLiveSavings ? (
                <RollingNumber
                  value={Math.round(totalPreviewSaved)}
                  formatted={`+$${Math.round(totalPreviewSaved).toLocaleString()}`}
                  suffix="/yr kept in live preview"
                  style={[styles.navCenterText, { color: colors.accentDark }]}
                />
              ) : (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.navCenterText,
                    TABULAR_NUMS,
                    { color: colors.textSecondary },
                  ]}
                >
                  60+ templates · Offline PWA · Zero bank logins
                </Text>
              )}
            </View>
          ) : null}

          <View style={styles.navActions}>
            <Pressable
              onPress={() => setThemePreference(isDark ? 'light' : 'dark')}
              onHoverIn={() => setThemeHovered(true)}
              onHoverOut={() => setThemeHovered(false)}
              hitSlop={4}
              style={({ pressed }) => [
                styles.themeBtn,
                {
                  backgroundColor: themeHovered
                    ? colors.surfaceHover
                    : colors.surface,
                  borderColor: colors.border,
                  transform: pressed ? [{ scale: 0.96 }] : undefined,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                isDark ? 'Switch to light theme' : 'Switch to dark theme'
              }
            >
              <SymbolSwap
                name={isDark ? 'sunny-outline' : 'moon-outline'}
                size={15}
                color={colors.text}
              />
            </Pressable>

            <Button
              label="Open tracker"
              variant="secondary"
              size="sm"
              onPress={() => router.push('/app')}
            />

            {effectiveWidth >= 520 ? (
              <InstallButton compact label="Install" />
            ) : null}
          </View>
        </View>
      </View>

      <Animated.ScrollView
        style={styles.scrollerLayer}
        contentContainerStyle={[
          styles.scrollContent,
          showStickyMobileBar && { paddingBottom: 80 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onContentSizeChange={(_w, h) => setContentHeight(h)}
        onScroll={handleScroll}
      >
        <View
          style={[
            styles.column,
            {
              paddingTop: isWide ? 64 : 28,
              paddingBottom: showStickyMobileBar ? 96 : 56,
              gap: isWide ? 88 : 60,
            },
          ]}
        >
          {/* CHAPTER 1: Watchful Guardian Center Hero — Trak Perched on Live Trial-Catch Pill */}
          <View style={styles.heroCenterStage}>
            <View style={styles.heroGuardianWrap}>
              <View
                style={[
                  styles.heroPerchWrap,
                  { marginBottom: isWide ? -11 : -9 },
                ]}
              >
                <SubtrakMascot
                  mood={previewSnipped ? 'celebrate' : 'alert'}
                  size={isWide ? 82 : 70}
                  trackCursor
                  animateEntrance
                  interactive
                />
              </View>

              <View
                style={[
                  styles.heroTrialPill,
                  getCardElevation(isDark),
                  {
                    backgroundColor: previewSnipped
                      ? colors.accentSoft
                      : colors.surface,
                    borderColor: previewSnipped
                      ? colors.accentBorder
                      : colors.warningBorder,
                  },
                ]}
              >
                {previewSnipped ? (
                  <>
                    <AppIcon
                      name="checkmark-circle"
                      size={18}
                      color={colors.accent}
                    />
                    <View style={styles.trialPillCopy}>
                      <Text
                        style={[
                          styles.trialPillTitle,
                          TABULAR_NUMS,
                          { color: colors.accentDark },
                        ]}
                      >
                        Caught early · +$240/yr kept
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => handleSnippedSync(false)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel="Undo sample trial snip"
                      style={({ pressed }) => [
                        styles.trialUndoBtn,
                        {
                          backgroundColor: isDark ? '#0D3828' : colors.surface,
                          borderColor: colors.accentBorder,
                          transform: pressed ? [{ scale: 0.96 }] : undefined,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.trialUndoText,
                          { color: isDark ? '#A7F3D0' : colors.accentDark },
                        ]}
                      >
                        Undo
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <View style={styles.trialIconBox}>
                      <Image
                        source={{ uri: '/icons/chatgpt.jpg' }}
                        style={styles.trialIconImg}
                        resizeMode="cover"
                        accessibilityIgnoresInvertColors
                      />
                      <View
                        pointerEvents="none"
                        style={[
                          styles.trialIconRing,
                          {
                            borderColor: isDark
                              ? 'rgba(255, 255, 255, 0.14)'
                              : 'rgba(17, 17, 17, 0.08)',
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.trialPillCopy}>
                      <Text
                        style={[
                          styles.trialPillTitle,
                          { color: colors.text },
                        ]}
                      >
                        ChatGPT Plus trial{' '}
                        <Text
                          style={[
                            styles.trialPillSub,
                            TABULAR_NUMS,
                            { color: colors.textSecondary },
                          ]}
                        >
                          ends in 2d · $20.00
                        </Text>
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => handleSnippedSync(true)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel="Snip sample ChatGPT Plus trial"
                      style={({ pressed }) => [
                        styles.trialSnipBtn,
                        {
                          backgroundColor: isDark
                            ? colors.accent
                            : colors.accentDark,
                          transform: pressed ? [{ scale: 0.96 }] : undefined,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.trialSnipText,
                          { color: isDark ? '#07241A' : '#FFFFFF' },
                        ]}
                      >
                        Snip
                      </Text>
                    </Pressable>
                  </>
                )}
              </View>
            </View>

            <Text
              accessibilityRole="header"
              style={[
                styles.heroTitle,
                isWide ? styles.heroTitleDesktop : styles.heroTitleMobile,
                { color: colors.text, fontFamily: FONT_SANS },
              ]}
            >
              Know before a subscription hits your card.
            </Text>

            <Text
              style={[
                styles.heroSubtitle,
                { color: colors.textSecondary },
              ]}
            >
              Track every recurring bill, get alerted before free trials convert, and count every dollar you keep.
            </Text>

            <View style={styles.heroCtas}>
              <InstallButton label="Install Subtrak free" size="lg" />
              <Button
                label="Open in browser"
                variant="secondary"
                size="lg"
                rightIcon="arrow-forward"
                onPress={() => router.push('/app')}
              />
            </View>

            {isWide ? (
              <>
                <Button
                  label="Scan to install on phone"
                  variant="ghost"
                  size="sm"
                  leftIcon={qrOpen ? 'chevron-up' : 'qr-code-outline'}
                  onPress={() => setQrOpen((prev) => !prev)}
                />
                <CollapsibleSection expanded={qrOpen}>
                  <View
                    style={[
                      styles.qrPanel,
                      { backgroundColor: colors.surface },
                      getCardElevation(isDark),
                    ]}
                  >
                    <QRCodeBox value={appUrl} size={92} />
                    <View style={styles.qrCopy}>
                      <Text style={[styles.qrTitle, { color: colors.text }]}>
                        Scan on iPhone or Android
                      </Text>
                      <Text
                        style={[styles.qrDesc, { color: colors.textSecondary }]}
                      >
                        Open with your phone camera and install Subtrak straight to your home screen.
                      </Text>
                    </View>
                  </View>
                </CollapsibleSection>
              </>
            ) : null}

            {/* Quiet Paired Capability Row */}
            <View style={styles.trustRow}>
              {TRUST_GROUPS.map((group, gIdx) => (
                <View key={group.join('-')} style={styles.trustGroup}>
                  {gIdx > 0 && isWide ? (
                    <Text style={[styles.trustSep, { color: colors.textMuted }]}>
                      ·
                    </Text>
                  ) : null}
                  <Text style={[styles.trustText, { color: colors.textSecondary }]}>
                    {group[0]}
                  </Text>
                  <Text style={[styles.trustSep, { color: colors.textMuted }]}>
                    ·
                  </Text>
                  <Text style={[styles.trustText, { color: colors.textSecondary }]}>
                    {group[1]}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* CHAPTER 2: "Bills, handled." Interactive Phone Showcase */}
          <LandingPhoneStage
            snippedTrial={previewSnipped}
            onSnippedChange={handleSnippedSync}
          />

          {/* CHAPTER 3: "Trials end. You don't get billed." Split Interactive Alert Section */}
          <View style={[styles.splitSection, isSplit && styles.splitSectionWide]}>
            <View style={[styles.splitLeft, isSplit && styles.splitLeftWide]}>
              <Text
                style={[
                  styles.sectionEyebrow,
                  { color: colors.warning, fontFamily: FONT_NUMERIC },
                ]}
              >
                BEFORE-IT-BILLS ALERTS
              </Text>
              <Text
                accessibilityRole="header"
                style={[
                  styles.splitTitle,
                  isWide ? styles.splitTitleDesktop : styles.splitTitleMobile,
                  { color: colors.text, fontFamily: FONT_SANS },
                ]}
              >
                {"Trials end.\nYou don't get billed."}
              </Text>
              <Text
                style={[styles.splitBody, { color: colors.textSecondary }]}
              >
                Subtrak flags free trials in a dedicated amber radar days ahead of renewal, then exports a 1-tap .ics alarm straight to Apple or Google Calendar so deadlines never slip.
              </Text>

              <View style={styles.splitActions}>
                <Button
                  label={
                    sampleIcsSaved
                      ? 'Saved .ics alert'
                      : 'Download sample .ics alert'
                  }
                  leftIcon={sampleIcsSaved ? 'checkmark' : 'calendar-outline'}
                  variant="secondary"
                  size="md"
                  onPress={handleDownloadSampleIcs}
                />
                {sampleIcsNote ? (
                  <View
                    style={[
                      styles.sampleNoteBox,
                      {
                        backgroundColor: colors.accentSoft,
                        borderColor: colors.accentBorder,
                      },
                    ]}
                    accessibilityLiveRegion="polite"
                  >
                    <AppIcon
                      name="checkmark-circle"
                      size={15}
                      color={colors.accent}
                    />
                    <Text
                      style={[
                        styles.sampleNoteText,
                        { color: colors.accentDark },
                      ]}
                    >
                      {sampleIcsNote}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={[styles.splitRight, isSplit && styles.splitRightWide]}>
              <RenewalAlertShowcase
                snipped={previewSnipped}
                onSnippedChange={handleSnippedSync}
              />
            </View>
          </View>

          {/* CHAPTER 4: "What are you actually spending?" Spend Audit Workbench */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderCenter}>
              <Text
                accessibilityRole="header"
                style={[
                  styles.sectionTitle,
                  isWide ? styles.sectionTitleDesktop : styles.sectionTitleMobile,
                  { color: colors.text, fontFamily: FONT_SANS },
                ]}
              >
                What are you actually spending?
              </Text>
              <Text
                style={[
                  styles.sectionSubCenter,
                  { color: colors.textSecondary },
                ]}
              >
                Tap the services you pay for — import them directly into your ledger in one click.
              </Text>
            </View>

            <View
              style={[
                styles.surfaceCard,
                { backgroundColor: colors.surface },
                getCardElevation(isDark),
              ]}
            >
              <View style={styles.calcTopBar}>
                <Text
                  style={[styles.calcLabel, { color: colors.textSecondary }]}
                >
                  Pick services
                </Text>
                <View
                  style={[
                    styles.currencyTrack,
                    { backgroundColor: colors.surfaceStrong },
                  ]}
                >
                  {QUICK_CURRENCIES.map((code) => {
                    const active = calcCurrency === code;
                    return (
                      <Pressable
                        key={code}
                        onPress={() => setCalcCurrency(code)}
                        hitSlop={4}
                        accessibilityRole="button"
                        accessibilityLabel={`Select ${code} currency`}
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.currencyTab,
                          active && { backgroundColor: colors.inverseBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.currencyTabText,
                            {
                              fontFamily: FONT_NUMERIC,
                              color: active
                                ? colors.inverseText
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {code}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.chipGrid}>
                {calculatorTemplates.map((tpl) => {
                  const selected = selectedIds.includes(tpl.id);
                  const hovered = hoveredChipId === tpl.id;
                  const converted = convertCurrency(
                    tpl.defaultAmount,
                    tpl.defaultCurrency,
                    calcCurrency
                  );
                  const iconUri = PLATFORM_ICON_URIS[tpl.id];

                  return (
                    <Pressable
                      key={tpl.id}
                      onPress={() => toggleCalcService(tpl.id)}
                      onHoverIn={() => setHoveredChipId(tpl.id)}
                      onHoverOut={() =>
                        setHoveredChipId((curr) =>
                          curr === tpl.id ? null : curr
                        )
                      }
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={`${tpl.name}, ${formatCurrency(
                        converted,
                        calcCurrency
                      )} per month`}
                      style={({ pressed }) => [
                        styles.calcTile,
                        {
                          backgroundColor: selected
                            ? colors.inverseBg
                            : hovered
                            ? colors.surfaceHover
                            : colors.surfaceSubtle,
                          borderColor: selected
                            ? colors.inverseBg
                            : hovered
                            ? colors.borderStrong
                            : colors.border,
                          transform: pressed ? [{ scale: 0.98 }] : undefined,
                        },
                      ]}
                    >
                      {iconUri ? (
                        <View style={styles.chipIconBox}>
                          <Image
                            source={{ uri: iconUri }}
                            style={styles.chipIconImg}
                            resizeMode="cover"
                            accessibilityIgnoresInvertColors
                          />
                        </View>
                      ) : selected ? (
                        <AppIcon
                          name="checkmark"
                          size={13}
                          color={colors.inverseText}
                        />
                      ) : (
                        <View
                          style={[
                            styles.chipDot,
                            { backgroundColor: tpl.color },
                          ]}
                        />
                      )}
                      <Text
                        style={[
                          styles.chipName,
                          {
                            color: selected ? colors.inverseText : colors.text,
                          },
                        ]}
                      >
                        {tpl.name}
                      </Text>
                      <Text
                        style={[
                          styles.chipPrice,
                          TABULAR_NUMS,
                          {
                            color: selected
                              ? colors.inverseText
                              : colors.textSecondary,
                            opacity: selected ? 0.78 : 1,
                          },
                        ]}
                      >
                        {formatCurrency(converted, calcCurrency)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Hairline-Divided Integrated Calculator Summary Footer */}
              <View
                style={[
                  styles.calcFooter,
                  isWide && styles.calcFooterWide,
                  {
                    borderTopColor: colors.divider,
                    backgroundColor: colors.accentSoft,
                  },
                ]}
              >
                <View style={styles.calcReadoutLeft}>
                  <View style={styles.calcTotalsRow}>
                    <RollingNumber
                      value={calcTotals.yearly}
                      formatted={formatCurrency(calcTotals.yearly, calcCurrency)}
                      suffix="/yr"
                      style={[
                        styles.calcYearlyText,
                        { color: colors.text, fontFamily: FONT_SANS },
                      ]}
                    />
                    <RollingNumber
                      value={calcTotals.monthly}
                      formatted={formatCurrency(calcTotals.monthly, calcCurrency)}
                      suffix="/mo"
                      style={[
                        styles.calcMonthlyText,
                        { color: colors.textSecondary },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.calcSubNote,
                      TABULAR_NUMS,
                      { color: colors.accentDark },
                    ]}
                  >
                    {selectedIds.length} selected
                    {selectedIds.length >= 2
                      ? ` · cancelling two keeps ~${formatCurrency(
                          calcSavingsCut,
                          calcCurrency
                        )}/yr${calcEquiv ? ` (${calcEquiv})` : ''}`
                      : ''}
                  </Text>
                </View>

                <Button
                  label={
                    selectedIds.length > 0
                      ? `Track these ${selectedIds.length}`
                      : 'Open tracker'
                  }
                  rightIcon="arrow-forward"
                  variant="accent"
                  size="lg"
                  onPress={handleImportCalculatorToApp}
                />
              </View>
            </View>
          </View>

          {/* CHAPTER 5: "Built to stop silent renewals" Architectural 2x2 Matrix + Free vs Pro */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderCenter}>
              <Text
                accessibilityRole="header"
                style={[
                  styles.sectionTitle,
                  isWide ? styles.sectionTitleDesktop : styles.sectionTitleMobile,
                  { color: colors.text, fontFamily: FONT_SANS },
                ]}
              >
                Built to stop silent renewals
              </Text>
              <Text
                style={[
                  styles.sectionSubCenter,
                  { color: colors.textSecondary },
                ]}
              >
                Focused tools for catching trials, cancelling cleanly, and tracking kept savings.
              </Text>
            </View>

            <View
              style={[
                styles.unifiedGrid,
                isWide && styles.unifiedGridWide,
                { backgroundColor: colors.surface },
                getCardElevation(isDark),
              ]}
            >
              {FEATURE_CELLS.map((feat, idx) => {
                const showTopDivider = isWide ? idx >= 2 : idx > 0;
                const showLeftDivider = isWide && idx % 2 === 1;
                const iconTint =
                  feat.tint === '#141413' && isDark ? '#F4F3EF' : feat.tint;

                return (
                  <View
                    key={feat.title}
                    style={[
                      styles.gridCell,
                      isWide && styles.gridCellWide,
                      showTopDivider && {
                        borderTopWidth: 1,
                        borderTopColor: colors.divider,
                      },
                      showLeftDivider && {
                        borderLeftWidth: 1,
                        borderLeftColor: colors.divider,
                      },
                    ]}
                  >
                    <View style={styles.featureTopRow}>
                      <View
                        style={[
                          styles.featureIconBox,
                          {
                            backgroundColor: colors[feat.softKey],
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <AppIcon
                          name={feat.icon}
                          size={17}
                          color={iconTint}
                        />
                      </View>
                      <Text
                        style={[
                          styles.featureTagText,
                          { color: colors.textMuted, fontFamily: FONT_NUMERIC },
                        ]}
                      >
                        {feat.tag}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.featureTitle,
                        { color: colors.text, fontFamily: FONT_SANS },
                      ]}
                    >
                      {feat.title}
                    </Text>
                    <Text
                      style={[
                        styles.featureDesc,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {feat.description}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* Balanced Free vs Subtrak Pro Pair */}
            <View
              style={[
                styles.pairGrid,
                effectiveWidth >= 680 && styles.pairGridWide,
              ]}
            >
              <Pressable
                onPress={() => router.push('/app')}
                onHoverIn={() => setLeftCardHovered(true)}
                onHoverOut={() => setLeftCardHovered(false)}
                accessibilityRole="link"
                accessibilityLabel="Open free subscription tracker"
                style={({ pressed }) => [
                  styles.pairCard,
                  getCardElevation(isDark),
                  {
                    backgroundColor: leftCardHovered
                      ? colors.surfaceHover
                      : colors.surface,
                    transform: pressed ? [{ scale: 0.99 }] : undefined,
                  },
                ]}
              >
                <View style={styles.pairTop}>
                  <View style={styles.pairTitleRow}>
                    <Text style={[styles.pairTitle, { color: colors.text }]}>
                      Free up to 10 plans
                    </Text>
                    <View
                      style={[
                        styles.arrowSquare,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <AppIcon
                        name="arrow-forward"
                        size={14}
                        color={colors.text}
                      />
                    </View>
                  </View>
                  <Text
                    style={[styles.pairDesc, { color: colors.textSecondary }]}
                  >
                    Trial alerts, renewal calendar, .ics reminders, and JSON backup with zero sign-up wall.
                  </Text>
                </View>

                <View
                  style={[
                    styles.previewBox,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  {FREE_PREVIEW_ROWS.map((row, idx) => (
                    <React.Fragment key={row.name}>
                      {idx > 0 ? <HairlineDivider insetLeft={40} /> : null}
                      <View style={styles.previewRow}>
                        <View style={styles.previewIconBox}>
                          <Image
                            source={{ uri: row.iconUri }}
                            style={styles.previewIconImg}
                            resizeMode="cover"
                            accessibilityIgnoresInvertColors
                          />
                        </View>
                        <Text
                          numberOfLines={1}
                          style={[styles.previewName, { color: colors.text }]}
                        >
                          {row.name}
                        </Text>
                        <Text
                          style={[
                            styles.previewDue,
                            { color: colors.textMuted, fontFamily: FONT_NUMERIC },
                          ]}
                        >
                          {row.due}
                        </Text>
                        <Text
                          style={[
                            styles.previewAmount,
                            TABULAR_NUMS,
                            { color: colors.text },
                          ]}
                        >
                          {row.amount}
                        </Text>
                      </View>
                    </React.Fragment>
                  ))}
                </View>
              </Pressable>

              <View
                style={[
                  styles.pairCard,
                  { backgroundColor: colors.surface },
                  getCardElevation(isDark),
                ]}
              >
                <View style={styles.pairTop}>
                  <View style={styles.pairTitleRow}>
                    <Text style={[styles.pairTitle, { color: colors.text }]}>
                      Subtrak Pro
                    </Text>
                    <View
                      style={[
                        styles.proPill,
                        {
                          backgroundColor: colors.accentSoft,
                          borderColor: colors.accentBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.proMono,
                          { color: colors.accentDark, fontFamily: FONT_NUMERIC },
                        ]}
                      >
                        Early bird $49
                      </Text>
                    </View>
                  </View>
                  <Text
                    style={[styles.pairDesc, { color: colors.textSecondary }]}
                  >
                    Reserve lifetime early-bird pricing (regular $19.99/yr) when Pro launches.
                  </Text>
                </View>

                <View style={styles.perksList}>
                  {PRO_PERKS.map((perk) => (
                    <View key={perk} style={styles.perkRow}>
                      <AppIcon
                        name="checkmark"
                        size={14}
                        color={colors.accent}
                      />
                      <Text
                        style={[
                          styles.perkText,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {perk}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.waitlistBoxWrap}>
                  <View
                    style={[
                      styles.inlineInputBar,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: emailError ? colors.danger : colors.border,
                      },
                    ]}
                  >
                    <TextInput
                      value={emailInput}
                      onChangeText={(val) => {
                        setEmailInput(val);
                        if (emailError) setEmailError('');
                      }}
                      placeholder="Enter your email"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      onSubmitEditing={handleWaitlistSubmit}
                      accessibilityLabel="Email for Pro early-bird list"
                      style={[styles.inlineInput, { color: colors.text }]}
                    />
                    <Pressable
                      onPress={handleWaitlistSubmit}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={
                        waitlistEmail ? 'Waitlist joined' : 'Join waitlist'
                      }
                      style={({ pressed }) => [
                        styles.inlineSubmitBtn,
                        {
                          backgroundColor: isDark
                            ? colors.accent
                            : colors.accentDark,
                          transform: pressed ? [{ scale: 0.95 }] : undefined,
                        },
                      ]}
                    >
                      <SymbolSwap
                        name={waitlistEmail ? 'checkmark' : 'arrow-forward'}
                        size={15}
                        color={isDark ? '#07241A' : '#FFFFFF'}
                      />
                    </Pressable>
                  </View>
                  {emailError ? (
                    <View
                      style={styles.inlineErrorRow}
                      accessibilityLiveRegion="polite"
                    >
                      <AppIcon
                        name="alert-circle-outline"
                        size={13}
                        color={colors.danger}
                      />
                      <Text
                        style={[styles.inlineStatusText, { color: colors.danger }]}
                      >
                        {emailError}
                      </Text>
                    </View>
                  ) : waitlistEmail ? (
                    <Text
                      style={[
                        styles.inlineStatusText,
                        { color: colors.accentDark },
                      ]}
                    >
                      On the list ({waitlistEmail})
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>
          </View>

          {/* CHAPTER 6: Airy Privacy Manifesto & Final High-Impact CTA */}
          <View style={styles.finaleWrap}>
            <SubtrakMascot
              mood={previewSnipped ? 'celebrate' : 'calm'}
              size={64}
              interactive
            />
            <Text
              accessibilityRole="header"
              style={[
                styles.finaleTitle,
                isWide ? styles.finaleTitleDesktop : styles.finaleTitleMobile,
                { color: colors.text, fontFamily: FONT_SANS },
              ]}
            >
              {"Keep the apps you love.\nCut the ones you forgot."}
            </Text>
            <View style={styles.heroCtas}>
              <InstallButton label="Install Subtrak free" size="lg" />
              <Button
                label="Open tracker"
                variant="secondary"
                size="lg"
                rightIcon="arrow-forward"
                onPress={() => router.push('/app')}
              />
            </View>
            <Text style={[styles.privacyNote, { color: colors.textSecondary }]}>
              No bank logins. No ads. No tracking scripts. Your ledger stays on your device, works offline, and exports to JSON anytime.
            </Text>
          </View>
        </View>

        {/* Quiet Footer */}
        <View style={[styles.footer, { borderTopColor: colors.divider }]}>
          <Text style={[styles.footerLeft, { color: colors.textSecondary }]}>
            Subtrak · Private subscription ledger · Trademarks belong to their owners
          </Text>
          <View style={styles.footerLinks}>
            <Pressable
              onPress={() => router.push('/app')}
              hitSlop={6}
              accessibilityRole="link"
            >
              <Text style={[styles.footerLink, { color: colors.text }]}>
                Open tracker
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void triggerInstall()}
              hitSlop={6}
              accessibilityRole="button"
            >
              <Text style={[styles.footerLink, { color: colors.text }]}>
                Install guide
              </Text>
            </Pressable>
          </View>
        </View>
      </Animated.ScrollView>

      {/* Compact Sticky Mobile Install Bar */}
      {showStickyMobileBar ? (
        <View
          style={[
            styles.stickyBar,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingBottom: Math.max(10, insets.bottom),
            },
          ]}
        >
          <Text style={[styles.stickyLabel, { color: colors.text }]}>
            Install Subtrak free · works offline
          </Text>
          <InstallButton compact label="Install" />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollerLayer: {
    flex: 1,
    zIndex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 28,
  },
  navWrap: {
    borderBottomWidth: 1,
    zIndex: Z_INDEX.sticky,
  },
  navInner: {
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
    paddingHorizontal: 20,
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  navCenterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
    maxWidth: 360,
  },
  navStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  navCenterText: {
    fontSize: 12,
    fontWeight: '500',
  },
  navActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themeBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  column: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  heroCenterStage: {
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: 740,
    width: '100%',
    gap: 18,
  },
  heroGuardianWrap: {
    alignItems: 'center',
    width: '100%',
  },
  heroPerchWrap: {
    zIndex: 2,
  },
  heroTrialPill: {
    width: '100%',
    maxWidth: 468,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  trialIconBox: {
    width: 24,
    height: 24,
    borderRadius: 5.3,
    overflow: 'hidden',
    position: 'relative',
    flexShrink: 0,
  },
  trialIconImg: {
    width: 24,
    height: 24,
    borderRadius: 5.3,
  },
  trialIconRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 5.3,
    borderWidth: 1,
  },
  trialPillCopy: {
    flex: 1,
    minWidth: 0,
  },
  trialPillTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  trialPillSub: {
    fontSize: 13,
    fontWeight: '500',
  },
  trialSnipBtn: {
    height: 30,
    paddingHorizontal: 13,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  trialSnipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  trialUndoBtn: {
    height: 30,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  trialUndoText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  heroTitle: {
    fontWeight: '800',
    textAlign: 'center',
  },
  heroTitleDesktop: {
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: -2.0,
  },
  heroTitleMobile: {
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -1.2,
  },
  heroSubtitle: {
    fontSize: 16.5,
    lineHeight: 25,
    fontWeight: '400',
    maxWidth: 520,
    textAlign: 'center',
  },
  heroCtas: {
    marginTop: 4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  qrPanel: {
    marginTop: 4,
    borderRadius: RADIUS.outer,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    maxWidth: 380,
  },
  qrCopy: {
    flex: 1,
    gap: 3,
  },
  qrTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  qrDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  trustRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    rowGap: 4,
    columnGap: 8,
    marginTop: 4,
  },
  trustGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trustText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  trustSep: {
    fontSize: 12.5,
  },
  splitSection: {
    flexDirection: 'column',
    gap: 28,
    width: '100%',
  },
  splitSectionWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 44,
  },
  splitLeft: {
    gap: 12,
  },
  splitLeftWide: {
    flex: 0.92,
  },
  splitRight: {
    width: '100%',
  },
  splitRightWide: {
    flex: 1.08,
  },
  sectionEyebrow: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  splitTitle: {
    fontWeight: '800',
  },
  splitTitleDesktop: {
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1.3,
  },
  splitTitleMobile: {
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.9,
  },
  splitBody: {
    fontSize: 15,
    lineHeight: 23,
    maxWidth: 420,
  },
  splitActions: {
    marginTop: 6,
    alignItems: 'flex-start',
    gap: 10,
  },
  sampleNoteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  sampleNoteText: {
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  sectionBlock: {
    gap: 20,
  },
  sectionHeaderCenter: {
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontWeight: '800',
    textAlign: 'center',
  },
  sectionTitleDesktop: {
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -1.1,
  },
  sectionTitleMobile: {
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.8,
  },
  sectionSubCenter: {
    fontSize: 15,
    lineHeight: 22,
    maxWidth: 590,
    textAlign: 'center',
  },
  surfaceCard: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  calcTopBar: {
    paddingHorizontal: 18,
    paddingTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  calcLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  currencyTrack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: RADIUS.segmentOuter,
    padding: 3,
    gap: 2,
  },
  currencyTab: {
    height: 26,
    paddingHorizontal: 9,
    borderRadius: RADIUS.segmentInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currencyTabText: {
    fontSize: 11,
    fontWeight: '600',
  },
  chipGrid: {
    padding: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  calcTile: {
    height: 36,
    paddingHorizontal: 11,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  chipIconBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    overflow: 'hidden',
    flexShrink: 0,
  },
  chipIconImg: {
    width: 18,
    height: 18,
    borderRadius: 4,
  },
  chipName: {
    fontSize: 13,
    fontWeight: '600',
  },
  chipPrice: {
    fontSize: 12,
    fontWeight: '500',
  },
  calcFooter: {
    borderTopWidth: 1,
    padding: 18,
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 14,
  },
  calcFooterWide: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  calcReadoutLeft: {
    flex: 1,
    gap: 3,
  },
  calcTotalsRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 10,
  },
  calcYearlyText: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  calcMonthlyText: {
    fontSize: 14,
    fontWeight: '500',
  },
  calcSubNote: {
    fontSize: 13,
    fontWeight: '500',
  },
  unifiedGrid: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
    flexDirection: 'column',
  },
  unifiedGridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridCell: {
    padding: 20,
    gap: 8,
  },
  gridCellWide: {
    width: '50%',
  },
  featureTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  featureIconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTagText: {
    fontSize: 11,
    fontWeight: '500',
  },
  featureTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  featureDesc: {
    fontSize: 13,
    lineHeight: 20,
  },
  pairGrid: {
    flexDirection: 'column',
    gap: 16,
  },
  pairGridWide: {
    flexDirection: 'row',
  },
  pairCard: {
    flex: 1,
    borderRadius: RADIUS.outer,
    padding: 20,
    justifyContent: 'space-between',
    gap: 16,
  },
  pairTop: {
    gap: 5,
  },
  pairTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pairTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  arrowSquare: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  proMono: {
    fontSize: 11,
    fontWeight: '600',
  },
  pairDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  previewBox: {
    borderRadius: RADIUS.inner,
    borderWidth: 1,
    overflow: 'hidden',
  },
  previewRow: {
    height: 40,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  previewIconBox: {
    width: 20,
    height: 20,
    borderRadius: 4.4,
    overflow: 'hidden',
    flexShrink: 0,
  },
  previewIconImg: {
    width: 20,
    height: 20,
    borderRadius: 4.4,
  },
  previewName: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  previewDue: {
    fontSize: 11,
  },
  previewAmount: {
    fontSize: 13,
    fontWeight: '600',
    minWidth: 48,
    textAlign: 'right',
  },
  perksList: {
    gap: 7,
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  perkText: {
    fontSize: 13,
    fontWeight: '500',
  },
  waitlistBoxWrap: {
    gap: 6,
  },
  inlineInputBar: {
    height: 40,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineInput: {
    flex: 1,
    fontSize: 13,
    height: '100%',
  },
  inlineSubmitBtn: {
    width: 34,
    height: 34,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  inlineStatusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  finaleWrap: {
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: 620,
    width: '100%',
    gap: 18,
    paddingVertical: 12,
  },
  finaleTitle: {
    fontWeight: '800',
    textAlign: 'center',
  },
  finaleTitleDesktop: {
    fontSize: 38,
    lineHeight: 43,
    letterSpacing: -1.2,
  },
  finaleTitleMobile: {
    fontSize: 29,
    lineHeight: 33,
    letterSpacing: -0.9,
  },
  privacyNote: {
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 480,
  },
  footer: {
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
    paddingHorizontal: 20,
    borderTopWidth: 1,
    paddingVertical: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  footerLeft: {
    fontSize: 13,
    fontWeight: '500',
  },
  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  footerLink: {
    fontSize: 13,
    fontWeight: '600',
  },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: Z_INDEX.sticky,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  stickyLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
});
