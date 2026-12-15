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
import { ServiceBadge } from '../../../components/ServiceBadge';
import { SubtrakMascot } from '../../../components/SubtrakMascot';
import { AppIcon } from '../../../components/ui/AppIcon';
import { EmptyState } from '../../../components/ui/EmptyState';
import { RollingNumber } from '../../../components/ui/RollingNumber';
import { HairlineDivider } from '../../../components/ui/Surface';
import { SymbolSwap } from '../../../components/ui/SymbolSwap';
import { useToast } from '../../../context/ToastContext';
import { downloadRenewalReminder } from '../../../lib/calendarAlert';
import {
  computeMonthlyWeekRhythm,
  formatShortCalendarDate,
  type CalendarBillEvent,
} from '../../../lib/calendarInsights';
import {
  convertCurrency,
  formatCurrency,
  formatLocalDate,
  formatFriendlyDate,
  getOccurrencesInMonth,
  getTodayLocalDateString,
  isTrialEndOccurrence,
} from '../../../lib/money';
import { useSubscriptionStore } from '../../../store/useSubscriptionStore';
import {
  MOTION_DURATION,
  MOTION_EASE,
  useIsHydrated,
  useReducedMotion,
} from '../../../theme/motion';
import {
  FONT_NUMERIC,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../../../theme/theme';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export default function CalendarScreen() {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const reducedMotion = useReducedMotion();
  const { showToast } = useToast();

  const isDesktop = hydrated && Platform.OS === 'web' && width >= 1024;
  const isSplitLayout = hydrated && width >= 768;
  const isCompact = hydrated && width < 360;

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);

  const todayStr = getTodayLocalDateString();
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [savedIcsKey, setSavedIcsKey] = useState<string | null>(null);

  const icsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [monthSlideX] = useState(() => new Animated.Value(0));
  const [monthFade] = useState(() => new Animated.Value(1));

  useEffect(() => {
    return () => {
      if (icsTimerRef.current) clearTimeout(icsTimerRef.current);
    };
  }, []);

  const { eventsByDate, allEvents, monthTotal } = useMemo(() => {
    const map = new Map<string, CalendarBillEvent[]>();
    const list: CalendarBillEvent[] = [];
    let total = 0;

    for (const sub of subscriptions) {
      if (sub.status !== 'active') continue;
      const dates = getOccurrencesInMonth(sub, viewYear, viewMonth);
      const homeAmount = convertCurrency(
        sub.amount,
        sub.currency,
        homeCurrency
      );

      for (const d of dates) {
        const event: CalendarBillEvent = {
          date: d,
          subscription: sub,
          homeAmount,
          isTrialEnd: isTrialEndOccurrence(sub, d),
        };
        list.push(event);
        total += homeAmount;
        const existing = map.get(d) ?? [];
        existing.push(event);
        map.set(d, existing);
      }
    }

    list.sort((a, b) => a.date.localeCompare(b.date));
    return { eventsByDate: map, allEvents: list, monthTotal: total };
  }, [subscriptions, viewYear, viewMonth, homeCurrency]);

  const weekRhythm = useMemo(
    () => computeMonthlyWeekRhythm(allEvents, viewYear, viewMonth),
    [allEvents, viewYear, viewMonth]
  );

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: { day: number | null; dateStr: string | null }[] = [];

    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push({ day: null, dateStr: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        day: d,
        dateStr: formatLocalDate(new Date(viewYear, viewMonth, d)),
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateStr: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const animateMonthTransition = (direction: number) => {
    if (reducedMotion) return;
    const useNative = Platform.OS !== 'web';
    monthSlideX.stopAnimation();
    monthFade.stopAnimation();
    monthSlideX.setValue(direction >= 0 ? 14 : -14);
    monthFade.setValue(0.35);

    Animated.parallel([
      Animated.timing(monthSlideX, {
        toValue: 0,
        duration: MOTION_DURATION.enter,
        easing: MOTION_EASE.enter,
        useNativeDriver: useNative,
      }),
      Animated.timing(monthFade, {
        toValue: 1,
        duration: MOTION_DURATION.enter,
        easing: MOTION_EASE.enter,
        useNativeDriver: useNative,
      }),
    ]).start();
  };

  const changeMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setSelectedDate(null);
    animateMonthTransition(delta);
  };

  const isViewingCurrentMonth =
    viewYear === now.getFullYear() && viewMonth === now.getMonth();

  const handleJumpToday = () => {
    const dir =
      viewYear * 12 + viewMonth < now.getFullYear() * 12 + now.getMonth()
        ? 1
        : -1;
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayStr);
    animateMonthTransition(dir);
  };

  const handleSetDayAlarm = (ev: CalendarBillEvent) => {
    const formatted = formatCurrency(ev.homeAmount, homeCurrency);
    const res = downloadRenewalReminder(ev.subscription, ev.date, formatted);
    const key = `${ev.subscription.id}-${ev.date}`;
    setSavedIcsKey(key);
    if (icsTimerRef.current) clearTimeout(icsTimerRef.current);
    icsTimerRef.current = setTimeout(() => setSavedIcsKey(null), 2200);

    const leadDays = Math.max(
      1,
      Math.min(30, Math.round(ev.subscription.reminderDaysBefore || 3))
    );
    showToast({
      message: res.ok
        ? `Calendar alarm saved for ${ev.subscription.name}`
        : `Reminder prepared for ${ev.subscription.name}`,
      detail: `Alerts ${leadDays}d before ${formatFriendlyDate(ev.date)}`,
      tone: 'success',
    });
  };

  const upcomingEvent =
    allEvents.find((ev) => ev.date >= todayStr) ?? allEvents[0];
  const activeSlipDate =
    selectedDate ??
    (eventsByDate.has(todayStr)
      ? todayStr
      : upcomingEvent?.date ?? todayStr);
  const activeSlipEvents = eventsByDate.get(activeSlipDate) ?? [];
  const activeSlipTotal = activeSlipEvents.reduce(
    (sum, item) => sum + item.homeAmount,
    0
  );
  const slipHasTrial = activeSlipEvents.some((ev) => ev.isTrialEnd);

  const calendarCardElement = (
    <View
      style={[
        styles.calendarCard,
        { backgroundColor: colors.surface },
        getCardElevation(isDark),
      ]}
    >
      <View style={[styles.calendarInner, isCompact && styles.calendarInnerCompact]}>
        <View style={styles.weekHeader}>
          {WEEKDAYS.map((wd) => (
            <Text
              key={wd}
              style={[
                styles.weekdayText,
                { color: colors.textMuted, fontFamily: FONT_NUMERIC },
              ]}
            >
              {isCompact ? wd.slice(0, 2) : wd}
            </Text>
          ))}
        </View>

        <Animated.View
          style={[
            styles.grid,
            {
              opacity: monthFade,
              transform: [{ translateX: monthSlideX }],
            },
          ]}
        >
          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.dateStr) {
              return (
                <View
                  key={`empty-${idx}`}
                  style={[styles.cell, isCompact && styles.cellCompact]}
                />
              );
            }

            const dayEvents = eventsByDate.get(cell.dateStr) ?? [];
            const isToday = cell.dateStr === todayStr;
            const isSelected = cell.dateStr === activeSlipDate;
            const hasTrial = dayEvents.some((e) => e.isTrialEnd);
            const hasBills = dayEvents.length > 0;

            const pillBg = isSelected
              ? colors.inverseBg
              : isToday
              ? colors.accentSoft
              : hasTrial
              ? colors.warningSoft
              : hasBills
              ? colors.surfaceSubtle
              : 'transparent';

            const pillBorderColor = isSelected
              ? colors.inverseBg
              : isToday
              ? colors.accentBorder
              : hasTrial
              ? colors.warningBorder
              : hasBills
              ? colors.border
              : 'transparent';

            return (
              <View
                key={cell.dateStr}
                style={[styles.cell, isCompact && styles.cellCompact]}
              >
                <Pressable
                  onPress={() =>
                    setSelectedDate(
                      selectedDate === cell.dateStr ? null : cell.dateStr
                    )
                  }
                  onHoverIn={() => setHoveredKey(`day-${cell.dateStr}`)}
                  onHoverOut={() =>
                    setHoveredKey((curr) =>
                      curr === `day-${cell.dateStr}` ? null : curr
                    )
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${cell.dateStr}${
                    dayEvents.length > 0
                      ? `, ${dayEvents.length} scheduled bill(s): ${dayEvents
                          .map((e) => e.subscription.name)
                          .join(', ')}`
                      : ''
                  }`}
                  accessibilityState={{ selected: isSelected }}
                  style={({ pressed }) => [
                    styles.cellPill,
                    isCompact && styles.cellPillCompact,
                    {
                      backgroundColor:
                        !isSelected &&
                        !hasBills &&
                        hoveredKey === `day-${cell.dateStr}`
                          ? colors.surfaceSubtle
                          : pillBg,
                      borderColor: pillBorderColor,
                      borderWidth:
                        isSelected || isToday || hasBills ? 1 : 0,
                      transform:
                        pressed && !reducedMotion ? [{ scale: 0.96 }] : undefined,
                    },
                  ]}
                >
                  <View style={styles.cellNumRow}>
                    <Text
                      style={[
                        styles.cellNum,
                        isCompact && styles.cellNumCompact,
                        TABULAR_NUMS,
                        {
                          color: isSelected
                            ? colors.inverseText
                            : isToday
                            ? colors.accentDark
                            : hasTrial
                            ? colors.warning
                            : colors.text,
                        },
                      ]}
                    >
                      {cell.day}
                    </Text>
                    {isToday && !isSelected ? (
                      <View
                        style={[
                          styles.todayDot,
                          { backgroundColor: colors.accent },
                        ]}
                      />
                    ) : null}
                  </View>

                  {/* Real Miniature Platform Icons directly on billing dates */}
                  <View style={styles.cellIconSlot}>
                    {dayEvents.length === 1 ? (
                      <View
                        style={[
                          dayEvents[0].isTrialEnd && {
                            borderRadius: 6,
                            borderWidth: 1.5,
                            borderColor: colors.warning,
                          },
                        ]}
                      >
                        <ServiceBadge
                          templateId={dayEvents[0].subscription.templateId}
                          name={dayEvents[0].subscription.name}
                          iconText={dayEvents[0].subscription.iconText}
                          color={dayEvents[0].subscription.color}
                          size={isCompact ? 17 : 20}
                        />
                      </View>
                    ) : dayEvents.length === 2 ? (
                      <View style={styles.stackedIconsRow}>
                        {dayEvents.slice(0, 2).map((ev, stackIdx) => (
                          <View
                            key={`${ev.subscription.id}-${stackIdx}`}
                            style={[
                              styles.stackedIconFrame,
                              {
                                marginLeft: stackIdx === 0 ? 0 : -6,
                                zIndex: 2 - stackIdx,
                                borderColor: isSelected
                                  ? colors.inverseBg
                                  : colors.surface,
                              },
                            ]}
                          >
                            <ServiceBadge
                              templateId={ev.subscription.templateId}
                              name={ev.subscription.name}
                              iconText={ev.subscription.iconText}
                              color={ev.subscription.color}
                              size={isCompact ? 14 : 17}
                            />
                          </View>
                        ))}
                      </View>
                    ) : dayEvents.length > 2 ? (
                      <View style={styles.stackedIconsRow}>
                        <ServiceBadge
                          templateId={dayEvents[0].subscription.templateId}
                          name={dayEvents[0].subscription.name}
                          iconText={dayEvents[0].subscription.iconText}
                          color={dayEvents[0].subscription.color}
                          size={isCompact ? 14 : 16}
                        />
                        <Text
                          style={[
                            styles.moreCountText,
                            TABULAR_NUMS,
                            {
                              color: isSelected
                                ? colors.inverseText
                                : colors.textSecondary,
                              fontFamily: FONT_NUMERIC,
                            },
                          ]}
                        >
                          +{dayEvents.length - 1}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </Animated.View>

        <View style={[styles.legendRow, { borderTopColor: colors.divider }]}>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.legendBox,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                },
              ]}
            />
            <Text style={[styles.legendText, { color: colors.textSecondary }]}>
              Renewal icon
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.legendBox,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                },
              ]}
            />
            <Text style={[styles.legendText, { color: colors.textSecondary }]}>
              Trial ends
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.legendBox,
                {
                  backgroundColor: colors.accentSoft,
                  borderColor: colors.accentBorder,
                },
              ]}
            />
            <Text style={[styles.legendText, { color: colors.textSecondary }]}>
              Today
            </Text>
          </View>
        </View>
      </View>

      {/* Weekly Spend Rhythm Strip inside the Calendar card (zero nested card soup) */}
      <View
        style={[
          styles.rhythmFooter,
          {
            borderTopColor: colors.divider,
            backgroundColor: colors.surfaceSubtle,
          },
        ]}
      >
        <View style={styles.rhythmHeader}>
          <Text style={[styles.rhythmTitle, { color: colors.textSecondary }]}>
            Weekly spend rhythm
          </Text>
          {weekRhythm.heaviestWeek ? (
            <Text
              numberOfLines={1}
              style={[
                styles.rhythmPeak,
                TABULAR_NUMS,
                { color: colors.accentDark },
              ]}
            >
              Peak: {weekRhythm.heaviestWeek.rangeLabel} ·{' '}
              {formatCurrency(weekRhythm.heaviestWeek.totalAmount, homeCurrency)}
            </Text>
          ) : (
            <Text style={[styles.rhythmPeak, { color: colors.textMuted }]}>
              No charges due
            </Text>
          )}
        </View>

        <View style={styles.rhythmBarsRow}>
          {weekRhythm.weeks.map((wk) => {
            const hasBills = wk.billCount > 0;
            const barHeight = hasBills
              ? Math.max(8, Math.round(wk.shareRatio * 34))
              : 4;
            const barColor = !hasBills
              ? colors.borderStrong
              : wk.trialCount > 0 && wk.billCount === wk.trialCount
              ? colors.warning
              : wk.isHeaviest
              ? colors.accent
              : colors.textSecondary;

            return (
              <Pressable
                key={wk.label}
                disabled={!wk.firstEventDate}
                onPress={() => {
                  if (wk.firstEventDate) setSelectedDate(wk.firstEventDate);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${wk.rangeLabel}: ${
                  wk.billCount
                } bills totaling ${formatCurrency(wk.totalAmount, homeCurrency)}`}
                style={({ pressed }) => [
                  styles.rhythmCol,
                  pressed && wk.firstEventDate && { opacity: 0.72 },
                ]}
              >
                <View style={styles.rhythmBarSlot}>
                  <View
                    style={[
                      styles.rhythmBar,
                      {
                        height: barHeight,
                        backgroundColor: barColor,
                      },
                    ]}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.rhythmLabel,
                    TABULAR_NUMS,
                    {
                      color: wk.isHeaviest
                        ? colors.text
                        : colors.textMuted,
                      fontFamily: FONT_NUMERIC,
                    },
                  ]}
                >
                  {wk.label}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.rhythmAmt,
                    TABULAR_NUMS,
                    {
                      color: hasBills
                        ? colors.textSecondary
                        : colors.textMuted,
                    },
                  ]}
                >
                  {hasBills
                    ? formatCurrency(wk.totalAmount, homeCurrency)
                    : '—'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );

  const selectedDaySlipCard = (
    <View
      style={[
        styles.slipCard,
        { backgroundColor: colors.surface },
        getCardElevation(isDark),
      ]}
    >
      <View style={styles.slipHeader}>
        <View style={styles.slipTitleCol}>
          <Text
            style={[
              styles.slipTitle,
              { color: colors.text, fontFamily: FONT_SANS },
            ]}
          >
            {formatShortCalendarDate(activeSlipDate)}
          </Text>
          <Text
            style={[
              styles.slipMeta,
              TABULAR_NUMS,
              {
                color: slipHasTrial ? colors.warning : colors.textSecondary,
                fontFamily: FONT_NUMERIC,
              },
            ]}
          >
            {activeSlipEvents.length === 0
              ? `${activeSlipDate} · Clear day`
              : `${activeSlipEvents.length} ${
                  activeSlipEvents.length === 1 ? 'bill' : 'bills'
                } · ${formatCurrency(activeSlipTotal, homeCurrency)}`}
          </Text>
        </View>
        <SubtrakMascot
          mood={
            slipHasTrial
              ? 'alert'
              : activeSlipEvents.length > 0
              ? 'calm'
              : 'chill'
          }
          size={40}
          interactive
        />
      </View>

      <HairlineDivider />

      {activeSlipEvents.length === 0 ? (
        <View style={styles.slipEmptyBody}>
          <Text style={[styles.slipEmptyText, { color: colors.textSecondary }]}>
            No subscriptions renew on {formatShortCalendarDate(activeSlipDate)}.
            Tap any icon-marked date on the calendar to inspect its charges.
          </Text>
        </View>
      ) : (
        <View>
          {activeSlipEvents.map((ev, idx) => {
            const key = `${ev.subscription.id}-${ev.date}`;
            const hovered = hoveredKey === `slip-${key}`;
            const saved = savedIcsKey === key;
            return (
              <React.Fragment key={key}>
                {idx > 0 ? <HairlineDivider insetLeft={62} /> : null}
                <View style={styles.slipRowWrap}>
                  <Pressable
                    onPress={() =>
                      router.push(`/app/detail?id=${ev.subscription.id}`)
                    }
                    onHoverIn={() => setHoveredKey(`slip-${key}`)}
                    onHoverOut={() =>
                      setHoveredKey((curr) =>
                        curr === `slip-${key}` ? null : curr
                      )
                    }
                    style={({ pressed }) => [
                      styles.slipRowMain,
                      {
                        backgroundColor:
                          pressed || hovered
                            ? colors.surfaceSubtle
                            : 'transparent',
                      },
                    ]}
                  >
                    <ServiceBadge
                      templateId={ev.subscription.templateId}
                      name={ev.subscription.name}
                      iconText={ev.subscription.iconText}
                      color={ev.subscription.color}
                      size={36}
                    />
                    <View style={styles.eventMain}>
                      <Text
                        numberOfLines={1}
                        style={[styles.eventName, { color: colors.text }]}
                      >
                        {ev.subscription.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.eventMeta,
                          {
                            color: ev.isTrialEnd
                              ? colors.warning
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {ev.isTrialEnd ? 'Trial ends' : 'Bills'} ·{' '}
                        {ev.subscription.paymentMethod}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.eventPrice,
                        TABULAR_NUMS,
                        { color: colors.text },
                      ]}
                    >
                      {formatCurrency(ev.homeAmount, homeCurrency)}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => handleSetDayAlarm(ev)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Download calendar alarm for ${ev.subscription.name}`}
                    style={({ pressed }) => [
                      styles.alarmBtn,
                      {
                        backgroundColor: saved
                          ? colors.accentSoft
                          : colors.surfaceSubtle,
                        borderColor: saved
                          ? colors.accentBorder
                          : colors.border,
                        transform:
                          pressed && !reducedMotion
                            ? [{ scale: 0.94 }]
                            : undefined,
                      },
                    ]}
                  >
                    <SymbolSwap
                      name={saved ? 'checkmark' : 'notifications-outline'}
                      size={16}
                      color={saved ? colors.accentDark : colors.textSecondary}
                    />
                  </Pressable>
                </View>
              </React.Fragment>
            );
          })}
        </View>
      )}
    </View>
  );

  const monthlyTimelineSection = (
    <View style={styles.sectionBlock}>
      <View style={styles.sectionHeaderOutside}>
        <Text style={[styles.outsideHeading, { color: colors.textSecondary }]}>
          {MONTH_NAMES[viewMonth]} timeline
        </Text>
        <Text
          style={[
            styles.outsideMeta,
            TABULAR_NUMS,
            { color: colors.textMuted, fontFamily: FONT_NUMERIC },
          ]}
        >
          {allEvents.length} scheduled
        </Text>
      </View>

      <View
        style={[
          styles.groupedListCard,
          { backgroundColor: colors.surface },
          getCardElevation(isDark),
        ]}
      >
        {allEvents.length === 0 ? (
          <EmptyState
            title={`Clear in ${MONTH_NAMES[viewMonth]}`}
            description={`No active bills fall in ${MONTH_NAMES[viewMonth]} ${viewYear}.`}
            actionLabel="Add subscription"
            onAction={() => router.push('/app/add')}
          />
        ) : (
          <View>
            {allEvents.map((ev, idx) => {
              const rowKey = `all-${ev.subscription.id}-${ev.date}`;
              const alarmKey = `${ev.subscription.id}-${ev.date}`;
              const hovered = hoveredKey === rowKey;
              const saved = savedIcsKey === alarmKey;
              return (
                <React.Fragment key={`${ev.subscription.id}-${ev.date}`}>
                  {idx > 0 ? <HairlineDivider insetLeft={62} /> : null}
                  <View style={styles.slipRowWrap}>
                    <Pressable
                      onPress={() =>
                        router.push(`/app/detail?id=${ev.subscription.id}`)
                      }
                      onHoverIn={() => setHoveredKey(rowKey)}
                      onHoverOut={() =>
                        setHoveredKey((curr) => (curr === rowKey ? null : curr))
                      }
                      style={({ pressed }) => [
                        styles.slipRowMain,
                        {
                          backgroundColor:
                            pressed || hovered
                              ? colors.surfaceSubtle
                              : 'transparent',
                        },
                      ]}
                    >
                      <ServiceBadge
                        templateId={ev.subscription.templateId}
                        name={ev.subscription.name}
                        iconText={ev.subscription.iconText}
                        color={ev.subscription.color}
                        size={36}
                      />
                      <View style={styles.eventMain}>
                        <Text
                          numberOfLines={1}
                          style={[styles.eventName, { color: colors.text }]}
                        >
                          {ev.subscription.name}
                        </Text>
                        <Text
                          style={[
                            styles.eventMeta,
                            TABULAR_NUMS,
                            {
                              color: ev.isTrialEnd
                                ? colors.warning
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {formatFriendlyDate(ev.date, { weekday: true })}{' '}
                          · {ev.isTrialEnd ? 'Trial ends' : 'Bills'}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.eventPrice,
                          TABULAR_NUMS,
                          { color: colors.text },
                        ]}
                      >
                        {formatCurrency(ev.homeAmount, homeCurrency)}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleSetDayAlarm(ev)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Set reminder for ${ev.subscription.name} on ${formatFriendlyDate(ev.date, { weekday: true })}`}
                      style={({ pressed }) => [
                        styles.alarmBtn,
                        {
                          backgroundColor: saved
                            ? colors.accentSoft
                            : colors.surfaceSubtle,
                          borderColor: saved
                            ? colors.accentBorder
                            : colors.border,
                          transform:
                            pressed && !reducedMotion
                              ? [{ scale: 0.94 }]
                              : undefined,
                        },
                      ]}
                    >
                      <SymbolSwap
                        name={saved ? 'checkmark' : 'notifications-outline'}
                        size={16}
                        color={saved ? colors.accentDark : colors.textSecondary}
                      />
                    </Pressable>
                  </View>
                </React.Fragment>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.bg }]}
      edges={isDesktop ? [] : ['top']}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            maxWidth: isSplitLayout ? 980 : 780,
            paddingHorizontal: isCompact ? 12 : 20,
            paddingTop: isDesktop ? 76 : 14,
            paddingBottom: isDesktop ? 48 : 112,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Bar with Rolling Month Total & Directional Stepping */}
        <View style={styles.headerRow}>
          <View>
            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                { color: colors.text, fontFamily: FONT_SANS },
              ]}
            >
              Calendar
            </Text>
            <View style={styles.subtitleRow}>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                {MONTH_NAMES[viewMonth]} ·{' '}
              </Text>
              <RollingNumber
                value={monthTotal}
                formatted={formatCurrency(monthTotal, homeCurrency)}
                suffix=" due"
                style={[styles.subtitleAmt, { color: colors.text }]}
                suffixStyle={[styles.subtitle, { color: colors.textSecondary }]}
              />
            </View>
          </View>

          <View style={styles.monthControls}>
            {!isViewingCurrentMonth ? (
              <Pressable
                onPress={handleJumpToday}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel="Jump to today"
                style={({ pressed }) => [
                  styles.todayBtn,
                  getCardElevation(isDark),
                  {
                    backgroundColor: colors.accentSoft,
                    borderColor: colors.accentBorder,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text
                  style={[styles.todayBtnText, { color: colors.accentDark }]}
                >
                  Today
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => changeMonth(-1)}
              hitSlop={6}
              onHoverIn={() => setHoveredKey('prev-m')}
              onHoverOut={() =>
                setHoveredKey((curr) => (curr === 'prev-m' ? null : curr))
              }
              style={({ pressed }) => [
                styles.arrowBtn,
                getCardElevation(isDark),
                {
                  backgroundColor:
                    hoveredKey === 'prev-m'
                      ? colors.surfaceHover
                      : colors.surface,
                  transform:
                    pressed && !reducedMotion ? [{ scale: 0.96 }] : undefined,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
            >
              <AppIcon name="chevron-back" size={15} color={colors.text} />
            </Pressable>
            <Text
              style={[
                styles.monthLabel,
                TABULAR_NUMS,
                { color: colors.text, fontFamily: FONT_NUMERIC },
              ]}
            >
              {MONTH_NAMES[viewMonth].slice(0, 3)} {viewYear}
            </Text>
            <Pressable
              onPress={() => changeMonth(1)}
              hitSlop={6}
              onHoverIn={() => setHoveredKey('next-m')}
              onHoverOut={() =>
                setHoveredKey((curr) => (curr === 'next-m' ? null : curr))
              }
              style={({ pressed }) => [
                styles.arrowBtn,
                getCardElevation(isDark),
                {
                  backgroundColor:
                    hoveredKey === 'next-m'
                      ? colors.surfaceHover
                      : colors.surface,
                  transform:
                    pressed && !reducedMotion ? [{ scale: 0.96 }] : undefined,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Next month"
            >
              <AppIcon name="chevron-forward" size={15} color={colors.text} />
            </Pressable>
          </View>
        </View>

        {isSplitLayout ? (
          <View style={styles.splitRow}>
            <View style={styles.splitCalCol}>{calendarCardElement}</View>
            <View style={styles.splitInspectorCol}>
              {selectedDaySlipCard}
              {monthlyTimelineSection}
            </View>
          </View>
        ) : (
          <>
            {calendarCardElement}
            {selectedDaySlipCard}
            {monthlyTimelineSection}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    alignSelf: 'center',
    gap: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
  },
  subtitleAmt: {
    fontSize: 13,
    fontWeight: '700',
  },
  monthControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  todayBtn: {
    height: 36,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  arrowBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontSize: 13,
    fontWeight: '600',
    minWidth: 74,
    textAlign: 'center',
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 18,
  },
  splitCalCol: {
    flex: 1.18,
    minWidth: 0,
  },
  splitInspectorCol: {
    flex: 0.92,
    minWidth: 0,
    gap: 18,
  },
  calendarCard: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  calendarInner: {
    padding: 14,
    gap: 8,
  },
  calendarInnerCompact: {
    padding: 10,
    gap: 6,
  },
  weekHeader: {
    flexDirection: 'row',
    paddingBottom: 2,
  },
  weekdayText: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '14.285%',
    paddingVertical: 3,
    paddingHorizontal: 2,
  },
  cellCompact: {
    paddingVertical: 2,
    paddingHorizontal: 1.5,
  },
  cellPill: {
    minHeight: 54,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    paddingHorizontal: 2,
  },
  cellPillCompact: {
    minHeight: 46,
    borderRadius: 9,
    paddingVertical: 4,
  },
  cellNumRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 16,
  },
  cellNum: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 15,
  },
  cellNumCompact: {
    fontSize: 11,
    lineHeight: 14,
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  cellIconSlot: {
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stackedIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stackedIconFrame: {
    borderWidth: 1.5,
    borderRadius: 6,
    overflow: 'hidden',
  },
  moreCountText: {
    fontSize: 10,
    fontWeight: '700',
    marginLeft: 2,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    paddingTop: 10,
    marginTop: 2,
    borderTopWidth: 1,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendBox: {
    width: 11,
    height: 11,
    borderRadius: 3.5,
    borderWidth: 1,
  },
  legendText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  rhythmFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  rhythmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  rhythmTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  rhythmPeak: {
    fontSize: 12,
    fontWeight: '600',
  },
  rhythmBarsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-end',
  },
  rhythmCol: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  rhythmBarSlot: {
    width: '100%',
    height: 36,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  rhythmBar: {
    width: '68%',
    maxWidth: 36,
    borderRadius: 4,
  },
  rhythmLabel: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  rhythmAmt: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  slipCard: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  slipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  slipTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  slipTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  slipMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  slipEmptyBody: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  slipEmptyText: {
    fontSize: 13,
    lineHeight: 19,
  },
  slipRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 12,
  },
  slipRowMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 10,
  },
  alarmBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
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
  outsideMeta: {
    fontSize: 12,
    fontWeight: '500',
  },
  groupedListCard: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  eventMain: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eventName: {
    fontSize: 14,
    fontWeight: '600',
  },
  eventMeta: {
    fontSize: 13,
    fontWeight: '400',
  },
  eventPrice: {
    fontSize: 14,
    fontWeight: '600',
  },
});
