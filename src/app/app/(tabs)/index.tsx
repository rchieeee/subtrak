import { BlurTargetView } from 'expo-blur';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandLogo } from '../../../components/BrandLogo';
import { CycleArcCard } from '../../../components/CycleArcCard';
import { PeekingTrak } from '../../../components/PeekingTrak';
import { ProPreviewModal } from '../../../components/ProPreviewModal';
import { ServiceBadge } from '../../../components/ServiceBadge';
import { SubtrakMascot } from '../../../components/SubtrakMascot';
import { WeekChargeStrip } from '../../../components/WeekChargeStrip';
import { AppIcon } from '../../../components/ui/AppIcon';
import { Button } from '../../../components/ui/Button';
import { CollapsibleSection } from '../../../components/ui/CollapsibleSection';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FrostedSurface } from '../../../components/ui/FrostedSurface';
import { RollingNumber } from '../../../components/ui/RollingNumber';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { HairlineDivider } from '../../../components/ui/Surface';
import { usePwaInstall } from '../../../context/PwaInstallContext';
import { useToast } from '../../../context/ToastContext';
import { CATEGORIES } from '../../../data/categories';
import { QUICK_CURRENCIES } from '../../../data/currencies';
import { canAddActiveSubscription, isPro } from '../../../lib/entitlements';
import {
  calculateDashboardTotals,
  convertCurrency,
  formatCountdownLabel,
  formatCurrency,
  formatCycleLabel,
  normalizeToMonthly,
} from '../../../lib/money';
import {
  buildPreviewSubscriptions,
  getOnboardingTemplates,
  getTrakOnboardingState,
  getTrakOverviewState,
  getTrakPokeReply,
} from '../../../lib/onboardingPreview';
import { useSubscriptionStore } from '../../../store/useSubscriptionStore';
import { useIsHydrated, useReducedMotion } from '../../../theme/motion';
import {
  FONT_MONO,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
  Z_INDEX,
} from '../../../theme/theme';
import type { CategoryId, ServiceTemplate } from '../../../types/subscription';

