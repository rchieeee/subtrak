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
import { AddCircleButton } from '../../../components/ui/AddCircleButton';
import { AppIcon } from '../../../components/ui/AppIcon';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { HairlineDivider } from '../../../components/ui/Surface';
import { CATEGORY_LIST } from '../../../data/categories';
import { SERVICE_TEMPLATES } from '../../../data/templates';
import {
  canAddActiveSubscription,
  LIMIT_REACHED_MESSAGE,
} from '../../../lib/entitlements';
import {
  convertCurrency,
  formatCountdownLabel,
  formatCurrency,
  formatCycleLabel,
  formatFriendlyDate,
  getDaysUntil,
  getEffectiveChargeDate,
  isTrialActive,
  normalizeToMonthly,
} from '../../../lib/money';
import { useSubscriptionStore } from '../../../store/useSubscriptionStore';
import { useIsHydrated, useReducedMotion } from '../../../theme/motion';
import {
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  TYPE_RULES,
  useTheme,
} from '../../../theme/theme';
import type {
  CategoryId,
  CurrencyCode,
  Subscription,
} from '../../../types/subscription';

type StatusFilter = 'active' | 'trials' | 'cancelled';
type SortMode = 'soonest' | 'price' | 'name';

const SORT_LABEL: Record<SortMode, string> = {
  soonest: 'Soonest',
  price: 'Price',
  name: 'Name',
};
const SORT_A11Y: Record<SortMode, string> = {
  soonest: 'next charge, soonest first',
  price: 'monthly price, highest first',
  name: 'name, A to Z',
};
const NEXT_SORT: Record<SortMode, SortMode> = {
  soonest: 'price',
  price: 'name',
  name: 'soonest',
};

