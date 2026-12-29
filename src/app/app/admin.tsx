import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SubtrakMascot } from '../../components/SubtrakMascot';
import { AlertDialog } from '../../components/ui/AlertDialog';
import { AnimatedModalShell } from '../../components/ui/AnimatedModalShell';
import { AppIcon } from '../../components/ui/AppIcon';
import { Button } from '../../components/ui/Button';
import { DateField } from '../../components/ui/DateField';
import { FrostedSurface } from '../../components/ui/FrostedSurface';
import { ListRow, ListSection } from '../../components/ui/GroupedList';
import { SegmentedControl, type SegmentOption } from '../../components/ui/SegmentedControl';
import { HairlineDivider } from '../../components/ui/Surface';
import { PAYMENT_CONFIG } from '../../config/payments';
import { useToast } from '../../context/ToastContext';
import {
  adminPricesMatchConfig,
  filterAdminAccounts,
  filterCheckedPayments,
  paymentConfigToAdminPrices,
  QUICK_REJECTION_REASONS,
  summarizeAdminOverview,
  validateAdminPriceDraft,
  type AccountPlanFilter,
  type AdminPriceDraft,
  type CheckedPaymentFilter,
} from '../../lib/adminHelpers';
import {
  BackendError,
  getOwnerBackend,
  OWNER_SUPABASE_READY,
  type AdminOverviewSnapshot,
  type AdminPaymentRecord,
  type AdminSettings,
} from '../../lib/backend';
import { tapFeedback, successFeedback } from '../../lib/haptics';
import { addDaysToDate } from '../../lib/license';
import { formatFriendlyDate, getTodayLocalDateString } from '../../lib/money';
import { goBackOr } from '../../lib/navigation';
import { describePlanPrice, formatPeso, getOfferPrice, PLAN_NAMES } from '../../lib/payments';
import { useAccountStore } from '../../store/useAccountStore';
import { useSubscriptionStore } from '../../store/useSubscriptionStore';
import {
  FONT_NUMERIC,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  SWITCH_THUMB,
  TABULAR_NUMS,
  useTheme,
} from '../../theme/theme';

type AdminTab = 'waiting' | 'buyers' | 'history' | 'prices';

function timeLabel(iso: string): string {
  const date = new Date(iso);
  const today = getTodayLocalDateString();
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return day === today ? time : `${formatFriendlyDate(day, {}, today)}, ${time}`;
}

function draftFromSettings(settings: AdminSettings | null, today: string): AdminPriceDraft {
  const plus = settings ? settings.plus_monthly : PAYMENT_CONFIG.monthlyPrice.plus;
  const pro = settings ? settings.pro_monthly : PAYMENT_CONFIG.monthlyPrice.pro;
  const starts = settings?.offer_starts ?? '';
  const ends = settings?.offer_ends ?? '';
  const offerEnabled = Boolean(starts && ends && (settings?.offer_percent ?? 0) > 0);
  return {
    plus: String(plus),
    pro: String(pro),
    offerEnabled,
    offerPercent: String(
      settings && settings.offer_percent > 0
        ? settings.offer_percent
        : PAYMENT_CONFIG.launchOffer.percentOff || 40
    ),
    offerStarts: starts || today,
    offerEnds: ends || addDaysToDate(today, 14),
  };
}

/**
 * Mobile-first Owner Dashboard (`/app/admin`).
 *
 * Talks strictly to Supabase's `admin_overview`, `admin_decide_payment`, and
 * `admin_set_prices` RPCs — enforced by `private.is_admin()` in Postgres.
 * Zero secrets ship in the app; offline license key signing stays on the
 * owner's computer (`npm run admin`).
 */
