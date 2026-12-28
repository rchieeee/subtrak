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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PlansSheet } from '../../../components/PlansSheet';
import { ServiceBadge } from '../../../components/ServiceBadge';
import { SubtrakMascot } from '../../../components/SubtrakMascot';
import { AppIcon } from '../../../components/ui/AppIcon';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { HairlineDivider } from '../../../components/ui/Surface';
import { SymbolSwap } from '../../../components/ui/SymbolSwap';
import { useToast } from '../../../context/ToastContext';
import {
  buildRenewalIcs,
  getRenewalReminderFilename,
} from '../../../lib/calendarAlert';
import { getMonthCharges, type CalendarBillEvent } from '../../../lib/calendarInsights';
import {
  canAddActiveSubscription,
  hasPro,
  LIMIT_REACHED_MESSAGE,
} from '../../../lib/entitlements';
import { saveOrShareTextFile } from '../../../lib/fileTransfer';
import {
  formatCurrency,
  formatCycleLabel,
  formatFriendlyDate,
  formatLocalDate,
  getTodayLocalDateString,
} from '../../../lib/money';
import { useSubscriptionStore } from '../../../store/useSubscriptionStore';
import {
  MOTION_DURATION,
  MOTION_EASE,
  useIsHydrated,
  useReducedMotion,
} from '../../../theme/motion';
import {
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  TYPE_RULES,
  useTheme,
} from '../../../theme/theme';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function CalendarScreen() {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const reducedMotion = useReducedMotion();
  const { showToast } = useToast();

  const isDesktop = hydrated && Platform.OS === 'web' && width >= 1024;
  const isSplit = hydrated && width >= 768;

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const [plansVisible, setPlansVisible] = useState(false);
  const [plansMeta, setPlansMeta] = useState<{
    initialPlan?: 'plus' | 'pro';
    reason: string;
  }>({
    initialPlan: 'pro',
    reason: 'Away mode comes with Pro. Pick your travel dates and see everything that renews while you’re gone.',
  });

  const todayStr = getTodayLocalDateString();

  // Away mode is Pro: on Free the button explains the plan instead.
  const openAway = () => {
    if (hasPro(entitlement, todayStr)) router.push('/app/away');
    else {
      setPlansMeta({
        initialPlan: 'pro',
        reason: 'Away mode comes with Pro. Pick your travel dates and see everything that renews while you’re gone.',
      });
      setPlansVisible(true);
    }
  };

  const handleOpenAdd = () => {
    const activeCount = subscriptions.filter((s) => s.status === 'active').length;
    if (!canAddActiveSubscription(activeCount, entitlement)) {
      setPlansMeta({
        initialPlan: 'plus',
        reason: LIMIT_REACHED_MESSAGE,
      });
      setPlansVisible(true);
      return;
    }
    router.push('/app/add');
  };
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  // null shows the whole month below the grid; a date narrows it to that day.
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);

  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [slideX] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));

  useEffect(
    () => () => {
      if (savedTimer.current) clearTimeout(savedTimer.current);
    },
    []
  );

  const month = useMemo(
    () => getMonthCharges(subscriptions, viewYear, viewMonth, homeCurrency),
    [subscriptions, viewYear, viewMonth, homeCurrency]
  );

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1).getDay();
    const days = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: ({ day: number; dateStr: string } | null)[] = [];
    for (let i = 0; i < first; i += 1) list.push(null);
    for (let d = 1; d <= days; d += 1) {
      list.push({ day: d, dateStr: formatLocalDate(new Date(viewYear, viewMonth, d)) });
    }
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [viewYear, viewMonth]);

  const animateMonth = (direction: number) => {
    if (reducedMotion) return;
    const useNativeDriver = Platform.OS !== 'web';
    slideX.stopAnimation();
    fade.stopAnimation();
    slideX.setValue(direction >= 0 ? 16 : -16);
    fade.setValue(0.3);
    Animated.parallel([
      Animated.timing(slideX, {
        toValue: 0,
        duration: MOTION_DURATION.enter,
        easing: MOTION_EASE.enter,
        useNativeDriver,
      }),
      Animated.timing(fade, {
        toValue: 1,
        duration: MOTION_DURATION.enter,
        easing: MOTION_EASE.enter,
        useNativeDriver,
      }),
    ]).start();
  };

  const changeMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setSelectedDate(null);
    animateMonth(delta);
  };

  const isCurrentMonth = viewYear === now.getFullYear() && viewMonth === now.getMonth();

  const jumpToToday = () => {
    const dir =
      viewYear * 12 + viewMonth < now.getFullYear() * 12 + now.getMonth() ? 1 : -1;
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayStr);
    animateMonth(dir);
  };

  const saveReminder = async (ev: CalendarBillEvent) => {
    const amount = formatCurrency(ev.homeAmount, homeCurrency);
    const icsContent = buildRenewalIcs(ev.subscription, ev.date, amount);
    const filename = getRenewalReminderFilename(ev.subscription);
    const res = await saveOrShareTextFile({
      content: icsContent,
      filename,
      mimeType: 'text/calendar',
      uti: 'com.apple.ical.ics',
      dialogTitle: `Add ${ev.subscription.name} reminder to Calendar`,
    });
    if (!res.ok) {
      showToast({ message: 'Couldn’t create the reminder file', tone: 'warning' });
      return;
    }
    const key = `${ev.subscription.id}-${ev.date}`;
    setSavedKey(key);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSavedKey(null), 2200);
    const lead = Math.max(1, Math.min(30, Math.round(ev.subscription.reminderDaysBefore || 3)));
    showToast({
      message:
        res.method === 'download'
          ? `Downloaded a reminder for ${ev.subscription.name}`
          : `Reminder ready for ${ev.subscription.name}`,
      detail:
        res.method === 'download'
          ? `Open it to add an alert ${lead} ${lead === 1 ? 'day' : 'days'} before ${formatFriendlyDate(ev.date)} to your calendar.`
          : `Pick Calendar to add an alert ${lead} ${lead === 1 ? 'day' : 'days'} before ${formatFriendlyDate(ev.date)}.`,
      tone: 'success',
    });
  };

  const monthName = MONTH_NAMES[viewMonth];
  const listEvents = selectedDate ? month.byDate.get(selectedDate) ?? [] : month.events;
  const listTotal = listEvents.reduce((sum, ev) => sum + ev.homeAmount, 0);

  const grid = (
    <View
      style={[styles.card, { backgroundColor: colors.surface }, getCardElevation(isDark)]}
    >
      <View style={styles.monthBar}>
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={[styles.monthTitle, { color: colors.text }]}
        >
          {monthName}{' '}
          <Text style={[styles.monthYear, { color: colors.accent }]}>{viewYear}</Text>
        </Text>
        <View style={styles.monthNav}>
          {!isCurrentMonth ? (
            <Pressable
              onPress={jumpToToday}
              accessibilityRole="button"
              accessibilityLabel="Go to today"
              style={({ pressed }) => [styles.todayBtn, { opacity: pressed ? 0.5 : 1 }]}
            >
              <Text style={[styles.todayText, { color: colors.accent }]}>Today</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => changeMonth(-1)}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            style={({ pressed }) => [styles.chevronBtn, { opacity: pressed ? 0.5 : 1 }]}
          >
            <AppIcon name="chevron-back" size={20} color={colors.accent} />
          </Pressable>
          <Pressable
            onPress={() => changeMonth(1)}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            style={({ pressed }) => [styles.chevronBtn, { opacity: pressed ? 0.5 : 1 }]}
          >
            <AppIcon name="chevron-forward" size={20} color={colors.accent} />
          </Pressable>
        </View>
      </View>

      <View style={styles.weekRow} importantForAccessibility="no-hide-descendants">
        {WEEKDAYS.map((wd) => (
          <Text key={wd} style={[styles.weekday, { color: colors.textSecondary }]}>
            {wd.charAt(0)}
          </Text>
        ))}
      </View>

      <Animated.View
        style={[styles.grid, { opacity: fade, transform: [{ translateX: slideX }] }]}
      >
        {cells.map((cell, idx) => {
          if (!cell) return <View key={`e-${idx}`} style={styles.cell} />;
          const events = month.byDate.get(cell.dateStr) ?? [];
          const isToday = cell.dateStr === todayStr;
          const isSelected = cell.dateStr === selectedDate;
          const trial = events.some((e) => e.isTrialEnd);
          const first = events[0];
          const dayLabel = formatFriendlyDate(cell.dateStr, { weekday: true });

          return (
            <Pressable
              key={cell.dateStr}
              onPress={() => setSelectedDate(isSelected ? null : cell.dateStr)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${dayLabel}${isToday ? ', today' : ''}${
                events.length
                  ? `, ${events.map((e) => e.subscription.name).join(', ')}`
                  : ''
              }`}
              style={styles.cell}
            >
              {({ pressed }) => (
                <>
                  <View
                    style={[
                      styles.dayCircle,
                      isSelected && { backgroundColor: colors.accent },
                      !isSelected && pressed && { backgroundColor: colors.surfaceHover },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNum,
                        TABULAR_NUMS,
                        {
                          color: isSelected
                            ? colors.onAccent
                            : isToday
                            ? colors.accent
                            : colors.text,
                          fontWeight: isToday || isSelected ? '700' : '400',
                        },
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </View>
                  <View style={styles.markSlot}>
                    {first ? (
                      <View
                        style={[
                          styles.markWrap,
                          trial && { borderColor: colors.warning, borderWidth: 1.5 },
                        ]}
                      >
                        <ServiceBadge
                          templateId={first.subscription.templateId}
                          name={first.subscription.name}
                          iconText={first.subscription.iconText}
                          color={first.subscription.color}
                          size={16}
                        />
                      </View>
                    ) : null}
                    {events.length > 1 ? (
                      <Text style={[styles.moreText, TABULAR_NUMS, { color: colors.textSecondary }]}>
                        +{events.length - 1}
                      </Text>
                    ) : null}
                  </View>
                </>
              )}
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
  );

  const listHeader = selectedDate
    ? formatFriendlyDate(selectedDate, { weekday: true })
    : monthName;

  const list = (
    <View style={styles.listSection}>
      <View style={styles.listHeaderRow}>
        <Text accessibilityRole="header" style={[styles.listHeader, { color: colors.text }]}>
          {listHeader}
        </Text>
        {listEvents.length > 0 ? (
          <Text style={[styles.listTotal, TABULAR_NUMS, { color: colors.textSecondary }]}>
            {formatCurrency(listTotal, homeCurrency)}
          </Text>
        ) : null}
      </View>

      <View
        style={[styles.card, { backgroundColor: colors.surface }, getCardElevation(isDark)]}
      >
        {listEvents.length === 0 ? (
          selectedDate ? (
            <View style={styles.quietDay}>
              <SubtrakMascot mood="chill" size={44} interactive />
              <Text style={[styles.quietText, { color: colors.textSecondary }]}>
                Nothing charges {selectedDate === todayStr ? 'today' : 'on this day'}.
              </Text>
            </View>
          ) : (
            <EmptyState
              title={`Nothing charges in ${monthName}`}
              description="Charges from your active subscriptions show up here."
              actionLabel="Add subscription"
              onAction={handleOpenAdd}
            />
          )
        ) : (
          listEvents.map((ev, idx) => {
            const key = `${ev.subscription.id}-${ev.date}`;
            const saved = savedKey === key;
            const date = formatFriendlyDate(ev.date, { weekday: true });
            const shortDate = formatFriendlyDate(ev.date, { weekday: false });
            const subtitle = selectedDate
              ? ev.isTrialEnd
                ? 'Free trial ends'
                : formatCycleLabel(ev.subscription.cycleUnit, ev.subscription.cycleCount)
              : ev.isTrialEnd
              ? `Trial ends ${shortDate}`
              : date;
            return (
              <React.Fragment key={key}>
                {idx > 0 ? <HairlineDivider insetLeft={70} /> : null}
                <View style={styles.rowWrap}>
                  <Pressable
                    onPress={() => router.push(`/app/detail?id=${ev.subscription.id}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`${ev.subscription.name}, ${formatCurrency(
                      ev.homeAmount,
                      homeCurrency
                    )}, ${ev.isTrialEnd ? `trial ends ${date}` : date}`}
                    style={({ pressed }) => [
                      styles.row,
                      pressed && { backgroundColor: colors.surfaceHover },
                    ]}
                  >
                    <ServiceBadge
                      templateId={ev.subscription.templateId}
                      name={ev.subscription.name}
                      iconText={ev.subscription.iconText}
                      color={ev.subscription.color}
                      size={40}
                    />
                    <View style={styles.rowText}>
                      <Text numberOfLines={1} style={[styles.rowName, { color: colors.text }]}>
                        {ev.subscription.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.rowSub,
                          TABULAR_NUMS,
                          { color: ev.isTrialEnd ? colors.warning : colors.textSecondary },
                        ]}
                      >
                        {subtitle}
                      </Text>
                    </View>
                    <Text style={[styles.rowPrice, TABULAR_NUMS, { color: colors.text }]}>
                      {formatCurrency(ev.homeAmount, homeCurrency)}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void saveReminder(ev)}
                    accessibilityRole="button"
                    accessibilityLabel={`Add a reminder for ${ev.subscription.name} on ${date} to your calendar`}
                    style={({ pressed }) => [styles.bellBtn, { opacity: pressed ? 0.5 : 1 }]}
                  >
                    <SymbolSwap
                      name={saved ? 'checkmark' : 'notifications-outline'}
                      size={20}
                      color={colors.accent}
                    />
                  </Pressable>
                </View>
              </React.Fragment>
            );
          })
        )}
      </View>

      {selectedDate ? (
        <Pressable
          onPress={() => setSelectedDate(null)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.showAll, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Text style={[styles.showAllText, { color: colors.accent }]}>
            Show all of {monthName}
          </Text>
        </Pressable>
      ) : listEvents.length > 0 ? (
        <Text style={[styles.footnote, { color: colors.textSecondary }]}>
          Tap the bell to add a reminder to your own calendar app.
        </Text>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.bg }]}
      edges={isDesktop ? [] : ['top']}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            maxWidth: isSplit ? 980 : 720,
            paddingTop: isDesktop ? 76 : 14,
            paddingBottom: isDesktop ? 48 : 112,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleRow}>
          <Text
            accessibilityRole="header"
            style={[TYPE_RULES.h1, { color: colors.text }]}
          >
            Calendar
          </Text>
          <Button
            label="Away mode"
            leftIcon="airplane-outline"
            variant="secondary"
            size="sm"
            onPress={openAway}
            accessibilityLabel="Away mode: see what renews while you’re away"
          />
        </View>

        {isSplit ? (
          <View style={styles.split}>
            <View style={styles.splitGrid}>{grid}</View>
            <View style={styles.splitList}>{list}</View>
          </View>
        ) : (
          <>
            {grid}
            {list}
          </>
        )}
      </ScrollView>

      <PlansSheet
        visible={plansVisible}
        initialPlan={plansMeta.initialPlan}
        reason={plansMeta.reason}
        onClose={() => setPlansVisible(false)}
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
    alignSelf: 'center',
    paddingHorizontal: 16,
    gap: 20,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 4,
    marginBottom: -6,
  },
  card: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 16,
    paddingRight: 4,
    paddingTop: 6,
  },
  monthTitle: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  monthYear: {
    fontWeight: '700',
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  todayBtn: {
    height: 44,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  todayText: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  chevronBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 2,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 8,
    paddingBottom: 10,
  },
  cell: {
    width: `${100 / 7}%`,
    height: 60,
    alignItems: 'center',
    paddingTop: 4,
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  markSlot: {
    height: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 1,
  },
  markWrap: {
    borderRadius: 5,
    borderColor: 'transparent',
    borderWidth: 0,
  },
  moreText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  listSection: {
    gap: 8,
  },
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    gap: 12,
  },
  listHeader: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  listTotal: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  rowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  row: {
    flex: 1,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 11,
    paddingLeft: 16,
    paddingRight: 12,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowName: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  rowSub: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  rowPrice: {
    fontSize: 17,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  bellBtn: {
    width: 44,
    height: 44,
    marginRight: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietDay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  quietText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  showAll: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  showAllText: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 16,
  },
  split: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 24,
  },
  splitGrid: {
    flex: 1.1,
  },
  splitList: {
    flex: 1,
  },
});
