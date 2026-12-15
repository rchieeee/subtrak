import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProPreviewModal } from '../../../components/ProPreviewModal';
import { ServiceBadge } from '../../../components/ServiceBadge';
import { AppIcon } from '../../../components/ui/AppIcon';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { HairlineDivider } from '../../../components/ui/Surface';
import { CATEGORY_LIST } from '../../../data/categories';
import {
  canAddActiveSubscription,
  FREE_ACTIVE_LIMIT,
  isPro,
} from '../../../lib/entitlements';
import { formatSlotCapacity } from '../../../lib/rollingMath';
import {
  convertCurrency,
  formatCountdownLabel,
  formatCurrency,
  formatCycleLabel,
  getDaysUntil,
  getNextBillingDate,
  normalizeToMonthly,
} from '../../../lib/money';
import { useSubscriptionStore } from '../../../store/useSubscriptionStore';
import { useIsHydrated, useReducedMotion } from '../../../theme/motion';
import {
  FONT_MONO,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../../../theme/theme';
import type { CategoryId } from '../../../types/subscription';

type StatusFilter = 'active' | 'trials' | 'cancelled';
type SortMode = 'soonest' | 'price' | 'name';

export default function SubscriptionsScreen() {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const reducedMotion = useReducedMotion();
  const isDesktop = hydrated && Platform.OS === 'web' && width >= 1024;

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const entitlement = useSubscriptionStore((s) => s.entitlement);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>(
    'all'
  );
  const [sortMode, setSortMode] = useState<SortMode>('soonest');
  const [proModalVisible, setProModalVisible] = useState(false);
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);
  const [hoveredChipId, setHoveredChipId] = useState<string | null>(null);
  const [sortHovered, setSortHovered] = useState(false);

  const statusCounts = useMemo(() => {
    let active = 0;
    let trials = 0;
    let cancelled = 0;
    for (const sub of subscriptions) {
      if (sub.status === 'active') {
        active += 1;
        if (sub.isTrial) trials += 1;
      } else if (sub.status === 'cancelled') {
        cancelled += 1;
      }
    }
    return { active, trials, cancelled };
  }, [subscriptions]);
  const activeCount = statusCounts.active;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    const list = subscriptions.filter((sub) => {
      if (statusFilter === 'active' && sub.status !== 'active') return false;
      if (
        statusFilter === 'trials' &&
        !(sub.status === 'active' && sub.isTrial)
      ) {
        return false;
      }
      if (statusFilter === 'cancelled' && sub.status !== 'cancelled') {
        return false;
      }
      if (categoryFilter !== 'all' && sub.categoryId !== categoryFilter) {
        return false;
      }
      if (q && !sub.name.toLowerCase().includes(q)) return false;
      return true;
    });

    return list.sort((a, b) => {
      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'price') {
        const aMo = normalizeToMonthly(
          convertCurrency(a.amount, a.currency, homeCurrency),
          a.cycleUnit,
          a.cycleCount
        );
        const bMo = normalizeToMonthly(
          convertCurrency(b.amount, b.currency, homeCurrency),
          b.cycleUnit,
          b.cycleCount
        );
        return bMo - aMo;
      }
      const aDate =
        a.isTrial && a.trialEndsAt
          ? a.trialEndsAt
          : getNextBillingDate(a.nextBillingDate, a.cycleUnit, a.cycleCount);
      const bDate =
        b.isTrial && b.trialEndsAt
          ? b.trialEndsAt
          : getNextBillingDate(b.nextBillingDate, b.cycleUnit, b.cycleCount);
      return aDate.localeCompare(bDate);
    });
  }, [
    subscriptions,
    search,
    statusFilter,
    categoryFilter,
    sortMode,
    homeCurrency,
  ]);

  const filteredMonthlyTotal = useMemo(
    () =>
      filtered.reduce((sum, sub) => {
        const converted = convertCurrency(
          sub.amount,
          sub.currency,
          homeCurrency
        );
        return (
          sum + normalizeToMonthly(converted, sub.cycleUnit, sub.cycleCount)
        );
      }, 0),
    [filtered, homeCurrency]
  );

  const handleAddPress = () => {
    if (!canAddActiveSubscription(activeCount, entitlement)) {
      setProModalVisible(true);
      return;
    }
    router.push('/app/add');
  };

  const userIsPro = isPro(entitlement);
  const capacity = formatSlotCapacity(activeCount, FREE_ACTIVE_LIMIT);
  const hasActiveFilter =
    search.trim().length > 0 || categoryFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('all');
  };

  const renderCategoryChips = () => (
    <>
      <Pressable
        onPress={() => setCategoryFilter('all')}
        onHoverIn={() => setHoveredChipId('all')}
        onHoverOut={() =>
          setHoveredChipId((curr) => (curr === 'all' ? null : curr))
        }
        accessibilityRole="button"
        accessibilityState={{ selected: categoryFilter === 'all' }}
        style={({ pressed }) => [
          styles.catChip,
          {
            backgroundColor:
              categoryFilter === 'all'
                ? colors.inverseBg
                : hoveredChipId === 'all'
                ? colors.surfaceHover
                : colors.surface,
            borderColor:
              categoryFilter === 'all'
                ? colors.inverseBg
                : hoveredChipId === 'all'
                ? colors.borderStrong
                : colors.border,
            transform: pressed && !reducedMotion ? [{ scale: 0.97 }] : undefined,
          },
        ]}
      >
        <Text
          style={[
            styles.catChipText,
            {
              color:
                categoryFilter === 'all' ? colors.inverseText : colors.text,
            },
          ]}
        >
          All
        </Text>
      </Pressable>
      {CATEGORY_LIST.map((cat) => {
        const active = categoryFilter === cat.id;
        const hovered = hoveredChipId === cat.id;
        return (
          <Pressable
            key={cat.id}
            onPress={() => setCategoryFilter(cat.id)}
            onHoverIn={() => setHoveredChipId(cat.id)}
            onHoverOut={() =>
              setHoveredChipId((curr) => (curr === cat.id ? null : curr))
            }
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.catChip,
              {
                backgroundColor: active
                  ? colors.inverseBg
                  : hovered
                  ? colors.surfaceHover
                  : colors.surface,
                borderColor: active
                  ? colors.inverseBg
                  : hovered
                  ? colors.borderStrong
                  : colors.border,
                transform:
                  pressed && !reducedMotion ? [{ scale: 0.97 }] : undefined,
              },
            ]}
          >
            <Text
              style={[
                styles.catChipText,
                { color: active ? colors.inverseText : colors.text },
              ]}
            >
              {cat.label}
            </Text>
          </Pressable>
        );
      })}
    </>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.bg }]}
      edges={isDesktop ? [] : ['top']}
    >
      <View
        style={[
          styles.container,
          { paddingTop: isDesktop ? 76 : 14 },
        ]}
      >
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                { color: colors.text, fontFamily: FONT_SANS },
              ]}
            >
              Subscriptions
            </Text>
            <View
              style={[
                styles.slotBadge,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.slotCount,
                  TABULAR_NUMS,
                  { color: colors.textSecondary, fontFamily: FONT_MONO },
                ]}
              >
                {userIsPro
                  ? `${activeCount} active`
                  : `${activeCount}/${FREE_ACTIVE_LIMIT} free`}
              </Text>
            </View>
          </View>
          {!isDesktop ? (
            <Button
              label="New"
              leftIcon="add"
              size="sm"
              variant="primary"
              onPress={handleAddPress}
            />
          ) : filtered.length > 0 ? (
            <Text
              style={[
                styles.headerSummary,
                TABULAR_NUMS,
                { color: colors.textSecondary },
              ]}
            >
              {formatCurrency(filteredMonthlyTotal, homeCurrency)}/mo
            </Text>
          ) : null}
        </View>

        {/* Tailored Search + Sort Toolbar */}
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            <AppIcon name="search" size={15} color={colors.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search subscriptions"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Search subscriptions"
              style={[styles.searchInput, { color: colors.text }]}
            />
            {search ? (
              <Pressable
                onPress={() => setSearch('')}
                hitSlop={6}
                style={styles.clearBtn}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <AppIcon name="close" size={14} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={() =>
              setSortMode((prev) =>
                prev === 'soonest'
                  ? 'price'
                  : prev === 'price'
                  ? 'name'
                  : 'soonest'
              )
            }
            onHoverIn={() => setSortHovered(true)}
            onHoverOut={() => setSortHovered(false)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={`Sort by ${
              sortMode === 'soonest'
                ? 'soonest charge'
                : sortMode === 'price'
                ? 'highest price'
                : 'alphabetical A to Z'
            }. Tap to cycle`}
            style={({ pressed }) => [
              styles.sortBtn,
              getCardElevation(isDark),
              {
                backgroundColor: sortHovered
                  ? colors.surfaceHover
                  : colors.surface,
                borderColor: sortHovered ? colors.borderStrong : colors.border,
                transform: pressed ? [{ scale: 0.98 }] : undefined,
              },
            ]}
          >
            <AppIcon
              name="swap-vertical"
              size={14}
              color={colors.textSecondary}
            />
            <Text style={[styles.sortText, { color: colors.text }]}>
              {sortMode === 'soonest'
                ? 'Soonest'
                : sortMode === 'price'
                ? 'Price'
                : 'A–Z'}
            </Text>
          </Pressable>
        </View>

        {!userIsPro && activeCount > 0 ? (
          <View
            style={[
              styles.capacityTrack,
              { backgroundColor: colors.surfaceStrong },
            ]}
            accessibilityRole="progressbar"
            accessibilityValue={{
              min: 0,
              max: FREE_ACTIVE_LIMIT,
              now: Math.min(activeCount, FREE_ACTIVE_LIMIT),
            }}
          >
            <View
              style={[
                styles.capacityFill,
                {
                  width: `${Math.round(capacity.ratio * 100)}%`,
                  backgroundColor:
                    capacity.tone === 'full'
                      ? colors.danger
                      : capacity.tone === 'warn'
                      ? colors.warning
                      : colors.accent,
                },
              ]}
            />
          </View>
        ) : null}

        {/* Gliding Segmented Status Control with Live Counts */}
        <SegmentedControl
          options={[
            { key: 'active', label: 'Active', count: statusCounts.active },
            { key: 'trials', label: 'Trials', count: statusCounts.trials },
            {
              key: 'cancelled',
              label: 'Cancelled',
              count: statusCounts.cancelled,
            },
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
          ariaLabel="Filter subscriptions by status"
          fullWidth
        />

        {/* Category Filter Chips */}
        {isDesktop ? (
          <View style={styles.catWrapRow}>{renderCategoryChips()}</View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.catScroll}
            contentContainerStyle={styles.catScrollContent}
          >
            {renderCategoryChips()}
          </ScrollView>
        )}

        {/* Single Unified List Surface with Straight Inset Hairlines */}
        <ScrollView
          contentContainerStyle={[
            styles.listScroll,
            { paddingBottom: isDesktop ? 48 : 112 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.groupedListCard,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            {filtered.length === 0 ? (
              hasActiveFilter ? (
                <EmptyState
                  title="No matching subscriptions"
                  description={
                    search.trim()
                      ? `No ${statusFilter} subscriptions match "${search.trim()}".`
                      : `No ${statusFilter} subscriptions in this category.`
                  }
                  actionLabel="Clear filters"
                  onAction={clearFilters}
                />
              ) : (
                <EmptyState
                  title="Nothing here yet"
                  description={
                    statusFilter === 'cancelled'
                      ? 'Cancelled plans appear here alongside every dollar saved.'
                      : 'Add a subscription in three taps from 60+ popular services.'
                  }
                  actionLabel={
                    statusFilter !== 'cancelled' ? 'Add subscription' : undefined
                  }
                  onAction={
                    statusFilter !== 'cancelled' ? handleAddPress : undefined
                  }
                />
              )
            ) : (
              <View>
                {filtered.map((sub, idx) => {
                  const hovered = hoveredRowId === sub.id;
                  const converted = convertCurrency(
                    sub.amount,
                    sub.currency,
                    homeCurrency
                  );
                  const nextDate =
                    sub.isTrial && sub.trialEndsAt
                      ? sub.trialEndsAt
                      : getNextBillingDate(
                          sub.nextBillingDate,
                          sub.cycleUnit,
                          sub.cycleCount
                        );
                  const daysUntil = getDaysUntil(nextDate);

                  return (
                    <React.Fragment key={sub.id}>
                      {idx > 0 ? <HairlineDivider insetLeft={62} /> : null}
                      <Pressable
                        onPress={() => router.push(`/app/detail?id=${sub.id}`)}
                        onHoverIn={() => setHoveredRowId(sub.id)}
                        onHoverOut={() =>
                          setHoveredRowId((curr) =>
                            curr === sub.id ? null : curr
                          )
                        }
                        style={({ pressed }) => [
                          styles.itemRow,
                          {
                            backgroundColor:
                              pressed || hovered
                                ? colors.surfaceSubtle
                                : 'transparent',
                          },
                        ]}
                      >
                        <ServiceBadge
                          templateId={sub.templateId}
                          name={sub.name}
                          iconText={sub.iconText}
                          color={sub.color}
                          size={36}
                        />
                        <View style={styles.itemInfo}>
                          <View style={styles.itemNameRow}>
                            <Text
                              numberOfLines={1}
                              style={[styles.itemName, { color: colors.text }]}
                            >
                              {sub.name}
                            </Text>
                            {sub.isTrial && sub.status === 'active' ? (
                              <View
                                style={[
                                  styles.statusBadge,
                                  {
                                    backgroundColor: colors.warningSoft,
                                    borderColor: colors.warningBorder,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.statusBadgeText,
                                    { color: colors.warning },
                                  ]}
                                >
                                  Trial
                                </Text>
                              </View>
                            ) : null}
                            {sub.status === 'cancelled' ? (
                              <View
                                style={[
                                  styles.statusBadge,
                                  {
                                    backgroundColor: colors.accentSoft,
                                    borderColor: colors.accentBorder,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.statusBadgeText,
                                    { color: colors.accentDark },
                                  ]}
                                >
                                  Cancelled
                                </Text>
                              </View>
                            ) : null}
                          </View>
                          <Text
                            style={[
                              styles.itemMeta,
                              TABULAR_NUMS,
                              { color: colors.textSecondary },
                            ]}
                          >
                            {sub.status === 'cancelled'
                              ? `Cancelled ${
                                  sub.cancelledAt ?? ''
                                } · ${formatCycleLabel(
                                  sub.cycleUnit,
                                  sub.cycleCount
                                )}`
                              : `${formatCountdownLabel(daysUntil)} · ${
                                  sub.paymentMethod
                                } · ${formatCycleLabel(
                                  sub.cycleUnit,
                                  sub.cycleCount
                                )}`}
                          </Text>
                        </View>

                        <View style={styles.priceCol}>
                          <Text
                            style={[
                              styles.itemPrice,
                              TABULAR_NUMS,
                              { color: colors.text },
                            ]}
                          >
                            {formatCurrency(converted, homeCurrency)}
                          </Text>
                          {sub.currency !== homeCurrency ? (
                            <Text
                              style={[
                                styles.origPrice,
                                TABULAR_NUMS,
                                {
                                  color: colors.textMuted,
                                  fontFamily: FONT_MONO,
                                },
                              ]}
                            >
                              {formatCurrency(sub.amount, sub.currency)}
                            </Text>
                          ) : null}
                        </View>
                      </Pressable>
                    </React.Fragment>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      </View>

      <ProPreviewModal
        visible={proModalVisible}
        onClose={() => setProModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  slotBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  slotCount: {
    fontSize: 11,
    fontWeight: '600',
  },
  headerSummary: {
    fontSize: 13,
    fontWeight: '600',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.control,
    paddingLeft: 12,
    paddingRight: 6,
    height: 38,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  clearBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.control,
    paddingHorizontal: 12,
    height: 38,
  },
  sortText: {
    fontSize: 13,
    fontWeight: '600',
  },
  capacityTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  capacityFill: {
    height: '100%',
    borderRadius: 2,
  },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: RADIUS.segmentOuter,
    padding: 3,
    gap: 3,
  },
  segmentTab: {
    flex: 1,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.segmentInner,
  },
  segmentTabText: {
    fontSize: 13,
  },
  catScroll: {
    maxHeight: 38,
    flexGrow: 0,
  },
  catScrollContent: {
    gap: 6,
    alignItems: 'center',
    paddingRight: 20,
  },
  catWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catChip: {
    minHeight: 34,
    paddingHorizontal: 11,
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  listScroll: {
    paddingBottom: 40,
  },
  groupedListCard: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  itemInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  itemNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  itemMeta: {
    fontSize: 13,
    fontWeight: '400',
  },
  priceCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '600',
  },
  origPrice: {
    fontSize: 11,
  },
});