export default function OwnerAdminScreen() {
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();
  const session = useAccountStore((s) => s.session);
  const supabaseSession = session?.backend === 'supabase' ? session : null;

  const [overviewState, setOverviewState] = useState<{
    token: string;
    data: AdminOverviewSnapshot;
  } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [deniedToken, setDeniedToken] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const overview =
    supabaseSession && overviewState?.token === supabaseSession.token
      ? overviewState.data
      : null;
  const accessDenied = Boolean(supabaseSession && deniedToken === supabaseSession.token);
  const loading = Boolean(
    OWNER_SUPABASE_READY && supabaseSession && !overview && !accessDenied && !loadError
  );

  const [activeTab, setActiveTab] = useState<AdminTab>('waiting');
  const [buyerFilter, setBuyerFilter] = useState<AccountPlanFilter>('all');
  const [buyerQuery, setBuyerQuery] = useState('');
  const [historyFilter, setHistoryFilter] = useState<CheckedPaymentFilter>('all');
  const [historyQuery, setHistoryQuery] = useState('');

  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminPaymentRecord | null>(null);
  const [rejectReason, setRejectReason] = useState<string>(QUICK_REJECTION_REASONS[0]);

  const today = getTodayLocalDateString();
  const [priceDraft, setPriceDraft] = useState<AdminPriceDraft>(() =>
    draftFromSettings(null, today)
  );
  const [priceDirty, setPriceDirty] = useState(false);
  const [priceSaving, setPriceSaving] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [signOutDialog, setSignOutDialog] = useState(false);

  const priceDirtyRef = useRef(priceDirty);
  useEffect(() => {
    priceDirtyRef.current = priceDirty;
  }, [priceDirty]);

  const loadOverviewData = useCallback(async (tokenStr: string) => {
    const backend = getOwnerBackend();
    if (!backend) return;
    try {
      const next = await backend.getAdminOverview(tokenStr);
      setOverviewState({ token: tokenStr, data: next });
      setDeniedToken(null);
      setLoadError(null);
      if (!priceDirtyRef.current) {
        setPriceDraft(draftFromSettings(next.settings, getTodayLocalDateString()));
      }
    } catch (err) {
      if (err instanceof BackendError && err.status === 403) {
        setOverviewState(null);
        setDeniedToken(tokenStr);
        setLoadError(null);
      } else if (err instanceof BackendError && err.status === 401) {
        useAccountStore.getState().clear();
        useSubscriptionStore.getState().setAccountPlan(undefined);
        setOverviewState(null);
        setDeniedToken(null);
        setLoadError('Your owner sign-in expired. Sign in again.');
      } else {
        setLoadError(err instanceof Error ? err.message : 'Couldn’t load owner data.');
      }
    }
  }, []);

  const fetchOverview = useCallback(
    async (opts?: { silent?: boolean }) => {
      const token = useAccountStore.getState().session;
      if (!token || token.backend !== 'supabase') return;
      if (opts?.silent) setRefreshing(true);
      setLoadError(null);
      try {
        await loadOverviewData(token.token);
      } finally {
        setRefreshing(false);
      }
    },
    [loadOverviewData]
  );

  useEffect(() => {
    if (!supabaseSession || !OWNER_SUPABASE_READY) return undefined;
    let active = true;
    const tokenStr = supabaseSession.token;
    const backend = getOwnerBackend();
    if (!backend) return undefined;
    backend
      .getAdminOverview(tokenStr)
      .then((next) => {
        if (!active) return;
        setOverviewState({ token: tokenStr, data: next });
        setDeniedToken(null);
        setLoadError(null);
        if (!priceDirtyRef.current) {
          setPriceDraft(draftFromSettings(next.settings, getTodayLocalDateString()));
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof BackendError && err.status === 403) {
          setOverviewState(null);
          setDeniedToken(tokenStr);
          setLoadError(null);
        } else if (err instanceof BackendError && err.status === 401) {
          useAccountStore.getState().clear();
          useSubscriptionStore.getState().setAccountPlan(undefined);
          setOverviewState(null);
          setDeniedToken(null);
          setLoadError('Your owner sign-in expired. Sign in again.');
        } else {
          setLoadError(err instanceof Error ? err.message : 'Couldn’t load owner data.');
        }
      });
    return () => {
      active = false;
    };
  }, [supabaseSession]);

  // Poll gently while visible and signed in as the verified owner.
  useEffect(() => {
    if (!overview || !supabaseSession) return undefined;
    const isVisible = () =>
      typeof document === 'undefined' || document.visibilityState === 'visible';
    const interval = setInterval(() => {
      if (isVisible() && !rejectTarget) {
        void fetchOverview({ silent: true });
      }
    }, 20000);
    return () => clearInterval(interval);
  }, [overview, supabaseSession, rejectTarget, fetchOverview]);

  const summary = useMemo(
    () => (overview ? summarizeAdminOverview(overview) : null),
    [overview]
  );

  const pendingPayments = useMemo(
    () => (overview ? overview.payments.filter((p) => p.status === 'pending') : []),
    [overview]
  );

  const filteredBuyers = useMemo(
    () => (overview ? filterAdminAccounts(overview.accounts, buyerFilter, buyerQuery) : []),
    [overview, buyerFilter, buyerQuery]
  );

  const filteredHistory = useMemo(
    () => (overview ? filterCheckedPayments(overview.payments, historyFilter, historyQuery) : []),
    [overview, historyFilter, historyQuery]
  );

  const pricesMatch = useMemo(
    () => (overview ? adminPricesMatchConfig(overview.settings, PAYMENT_CONFIG) : true),
    [overview]
  );

  const tabOptions = useMemo<readonly SegmentOption<AdminTab>[]>(
    () => [
      { key: 'waiting', label: 'Waiting', count: summary?.pendingCount },
      { key: 'buyers', label: 'Buyers' },
      { key: 'history', label: 'History' },
      { key: 'prices', label: 'Prices' },
    ],
    [summary?.pendingCount]
  );

  const handleCopyRef = async (reference: string) => {
    tapFeedback();
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(reference);
        showToast({ message: 'Reference copied', detail: reference, tone: 'success' });
      } catch {
        showToast({ message: 'Copy manually', detail: reference, tone: 'info' });
      }
      return;
    }
    try {
      await Share.share({ message: reference });
    } catch {
      // User dismissed share sheet.
    }
  };

  const handleApprove = async (payment: AdminPaymentRecord) => {
    const backend = getOwnerBackend();
    if (!backend || !supabaseSession || busyPaymentId) return;
    setBusyPaymentId(payment.id);
    try {
      await backend.decidePayment(supabaseSession.token, payment.id, 'approve');
      successFeedback();
      showToast({
        message: `${PLAN_NAMES[payment.plan]} is on`,
        detail: payment.email ?? undefined,
        tone: 'success',
      });
      await fetchOverview({ silent: true });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Couldn’t approve payment.',
        tone: 'warning',
      });
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleConfirmReject = async () => {
    const backend = getOwnerBackend();
    const target = rejectTarget;
    if (!backend || !supabaseSession || !target || busyPaymentId) return;
    setBusyPaymentId(target.id);
    try {
      const reason = rejectReason.trim().slice(0, 140) || QUICK_REJECTION_REASONS[0];
      await backend.decidePayment(supabaseSession.token, target.id, 'reject', reason);
      setRejectTarget(null);
      showToast({
        message: 'Payment rejected',
        detail: target.email ?? undefined,
        tone: 'info',
      });
      await fetchOverview({ silent: true });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Couldn’t reject payment.',
        tone: 'warning',
      });
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleSyncAppPrices = async () => {
    const backend = getOwnerBackend();
    if (!backend || !supabaseSession || priceSaving) return;
    setPriceSaving(true);
    setPriceError(null);
    try {
      const updated = await backend.setAdminPrices(
        supabaseSession.token,
        paymentConfigToAdminPrices(PAYMENT_CONFIG)
      );
      setPriceDraft(draftFromSettings(updated, getTodayLocalDateString()));
      setPriceDirty(false);
      successFeedback();
      showToast({ message: 'Supabase prices synced with app', tone: 'success' });
      await fetchOverview({ silent: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Couldn’t sync prices.';
      setPriceError(msg);
      showToast({ message: msg, tone: 'warning' });
    } finally {
      setPriceSaving(false);
    }
  };

  const handleSavePrices = async () => {
    const backend = getOwnerBackend();
    if (!backend || !supabaseSession || priceSaving) return;
    const checked = validateAdminPriceDraft(priceDraft);
    if (checked.error || !checked.values) {
      setPriceError(checked.error ?? 'Check your prices.');
      return;
    }
    setPriceSaving(true);
    setPriceError(null);
    try {
      const updated = await backend.setAdminPrices(supabaseSession.token, checked.values);
      setPriceDraft(draftFromSettings(updated, getTodayLocalDateString()));
      setPriceDirty(false);
      successFeedback();
      showToast({ message: 'Live Supabase prices updated', tone: 'success' });
      await fetchOverview({ silent: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Couldn’t save prices.';
      setPriceError(msg);
    } finally {
      setPriceSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSignOutDialog(false);
    const token = supabaseSession?.token;
    useAccountStore.getState().clear();
    useSubscriptionStore.getState().setAccountPlan(undefined);
    setOverviewState(null);
    setDeniedToken(null);
    if (token) {
      await getOwnerBackend()?.signOut(token).catch(() => undefined);
    }
    showToast({ message: 'Signed out', tone: 'info' });
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <FrostedSurface variant="bar" borderEdges="bottom" style={styles.headerBar}>
        <View style={styles.headerInner}>
          <Pressable
            onPress={() => goBackOr('/app/settings')}
            hitSlop={6}
            style={({ pressed }) => [styles.headerBackBtn, { opacity: pressed ? 0.45 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <AppIcon name="chevron-back" size={24} color={colors.accent} />
            <Text style={[styles.headerBackText, { color: colors.accent }]}>Back</Text>
          </Pressable>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
            Owner
          </Text>
          <View style={styles.headerRight}>
            {overview ? (
              <Pressable
                onPress={() => void fetchOverview({ silent: true })}
                disabled={refreshing}
                style={({ pressed }) => [
                  styles.refreshBtn,
                  { opacity: refreshing ? 0.45 : pressed ? 0.55 : 1 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Refresh buyer data"
              >
                <AppIcon name="refresh" size={20} color={colors.accent} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </FrostedSurface>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!OWNER_SUPABASE_READY ? (
          <View style={[styles.card, styles.pad, styles.stack, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Supabase isn’t connected yet</Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              Configure Supabase in src/config/backend.ts to manage buyers from your phone. On your computer, run npm run admin.
            </Text>
          </View>
        ) : !supabaseSession ? (
          <OwnerSignInForm notice={loadError} onSignedIn={() => void fetchOverview()} />
        ) : loading && !overview ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={colors.accent} size="large" />
            <Text style={[styles.body, { color: colors.textSecondary }]}>Checking owner access…</Text>
          </View>
        ) : accessDenied ? (
          <View style={[styles.card, styles.pad, styles.stack, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
            <View style={styles.deniedHeader}>
              <View style={[styles.iconTileLg, { backgroundColor: colors.warningSoft }]}>
                <AppIcon name="shield-checkmark-outline" size={22} color={colors.warning} />
              </View>
              <View style={styles.deniedText}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>Owner access only</Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>{supabaseSession.email}</Text>
              </View>
            </View>
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              This email isn’t listed as a Subtrak owner in Supabase. Only owner accounts in private.admins can view payments or change prices.
            </Text>
            <View style={styles.actionRow}>
              <Button
                label="Back"
                variant="secondary"
                size="md"
                style={styles.flex1}
                onPress={() => goBackOr('/app/settings')}
              />
              <Button
                label="Sign out"
                variant="primary"
                size="md"
                style={styles.flex1}
                onPress={() => void handleSignOut()}
              />
            </View>
          </View>
        ) : loadError && !overview ? (
          <View style={[styles.card, styles.pad, styles.stack, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Couldn’t reach Supabase</Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>{loadError}</Text>
            <Button label="Try again" variant="primary" size="md" onPress={() => void fetchOverview()} />
          </View>
        ) : overview && summary ? (
          <View style={styles.sectionStack}>
            {/* 3-Metric KPI Strip */}
            <View style={[styles.kpiCard, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
              <Pressable
                onPress={() => {
                  tapFeedback();
                  setActiveTab('waiting');
                }}
                accessibilityRole="button"
                accessibilityLabel={`${summary.pendingCount} waiting payments`}
                style={({ pressed }) => [styles.kpiCell, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Text
                  style={[
                    styles.kpiValue,
                    TABULAR_NUMS,
                    { color: summary.pendingCount > 0 ? colors.warning : colors.text },
                  ]}
                >
                  {summary.pendingCount}
                </Text>
                <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>Waiting</Text>
              </Pressable>

              <View style={[styles.kpiDivider, { backgroundColor: colors.divider }]} />

              <Pressable
                onPress={() => {
                  tapFeedback();
                  setBuyerFilter('paid');
                  setActiveTab('buyers');
                }}
                accessibilityRole="button"
                accessibilityLabel={`${summary.paidBuyersCount} active paid buyers`}
                style={({ pressed }) => [styles.kpiCell, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Text style={[styles.kpiValue, TABULAR_NUMS, { color: colors.accent }]}>
                  {summary.paidBuyersCount}
                </Text>
                <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>Paid plans</Text>
              </Pressable>

              <View style={[styles.kpiDivider, { backgroundColor: colors.divider }]} />

              <Pressable
                onPress={() => {
                  tapFeedback();
                  setBuyerFilter('all');
                  setActiveTab('buyers');
                }}
                accessibilityRole="button"
                accessibilityLabel={`${summary.totalAccounts} total accounts`}
                style={({ pressed }) => [styles.kpiCell, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Text style={[styles.kpiValue, TABULAR_NUMS, { color: colors.text }]}>
                  {summary.totalAccounts}
                </Text>
                <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>Accounts</Text>
              </Pressable>
            </View>

            {/* Price drift alert */}
            {!pricesMatch ? (
              <View style={[styles.card, styles.pad, styles.stack, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
                <View style={styles.alertRow}>
                  <View style={[styles.iconTileSm, { backgroundColor: colors.warningSoft }]}>
                    <AppIcon name="alert-circle-outline" size={18} color={colors.warning} />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={[styles.cardTitle, { color: colors.warning }]}>
                      Server prices need syncing
                    </Text>
                    <Text style={[styles.body, { color: colors.textSecondary }]}>
                      Signed-in buyers pay Supabase’s prices. Sync now so Supabase matches Plus{' '}
                      {formatPeso(PAYMENT_CONFIG.monthlyPrice.plus)} and Pro{' '}
                      {formatPeso(PAYMENT_CONFIG.monthlyPrice.pro)}.
                    </Text>
                  </View>
                </View>
                <Button
                  label={priceSaving ? 'Syncing…' : 'Sync app prices to Supabase'}
                  variant="primary"
                  size="md"
                  fullWidth
                  disabled={priceSaving}
                  onPress={() => void handleSyncAppPrices()}
                />
              </View>
            ) : null}

            {/* Tab Bar */}
            <SegmentedControl
              options={tabOptions}
              value={activeTab}
              onChange={(next) => {
                tapFeedback();
                setActiveTab(next);
              }}
              ariaLabel="Owner dashboard sections"
              fullWidth
            />

            {/* Tab 1: Waiting GCash Payments */}
            {activeTab === 'waiting' ? (
              <View style={styles.stack}>
                {pendingPayments.length === 0 ? (
                  <View
                    style={[
                      styles.card,
                      styles.emptyCard,
                      { backgroundColor: colors.surface },
                      getCardElevation(isDark),
                    ]}
                  >
                    <SubtrakMascot mood="calm" size={64} />
                    <Text style={[styles.cardTitle, { color: colors.text }]}>All caught up</Text>
                    <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                      No GCash payments are waiting. Check your GCash receipt history before approving new requests.
                    </Text>
                  </View>
                ) : (
                  pendingPayments.map((payment) => {
                    const busy = busyPaymentId === payment.id;
                    return (
                      <View
                        key={payment.id}
                        style={[
                          styles.card,
                          styles.pad,
                          styles.paymentCard,
                          { backgroundColor: colors.surface },
                          getCardElevation(isDark),
                        ]}
                      >
                        <View style={styles.paymentHeader}>
                          <View style={styles.flex1}>
                            <Text style={[styles.paymentAmount, TABULAR_NUMS, { color: colors.text }]}>
                              {PLAN_NAMES[payment.plan]} · {formatPeso(payment.amount)}
                            </Text>
                            <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>
                              {payment.email ?? 'Deleted account'}
                              {payment.firstMonth ? ' · First month' : ''}
                            </Text>
                          </View>
                          <Text style={[styles.timeText, TABULAR_NUMS, { color: colors.textSecondary }]}>
                            {timeLabel(payment.createdAt)}
                          </Text>
                        </View>

                        <View style={[styles.refBox, { backgroundColor: colors.surfaceSubtle }]}>
                          <View style={styles.flex1}>
                            <Text style={[styles.refLabel, { color: colors.textSecondary }]}>
                              GCash reference
                            </Text>
                            <Text
                              selectable
                              style={[styles.refValue, TABULAR_NUMS, { color: colors.text }]}
                            >
                              {payment.reference}
                            </Text>
                          </View>
                          <Button
                            label={Platform.OS === 'web' ? 'Copy' : 'Share'}
                            variant="secondary"
                            size="sm"
                            accessibilityLabel={`Copy reference ${payment.reference}`}
                            onPress={() => void handleCopyRef(payment.reference)}
                          />
                        </View>

                        <View style={styles.actionRow}>
                          <Button
                            label="Reject"
                            variant="secondary"
                            size="md"
                            style={styles.flex1}
                            disabled={Boolean(busyPaymentId)}
                            onPress={() => {
                              setRejectReason(QUICK_REJECTION_REASONS[0]);
                              setRejectTarget(payment);
                            }}
                          />
                          <Button
                            label={busy ? 'Approving…' : 'Approve'}
                            variant="primary"
                            size="md"
                            style={styles.flex1}
                            disabled={Boolean(busyPaymentId)}
                            onPress={() => void handleApprove(payment)}
                          />
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            ) : null}

            {/* Tab 2: Buyers */}
            {activeTab === 'buyers' ? (
              <View style={styles.stack}>
                <View style={[styles.searchField, { backgroundColor: isDark ? colors.surface : colors.surfaceStrong }]}>
                  <AppIcon name="search" size={18} color={colors.textSecondary} />
                  <TextInput
                    value={buyerQuery}
                    onChangeText={setBuyerQuery}
                    placeholder="Search buyer email"
                    placeholderTextColor={colors.textSecondary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.searchInput, { color: colors.text }]}
                    accessibilityLabel="Search buyer email"
                  />
                  {buyerQuery ? (
                    <Pressable
                      onPress={() => setBuyerQuery('')}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Clear search"
                    >
                      <AppIcon name="close-circle" size={18} color={colors.textSecondary} />
                    </Pressable>
                  ) : null}
                </View>

                <FilterChips
                  options={[
                    { key: 'all', label: `All (${summary.totalAccounts})` },
                    { key: 'paid', label: `Paid (${summary.paidBuyersCount})` },
                    { key: 'free', label: `Free (${summary.totalAccounts - summary.paidBuyersCount})` },
                  ]}
                  value={buyerFilter}
                  onChange={setBuyerFilter}
                />

                {filteredBuyers.length === 0 ? (
                  <View style={[styles.card, styles.pad, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
                    <Text style={[styles.body, { color: colors.textSecondary }]}>
                      {buyerQuery ? 'No buyer matches that search.' : 'No accounts in this view yet.'}
                    </Text>
                  </View>
                ) : (
                  <ListSection
                    footer="You see each buyer’s plan and when their list was last saved, never what subscriptions they track."
                  >
                    {filteredBuyers.map((account, idx) => (
                      <ListRow
                        key={`${account.email ?? 'deleted'}-${idx}`}
                        icon={account.grant ? 'sparkles-outline' : 'person-circle-outline'}
                        tone={account.grant ? 'accent' : 'neutral'}
                        title={account.email ?? 'Deleted account'}
                        subtitle={
                          account.grant
                            ? `Until ${formatFriendlyDate(account.grant.validUntil, {}, today)}${
                                account.listSavedAt ? ` · Saved ${timeLabel(account.listSavedAt)}` : ''
                              }`
                            : account.listSavedAt
                              ? `List saved ${timeLabel(account.listSavedAt)}`
                              : `Joined ${timeLabel(account.createdAt)}`
                        }
                        value={account.grant ? PLAN_NAMES[account.grant.plan] : 'Free'}
                      />
                    ))}
                  </ListSection>
                )}
              </View>
            ) : null}

            {/* Tab 3: Payment History */}
            {activeTab === 'history' ? (
              <View style={styles.stack}>
                <View style={[styles.searchField, { backgroundColor: isDark ? colors.surface : colors.surfaceStrong }]}>
                  <AppIcon name="search" size={18} color={colors.textSecondary} />
                  <TextInput
                    value={historyQuery}
                    onChangeText={setHistoryQuery}
                    placeholder="Search email or GCash ref"
                    placeholderTextColor={colors.textSecondary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.searchInput, { color: colors.text }]}
                    accessibilityLabel="Search checked payments"
                  />
                  {historyQuery ? (
                    <Pressable
                      onPress={() => setHistoryQuery('')}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Clear search"
                    >
                      <AppIcon name="close-circle" size={18} color={colors.textSecondary} />
                    </Pressable>
                  ) : null}
                </View>

                <FilterChips
                  options={[
                    { key: 'all', label: `All (${summary.approvedCount + summary.rejectedCount})` },
                    { key: 'approved', label: `Approved (${summary.approvedCount})` },
                    { key: 'rejected', label: `Rejected (${summary.rejectedCount})` },
                  ]}
                  value={historyFilter}
                  onChange={setHistoryFilter}
                />

                {filteredHistory.length === 0 ? (
                  <View style={[styles.card, styles.pad, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
                    <Text style={[styles.body, { color: colors.textSecondary }]}>
                      {historyQuery ? 'No checked payment matches that search.' : 'No checked payments yet.'}
                    </Text>
                  </View>
                ) : (
                  <ListSection
                    footer={
                      summary.approvedCount > 0
                        ? `${summary.approvedCount} approved · ${formatPeso(summary.approvedRevenuePhp)} total recorded.`
                        : undefined
                    }
                  >
                    {filteredHistory.slice(0, 50).map((payment) => (
                      <ListRow
                        key={payment.id}
                        icon={
                          payment.status === 'approved'
                            ? 'checkmark-circle-outline'
                            : 'alert-circle-outline'
                        }
                        tone={payment.status === 'approved' ? 'accent' : 'danger'}
                        title={`${PLAN_NAMES[payment.plan]} · ${formatPeso(payment.amount)}`}
                        subtitle={
                          payment.status === 'rejected' && payment.reason
                            ? `${payment.email ?? 'Deleted'} · ${payment.reason}`
                            : `${payment.email ?? 'Deleted'} · Ref ${payment.reference}`
                        }
                        value={
                          payment.status === 'approved' && payment.validUntil
                            ? `Until ${formatFriendlyDate(payment.validUntil, {}, today)}`
                            : 'Rejected'
                        }
                      />
                    ))}
                  </ListSection>
                )}
              </View>
            ) : null}

            {/* Tab 4: Live Supabase Prices */}
            {activeTab === 'prices' ? (
              <PriceEditorSection
                draft={priceDraft}
                saving={priceSaving}
                error={priceError}
                today={today}
                onChange={(next) => {
                  setPriceDraft(next);
                  setPriceDirty(true);
                  setPriceError(null);
                }}
                onSave={() => void handleSavePrices()}
                onSyncApp={() => void handleSyncAppPrices()}
              />
            ) : null}

            {/* Owner session & PC-only note */}
            <ListSection
              plain
              footer="Offline license keys and Trak’s voice stay securely on your computer via npm run admin."
            >
              <ListRow title="Signed in" value={supabaseSession.email} />
              <ListRow
                title="Sign out"
                destructive
                onPress={() => setSignOutDialog(true)}
              />
            </ListSection>
          </View>
        ) : null}
      </ScrollView>

      {/* Reject Payment Bottom Sheet */}
      <AnimatedModalShell
        visible={Boolean(rejectTarget)}
        onClose={() => !busyPaymentId && setRejectTarget(null)}
        dismissLabel="Close reject dialog"
        presentation="sheet"
      >
        {rejectTarget ? (
          <View style={styles.stack}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                Reject {formatPeso(rejectTarget.amount)}?
              </Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {rejectTarget.email ?? 'Deleted account'} · Ref {rejectTarget.reference}
              </Text>
            </View>

            <View
              style={[
                styles.sheetList,
                { backgroundColor: isDark ? colors.surfaceStrong : colors.surfaceSubtle },
              ]}
            >
              {QUICK_REJECTION_REASONS.map((reason, idx) => {
                const picked = rejectReason === reason;
                return (
                  <React.Fragment key={reason}>
                    {idx > 0 ? <HairlineDivider insetLeft={14} /> : null}
                    <Pressable
                      onPress={() => {
                        tapFeedback();
                        setRejectReason(reason);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: picked }}
                      style={({ pressed }) => [
                        styles.reasonRow,
                        { opacity: pressed ? 0.7 : 1 },
                      ]}
                    >
                      <Text style={[styles.reasonText, { color: colors.text }]}>{reason}</Text>
                      {picked ? <AppIcon name="checkmark" size={18} color={colors.accent} /> : null}
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Message shown to buyer</Text>
              <TextInput
                value={rejectReason}
                onChangeText={(text) => setRejectReason(text.slice(0, 140))}
                placeholder="Reason (optional)"
                placeholderTextColor={colors.textMuted}
                maxLength={140}
                multiline
                style={[
                  styles.sheetInput,
                  {
                    backgroundColor: isDark ? colors.surfaceStrong : colors.surfaceSubtle,
                    color: colors.text,
                  },
                ]}
                accessibilityLabel="Rejection reason"
              />
            </View>

            <View style={styles.actionRow}>
              <Button
                label="Cancel"
                variant="secondary"
                size="lg"
                style={styles.flex1}
                disabled={Boolean(busyPaymentId)}
                onPress={() => setRejectTarget(null)}
              />
              <Button
                label={busyPaymentId ? 'Rejecting…' : 'Reject payment'}
                variant="destructive-outline"
                size="lg"
                style={styles.flex1}
                disabled={Boolean(busyPaymentId)}
                onPress={() => void handleConfirmReject()}
              />
            </View>
          </View>
        ) : null}
      </AnimatedModalShell>

      <AlertDialog
        visible={signOutDialog}
        title="Sign out of Owner?"
        description="You can sign back in any time with a 6-digit email code."
        confirmLabel="Sign out"
        destructive
        onConfirm={() => void handleSignOut()}
        onCancel={() => setSignOutDialog(false)}
      />
    </SafeAreaView>
  );
}

function FilterChips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
    >
      {options.map((opt) => {
        const selected = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            onPress={() => {
              tapFeedback();
              onChange(opt.key);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: selected ? colors.accent : colors.surface,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                TABULAR_NUMS,
                { color: selected ? colors.onAccent : colors.text },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function PriceEditorSection({
  draft,
  saving,
  error,
  today,
  onChange,
  onSave,
  onSyncApp,
}: {
  draft: AdminPriceDraft;
  saving: boolean;
  error: string | null;
  today: string;
  onChange: (next: AdminPriceDraft) => void;
  onSave: () => void;
  onSyncApp: () => void;
}) {
  const { colors, isDark } = useTheme();
  const plusNum = Number(draft.plus) || 0;
  const proNum = Number(draft.pro) || 0;
  const pctNum = Number(draft.offerPercent) || 0;
  const offerReady =
    draft.offerEnabled &&
    pctNum >= 1 &&
    pctNum <= 90 &&
    Boolean(draft.offerStarts) &&
    Boolean(draft.offerEnds) &&
    draft.offerEnds >= draft.offerStarts;

  const previewLine = (monthly: number) => {
    if (monthly <= 0) return 'Not on sale';
    return describePlanPrice({
      monthly,
      firstMonth: offerReady ? getOfferPrice(monthly, pctNum) : null,
    });
  };

  return (
    <View style={styles.sectionStack}>
      <ListSection
        plain
        header="Live Supabase prices"
        footer="Changes apply to signed-in buyers right away. If you change monthly prices here, also update src/config/payments.ts before deploying."
      >
        <View style={styles.formRow}>
          <Text style={[styles.formLabel, { color: colors.text }]}>Plus monthly</Text>
          <View style={styles.pesoWrap}>
            <Text style={[styles.pesoSign, { color: colors.textSecondary }]}>₱</Text>
            <TextInput
              value={draft.plus}
              onChangeText={(text) => onChange({ ...draft, plus: text.replace(/\D/g, '').slice(0, 6) })}
              keyboardType="number-pad"
              placeholder="49"
              placeholderTextColor={colors.textMuted}
              style={[styles.numInput, TABULAR_NUMS, { color: colors.text }]}
              accessibilityLabel="Plus monthly price in pesos"
            />
          </View>
        </View>

        <View style={styles.formRow}>
          <Text style={[styles.formLabel, { color: colors.text }]}>Pro monthly</Text>
          <View style={styles.pesoWrap}>
            <Text style={[styles.pesoSign, { color: colors.textSecondary }]}>₱</Text>
            <TextInput
              value={draft.pro}
              onChangeText={(text) => onChange({ ...draft, pro: text.replace(/\D/g, '').slice(0, 6) })}
              keyboardType="number-pad"
              placeholder="99"
              placeholderTextColor={colors.textMuted}
              style={[styles.numInput, TABULAR_NUMS, { color: colors.text }]}
              accessibilityLabel="Pro monthly price in pesos"
            />
          </View>
        </View>

        <ListRow
          title="Launch offer"
          subtitle={draft.offerEnabled ? 'First-time buyers get a discount' : 'Off'}
          accessory={
            <Switch
              value={draft.offerEnabled}
              onValueChange={(enabled) =>
                onChange({
                  ...draft,
                  offerEnabled: enabled,
                  offerStarts: draft.offerStarts || today,
                  offerEnds: draft.offerEnds || addDaysToDate(today, 14),
                })
              }
              trackColor={{ false: colors.borderStrong, true: colors.accent }}
              thumbColor={SWITCH_THUMB}
              {...(Platform.OS === 'web' ? ({ activeThumbColor: SWITCH_THUMB } as object) : {})}
              accessibilityLabel="Toggle launch offer"
            />
          }
        />

        {draft.offerEnabled ? (
          <>
            <View style={styles.formRow}>
              <Text style={[styles.formLabel, { color: colors.text }]}>First month off</Text>
              <View style={styles.pesoWrap}>
                <TextInput
                  value={draft.offerPercent}
                  onChangeText={(text) =>
                    onChange({ ...draft, offerPercent: text.replace(/\D/g, '').slice(0, 2) })
                  }
                  keyboardType="number-pad"
                  placeholder="40"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.numInput, TABULAR_NUMS, { color: colors.text }]}
                  accessibilityLabel="Launch offer percent off"
                />
                <Text style={[styles.pesoSign, { color: colors.textSecondary }]}>%</Text>
              </View>
            </View>

            <View style={styles.dateRow}>
              <Text style={[styles.formLabel, { color: colors.text }]}>Starts</Text>
              <View style={styles.datePickerWrap}>
                <DateField
                  value={draft.offerStarts}
                  onChange={(next) => {
                    const ends =
                      !draft.offerEnds || draft.offerEnds < next
                        ? addDaysToDate(next, 14)
                        : draft.offerEnds;
                    onChange({ ...draft, offerStarts: next, offerEnds: ends });
                  }}
                  accessibilityLabel="Offer start date"
                />
              </View>
            </View>

            <View style={styles.dateRow}>
              <Text style={[styles.formLabel, { color: colors.text }]}>Ends</Text>
              <View style={styles.datePickerWrap}>
                <DateField
                  value={draft.offerEnds}
                  minimumDate={draft.offerStarts}
                  onChange={(next) => onChange({ ...draft, offerEnds: next })}
                  accessibilityLabel="Offer end date"
                />
              </View>
            </View>
          </>
        ) : null}
      </ListSection>

      {/* Live Preview */}
      <View style={[styles.card, styles.pad, styles.stack, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
        <Text style={[styles.previewHeading, { color: colors.textSecondary }]}>
          What signed-in buyers pay
        </Text>
        <View style={styles.previewRow}>
          <Text style={[styles.previewPlan, { color: colors.text }]}>Plus</Text>
          <Text style={[styles.previewPrice, TABULAR_NUMS, { color: colors.textSecondary }]}>
            {previewLine(plusNum)}
          </Text>
        </View>
        <HairlineDivider />
        <View style={styles.previewRow}>
          <Text style={[styles.previewPlan, { color: colors.text }]}>Pro</Text>
          <Text style={[styles.previewPrice, TABULAR_NUMS, { color: colors.textSecondary }]}>
            {previewLine(proNum)}
          </Text>
        </View>
        {offerReady ? (
          <Text style={[styles.meta, { color: colors.accent }]}>
            Runs {formatFriendlyDate(draft.offerStarts, {}, today)} through{' '}
            {formatFriendlyDate(draft.offerEnds, {}, today)}
          </Text>
        ) : null}
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={[styles.body, { color: colors.danger }]}>
          {error}
        </Text>
      ) : null}

      <View style={styles.stack}>
        <Button
          label={saving ? 'Saving…' : 'Save to Supabase'}
          variant="primary"
          size="lg"
          fullWidth
          disabled={saving}
          onPress={onSave}
        />
        <Button
          label="Match app prices"
          variant="secondary"
          size="md"
          fullWidth
          disabled={saving}
          onPress={onSyncApp}
        />
      </View>
    </View>
  );
}

function OwnerSignInForm({
  notice,
  onSignedIn,
}: {
  notice: string | null;
  onSignedIn: () => void;
}) {
  const { colors, isDark } = useTheme();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      const backend = getOwnerBackend();
      if (!backend) throw new Error('Supabase isn’t configured.');
      await backend.requestCode(email.trim());
      setStep('code');
      setCode('');
    });

  const signIn = () =>
    run(async () => {
      const backend = getOwnerBackend();
      if (!backend) throw new Error('Supabase isn’t configured.');
      const result = await backend.verifyCode(email.trim(), code.trim());
      useAccountStore.getState().signIn({
        email: result.email,
        accountId: result.accountId,
        token: result.token,
        backend: 'supabase',
      });
      onSignedIn();
    });

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.surface, color: colors.text },
    getCardElevation(isDark),
  ];

  return (
    <View style={styles.stack}>
      <View style={styles.intro}>
        <Text style={[styles.title, { color: colors.text }]}>Owner dashboard</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Sign in with your owner email to check GCash payments, view buyers, and sync server prices from your phone.
        </Text>
      </View>

      {notice && !error ? (
        <Text style={[styles.body, { color: colors.warning }]}>{notice}</Text>
      ) : null}

      {step === 'email' ? (
        <View style={styles.stack}>
          <Text style={[styles.label, { color: colors.text }]}>Owner email</Text>
          <TextInput
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setError(null);
            }}
            placeholder="owner@example.com"
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={() => email.trim() && void sendCode()}
            accessibilityLabel="Owner email"
            style={inputStyle}
          />
          {error ? (
            <Text accessibilityRole="alert" style={[styles.body, { color: colors.danger }]}>
              {error}
            </Text>
          ) : null}
          <Button
            label={busy ? 'Sending…' : 'Send code'}
            variant="primary"
            size="lg"
            fullWidth
            disabled={busy || !email.trim()}
            onPress={() => void sendCode()}
          />
        </View>
      ) : (
        <View style={styles.stack}>
          <Text style={[styles.label, { color: colors.text }]}>
            Code sent to {email.trim()}
          </Text>
          <TextInput
            value={code}
            onChangeText={(text) => {
              setCode(text.replace(/\D/g, '').slice(0, 6));
              setError(null);
            }}
            placeholder="6-digit code"
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            returnKeyType="done"
            onSubmitEditing={() => code.length === 6 && void signIn()}
            accessibilityLabel="Sign-in code"
            style={[...inputStyle, code ? styles.codeInput : null]}
          />
          {error ? (
            <Text accessibilityRole="alert" style={[styles.body, { color: colors.danger }]}>
              {error}
            </Text>
          ) : null}
          <Button
            label={busy ? 'Signing in…' : 'Sign in'}
            variant="primary"
            size="lg"
            fullWidth
            disabled={busy || code.length !== 6}
            onPress={() => void signIn()}
          />
          <View style={styles.inlineBtns}>
            <Button
              label="Send a new code"
              variant="ghost"
              size="sm"
              disabled={busy}
              onPress={() => void sendCode()}
            />
            <Button
              label="Use another email"
              variant="ghost"
              size="sm"
              disabled={busy}
              onPress={() => {
                setStep('email');
                setError(null);
              }}
            />
          </View>
        </View>
      )}

      <Text style={[styles.fine, { color: colors.textSecondary }]}>
        Protected by Supabase. Only emails listed in private.admins can view payments or change prices. Offline license keys stay on your computer (npm run admin).
      </Text>
    </View>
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
    minWidth: 76,
    marginLeft: -8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerBackText: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: FONT_SANS,
  },
  headerRight: {
    minWidth: 76,
    alignItems: 'flex-end',
  },
  refreshBtn: {
    width: 44,
    height: 44,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 56,
  },
  loadingWrap: {
    paddingVertical: 56,
    alignItems: 'center',
    gap: 12,
  },
  sectionStack: {
    gap: 18,
  },
  stack: {
    gap: 12,
  },
  flex1: {
    flex: 1,
    minWidth: 0,
  },
  intro: {
    gap: 6,
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  card: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  pad: {
    padding: 16,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 22,
    fontFamily: FONT_SANS,
  },
  body: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  meta: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    paddingHorizontal: 4,
    fontFamily: FONT_SANS,
  },
  fine: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 4,
    paddingTop: 8,
    fontFamily: FONT_SANS,
  },
  input: {
    minHeight: 50,
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  codeInput: {
    fontSize: 22,
    letterSpacing: 4,
    fontFamily: FONT_NUMERIC,
    ...TABULAR_NUMS,
  },
  inlineBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 4,
  },
  deniedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  deniedText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  iconTileLg: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconTileSm: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  kpiCard: {
    borderRadius: RADIUS.outer,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingVertical: 14,
  },
  kpiCell: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    gap: 2,
  },
  kpiDivider: {
    width: StyleSheet.hairlineWidth,
    marginVertical: 6,
  },
  kpiValue: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
    fontFamily: FONT_NUMERIC,
  },
  kpiLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
  emptyCard: {
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyBody: {
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 320,
    fontFamily: FONT_SANS,
  },
  paymentCard: {
    gap: 14,
  },
  paymentHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  paymentAmount: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    fontFamily: FONT_NUMERIC,
  },
  timeText: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_NUMERIC,
  },
  refBox: {
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  refLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: FONT_SANS,
  },
  refValue: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: 0.4,
    fontFamily: FONT_NUMERIC,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchField: {
    height: 44,
    borderRadius: RADIUS.control,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    paddingVertical: 6,
    fontFamily: FONT_SANS,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
    fontFamily: FONT_SANS,
  },
  formRow: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  dateRow: {
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  datePickerWrap: {
    minWidth: 168,
    maxWidth: 210,
    flexShrink: 0,
  },
  formLabel: {
    flexShrink: 0,
    fontSize: 17,
    lineHeight: 22,
    fontFamily: FONT_SANS,
  },
  pesoWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexShrink: 0,
    gap: 2,
  },
  pesoSign: {
    fontSize: 17,
    fontFamily: FONT_NUMERIC,
  },
  numInput: {
    width: 84,
    minHeight: 40,
    fontSize: 17,
    fontWeight: '500',
    textAlign: 'right',
    fontFamily: FONT_NUMERIC,
    paddingHorizontal: 4,
  },
  previewHeading: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: FONT_SANS,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  previewPlan: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  previewPrice: {
    flex: 1,
    textAlign: 'right',
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONT_NUMERIC,
  },
  sheetHeader: {
    gap: 2,
  },
  sheetTitle: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  sheetList: {
    borderRadius: RADIUS.control,
    overflow: 'hidden',
  },
  reasonRow: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  reasonText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  inputGroup: {
    gap: 6,
  },
  sheetInput: {
    minHeight: 64,
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
    fontFamily: FONT_SANS,
  },
});
