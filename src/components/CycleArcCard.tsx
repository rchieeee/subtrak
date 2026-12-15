import { router } from 'expo-router';
import React, { useMemo } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { FREE_ACTIVE_LIMIT } from '../lib/entitlements';
import {
  formatCountdownLabel,
  formatCurrency,
  getOccurrencesInMonth,
  getTodayLocalDateString,
  parseLocalDate,
  type DashboardTotals,
  type UpcomingRenewalItem,
} from '../lib/money';
import { useIsHydrated } from '../theme/motion';
import {
  FONT_MONO,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../theme/theme';
import type { CurrencyCode, Subscription } from '../types/subscription';
import { AppIcon } from './ui/AppIcon';
import { RollingNumber } from './ui/RollingNumber';
import { SegmentedControl } from './ui/SegmentedControl';

interface CycleArcCardProps {
  subscriptions: Subscription[];
  totals: DashboardTotals;
  homeCurrency: CurrencyCode;
  userIsPro: boolean;
  periodView: 'monthly' | 'yearly';
  onChangePeriod: (mode: 'monthly' | 'yearly') => void;
  isPreview?: boolean;
  compact?: boolean;
}

export function CycleArcCard({
  subscriptions,
  totals,
  homeCurrency,
  userIsPro,
  periodView,
  onChangePeriod,
  isPreview = false,
  compact = false,
}: CycleArcCardProps) {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const isCompact = compact || (hydrated && width < 360);

  const { ticks, todayMarker } = useMemo(() => {
    const todayStr = getTodayLocalDateString();
    const today = parseLocalDate(todayStr);
    const year = today.getFullYear();
    const month = today.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayDay = today.getDate();

    const billDays = new Set<number>();
    const trialDays = new Set<number>();

    for (const sub of subscriptions) {
      if (sub.status !== 'active') continue;
      const dates = getOccurrencesInMonth(sub, year, month);
      for (const dateStr of dates) {
        const d = parseLocalDate(dateStr);
        if (d.getMonth() === month && d.getFullYear() === year) {
          if (sub.isTrial) {
            trialDays.add(d.getDate());
          } else {
            billDays.add(d.getDate());
          }
        }
      }
    }

    const cx = 136;
    const cy = 110;
    const rInner = 88;
    const rOuter = 99;

    const computedTicks: {
      day: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      dotX?: number;
      dotY?: number;
      kind: 'elapsed' | 'today' | 'trial' | 'bill' | 'future';
    }[] = [];

    let todayDot: { x: number; y: number } | null = null;

    for (let day = 1; day <= daysInMonth; day += 1) {
      const progress = daysInMonth > 1 ? (day - 1) / (daysInMonth - 1) : 0.5;
      const angle = Math.PI - progress * Math.PI;
      const isToday = day === todayDay;

      const kind = isToday
        ? 'today'
        : trialDays.has(day) && day >= todayDay
        ? 'trial'
        : billDays.has(day) && day >= todayDay
        ? 'bill'
        : day < todayDay
        ? 'elapsed'
        : 'future';

      const isEventTick = kind === 'trial' || kind === 'bill';
      const inner = isToday ? rInner - 3 : isEventTick ? rInner - 1.5 : rInner;
      const outer = isToday ? rOuter + 4 : isEventTick ? rOuter + 2.5 : rOuter;

      const x1 = cx + inner * Math.cos(angle);
      const y1 = cy - inner * Math.sin(angle);
      const x2 = cx + outer * Math.cos(angle);
      const y2 = cy - outer * Math.sin(angle);

      const dotX = isEventTick ? cx + (rOuter + 7) * Math.cos(angle) : undefined;
      const dotY = isEventTick ? cy - (rOuter + 7) * Math.sin(angle) : undefined;

      if (isToday) {
        todayDot = {
          x: cx + (rOuter + 9) * Math.cos(angle),
          y: cy - (rOuter + 9) * Math.sin(angle),
        };
      }

      computedTicks.push({ day, x1, y1, x2, y2, dotX, dotY, kind });
    }

    return { ticks: computedTicks, todayMarker: todayDot };
  }, [subscriptions]);

  const nextCharge: UpcomingRenewalItem | null = useMemo(() => {
    const combined = [...totals.upcomingTrials, ...totals.upcomingRenewals];
    if (combined.length === 0) return null;
    combined.sort((a, b) => a.daysUntil - b.daysUntil);
    return combined[0];
  }, [totals.upcomingTrials, totals.upcomingRenewals]);

  const decorativeProps =
    Platform.OS === 'web'
      ? ({ 'aria-hidden': true } as const)
      : ({
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants' as const,
        } as const);

  const heroValue =
    periodView === 'monthly' ? totals.monthlyTotal : totals.yearlyTotal;
  const secondaryValue =
    periodView === 'monthly' ? totals.yearlyTotal : totals.monthlyTotal;

  return (
    <View
      style={[
        styles.card,
        isCompact && styles.cardCompact,
        { backgroundColor: colors.surface },
        getCardElevation(isDark),
      ]}
    >
      {/* Top Bar: Live Preview Badge or Spend Label + Gliding Segmented Control */}
      <View style={styles.topRow}>
        {isPreview ? (
          <View
            style={[
              styles.previewBadge,
              {
                backgroundColor: colors.accentSoft,
                borderColor: colors.accentBorder,
              },
            ]}
          >
            <View
              style={[styles.previewDot, { backgroundColor: colors.accent }]}
            />
            <Text
              numberOfLines={1}
              style={[styles.previewBadgeText, { color: colors.accentDark }]}
            >
              Live preview
            </Text>
          </View>
        ) : (
          <Text
            numberOfLines={1}
            style={[styles.eyebrow, { color: colors.textSecondary }]}
          >
            {periodView === 'monthly' ? 'Monthly spend' : 'Yearly spend'}
          </Text>
        )}

        <SegmentedControl
          options={[
            { key: 'monthly', label: 'Monthly' },
            { key: 'yearly', label: 'Yearly' },
          ]}
          value={periodView}
          onChange={onChangePeriod}
          ariaLabel="Switch recurring period"
          size="sm"
        />
      </View>

      {/* 30-Day Billing Cycle Radar + Crisp Spend Readout */}
      <View style={styles.dialContainer}>
        <Svg
          width={272}
          height={122}
          viewBox="0 0 272 122"
          {...decorativeProps}
        >
          {ticks.map((t) => {
            const strokeColor =
              t.kind === 'today'
                ? colors.accent
                : t.kind === 'trial'
                ? colors.warning
                : t.kind === 'bill'
                ? isPreview
                  ? colors.accent
                  : colors.text
                : t.kind === 'elapsed'
                ? colors.accent
                : colors.borderStrong;
            const strokeOpacity = t.kind === 'elapsed' ? 0.35 : 1;
            const strokeWidth =
              t.kind === 'today'
                ? 3.5
                : t.kind === 'trial' || t.kind === 'bill'
                ? 3
                : 2;

            return (
              <React.Fragment key={t.day}>
                <Line
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={strokeColor}
                  strokeOpacity={strokeOpacity}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                />
                {t.dotX !== undefined && t.dotY !== undefined ? (
                  <Circle
                    cx={t.dotX}
                    cy={t.dotY}
                    r="2.2"
                    fill={
                      t.kind === 'trial'
                        ? colors.warning
                        : isPreview
                        ? colors.accent
                        : colors.text
                    }
                  />
                ) : null}
              </React.Fragment>
            );
          })}
          {todayMarker ? (
            <Circle
              cx={todayMarker.x}
              cy={todayMarker.y}
              r="2.8"
              fill={colors.accent}
            />
          ) : null}
        </Svg>

        <View style={styles.dialAmountOverlay}>
          <RollingNumber
            value={heroValue}
            formatted={formatCurrency(heroValue, homeCurrency)}
            suffix={`/${periodView === 'monthly' ? 'mo' : 'yr'}`}
            style={[
              styles.heroAmount,
              isCompact && styles.heroAmountCompact,
              { color: colors.text, fontFamily: FONT_SANS },
            ]}
            suffixStyle={[
              styles.heroUnit,
              { color: colors.textMuted },
            ]}
            accessibilityLabel={`${formatCurrency(heroValue, homeCurrency)} per ${
              periodView === 'monthly' ? 'month' : 'year'
            }`}
          />
        </View>
      </View>

      {/* Next Charge / Live Preview Radar Notice */}
      <View style={styles.nextBarWrap}>
        {isPreview ? (
          totals.activeCount === 0 || !nextCharge ? (
            <View
              style={[
                styles.nextBar,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                },
              ]}
            >
              <View
                style={[styles.nextDot, { backgroundColor: colors.textMuted }]}
              />
              <Text
                style={[styles.nextText, { color: colors.textSecondary }]}
              >
                Tap services to light up your 30-day bill radar
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.nextBar,
                {
                  backgroundColor: colors.accentSoft,
                  borderColor: colors.accentBorder,
                },
              ]}
            >
              <View
                style={[styles.nextDot, { backgroundColor: colors.accent }]}
              />
              <Text
                numberOfLines={1}
                style={[styles.nextTextName, { color: colors.accentDark }]}
              >
                {totals.activeCount} {totals.activeCount === 1 ? 'bill' : 'bills'}{' '}
                mapped
              </Text>
              <Text
                style={[
                  styles.nextTextMeta,
                  TABULAR_NUMS,
                  { color: colors.accentDark },
                ]}
              >
                · first in {nextCharge.daysUntil}d (
                {formatCurrency(nextCharge.homeAmount, homeCurrency)})
              </Text>
            </View>
          )
        ) : nextCharge ? (
          <Pressable
            onPress={() =>
              router.push(`/app/detail?id=${nextCharge.subscription.id}`)
            }
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.nextBar,
              {
                backgroundColor: nextCharge.subscription.isTrial
                  ? colors.warningSoft
                  : colors.surfaceSubtle,
                borderColor: nextCharge.subscription.isTrial
                  ? colors.warningBorder
                  : colors.border,
                transform: pressed ? [{ scale: 0.99 }] : undefined,
              },
            ]}
          >
            <View
              style={[
                styles.nextDot,
                {
                  backgroundColor: nextCharge.subscription.isTrial
                    ? colors.warning
                    : nextCharge.subscription.color || colors.accent,
                },
              ]}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.nextTextName,
                {
                  color: nextCharge.subscription.isTrial
                    ? colors.warning
                    : colors.text,
                },
              ]}
            >
              Next: {nextCharge.subscription.name}
            </Text>
            <Text
              style={[
                styles.nextTextMeta,
                TABULAR_NUMS,
                {
                  color: nextCharge.subscription.isTrial
                    ? colors.warning
                    : colors.textSecondary,
                },
              ]}
            >
              · {formatCountdownLabel(nextCharge.daysUntil).toLowerCase()} ·{' '}
              {formatCurrency(nextCharge.homeAmount, homeCurrency)}
            </Text>
            <AppIcon
              name="chevron-forward"
              size={14}
              color={
                nextCharge.subscription.isTrial
                  ? colors.warning
                  : colors.textMuted
              }
            />
          </Pressable>
        ) : (
          <View
            style={[
              styles.nextBar,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[styles.nextDot, { backgroundColor: colors.accent }]}
            />
            <Text style={[styles.nextText, { color: colors.textSecondary }]}>
              Add a plan to start your 30-day bill radar
            </Text>
          </View>
        )}
      </View>

      {/* Integrated Hairline-Divided Summary Footer (zero nested boxes) */}
      <View style={[styles.footerStrip, { borderTopColor: colors.divider }]}>
        <View style={styles.footerCell}>
          <Text style={[styles.cellLabel, { color: colors.textMuted }]}>
            {periodView === 'monthly' ? 'Yearly' : 'Monthly'}
          </Text>
          <RollingNumber
            value={secondaryValue}
            formatted={formatCurrency(secondaryValue, homeCurrency)}
            style={[
              styles.cellValue,
              TABULAR_NUMS,
              { color: colors.text, fontFamily: FONT_SANS },
            ]}
            accessibilityLabel={`${periodView === 'monthly' ? 'Yearly' : 'Monthly'} total ${formatCurrency(
              secondaryValue,
              homeCurrency
            )}`}
          />
        </View>

        <View style={[styles.vDivider, { backgroundColor: colors.divider }]} />

        <View style={styles.footerCell}>
          <Text style={[styles.cellLabel, { color: colors.textMuted }]}>
            Active
          </Text>
          <Text
            style={[
              styles.cellValue,
              TABULAR_NUMS,
              { color: colors.text, fontFamily: FONT_MONO },
            ]}
          >
            {userIsPro
              ? String(totals.activeCount)
              : `${totals.activeCount}/${FREE_ACTIVE_LIMIT}`}
          </Text>
        </View>

        <View style={[styles.vDivider, { backgroundColor: colors.divider }]} />

        <View style={styles.footerCell}>
          <Text
            style={[
              styles.cellLabel,
              {
                color:
                  totals.trialCount > 0 ? colors.warning : colors.textMuted,
              },
            ]}
          >
            Trials
          </Text>
          <Text
            style={[
              styles.cellValue,
              TABULAR_NUMS,
              {
                color: totals.trialCount > 0 ? colors.warning : colors.text,
                fontFamily: FONT_MONO,
              },
            ]}
          >
            {totals.trialCount}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.outer,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 14,
  },
  cardCompact: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  eyebrowGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    flexShrink: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 13,
    fontWeight: '600',
  },
  previewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  previewDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  previewBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  dialContainer: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: 2,
    position: 'relative',
    minHeight: 126,
  },
  dialAmountOverlay: {
    position: 'absolute',
    bottom: 4,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  heroAmount: {
    fontSize: 38,
    fontWeight: '700',
    letterSpacing: -1.3,
    lineHeight: 42,
    textAlign: 'center',
  },
  heroAmountCompact: {
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -1.0,
  },
  heroUnit: {
    fontSize: 17,
    fontWeight: '500',
    letterSpacing: -0.3,
  },
  nextBarWrap: {
    alignItems: 'center',
  },
  nextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: RADIUS.inner,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  nextDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    flexShrink: 0,
  },
  nextText: {
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
  },
  nextTextName: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    minWidth: 0,
  },
  nextTextMeta: {
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 0,
  },
  footerStrip: {
    borderTopWidth: 1,
    paddingTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 2,
  },
  vDivider: {
    width: 1,
    height: 28,
  },
  cellLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  cellValue: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
