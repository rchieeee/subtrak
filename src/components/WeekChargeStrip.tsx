import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  addDaysToDateString,
  convertCurrency,
  formatCurrency,
  formatLocalDate,
  getOccurrencesInMonth,
  getTodayLocalDateString,
  parseLocalDate,
} from '../lib/money';
import {
  FONT_NUMERIC,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../theme/theme';
import type { CurrencyCode, Subscription } from '../types/subscription';
import { AppIcon } from './ui/AppIcon';
import { CollapsibleSection } from './ui/CollapsibleSection';

interface WeekChargeStripProps {
  subscriptions: Subscription[];
  homeCurrency: CurrencyCode;
}

interface DayEventItem {
  subscription: Subscription;
  homeAmount: number;
}

interface WeekDayCell {
  dateStr: string;
  shortLabel: string;
  longLabel: string;
  dayNum: number;
  isToday: boolean;
  isPast: boolean;
  hasTrial: boolean;
  events: DayEventItem[];
}

const SHORT_LABELS = ['Su', 'Mo', 'Tu', 'W', 'Th', 'Fr', 'Sa'];
const LONG_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function WeekChargeStrip({
  subscriptions,
  homeCurrency,
}: WeekChargeStripProps) {
  const { colors, isDark } = useTheme();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const days = useMemo<WeekDayCell[]>(() => {
    const todayStr = getTodayLocalDateString();
    const todayDate = parseLocalDate(todayStr);
    const dayOfWeek = todayDate.getDay();
    const sundayDate = new Date(
      todayDate.getFullYear(),
      todayDate.getMonth(),
      todayDate.getDate() - dayOfWeek
    );
    const sundayStr = formatLocalDate(sundayDate);

    const dateStrings: string[] = [];
    const monthKeys = new Set<string>();
    for (let i = 0; i < 7; i += 1) {
      const ds = addDaysToDateString(sundayStr, i);
      dateStrings.push(ds);
      const d = parseLocalDate(ds);
      monthKeys.add(`${d.getFullYear()}-${d.getMonth()}`);
    }

    const eventsByDate = new Map<string, DayEventItem[]>();
    for (const sub of subscriptions) {
      if (sub.status !== 'active') continue;
      const homeAmount = convertCurrency(
        sub.amount,
        sub.currency,
        homeCurrency
      );
      for (const mk of monthKeys) {
        const [yStr, mStr] = mk.split('-');
        const year = Number.parseInt(yStr, 10);
        const month = Number.parseInt(mStr, 10);
        const occs = getOccurrencesInMonth(sub, year, month);
        for (const occDate of occs) {
          if (!dateStrings.includes(occDate)) continue;
          const existing = eventsByDate.get(occDate) ?? [];
          if (!existing.some((item) => item.subscription.id === sub.id)) {
            existing.push({ subscription: sub, homeAmount });
            eventsByDate.set(occDate, existing);
          }
        }
      }
    }

    return dateStrings.map((dateStr, idx) => {
      const d = parseLocalDate(dateStr);
      const events = eventsByDate.get(dateStr) ?? [];
      const hasTrial = events.some((ev) => ev.subscription.isTrial);
      return {
        dateStr,
        shortLabel: SHORT_LABELS[idx],
        longLabel: LONG_LABELS[idx],
        dayNum: d.getDate(),
        isToday: dateStr === todayStr,
        isPast: dateStr < todayStr,
        hasTrial,
        events,
      };
    });
  }, [subscriptions, homeCurrency]);

  const activeDay = useMemo(
    () => days.find((d) => d.dateStr === selectedDate) ?? null,
    [days, selectedDate]
  );

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface },
        getCardElevation(isDark),
      ]}
    >
      <View style={styles.stripRow}>
        {days.map((day) => {
          const isSelected = day.dateStr === selectedDate;
          const hasBills = day.events.length > 0;
          const boxBg = day.hasTrial
            ? colors.warningSoft
            : hasBills
            ? colors.inverseBg
            : day.isToday || day.isPast
            ? colors.accentSoft
            : colors.surfaceSubtle;
          const boxBorder = isSelected
            ? colors.accent
            : day.hasTrial
            ? colors.warningBorder
            : hasBills
            ? colors.inverseBg
            : day.isToday || day.isPast
            ? colors.accentBorder
            : colors.border;

          return (
            <Pressable
              key={day.dateStr}
              onPress={() =>
                setSelectedDate((curr) =>
                  curr === day.dateStr ? null : day.dateStr
                )
              }
              accessibilityRole="button"
              accessibilityLabel={`${day.longLabel}, ${
                day.events.length > 0
                  ? `${day.events.length} bill due`
                  : 'no charges due'
              }`}
              accessibilityState={{ selected: isSelected }}
              style={styles.dayCol}
            >
              {({ pressed }) => (
                <>
                  <Text
                    style={[
                      styles.dayLabel,
                      {
                        color: day.isToday ? colors.text : colors.textSecondary,
                        fontWeight: day.isToday ? '700' : '500',
                      },
                    ]}
                  >
                    {day.shortLabel}
                  </Text>

                  <View
                    style={[
                      styles.dayBox,
                      {
                        backgroundColor: boxBg,
                        borderColor: boxBorder,
                        borderWidth: isSelected ? 1.5 : 1,
                        transform: pressed ? [{ scale: 0.94 }] : undefined,
                      },
                    ]}
                  >
                    {day.hasTrial ? (
                      <Text
                        style={[
                          styles.boxGlyph,
                          { color: colors.warning, fontFamily: FONT_NUMERIC },
                        ]}
                      >
                        !
                      </Text>
                    ) : hasBills ? (
                      <Text
                        style={[
                          styles.boxGlyph,
                          TABULAR_NUMS,
                          { color: colors.inverseText, fontFamily: FONT_NUMERIC },
                        ]}
                      >
                        {day.events.length}
                      </Text>
                    ) : day.isToday || day.isPast ? (
                      <View
                        style={[styles.safeDot, { backgroundColor: colors.accent }]}
                      />
                    ) : (
                      <View
                        style={[
                          styles.quietDot,
                          { backgroundColor: colors.borderStrong },
                        ]}
                      />
                    )}
                  </View>

                  <View style={styles.todaySlot}>
                    {day.isToday ? (
                      <View
                        style={[
                          styles.todayDot,
                          { backgroundColor: colors.accent },
                        ]}
                      />
                    ) : null}
                  </View>
                </>
              )}
            </Pressable>
          );
        })}
      </View>

      <CollapsibleSection expanded={Boolean(activeDay)}>
        {activeDay ? (
          <View style={[styles.detailFooter, { borderTopColor: colors.divider }]}>
            {activeDay.events.length === 0 ? (
              <View style={styles.detailRow}>
                <View
                  style={[styles.statusDot, { backgroundColor: colors.accent }]}
                />
                <Text
                  style={[styles.detailText, { color: colors.textSecondary }]}
                >
                  {activeDay.longLabel} · No charges scheduled
                </Text>
              </View>
            ) : (
              <View style={styles.eventsList}>
                {activeDay.events.map((ev) => (
                  <Pressable
                    key={ev.subscription.id}
                    onPress={() =>
                      router.push(`/app/detail?id=${ev.subscription.id}`)
                    }
                    style={styles.detailRow}
                  >
                    <View
                      style={[
                        styles.statusDot,
                        {
                          backgroundColor: ev.subscription.isTrial
                            ? colors.warning
                            : colors.text,
                        },
                      ]}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.detailText,
                        TABULAR_NUMS,
                        { color: colors.text },
                      ]}
                    >
                      {activeDay.longLabel} · {ev.subscription.name}{' '}
                      {ev.subscription.isTrial ? 'trial ends' : 'renews'} ·{' '}
                      {formatCurrency(ev.homeAmount, homeCurrency)}
                    </Text>
                    <AppIcon
                      name="chevron-forward"
                      size={14}
                      color={colors.textMuted}
                    />
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ) : null}
      </CollapsibleSection>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.outer,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
  },
  stripRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  dayCol: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  dayLabel: {
    fontSize: 12,
  },
  dayBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxGlyph: {
    fontSize: 13,
    fontWeight: '700',
  },
  safeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  quietDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  todaySlot: {
    height: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  detailFooter: {
    borderTopWidth: 1,
    paddingTop: 10,
    paddingBottom: 2,
  },
  eventsList: {
    gap: 6,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  detailText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '500',
  },
});