function monthlyIn(sub: Subscription, currency: CurrencyCode): number {
  return normalizeToMonthly(
    convertCurrency(sub.amount, sub.currency, currency),
    sub.cycleUnit,
    sub.cycleCount
  );
}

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
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('soonest');
  const [proModalVisible, setProModalVisible] = useState(false);

  const statusCounts = useMemo(() => {
    let active = 0;
    let trials = 0;
    let cancelled = 0;
    for (const sub of subscriptions) {
      if (sub.status === 'active') {
        active += 1;
        if (isTrialActive(sub)) trials += 1;
      } else if (sub.status === 'cancelled') {
        cancelled += 1;
      }
    }
    return { active, trials, cancelled };
  }, [subscriptions]);

  // Only offer the categories the person actually has.
  const usedCategories = useMemo(() => {
    const used = new Set(subscriptions.map((s) => s.categoryId));
    return CATEGORY_LIST.filter((c) => used.has(c.id));
  }, [subscriptions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = subscriptions.filter((sub) => {
      if (statusFilter === 'active' && sub.status !== 'active') return false;
      if (statusFilter === 'trials' && !isTrialActive(sub)) return false;
      if (statusFilter === 'cancelled' && sub.status !== 'cancelled') return false;
      if (categoryFilter !== 'all' && sub.categoryId !== categoryFilter) return false;
      if (q && !sub.name.toLowerCase().includes(q)) return false;
      return true;
    });
    return list.sort((a, b) => {
      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'price') return monthlyIn(b, homeCurrency) - monthlyIn(a, homeCurrency);
      return getEffectiveChargeDate(a).localeCompare(getEffectiveChargeDate(b));
    });
  }, [subscriptions, search, statusFilter, categoryFilter, sortMode, homeCurrency]);

  const filteredMonthlyTotal = useMemo(
    () => filtered.reduce((sum, sub) => sum + monthlyIn(sub, homeCurrency), 0),
    [filtered, homeCurrency]
  );

  const handleAddPress = () => {
    if (!canAddActiveSubscription(statusCounts.active, entitlement)) {
      setProModalVisible(true);
      return;
    }
    router.push('/app/add');
  };

  const hasActiveFilter = search.trim().length > 0 || categoryFilter !== 'all';
  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('all');
  };

  const searchFill = isDark ? colors.surface : colors.surfaceStrong;

  const chip = (id: CategoryId | 'all', label: string) => {
    const selected = categoryFilter === id;
    return (
      <Pressable
        key={id}
        onPress={() => setCategoryFilter(id)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={id === 'all' ? 'All categories' : label}
        hitSlop={{ top: 6, bottom: 6 }}
        style={({ pressed }) => [
          styles.chip,
          {
            backgroundColor: selected ? colors.accent : colors.surface,
            transform: pressed && !reducedMotion ? [{ scale: 0.97 }] : undefined,
          },
          !selected && getCardElevation(isDark),
        ]}
      >
        <Text
          style={[styles.chipText, { color: selected ? colors.onAccent : colors.text }]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  const footerText = (() => {
    if (filtered.length === 0) return null;
    const total = formatCurrency(filteredMonthlyTotal, homeCurrency);
    if (statusFilter === 'cancelled') {
      return `${filtered.length} cancelled, ${total} a month you no longer pay`;
    }
    const noun = filtered.length === 1 ? 'subscription' : 'subscriptions';
    return `${filtered.length} ${noun}, about ${total} a month`;
  })();

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.bg }]}
      edges={isDesktop ? [] : ['top']}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: isDesktop ? 76 : 14,
            paddingBottom: isDesktop ? 48 : 112,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleRow}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={[TYPE_RULES.h1, styles.title, { color: colors.text }]}
          >
            Subscriptions
          </Text>
          {!isDesktop ? <AddCircleButton onPress={handleAddPress} /> : null}
        </View>

        <View style={styles.toolbar}>
          <View style={[styles.searchBox, { backgroundColor: searchFill }]}>
            <AppIcon name="search" size={16} color={colors.textSecondary} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Search subscriptions"
              returnKeyType="search"
              style={[styles.searchInput, { color: colors.text }]}
            />
            {search ? (
              <Pressable
                onPress={() => setSearch('')}
                hitSlop={8}
                style={styles.clearBtn}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <AppIcon name="close-circle" size={17} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={() => setSortMode((prev) => NEXT_SORT[prev])}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Sorted by ${SORT_A11Y[sortMode]}`}
            accessibilityHint="Changes the sort order"
            style={({ pressed }) => [styles.sortBtn, { opacity: pressed ? 0.5 : 1 }]}
          >
            <AppIcon name="swap-vertical" size={16} color={colors.accent} />
            <Text style={[styles.sortText, { color: colors.accent }]}>
              {SORT_LABEL[sortMode]}
            </Text>
          </Pressable>
        </View>

        <SegmentedControl
          options={[
            { key: 'active', label: 'Active', count: statusCounts.active },
            { key: 'trials', label: 'Trials', count: statusCounts.trials },
            { key: 'cancelled', label: 'Cancelled', count: statusCounts.cancelled },
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
          ariaLabel="Show subscriptions by status"
          fullWidth
        />

        {usedCategories.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipScroll}
            contentContainerStyle={styles.chipRow}
          >
            {chip('all', 'All')}
            {usedCategories.map((cat) => chip(cat.id, cat.label))}
          </ScrollView>
        ) : null}

        <View
          style={[
            styles.listCard,
            { backgroundColor: colors.surface },
            getCardElevation(isDark),
          ]}
        >
          {filtered.length === 0 ? (
            hasActiveFilter ? (
              <EmptyState
                title="No matches"
                description={
                  search.trim()
                    ? `Nothing called “${search.trim()}” here.`
                    : 'Nothing in this category here.'
                }
                actionLabel="Clear filters"
                onAction={clearFilters}
              />
            ) : (
              <EmptyState
                title={
                  statusFilter === 'cancelled'
                    ? 'No cancelled plans'
                    : statusFilter === 'trials'
                    ? 'No free trials'
                    : 'Nothing here yet'
                }
                description={
                  statusFilter === 'cancelled'
                    ? 'Plans you mark as cancelled show up here.'
                    : statusFilter === 'trials'
                    ? 'When you add a plan with a free trial, it shows up here.'
                    : `Pick from ${SERVICE_TEMPLATES.length} services or add your own.`
                }
                actionLabel={statusFilter === 'active' ? 'Add subscription' : undefined}
                onAction={statusFilter === 'active' ? handleAddPress : undefined}
              />
            )
          ) : (
            filtered.map((sub, idx) => {
              const converted = convertCurrency(sub.amount, sub.currency, homeCurrency);
              const cycle = formatCycleLabel(sub.cycleUnit, sub.cycleCount);
              const foreign = sub.currency !== homeCurrency;
              const trial = isTrialActive(sub);
              const cancelled = sub.status === 'cancelled';
              const countdown = formatCountdownLabel(
                getDaysUntil(getEffectiveChargeDate(sub))
              );
              const subtitle = cancelled
                ? sub.cancelledAt
                  ? `Cancelled ${formatFriendlyDate(sub.cancelledAt)}`
                  : 'Cancelled'
                : trial
                ? `Trial ends ${countdown.charAt(0).toLowerCase()}${countdown.slice(1)}`
                : countdown;
              const secondary = foreign
                ? `${formatCurrency(sub.amount, sub.currency)} ${cycle.toLowerCase()}`
                : cycle;

              return (
                <React.Fragment key={sub.id}>
                  {idx > 0 ? <HairlineDivider insetLeft={70} /> : null}
                  <Pressable
                    onPress={() => router.push(`/app/detail?id=${sub.id}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`${sub.name}, ${formatCurrency(
                      converted,
                      homeCurrency
                    )} ${cycle.toLowerCase()}, ${subtitle}`}
                    style={({ pressed }) => [
                      styles.row,
                      pressed && { backgroundColor: colors.surfaceHover },
                    ]}
                  >
                    <ServiceBadge
                      templateId={sub.templateId}
                      name={sub.name}
                      iconText={sub.iconText}
                      color={sub.color}
                      size={40}
                    />
                    <View style={styles.rowText}>
                      <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
                        {sub.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.sub,
                          TABULAR_NUMS,
                          { color: trial ? colors.warning : colors.textSecondary },
                        ]}
                      >
                        {subtitle}
                      </Text>
                    </View>
                    <View style={styles.priceCol}>
                      <Text
                        style={[
                          styles.price,
                          TABULAR_NUMS,
                          {
                            color: cancelled ? colors.textSecondary : colors.text,
                            textDecorationLine: cancelled ? 'line-through' : 'none',
                          },
                        ]}
                      >
                        {formatCurrency(converted, homeCurrency)}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.sub, TABULAR_NUMS, { color: colors.textSecondary }]}
                      >
                        {secondary}
                      </Text>
                    </View>
                  </Pressable>
                </React.Fragment>
              );
            })
          )}
        </View>

        {footerText ? (
          <Text style={[styles.footer, TABULAR_NUMS, { color: colors.textSecondary }]}>
            {footerText}
          </Text>
        ) : null}
      </ScrollView>

      <ProPreviewModal
        visible={proModalVisible}
        reason={LIMIT_REACHED_MESSAGE}
        onClose={() => setProModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 16,
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 4,
    marginBottom: 2,
  },
  title: {
    flexShrink: 1,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.control,
    paddingLeft: 10,
    paddingRight: 6,
    height: 40,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  clearBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sortBtn: {
    minHeight: 44,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sortText: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  chipScroll: {
    flexGrow: 0,
    marginHorizontal: -16,
  },
  chipRow: {
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 2,
  },
  chip: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 15,
    fontWeight: '500',
    fontFamily: FONT_SANS,
  },
  listCard: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
    marginTop: 4,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 11,
    paddingHorizontal: 16,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  sub: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  priceCol: {
    alignItems: 'flex-end',
    gap: 2,
    maxWidth: '45%',
  },
  price: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  footer: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 16,
  },
});
