import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CancelSuccessModal } from '../../components/CancelSuccessModal';
import { PlansSheet } from '../../components/PlansSheet';
import { ServiceBadge } from '../../components/ServiceBadge';
import { SubtrakMascot } from '../../components/SubtrakMascot';
import { AlertDialog } from '../../components/ui/AlertDialog';
import { AppIcon } from '../../components/ui/AppIcon';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FrostedSurface } from '../../components/ui/FrostedSurface';
import { HairlineDivider } from '../../components/ui/Surface';
import { useToast } from '../../context/ToastContext';
import { CATEGORIES } from '../../data/categories';
import {
  buildRenewalIcs,
  getRenewalReminderFilename,
} from '../../lib/calendarAlert';
import {
  canAddActiveSubscription,
  LIMIT_REACHED_MESSAGE,
} from '../../lib/entitlements';
import { saveOrShareTextFile } from '../../lib/fileTransfer';
import { successFeedback } from '../../lib/haptics';
import { goBackOr } from '../../lib/navigation';
import {
  calculateWorthIt,
  convertCurrency,
  formatCountdownLabel,
  formatCurrency,
  formatCycleLabel,
  formatFriendlyDate,
  getDaysUntil,
  getEffectiveChargeDate,
  isTrialActive,
  normalizeToMonthly,
  normalizeToYearly,
} from '../../lib/money';
import { useSubscriptionStore } from '../../store/useSubscriptionStore';
import { useIsHydrated } from '../../theme/motion';
import {
  FONT_NUMERIC,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../../theme/theme';

export default function SubscriptionDetailScreen() {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const isCompact = hydrated && width < 360;
  const { showToast } = useToast();
  const { id } = useLocalSearchParams<{ id?: string }>();

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const cancelSubscription = useSubscriptionStore((s) => s.cancelSubscription);
  const reactivateSubscription = useSubscriptionStore(
    (s) => s.reactivateSubscription
  );
  const updateSubscription = useSubscriptionStore((s) => s.updateSubscription);
  const deleteSubscription = useSubscriptionStore((s) => s.deleteSubscription);
  const restoreSubscription = useSubscriptionStore((s) => s.restoreSubscription);
  const logUsageCheckin = useSubscriptionStore((s) => s.logUsageCheckin);
  const undoLastUsageCheckin = useSubscriptionStore(
    (s) => s.undoLastUsageCheckin
  );

  const sub = useMemo(
    () => subscriptions.find((s) => s.id === id),
    [subscriptions, id]
  );

  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [cancelledWasTrial, setCancelledWasTrial] = useState(false);
  const [cancelledTrialEnd, setCancelledTrialEnd] = useState<string | undefined>(
    undefined
  );
  const [deleteDialogVisible, setDeleteDialogVisible] = useState(false);
  const [plansVisible, setPlansVisible] = useState(false);
  const [reminderStatus, setReminderStatus] = useState<{
    text: string;
    tone: 'success' | 'warning';
  } | null>(null);
  const [icsJustSaved, setIcsJustSaved] = useState(false);
  const [useJustLogged, setUseJustLogged] = useState(false);
  const icsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const useTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (icsTimerRef.current) clearTimeout(icsTimerRef.current);
      if (useTimerRef.current) clearTimeout(useTimerRef.current);
    };
  }, []);

  if (!sub) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <View style={styles.missingWrap}>
          <View
            style={[
              styles.missingCard,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            <EmptyState
              title="Subscription not found"
              description="This subscription may have been removed."
              actionLabel="Go back"
              onAction={() => goBackOr()}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const convertedAmount = convertCurrency(
    sub.amount,
    sub.currency,
    homeCurrency
  );
  const monthlyHome = normalizeToMonthly(
    convertedAmount,
    sub.cycleUnit,
    sub.cycleCount
  );
  const yearlyHome = normalizeToYearly(
    convertedAmount,
    sub.cycleUnit,
    sub.cycleCount
  );

  const effectiveDate = getEffectiveChargeDate(sub);
  const friendlyDate = formatFriendlyDate(effectiveDate, { weekday: true });
  const trialLive = isTrialActive(sub);
  const daysUntil = getDaysUntil(effectiveDate);
  const worthIt = calculateWorthIt(
    monthlyHome,
    sub.usageCheckins,
    undefined,
    homeCurrency
  );
  const category = CATEGORIES[sub.categoryId];

  const handleOpenCancelLink = () => {
    if (sub.cancelUrl) {
      void Linking.openURL(sub.cancelUrl);
    }
  };

  const handleCancelSub = () => {
    setCancelledWasTrial(Boolean(sub.isTrial));
    setCancelledTrialEnd(sub.trialEndsAt);
    cancelSubscription(sub.id);
    successFeedback();
    setCancelModalVisible(true);
  };

  const handleUndoCancel = () => {
    reactivateSubscription(sub.id);
    if (cancelledWasTrial) {
      updateSubscription(sub.id, {
        isTrial: true,
        trialEndsAt: cancelledTrialEnd ?? effectiveDate,
      });
    }
    showToast({
      message: `Restored ${sub.name}`,
      tone: 'success',
    });
  };

  const handleKeepPaid = () => {
    const prevTrialEnd = sub.trialEndsAt;
    const prevNextBilling = sub.nextBillingDate;
    updateSubscription(sub.id, {
      isTrial: false,
      nextBillingDate: effectiveDate,
    });
    showToast({
      message: `${sub.name} set to paid plan`,
      tone: 'success',
      undoLabel: 'Undo',
      onUndo: () =>
        updateSubscription(sub.id, {
          isTrial: true,
          trialEndsAt: prevTrialEnd ?? effectiveDate,
          nextBillingDate: prevNextBilling,
        }),
    });
  };

  const handleReactivate = () => {
    const activeCount = subscriptions.filter((s) => s.status === 'active').length;
    if (!canAddActiveSubscription(activeCount, entitlement)) {
      setPlansVisible(true);
      return;
    }
    reactivateSubscription(sub.id);
    showToast({
      message: `${sub.name} reactivated`,
      tone: 'success',
      undoLabel: 'Undo',
      onUndo: () => cancelSubscription(sub.id),
    });
  };

  const handleLogUse = () => {
    logUsageCheckin(sub.id);
    setUseJustLogged(true);
    if (useTimerRef.current) clearTimeout(useTimerRef.current);
    useTimerRef.current = setTimeout(() => setUseJustLogged(false), 1800);
    showToast({
      message: `Logged use for ${sub.name}`,
      tone: 'success',
      undoLabel: 'Undo',
      onUndo: () => undoLastUsageCheckin(sub.id),
    });
  };

  const handleDelete = () => {
    const snapshot = sub;
    setDeleteDialogVisible(false);
    deleteSubscription(sub.id);
    goBackOr();
    showToast({
      message: `Deleted ${snapshot.name}`,
      detail: 'Removed from Subtrak',
      tone: 'warning',
      undoLabel: 'Undo',
      onUndo: () => restoreSubscription(snapshot),
    });
  };

  const handleExportReminder = async () => {
    const formatted = formatCurrency(convertedAmount, homeCurrency);
    const filename = getRenewalReminderFilename(sub);
    const icsContent = buildRenewalIcs(sub, effectiveDate, formatted);
    const res = await saveOrShareTextFile({
      content: icsContent,
      filename,
      mimeType: 'text/calendar',
      uti: 'com.apple.ical.ics',
      dialogTitle: `Add ${sub.name} reminder to Calendar`,
    });
    const leadDays =
      typeof sub.reminderDaysBefore === 'number' &&
      Number.isFinite(sub.reminderDaysBefore)
        ? Math.max(1, Math.min(30, Math.round(sub.reminderDaysBefore)))
        : 3;

    if (!res.ok) {
      setIcsJustSaved(false);
      setReminderStatus({
        text: 'Couldn’t create the calendar file on this device.',
        tone: 'warning',
      });
      showToast({
        message: 'Couldn’t create the reminder file',
        tone: 'warning',
      });
      return;
    }

    setIcsJustSaved(true);
    if (icsTimerRef.current) clearTimeout(icsTimerRef.current);
    icsTimerRef.current = setTimeout(() => setIcsJustSaved(false), 2400);

    setReminderStatus({
      text:
        res.method === 'download'
          ? `Saved ${filename} · alerts ${leadDays}d before ${friendlyDate}`
          : `Calendar file ready · alerts ${leadDays}d before ${friendlyDate}`,
      tone: 'success',
    });
    showToast({
      message: res.method === 'download' ? 'Calendar alarm saved' : 'Reminder ready for Calendar',
      detail: `Alerts ${leadDays}d before ${friendlyDate}`,
      tone: 'success',
    });
  };

  const priceHike = (() => {
    if (sub.priceHistory.length < 2) return 0;
    const latest = sub.priceHistory[sub.priceHistory.length - 1];
    const previous = sub.priceHistory[sub.priceHistory.length - 2];
    const latestAmt = convertCurrency(latest.amount, latest.currency, sub.currency);
    const prevAmt = convertCurrency(previous.amount, previous.currency, sub.currency);
    return latestAmt - prevAmt;
  })();

  const statusMeta =
    sub.status === 'cancelled'
      ? {
          label: 'Cancelled',
          pillBg: colors.accentSoft,
          borderColor: colors.accentBorder,
          textColor: colors.accentDark,
        }
      : trialLive
      ? {
          label: 'Free trial',
          pillBg: colors.warningSoft,
          borderColor: colors.warningBorder,
          textColor: colors.warning,
        }
      : {
          label: 'Active',
          pillBg: colors.surfaceSubtle,
          borderColor: colors.border,
          textColor: colors.textSecondary,
        };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      {/* Frosted Header Bar */}
      <FrostedSurface
        variant="bar"
        borderEdges="bottom"
        style={styles.headerBar}
      >
        <View style={styles.headerInner}>
          <Pressable
            onPress={() => goBackOr()}
            hitSlop={6}
            style={({ pressed }) => [
              styles.headerBackBtn,
              { opacity: pressed ? 0.45 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <AppIcon name="chevron-back" size={24} color={colors.accent} />
            <Text style={[styles.headerBackText, { color: colors.accent }]}>
              Back
            </Text>
          </Pressable>

          <Text
            accessibilityRole="header"
            style={[
              styles.headerTitle,
              { color: colors.text, fontFamily: FONT_SANS },
            ]}
            numberOfLines={1}
          >
            {sub.name}
          </Text>

          <Button
            label="Edit"
            size="sm"
            variant="ghost"
            onPress={() => router.push(`/app/add?id=${sub.id}`)}
          />
        </View>
      </FrostedSurface>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Identity Surface with Integrated Hairline Metrics Strip */}
        <View
          style={[
            styles.heroCard,
            { backgroundColor: colors.surface },
            getCardElevation(isDark),
          ]}
        >
          <View style={styles.identityRow}>
            <ServiceBadge
              templateId={sub.templateId}
              name={sub.name}
              iconText={sub.iconText}
              color={sub.color}
              size={48}
            />
            <View style={styles.identityCopy}>
              <Text
                style={[
                  styles.subName,
                  { color: colors.text, fontFamily: FONT_SANS },
                ]}
              >
                {sub.name}
              </Text>
              <View style={styles.metaLine}>
                <Text
                  style={[styles.metaText, { color: colors.textSecondary }]}
                >
                  {category.label} · {sub.paymentMethod}
                </Text>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: statusMeta.pillBg,
                      borderColor: statusMeta.borderColor,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      { color: statusMeta.textColor },
                    ]}
                  >
                    {statusMeta.label}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <View
            style={[styles.metricsStrip, { borderTopColor: colors.divider }]}
          >
            <View style={styles.metricCol}>
              <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                Per bill
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[
                  styles.metricVal,
                  TABULAR_NUMS,
                  { color: colors.text, fontFamily: FONT_SANS },
                ]}
              >
                {formatCurrency(convertedAmount, homeCurrency)}
              </Text>
              <Text
                style={[
                  styles.metricSub,
                  TABULAR_NUMS,
                  { color: colors.textSecondary },
                ]}
              >
                {formatCycleLabel(sub.cycleUnit, sub.cycleCount)}
                {sub.currency !== homeCurrency
                  ? ` (${formatCurrency(sub.amount, sub.currency)})`
                  : ''}
              </Text>
            </View>

            <View
              style={[
                styles.vDivider,
                isCompact && styles.vDividerCompact,
                { backgroundColor: colors.divider },
              ]}
            />

            <View style={styles.metricCol}>
              <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                Yearly
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[
                  styles.metricVal,
                  TABULAR_NUMS,
                  { color: colors.text, fontFamily: FONT_SANS },
                ]}
              >
                {formatCurrency(yearlyHome, homeCurrency)}
              </Text>
              <Text
                style={[
                  styles.metricSub,
                  TABULAR_NUMS,
                  { color: colors.textSecondary },
                ]}
              >
                {formatCurrency(monthlyHome, homeCurrency)}/mo
              </Text>
            </View>

            <View
              style={[
                styles.vDivider,
                isCompact && styles.vDividerCompact,
                { backgroundColor: colors.divider },
              ]}
            />

            <View style={styles.metricCol}>
              <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                {sub.status === 'cancelled'
                  ? 'Cancelled'
                  : trialLive
                  ? 'Trial ends'
                  : 'Next charge'}
              </Text>
              <Text
                style={[
                  styles.metricValMono,
                  TABULAR_NUMS,
                  { color: colors.text, fontFamily: FONT_NUMERIC },
                ]}
              >
                {sub.status === 'cancelled'
                  ? sub.cancelledAt
                    ? formatFriendlyDate(sub.cancelledAt)
                    : '-'
                  : formatFriendlyDate(effectiveDate)}
              </Text>
              {sub.status === 'active' ? (
                <Text
                  style={[
                    styles.metricSub,
                    TABULAR_NUMS,
                    { color: colors.textSecondary },
                  ]}
                >
                  {formatCountdownLabel(daysUntil)}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        {/* Trial Guardian Alert Box */}
        {trialLive ? (
          <View
            style={[
              styles.trialBox,
              {
                borderColor: colors.warningBorder,
                backgroundColor: colors.warningSoft,
              },
            ]}
          >
            <View style={styles.trialMsgRow}>
              <SubtrakMascot mood="alert" size={40} />
              <View style={styles.trialCopy}>
                <Text
                  style={[
                    styles.trialTitle,
                    { color: colors.warning, fontFamily: FONT_SANS },
                  ]}
                >
                  Trial deadline approaching
                </Text>
                <Text
                  style={[
                    styles.trialText,
                    TABULAR_NUMS,
                    { color: colors.text },
                  ]}
                >
                  Ends {friendlyDate} · bills {formatCurrency(convertedAmount, homeCurrency)} if kept.
                </Text>
              </View>
            </View>
            <View style={styles.trialBtns}>
              <Button
                label="Keep paid plan"
                variant="secondary"
                size="sm"
                onPress={handleKeepPaid}
              />
              <Button
                label="Mark as cancelled"
                variant="destructive"
                size="sm"
                onPress={handleCancelSub}
              />
              <Button
                label={
                  icsJustSaved
                    ? 'Saved .ics'
                    : Platform.OS === 'web'
                    ? 'Set reminder (.ics)'
                    : 'Add to Calendar'
                }
                leftIcon={icsJustSaved ? 'checkmark' : 'calendar-outline'}
                variant="secondary"
                size="sm"
                onPress={() => void handleExportReminder()}
              />
            </View>
          </View>
        ) : sub.status === 'active' ? (
          <View
            style={[
              styles.reminderStrip,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            <View style={styles.reminderLeft}>
              <AppIcon
                name="notifications-outline"
                size={16}
                color={colors.accent}
              />
              <View style={styles.reminderTextWrap}>
                <Text style={[styles.reminderTitle, { color: colors.text }]}>
                  Renewal reminder
                </Text>
                <Text
                  style={[styles.reminderSub, { color: colors.textSecondary }]}
                >
                  {(() => {
                    const lead =
                      typeof sub.reminderDaysBefore === 'number' &&
                      Number.isFinite(sub.reminderDaysBefore)
                        ? Math.max(1, Math.min(30, Math.round(sub.reminderDaysBefore)))
                        : 3;
                    return `Alerts ${lead} ${lead === 1 ? 'day' : 'days'} before ${friendlyDate}`;
                  })()}
                </Text>
              </View>
            </View>
            <Button
              label={
                icsJustSaved
                  ? 'Saved .ics'
                  : Platform.OS === 'web'
                  ? 'Download .ics'
                  : 'Add to Calendar'
              }
              leftIcon={icsJustSaved ? 'checkmark' : 'calendar-outline'}
              variant="secondary"
              size="sm"
              onPress={() => void handleExportReminder()}
            />
          </View>
        ) : null}

        {reminderStatus ? (
          <View
            style={[
              styles.reminderBanner,
              {
                backgroundColor:
                  reminderStatus.tone === 'warning'
                    ? colors.warningSoft
                    : colors.accentSoft,
                borderColor:
                  reminderStatus.tone === 'warning'
                    ? colors.warningBorder
                    : colors.accentBorder,
              },
            ]}
            accessibilityLiveRegion="polite"
          >
            <AppIcon
              name={
                reminderStatus.tone === 'warning'
                  ? 'alert-circle-outline'
                  : 'checkmark-circle'
              }
              size={15}
              color={
                reminderStatus.tone === 'warning'
                  ? colors.warning
                  : colors.accent
              }
            />
            <Text
              style={[
                styles.reminderBannerText,
                {
                  color:
                    reminderStatus.tone === 'warning'
                      ? colors.warning
                      : colors.accentDark,
                },
              ]}
            >
              {reminderStatus.text}
            </Text>
          </View>
        ) : null}

        {/* Worth-It Check-In */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderOutside}>
            <Text
              style={[styles.outsideHeading, { color: colors.textSecondary }]}
            >
              Worth-it check-in
            </Text>
            <Text
              style={[
                styles.verdictText,
                {
                  fontFamily: FONT_NUMERIC,
                  color:
                    worthIt.verdict === 'great'
                      ? colors.accent
                      : worthIt.verdict === 'fair'
                      ? colors.textMuted
                      : colors.warning,
                },
              ]}
            >
              {worthIt.label}
            </Text>
          </View>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            <Text
              style={[
                styles.bodyText,
                TABULAR_NUMS,
                { color: colors.textSecondary },
              ]}
            >
              {worthIt.usesLast30Days === 0
                ? 'Tap below whenever you actually use this service to calculate cost per session.'
                : `${worthIt.usesLast30Days} ${
                    worthIt.usesLast30Days === 1 ? 'check-in' : 'check-ins'
                  } in 30 days · ${formatCurrency(
                    worthIt.costPerUse ?? 0,
                    homeCurrency
                  )} per use`}
            </Text>
            <Button
              label={useJustLogged ? 'Logged (+1)' : 'Log use (+1)'}
              leftIcon={useJustLogged ? 'checkmark' : undefined}
              variant="secondary"
              size="sm"
              onPress={handleLogUse}
              style={styles.selfStart}
            />
          </View>
        </View>

        {/* Cancel Assist */}
        <View style={styles.sectionBlock}>
          <Text
            style={[styles.outsideHeading, { color: colors.textSecondary }]}
          >
            Cancel assist
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            {sub.cancelSteps && sub.cancelSteps.length > 0 ? (
              <View style={styles.stepsList}>
                {sub.cancelSteps.map((stepText, idx) => (
                  <View key={`${idx}-${stepText}`} style={styles.stepRow}>
                    <View
                      style={[
                        styles.stepBadge,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.stepNum,
                          TABULAR_NUMS,
                          { color: colors.textSecondary, fontFamily: FONT_NUMERIC },
                        ]}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </Text>
                    </View>
                    <Text
                      style={[styles.stepText, { color: colors.textSecondary }]}
                    >
                      {stepText}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text
                style={[
                  styles.bodyText,
                  TABULAR_NUMS,
                  { color: colors.textSecondary },
                ]}
              >
                Open your billing settings or card portal to stop auto-renewal before{' '}
                {friendlyDate}.
              </Text>
            )}
            {sub.cancelUrl ? (
              <Button
                label="Open billing page"
                rightIcon="open-outline"
                variant="secondary"
                size="sm"
                onPress={handleOpenCancelLink}
                style={styles.selfStart}
              />
            ) : null}
          </View>
        </View>

        {/* Price History */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderOutside}>
            <Text
              style={[styles.outsideHeading, { color: colors.textSecondary }]}
            >
              Price history
            </Text>
            {priceHike > 0 ? (
              <Text
                style={[
                  styles.hikeText,
                  TABULAR_NUMS,
                  { color: colors.danger, fontFamily: FONT_NUMERIC },
                ]}
              >
                +{formatCurrency(priceHike, sub.currency)}
              </Text>
            ) : null}
          </View>
          <View
            style={[
              styles.groupedListCard,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            {sub.priceHistory.map((ph, idx) => (
              <React.Fragment key={ph.id}>
                {idx > 0 ? <HairlineDivider insetLeft={16} /> : null}
                <View style={styles.historyRow}>
                  <Text
                    style={[
                      styles.historyDate,
                      TABULAR_NUMS,
                      { color: colors.textSecondary, fontFamily: FONT_NUMERIC },
                    ]}
                  >
                    {formatFriendlyDate(ph.changedAt)}
                  </Text>
                  <Text
                    style={[
                      styles.historyAmt,
                      TABULAR_NUMS,
                      { color: colors.text },
                    ]}
                  >
                    {formatCurrency(ph.amount, ph.currency)}
                  </Text>
                </View>
              </React.Fragment>
            ))}
          </View>
        </View>

        {sub.notes ? (
          <View style={styles.sectionBlock}>
            <Text
              style={[styles.outsideHeading, { color: colors.textSecondary }]}
            >
              Notes
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface },
                getCardElevation(isDark),
              ]}
            >
              <Text style={[styles.bodyText, { color: colors.textSecondary }]}>
                {sub.notes}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Primary savings action. Subtrak can't cancel on the provider's side,
            so the copy says what the button really does. */}
        <View
          style={[
            styles.snipTicketCard,
            { backgroundColor: colors.surface },
            getCardElevation(isDark),
          ]}
        >
          <View style={styles.actionsWrap}>
            {sub.status === 'active' ? (
              <>
                <Text style={[styles.bodyText, { color: colors.textSecondary }]}>
                  Cancelled it with {sub.name}? Mark it here and Subtrak counts{' '}
                  <Text style={{ color: colors.accent, fontWeight: '600' }}>
                    {formatCurrency(yearlyHome, homeCurrency)} a year
                  </Text>{' '}
                  as kept.
                </Text>
                <Button
                  label="Mark as cancelled"
                  variant="accent"
                  size="lg"
                  onPress={handleCancelSub}
                />
              </>
            ) : (
              <Button
                label="Reactivate subscription"
                leftIcon="refresh"
                variant="accent"
                size="lg"
                onPress={handleReactivate}
              />
            )}
          </View>
        </View>

        {/* Quiet Separated Permanent Deletion Zone */}
        <View style={styles.dangerZone}>
          <Button
            label="Delete subscription permanently"
            leftIcon="trash-outline"
            variant="destructive-outline"
            size="md"
            onPress={() => setDeleteDialogVisible(true)}
            fullWidth
          />
        </View>
      </ScrollView>

      <CancelSuccessModal
        visible={cancelModalVisible}
        onClose={() => setCancelModalVisible(false)}
        onUndo={handleUndoCancel}
        name={sub.name}
        monthlySaved={monthlyHome}
        yearlySaved={yearlyHome}
        currency={homeCurrency}
      />

      <AlertDialog
        visible={deleteDialogVisible}
        title={`Delete ${sub.name}?`}
        description="This permanently deletes this subscription, its check-ins, and price history from this device."
        confirmLabel="Delete forever"
        cancelLabel="Keep"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteDialogVisible(false)}
      />

      <PlansSheet
        visible={plansVisible}
        reason={LIMIT_REACHED_MESSAGE}
        onClose={() => setPlansVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  headerBar: {
    height: 52,
  },
  headerInner: {
    flex: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerBackBtn: {
    minHeight: 44,
    marginLeft: -8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerBackText: {
    fontSize: 17,
    fontWeight: '400',
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  scrollContent: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 48,
    gap: 18,
  },
  heroCard: {
    borderRadius: RADIUS.outer,
    padding: 18,
    gap: 16,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  identityCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  subName: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.45,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaText: {
    fontSize: 13,
    fontWeight: '500',
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  metricsStrip: {
    borderTopWidth: 1,
    paddingTop: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  metricCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  vDivider: {
    width: 1,
    height: 44,
    marginHorizontal: 12,
  },
  vDividerCompact: {
    marginHorizontal: 7,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  metricVal: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
  metricValMono: {
    fontSize: 14,
    fontWeight: '600',
  },
  metricSub: {
    fontSize: 12,
  },
  trialBox: {
    borderRadius: RADIUS.outer,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  trialMsgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  trialCopy: {
    flex: 1,
    gap: 2,
  },
  trialTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  trialText: {
    fontSize: 13,
    lineHeight: 19,
  },
  trialBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  reminderStrip: {
    borderRadius: RADIUS.outer,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  reminderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  reminderTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  reminderTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  reminderSub: {
    fontSize: 12,
  },
  reminderBanner: {
    borderRadius: RADIUS.inner,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reminderBannerText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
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
  },
  verdictText: {
    fontSize: 11,
    fontWeight: '600',
  },
  hikeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    borderRadius: RADIUS.outer,
    padding: 16,
    gap: 12,
  },
  groupedListCard: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
  stepsList: {
    gap: 10,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNum: {
    fontSize: 11,
    fontWeight: '600',
  },
  stepText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    paddingTop: 1,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  historyDate: {
    fontSize: 13,
  },
  historyAmt: {
    fontSize: 14,
    fontWeight: '600',
  },
  snipTicketCard: {
    borderRadius: RADIUS.outer,
    padding: 16,
    gap: 14,
  },
  perforationLine: {
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
  },
  actionsWrap: {
    gap: 10,
  },
  dangerZone: {
    paddingTop: 2,
  },
  missingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  missingCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.modal,
    padding: 20,
  },
});