export default function DashboardScreen() {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const hydrated = useIsHydrated();
  const reducedMotion = useReducedMotion();

  const isDesktopNav = hydrated && Platform.OS === 'web' && width >= 1024;
  const isSplitStudio = hydrated && width >= 768;
  const isCompact = hydrated && width < 360;

  const { isInstalled, installState, triggerInstall } = usePwaInstall();
  const { showToast } = useToast();

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const hasCompletedOnboarding = useSubscriptionStore(
    (s) => s.hasCompletedOnboarding
  );
  const installNudgeDismissed = useSubscriptionStore(
    (s) => s.installNudgeDismissed
  );

  const setHomeCurrency = useSubscriptionStore((s) => s.setHomeCurrency);
  const addBulkFromTemplates = useSubscriptionStore(
    (s) => s.addBulkFromTemplates
  );
  const completeOnboarding = useSubscriptionStore((s) => s.completeOnboarding);
  const loadDemoData = useSubscriptionStore((s) => s.loadDemoData);
  const restoreSnapshot = useSubscriptionStore((s) => s.restoreSnapshot);
  const dismissInstallNudge = useSubscriptionStore(
    (s) => s.dismissInstallNudge
  );

  const [periodView, setPeriodView] = useState<'monthly' | 'yearly'>('monthly');
  const [onboardingSelected, setOnboardingSelected] = useState<string[]>([
    'netflix',
    'spotify',
  ]);
  const [proModalVisible, setProModalVisible] = useState(false);
  const [hoveredRowKey, setHoveredRowKey] = useState<string | null>(null);
  const [hoveredTileId, setHoveredTileId] = useState<string | null>(null);
  const [expandedCatId, setExpandedCatId] = useState<CategoryId | null>(null);
  const [pokeCount, setPokeCount] = useState(0);
  const [pokeBannerActive, setPokeBannerActive] = useState(false);
  const [justCommittedCount, setJustCommittedCount] = useState(0);
  const [overviewCycleIdx, setOverviewCycleIdx] = useState(0);
  const [scrollY] = useState(() => new Animated.Value(0));

  const pokeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const overviewBlurRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const androidBlurTarget =
    Platform.OS === 'android' ? overviewBlurRef : undefined;

  useEffect(() => {
    return () => {
      if (pokeTimerRef.current) {
        clearTimeout(pokeTimerRef.current);
      }
    };
  }, []);

  const totals = useMemo(
    () => calculateDashboardTotals(subscriptions, homeCurrency),
    [subscriptions, homeCurrency]
  );

  const onboardingTemplates = useMemo(() => getOnboardingTemplates(), []);
  const templatePairs = useMemo(() => {
    const pairs: [ServiceTemplate, ServiceTemplate | null][] = [];
    for (let i = 0; i < onboardingTemplates.length; i += 2) {
      pairs.push([onboardingTemplates[i], onboardingTemplates[i + 1] ?? null]);
    }
    return pairs;
  }, [onboardingTemplates]);

  const selectedOnboardingTemplates = useMemo(
    () =>
      onboardingTemplates.filter((tpl) => onboardingSelected.includes(tpl.id)),
    [onboardingTemplates, onboardingSelected]
  );

  const previewSubscriptions = useMemo(
    () => buildPreviewSubscriptions(selectedOnboardingTemplates),
    [selectedOnboardingTemplates]
  );

  const previewTotals = useMemo(
    () => calculateDashboardTotals(previewSubscriptions, homeCurrency),
    [previewSubscriptions, homeCurrency]
  );

  const previewMonthlyUsd = useMemo(
    () =>
      selectedOnboardingTemplates.reduce((sum, tpl) => {
        const usdAmt = convertCurrency(
          tpl.defaultAmount,
          tpl.defaultCurrency,
          'USD'
        );
        return (
          sum +
          normalizeToMonthly(usdAmt, tpl.defaultCycleUnit, tpl.defaultCycleCount)
        );
      }, 0),
    [selectedOnboardingTemplates]
  );

  const trakState = useMemo(
    () =>
      getTrakOnboardingState({
        selectedCount: selectedOnboardingTemplates.length,
        monthlyTotal: previewTotals.monthlyTotal,
        yearlyTotal: previewTotals.yearlyTotal,
        homeCurrency,
        monthlyUsdEquivalent: previewMonthlyUsd,
      }),
    [
      selectedOnboardingTemplates.length,
      previewTotals.monthlyTotal,
      previewTotals.yearlyTotal,
      homeCurrency,
      previewMonthlyUsd,
    ]
  );

  const overviewTrak = useMemo(
    () => getTrakOverviewState(totals, homeCurrency, justCommittedCount),
    [totals, homeCurrency, justCommittedCount]
  );

  const activeOverviewMessage =
    overviewTrak.cycleMessages[
      overviewCycleIdx % Math.max(1, overviewTrak.cycleMessages.length)
    ] ?? overviewTrak.message;

  const userIsPro = isPro(entitlement);

  const handleOpenAdd = () => {
    if (!canAddActiveSubscription(totals.activeCount, entitlement)) {
      setProModalVisible(true);
      return;
    }
    router.push('/app/add');
  };

  const toggleOnboardingTemplate = (id: string) => {
    setOnboardingSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleTrakPoke = () => {
    setPokeCount((curr) => curr + 1);
    setPokeBannerActive(true);
    if (pokeTimerRef.current) {
      clearTimeout(pokeTimerRef.current);
    }
    pokeTimerRef.current = setTimeout(() => {
      setPokeBannerActive(false);
    }, 2600);
  };

  const handleFinishQuickStart = () => {
    const prevSnapshot = {
      subscriptions,
      hasCompletedOnboarding,
      installNudgeDismissed,
    };
    if (selectedOnboardingTemplates.length > 0) {
      const count = addBulkFromTemplates(selectedOnboardingTemplates);
      setJustCommittedCount(count);
      setOverviewCycleIdx(0);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      showToast({
        message: `Added ${count} ${
          count === 1 ? 'subscription' : 'subscriptions'
        }`,
        detail: `Tracking in ${homeCurrency} on your 30-day radar`,
        tone: 'success',
        undoLabel: 'Undo',
        onUndo: () => {
          setJustCommittedCount(0);
          restoreSnapshot(prevSnapshot);
        },
      });
    } else {
      completeOnboarding();
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      showToast({
        message: 'Started with an empty ledger',
        detail: 'Tap + New anytime to add your first plan',
        tone: 'info',
        undoLabel: 'Undo',
        onUndo: () => restoreSnapshot(prevSnapshot),
      });
    }
  };

  const handleStartEmpty = () => {
    const prevSnapshot = {
      subscriptions,
      hasCompletedOnboarding,
      installNudgeDismissed,
    };
    completeOnboarding();
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    showToast({
      message: 'Started with an empty ledger',
      detail: 'Tap + New anytime to add a subscription',
      tone: 'info',
      undoLabel: 'Undo',
      onUndo: () => restoreSnapshot(prevSnapshot),
    });
  };

  const handleLoadSampleData = () => {
    const prevSnapshot = {
      subscriptions,
      hasCompletedOnboarding,
      installNudgeDismissed,
    };
    setJustCommittedCount(0);
    setOverviewCycleIdx(0);
    loadDemoData();
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    showToast({
      message: 'Loaded 6 sample subscriptions',
      detail: 'Includes 1 urgent trial and 1 cancelled win',
      tone: 'success',
      undoLabel: 'Undo',
      onUndo: () => restoreSnapshot(prevSnapshot),
    });
  };

  const showQuickOnboarding =
    subscriptions.length === 0 && !hasCompletedOnboarding;

  const showInstallNudge =
    Platform.OS === 'web' &&
    !isInstalled &&
    installState !== 'native-app' &&
    !installNudgeDismissed &&
    subscriptions.length >= 2;

  const selectedCount = selectedOnboardingTemplates.length;
  const currencyOptions = useMemo(
    () => QUICK_CURRENCIES.map((code) => ({ key: code, label: code })),
    []
  );

  const onboardingPeekMessage = pokeBannerActive
    ? getTrakPokeReply(selectedCount, pokeCount)
    : selectedCount === 0
    ? `${trakState.headline} — dial reacts live`
    : `${trakState.headline} · ${formatCurrency(
        previewTotals.yearlyTotal,
        homeCurrency
      )}/yr`;

  const floatingDockBottom = Math.max(80, insets.bottom + 76);
  const scrollPaddingTop = isDesktopNav ? 80 : insets.top + 68;
  const scrollPaddingBottom = isDesktopNav
    ? 56
    : showQuickOnboarding && !isSplitStudio
    ? floatingDockBottom + 92
    : Math.max(108, insets.bottom + 104);

  const maxPageWidth =
    showQuickOnboarding && isSplitStudio ? 980 : 780;

  const webFixedStyle: ViewStyle | undefined =
    Platform.OS === 'web'
      ? ({ position: 'fixed' } as unknown as ViewStyle)
      : undefined;

  const renderServicePickerCard = () => (
    <View
      style={[
        styles.surfaceCard,
        isCompact && styles.surfaceCardCompact,
        { backgroundColor: colors.surface },
        getCardElevation(isDark),
      ]}
    >
      <View style={styles.setupTopHeader}>
        <View style={styles.setupTitleBlock}>
          <Text
            style={[
              styles.onboardingTitle,
              isCompact && styles.onboardingTitleCompact,
              { color: colors.text, fontFamily: FONT_SANS },
            ]}
          >
            Set up your ledger
          </Text>
          <Text style={[styles.onboardingSub, { color: colors.textSecondary }]}>
            Pick your currency and tap services you pay for.
          </Text>
        </View>
      </View>

      {/* Currency Switcher using gliding SegmentedControl */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.currencyScroll}
        contentContainerStyle={styles.currencyScrollContent}
      >
        <SegmentedControl
          options={currencyOptions}
          value={homeCurrency}
          onChange={setHomeCurrency}
          ariaLabel="Home currency"
          variant="elevated"
          size="sm"
        />
      </ScrollView>

      {/* Live Section Bar */}
      <View style={styles.pickerSectionHeader}>
        <Text style={[styles.pickerSectionLabel, { color: colors.textSecondary }]}>
          Popular services
        </Text>
        <View style={styles.pickerSectionRight}>
          <Text
            style={[
              styles.selectedCountMono,
              TABULAR_NUMS,
              { color: colors.textMuted, fontFamily: FONT_MONO },
            ]}
          >
            {selectedCount} selected
          </Text>
          {selectedCount > 0 ? (
            <Pressable
              onPress={() => setOnboardingSelected([])}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear selected services"
              style={({ pressed }) => [
                styles.clearSelectionBtn,
                pressed && { opacity: 0.65 },
              ]}
            >
              <Text style={[styles.clearSelectionText, { color: colors.textSecondary }]}>
                Clear
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* 2-Column Rich App Icon Tiles */}
      <View style={[styles.tileGrid, isCompact && styles.tileGridCompact]}>
        {templatePairs.map(([leftTpl, rightTpl], rowIdx) => (
          <View
            key={`pair-${rowIdx}`}
            style={[styles.tilePairRow, isCompact && styles.tilePairRowCompact]}
          >
            {[leftTpl, rightTpl].map((tpl) => {
              if (!tpl) return <View key={`spacer-${rowIdx}`} style={styles.tileSlot} />;
              const picked = onboardingSelected.includes(tpl.id);
              const hovered = hoveredTileId === tpl.id;
              const convertedMonthly = normalizeToMonthly(
                convertCurrency(tpl.defaultAmount, tpl.defaultCurrency, homeCurrency),
                tpl.defaultCycleUnit,
                tpl.defaultCycleCount
              );
              const formattedPrice = formatCurrency(convertedMonthly, homeCurrency);

              return (
                <Pressable
                  key={tpl.id}
                  onPress={() => toggleOnboardingTemplate(tpl.id)}
                  onHoverIn={() => setHoveredTileId(tpl.id)}
                  onHoverOut={() =>
                    setHoveredTileId((curr) => (curr === tpl.id ? null : curr))
                  }
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: picked }}
                  accessibilityLabel={`${tpl.name}, ${formattedPrice} per month`}
                  style={({ pressed }) => [
                    styles.serviceTile,
                    isCompact && styles.serviceTileCompact,
                    {
                      backgroundColor: picked
                        ? colors.accentSoft
                        : hovered
                        ? colors.surfaceHover
                        : colors.surfaceSubtle,
                      borderColor: picked
                        ? colors.accent
                        : hovered
                        ? colors.borderStrong
                        : colors.border,
                      borderWidth: picked ? 1.5 : 1,
                      transform:
                        pressed && !reducedMotion ? [{ scale: 0.98 }] : undefined,
                    },
                  ]}
                >
                  <View style={styles.tileTopRow}>
                    <ServiceBadge
                      templateId={tpl.id}
                      name={tpl.name}
                      iconText={tpl.monogram}
                      color={tpl.color}
                      size={isCompact ? 30 : 34}
                    />
                    <View
                      style={[
                        styles.checkCircle,
                        {
                          backgroundColor: picked
                            ? colors.accent
                            : colors.surface,
                          borderColor: picked
                            ? colors.accent
                            : colors.borderStrong,
                        },
                      ]}
                    >
                      {picked ? (
                        <AppIcon name="checkmark" size={12} color="#FFFFFF" />
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.tileTextGroup}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.tileName,
                        isCompact && styles.tileNameCompact,
                        { color: colors.text },
                      ]}
                    >
                      {tpl.name}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.tilePrice,
                        TABULAR_NUMS,
                        {
                          color: picked
                            ? colors.accentDark
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {formattedPrice}
                      <Text
                        style={[
                          styles.tilePriceUnit,
                          {
                            color: picked
                              ? colors.accentDark
                              : colors.textMuted,
                          },
                        ]}
                      >
                        /mo
                      </Text>
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {/* Inline Von Restorff Commit Area on iPad/Desktop; quiet alternative actions on all sizes */}
      {isSplitStudio ? (
        <View style={styles.splitCtaGroup}>
          <HairlineDivider />
          <Button
            label={
              selectedCount > 0
                ? `Start tracking ${selectedCount} ${
                    selectedCount === 1 ? 'plan' : 'plans'
                  } · ${formatCurrency(previewTotals.monthlyTotal, homeCurrency)}/mo`
                : 'Start with an empty ledger'
            }
            rightIcon="arrow-forward"
            onPress={handleFinishQuickStart}
            variant="accent"
            size="lg"
            fullWidth
          />
          <View style={styles.secondaryActionRow}>
            <Pressable
              onPress={handleLoadSampleData}
              hitSlop={6}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.secondaryLinkBtn,
                pressed && { opacity: 0.7 },
              ]}
            >
              <AppIcon
                name="flask-outline"
                size={14}
                color={colors.textSecondary}
              />
              <Text
                style={[styles.secondaryLinkText, { color: colors.textSecondary }]}
              >
                Try 6 sample plans
              </Text>
            </Pressable>

            {selectedCount > 0 ? (
              <Pressable
                onPress={handleStartEmpty}
                hitSlop={6}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.secondaryLinkBtn,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text
                  style={[styles.secondaryLinkText, { color: colors.textMuted }]}
                >
                  Start empty
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : (
        <View style={styles.mobileSecondaryBar}>
          <Pressable
            onPress={handleLoadSampleData}
            hitSlop={6}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.secondaryLinkBtn,
              pressed && { opacity: 0.7 },
            ]}
          >
            <AppIcon
              name="flask-outline"
              size={14}
              color={colors.textSecondary}
            />
            <Text
              style={[styles.secondaryLinkText, { color: colors.textSecondary }]}
            >
              Try 6 sample plans
            </Text>
          </Pressable>

          {selectedCount > 0 ? (
            <Pressable
              onPress={handleStartEmpty}
              hitSlop={6}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.secondaryLinkBtn,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text
                style={[styles.secondaryLinkText, { color: colors.textMuted }]}
              >
                Start empty
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );

  return (
    <View style={[styles.safe, { backgroundColor: colors.bg }]}>
      <BlurTargetView ref={overviewBlurRef} style={styles.blurTargetWrap}>
        <ScrollView
          ref={scrollRef}
          scrollEventThrottle={16}
          onScroll={(evt) => scrollY.setValue(evt.nativeEvent.contentOffset.y)}
          contentContainerStyle={[
            styles.scrollContent,
            {
              maxWidth: maxPageWidth,
              paddingHorizontal: isCompact ? 12 : 20,
              paddingTop: scrollPaddingTop,
              paddingBottom: scrollPaddingBottom,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Unified First-Run Onboarding Studio (Big Peeking Trak + Live Bill Radar) */}
          {showQuickOnboarding ? (
            isSplitStudio ? (
              <View style={styles.splitStudioRow}>
                <View style={styles.splitLeftCol}>
                  <PeekingTrak
                    mood={trakState.mood}
                    pillText={trakState.statusPill}
                    message={onboardingPeekMessage}
                    tone={trakState.tone}
                    scrollY={scrollY}
                    onInteract={handleTrakPoke}
                  >
                    <CycleArcCard
                      subscriptions={previewSubscriptions}
                      totals={previewTotals}
                      homeCurrency={homeCurrency}
                      userIsPro={userIsPro}
                      periodView={periodView}
                      onChangePeriod={setPeriodView}
                      isPreview
                    />
                  </PeekingTrak>
                  <Text
                    style={[styles.privacyNote, { color: colors.textMuted }]}
                  >
                    Private by default · stored locally on this device
                  </Text>
                </View>

                <View style={styles.splitRightCol}>
                  {renderServicePickerCard()}
                </View>
              </View>
            ) : (
              <View style={styles.mobileStudioStack}>
                <PeekingTrak
                  mood={trakState.mood}
                  pillText={trakState.statusPill}
                  message={onboardingPeekMessage}
                  tone={trakState.tone}
                  compact={isCompact}
                  scrollY={scrollY}
                  onInteract={handleTrakPoke}
                >
                  <CycleArcCard
                    subscriptions={previewSubscriptions}
                    totals={previewTotals}
                    homeCurrency={homeCurrency}
                    userIsPro={userIsPro}
                    periodView={periodView}
                    onChangePeriod={setPeriodView}
                    isPreview
                    compact={isCompact}
                  />
                </PeekingTrak>
                {renderServicePickerCard()}
              </View>
            )
          ) : (
            <>
              {/* 7-Day Renewal Strip */}
              {subscriptions.length > 0 ? (
                <WeekChargeStrip
                  subscriptions={subscriptions}
                  homeCurrency={homeCurrency}
                />
              ) : null}

              {/* Big Interactive Peeking Trak Perched on Live Cycle Arc Card */}
              <PeekingTrak
                mood={overviewTrak.mood}
                pillText={overviewTrak.pill}
                message={activeOverviewMessage}
                tone={overviewTrak.tone}
                compact={isCompact}
                scrollY={scrollY}
                onInteract={() => setOverviewCycleIdx((curr) => curr + 1)}
              >
                <CycleArcCard
                  subscriptions={subscriptions}
                  totals={totals}
                  homeCurrency={homeCurrency}
                  userIsPro={userIsPro}
                  periodView={periodView}
                  onChangePeriod={setPeriodView}
                  compact={isCompact}
                />
              </PeekingTrak>

              {/* Ending Trials Alert Section */}
              {totals.upcomingTrials.length > 0 ? (
                <View style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderOutside}>
                    <Text
                      style={[
                        styles.outsideHeading,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Ending trials
                    </Text>
                    <Text
                      style={[
                        styles.outsideMeta,
                        TABULAR_NUMS,
                        { color: colors.warning, fontFamily: FONT_MONO },
                      ]}
                    >
                      {totals.upcomingTrials.length} active
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.trialBox,
                      {
                        backgroundColor: colors.warningSoft,
                        borderColor: colors.warningBorder,
                      },
                    ]}
                  >
                    <View style={styles.trialIntroRow}>
                      <SubtrakMascot mood="alert" size={36} interactive />
                      <Text
                        style={[
                          styles.trialBannerSub,
                          { color: colors.warning },
                        ]}
                      >
                        Cancel before trial ends to avoid auto-billing
                      </Text>
                    </View>

                    <HairlineDivider />

                    {totals.upcomingTrials.map((item, idx) => {
                      const rowKey = `trial-${item.subscription.id}`;
                      const hovered = hoveredRowKey === rowKey;
                      return (
                        <React.Fragment key={item.subscription.id}>
                          {idx > 0 ? <HairlineDivider insetLeft={62} /> : null}
                          <Pressable
                            onPress={() =>
                              router.push(
                                `/app/detail?id=${item.subscription.id}`
                              )
                            }
                            onHoverIn={() => setHoveredRowKey(rowKey)}
                            onHoverOut={() =>
                              setHoveredRowKey((curr) =>
                                curr === rowKey ? null : curr
                              )
                            }
                            style={({ pressed }) => [
                              styles.cleanRow,
                              {
                                backgroundColor:
                                  pressed || hovered
                                    ? 'rgba(0,0,0,0.03)'
                                    : 'transparent',
                              },
                            ]}
                          >
                            <ServiceBadge
                              templateId={item.subscription.templateId}
                              name={item.subscription.name}
                              iconText={item.subscription.iconText}
                              color={item.subscription.color}
                              size={36}
                            />
                            <View style={styles.rowMain}>
                              <Text
                                numberOfLines={1}
                                style={[styles.rowName, { color: colors.text }]}
                              >
                                {item.subscription.name}
                              </Text>
                              <Text
                                style={[
                                  styles.rowMeta,
                                  TABULAR_NUMS,
                                  { color: colors.warning },
                                ]}
                              >
                                Ends{' '}
                                {formatCountdownLabel(
                                  item.daysUntil
                                ).toLowerCase()}{' '}
                                · {formatCurrency(item.homeAmount, homeCurrency)}
                              </Text>
                            </View>
                            <View style={styles.reviewAction}>
                              <Text
                                style={[
                                  styles.reviewLabel,
                                  { color: colors.warning },
                                ]}
                              >
                                Review
                              </Text>
                              <AppIcon
                                name="chevron-forward"
                                size={14}
                                color={colors.warning}
                              />
                            </View>
                          </Pressable>
                        </React.Fragment>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Upcoming in 30 Days Section */}
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderOutside}>
                  <Text
                    style={[
                      styles.outsideHeading,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Upcoming in 30 days
                  </Text>
                  <Pressable
                    onPress={() => router.push('/app/calendar')}
                    hitSlop={6}
                    style={styles.sectionLinkBtn}
                    accessibilityRole="link"
                  >
                    <Text
                      style={[
                        styles.sectionLinkText,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Calendar
                    </Text>
                    <AppIcon
                      name="chevron-forward"
                      size={13}
                      color={colors.textMuted}
                    />
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.groupedListCard,
                    { backgroundColor: colors.surface },
                    getCardElevation(isDark),
                  ]}
                >
                  {totals.upcomingRenewals.length === 0 ? (
                    <EmptyState
                      title="No upcoming charges"
                      description="Nothing renews in the next 30 days. Add a plan to watch future billing dates."
                      actionLabel="Add subscription"
                      onAction={handleOpenAdd}
                    />
                  ) : (
                    <View>
                      {totals.upcomingRenewals.slice(0, 6).map((item, idx) => {
                        const rowKey = `up-${item.subscription.id}`;
                        const hovered = hoveredRowKey === rowKey;
                        return (
                          <React.Fragment key={item.subscription.id}>
                            {idx > 0 ? <HairlineDivider insetLeft={62} /> : null}
                            <Pressable
                              onPress={() =>
                                router.push(
                                  `/app/detail?id=${item.subscription.id}`
                                )
                              }
                              onHoverIn={() => setHoveredRowKey(rowKey)}
                              onHoverOut={() =>
                                setHoveredRowKey((curr) =>
                                  curr === rowKey ? null : curr
                                )
                              }
                              style={({ pressed }) => [
                                styles.cleanRow,
                                {
                                  backgroundColor:
                                    pressed || hovered
                                      ? colors.surfaceSubtle
                                      : 'transparent',
                                },
                              ]}
                            >
                              <ServiceBadge
                                templateId={item.subscription.templateId}
                                name={item.subscription.name}
                                iconText={item.subscription.iconText}
                                color={item.subscription.color}
                                size={36}
                              />
                              <View style={styles.rowMain}>
                                <Text
                                  numberOfLines={1}
                                  style={[
                                    styles.rowName,
                                    { color: colors.text },
                                  ]}
                                >
                                  {item.subscription.name}
                                </Text>
                                <Text
                                  style={[
                                    styles.rowMeta,
                                    TABULAR_NUMS,
                                    { color: colors.textSecondary },
                                  ]}
                                >
                                  {formatCountdownLabel(item.daysUntil)} ·{' '}
                                  {formatCycleLabel(
                                    item.subscription.cycleUnit,
                                    item.subscription.cycleCount
                                  )}
                                </Text>
                              </View>
                              <View style={styles.priceCol}>
                                <Text
                                  style={[
                                    styles.rowPrice,
                                    TABULAR_NUMS,
                                    { color: colors.text },
                                  ]}
                                >
                                  {formatCurrency(
                                    item.homeAmount,
                                    homeCurrency
                                  )}
                                </Text>
                                <Text
                                  style={[
                                    styles.rowDate,
                                    TABULAR_NUMS,
                                    {
                                      color: colors.textMuted,
                                      fontFamily: FONT_MONO,
                                    },
                                  ]}
                                >
                                  {item.effectiveDate}
                                </Text>
                              </View>
                            </Pressable>
                          </React.Fragment>
                        );
                      })}
                    </View>
                  )}
                </View>
              </View>

              {/* By Category Progressive Disclosure */}
              {totals.categoryBreakdown.length > 0 ? (
                <View style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderOutside}>
                    <Text
                      style={[
                        styles.outsideHeading,
                        { color: colors.textSecondary },
                      ]}
                    >
                      By category
                    </Text>
                    <Text
                      style={[styles.outsideMeta, { color: colors.textMuted }]}
                    >
                      Tap to inspect
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.catCard,
                      { backgroundColor: colors.surface },
                      getCardElevation(isDark),
                    ]}
                  >
                    {totals.categoryBreakdown.map((cat, idx) => {
                      const meta = CATEGORIES[cat.categoryId];
                      const isCatOpen = expandedCatId === cat.categoryId;
                      const catSubs = subscriptions.filter(
                        (s) =>
                          s.status === 'active' &&
                          s.categoryId === cat.categoryId
                      );

                      return (
                        <View key={cat.categoryId} style={styles.catItem}>
                          <Pressable
                            onPress={() =>
                              setExpandedCatId((curr) =>
                                curr === cat.categoryId ? null : cat.categoryId
                              )
                            }
                            accessibilityRole="button"
                            accessibilityState={{ expanded: isCatOpen }}
                            accessibilityLabel={`${meta.label}, ${cat.count} plans, ${cat.percentage}%`}
                            style={({ pressed }) => [
                              styles.catInteractiveTrigger,
                              pressed && { opacity: 0.78 },
                            ]}
                          >
                            <View style={styles.catHeader}>
                              <View style={styles.catLabelGroup}>
                                <Text
                                  numberOfLines={1}
                                  style={[
                                    styles.catLabel,
                                    { color: colors.text },
                                  ]}
                                >
                                  {meta.label}
                                </Text>
                                <Text
                                  style={[
                                    styles.catCount,
                                    TABULAR_NUMS,
                                    {
                                      color: colors.textMuted,
                                      fontFamily: FONT_MONO,
                                    },
                                  ]}
                                >
                                  {cat.count}
                                </Text>
                              </View>
                              <View style={styles.catRightMeta}>
                                <Text
                                  style={[
                                    styles.catAmount,
                                    TABULAR_NUMS,
                                    { color: colors.textSecondary },
                                  ]}
                                >
                                  {formatCurrency(
                                    cat.monthlyAmount,
                                    homeCurrency
                                  )}
                                  /mo · {cat.percentage}%
                                </Text>
                                <AppIcon
                                  name={
                                    isCatOpen ? 'chevron-up' : 'chevron-down'
                                  }
                                  size={13}
                                  color={colors.textMuted}
                                />
                              </View>
                            </View>
                            <View
                              style={[
                                styles.barTrack,
                                { backgroundColor: colors.surfaceStrong },
                              ]}
                            >
                              <View
                                style={[
                                  styles.barFill,
                                  {
                                    width: `${Math.max(4, cat.percentage)}%`,
                                    backgroundColor:
                                      idx === 0
                                        ? colors.accent
                                        : colors.inverseBg,
                                  },
                                ]}
                              />
                            </View>
                          </Pressable>

                          <CollapsibleSection expanded={isCatOpen}>
                            <View
                              style={[
                                styles.catSubList,
                                { borderTopColor: colors.divider },
                              ]}
                            >
                              {catSubs.map((subItem) => {
                                const monthlyAmt = normalizeToMonthly(
                                  convertCurrency(
                                    subItem.amount,
                                    subItem.currency,
                                    homeCurrency
                                  ),
                                  subItem.cycleUnit,
                                  subItem.cycleCount
                                );
                                return (
                                  <Pressable
                                    key={subItem.id}
                                    onPress={() =>
                                      router.push(
                                        `/app/detail?id=${subItem.id}`
                                      )
                                    }
                                    style={({ pressed }) => [
                                      styles.catSubRow,
                                      pressed && {
                                        backgroundColor: colors.surfaceSubtle,
                                      },
                                    ]}
                                  >
                                    <ServiceBadge
                                      templateId={subItem.templateId}
                                      name={subItem.name}
                                      iconText={subItem.iconText}
                                      color={subItem.color}
                                      size={24}
                                    />
                                    <Text
                                      numberOfLines={1}
                                      style={[
                                        styles.catSubName,
                                        { color: colors.text },
                                      ]}
                                    >
                                      {subItem.name}
                                    </Text>
                                    <Text
                                      style={[
                                        styles.catSubAmt,
                                        TABULAR_NUMS,
                                        { color: colors.textSecondary },
                                      ]}
                                    >
                                      {formatCurrency(monthlyAmt, homeCurrency)}
                                      /mo
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          </CollapsibleSection>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Quiet Install Strip */}
              {showInstallNudge ? (
                <View
                  style={[
                    styles.nudgeBar,
                    { backgroundColor: colors.surface },
                    getCardElevation(isDark),
                  ]}
                >
                  <AppIcon
                    name="download-outline"
                    size={16}
                    color={colors.accent}
                  />
                  <Text
                    style={[styles.nudgeText, { color: colors.textSecondary }]}
                  >
                    Install Subtrak on your home screen for offline use.
                  </Text>
                  <View style={styles.nudgeActions}>
                    <Button
                      label="Install"
                      size="sm"
                      variant="secondary"
                      onPress={() => void triggerInstall()}
                    />
                    <Pressable
                      onPress={dismissInstallNudge}
                      hitSlop={8}
                      style={styles.dismissBtn}
                      accessibilityRole="button"
                      accessibilityLabel="Dismiss install notice"
                    >
                      <AppIcon
                        name="close"
                        size={15}
                        color={colors.textMuted}
                      />
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </>
          )}
        </ScrollView>
      </BlurTargetView>

      {/* Sticky Apple Translucent Top Bar (Mobile & Tablet) */}
      {!isDesktopNav ? (
        <FrostedSurface
          variant="bar"
          borderEdges="bottom"
          blurTarget={androidBlurTarget}
          style={[
            styles.mobileTopBarOverlay,
            webFixedStyle,
            { paddingTop: insets.top },
          ]}
        >
          <View
            style={[
              styles.mobileTopBarInner,
              { paddingHorizontal: isCompact ? 14 : 20 },
            ]}
          >
            <Pressable
              onPress={() => router.push('/')}
              style={styles.logoTap}
              accessibilityRole="link"
              accessibilityLabel="Go to Subtrak home page"
            >
              <BrandLogo size="sm" />
            </Pressable>
            <View style={styles.mobileHeaderRight}>
              {totals.yearlySavings > 0 ? (
                <Pressable
                  onPress={() => router.push('/app/settings')}
                  accessibilityRole="button"
                  style={[
                    styles.mobileStashBadge,
                    {
                      backgroundColor: colors.accentSoft,
                      borderColor: colors.accentBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.mobileStashText,
                      TABULAR_NUMS,
                      { color: colors.accentDark },
                    ]}
                  >
                    +{formatCurrency(totals.yearlySavings, homeCurrency)}
                  </Text>
                </Pressable>
              ) : null}
              <Button
                label="New"
                leftIcon="add"
                size="sm"
                variant="primary"
                onPress={handleOpenAdd}
              />
            </View>
          </View>
        </FrostedSurface>
      ) : null}

      {/* Floating Frosted Setup Commit Dock (Phones < 768px during onboarding) */}
      {showQuickOnboarding && !isSplitStudio ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.commitDockOuter,
            webFixedStyle,
            {
              bottom: floatingDockBottom,
              left: isCompact ? 10 : 14,
              right: isCompact ? 10 : 14,
            },
          ]}
        >
          <FrostedSurface
            variant="dock"
            borderEdges="all"
            blurTarget={androidBlurTarget}
            style={styles.commitDock}
            contentStyle={[
              styles.commitDockInner,
              isCompact && styles.commitDockInnerCompact,
            ]}
          >
            <View style={styles.commitDockSummary}>
              <Text
                numberOfLines={1}
                style={[
                  styles.commitDockMeta,
                  TABULAR_NUMS,
                  { color: colors.textSecondary },
                ]}
              >
                {selectedCount > 0
                  ? `${selectedCount} ${
                      selectedCount === 1 ? 'plan' : 'plans'
                    } selected`
                  : 'No plans picked'}
              </Text>
              <RollingNumber
                value={previewTotals.monthlyTotal}
                formatted={formatCurrency(
                  previewTotals.monthlyTotal,
                  homeCurrency
                )}
                suffix="/mo"
                style={[
                  styles.commitDockTotal,
                  isCompact && styles.commitDockTotalCompact,
                  { color: colors.text, fontFamily: FONT_SANS },
                ]}
                suffixStyle={[
                  styles.commitDockUnit,
                  { color: colors.textMuted },
                ]}
              />
            </View>

            <Button
              label={
                selectedCount > 0
                  ? isCompact
                    ? `Track (${selectedCount})`
                    : 'Start tracking'
                  : 'Start empty'
              }
              rightIcon="arrow-forward"
              size="md"
              variant="accent"
              onPress={handleFinishQuickStart}
            />
          </FrostedSurface>
        </View>
      ) : null}

      <ProPreviewModal
        visible={proModalVisible}
        onClose={() => setProModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  blurTargetWrap: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    gap: 18,
  },
  mobileTopBarOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: Z_INDEX.sticky,
  },
  mobileTopBarInner: {
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  logoTap: {
    paddingVertical: 4,
    minHeight: 40,
    justifyContent: 'center',
  },
  mobileHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mobileStashBadge: {
    height: 28,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 9,
    justifyContent: 'center',
  },
  mobileStashText: {
    fontSize: 12,
    fontWeight: '600',
  },
  splitStudioRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 20,
  },
  splitLeftCol: {
    flex: 0.96,
    minWidth: 0,
    gap: 12,
    paddingTop: 10,
  },
  privacyNote: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  splitRightCol: {
    flex: 1.14,
    minWidth: 0,
  },
  mobileStudioStack: {
    gap: 14,
  },
  surfaceCard: {
    borderRadius: RADIUS.outer,
    padding: 16,
    gap: 11,
  },
  surfaceCardCompact: {
    padding: 12,
    gap: 10,
  },
  setupTopHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  setupTitleBlock: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  onboardingTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.45,
  },
  onboardingTitleCompact: {
    fontSize: 18,
  },
  onboardingSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  currencyScroll: {
    flexGrow: 0,
  },
  currencyScrollContent: {
    paddingRight: 4,
  },
  pickerSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pickerSectionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  pickerSectionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectedCountMono: {
    fontSize: 11,
    fontWeight: '600',
  },
  clearSelectionBtn: {
    minHeight: 26,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  clearSelectionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tileGrid: {
    gap: 8,
  },
  tileGridCompact: {
    gap: 8,
  },
  tilePairRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tilePairRowCompact: {
    gap: 8,
  },
  tileSlot: {
    flex: 1,
    minWidth: 0,
  },
  serviceTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 74,
    borderRadius: RADIUS.inner + 2,
    padding: 10,
    justifyContent: 'space-between',
    gap: 7,
  },
  serviceTileCompact: {
    minHeight: 72,
    padding: 9,
    gap: 6,
  },
  tileTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tileTextGroup: {
    minWidth: 0,
    gap: 2,
  },
  tileName: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.15,
  },
  tileNameCompact: {
    fontSize: 12.5,
  },
  tilePrice: {
    fontSize: 12,
    fontWeight: '600',
  },
  tilePriceUnit: {
    fontSize: 11,
    fontWeight: '500',
  },
  splitCtaGroup: {
    gap: 9,
    marginTop: 2,
  },
  secondaryActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 2,
  },
  mobileSecondaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    paddingTop: 4,
  },
  secondaryLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 4,
  },
  secondaryLinkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  commitDockOuter: {
    position: 'absolute',
    zIndex: Z_INDEX.sticky,
    alignItems: 'center',
  },
  commitDock: {
    width: '100%',
    maxWidth: 480,
    borderRadius: 20,
  },
  commitDockInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 10,
  },
  commitDockInnerCompact: {
    gap: 8,
    paddingVertical: 9,
    paddingLeft: 12,
    paddingRight: 9,
  },
  commitDockSummary: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  commitDockMeta: {
    fontSize: 11,
    fontWeight: '600',
  },
  commitDockTotal: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  commitDockTotalCompact: {
    fontSize: 15,
  },
  commitDockUnit: {
    fontSize: 12,
    fontWeight: '500',
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeaderOutside: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  outsideHeading: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  outsideMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  sectionLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  sectionLinkText: {
    fontSize: 13,
    fontWeight: '500',
  },
  trialBox: {
    borderRadius: RADIUS.outer,
    borderWidth: 1,
    overflow: 'hidden',
  },
  trialIntroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  trialBannerSub: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  groupedListCard: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  cleanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowName: {
    fontSize: 14,
    fontWeight: '600',
  },
  rowMeta: {
    fontSize: 13,
    fontWeight: '400',
  },
  reviewAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  reviewLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  priceCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  rowPrice: {
    fontSize: 14,
    fontWeight: '600',
  },
  rowDate: {
    fontSize: 11,
  },
  catCard: {
    borderRadius: RADIUS.outer,
    padding: 16,
    gap: 14,
  },
  catItem: {
    gap: 6,
  },
  catInteractiveTrigger: {
    gap: 6,
    paddingVertical: 2,
  },
  catHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  catLabelGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
    minWidth: 0,
    flexShrink: 1,
  },
  catLabel: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  catCount: {
    fontSize: 11,
  },
  catRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  catAmount: {
    fontSize: 12,
    fontWeight: '500',
  },
  catSubList: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    gap: 2,
  },
  catSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  catSubName: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '500',
  },
  catSubAmt: {
    fontSize: 12,
    fontWeight: '600',
  },
  barTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
  nudgeBar: {
    borderRadius: RADIUS.outer,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nudgeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  nudgeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dismissBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
