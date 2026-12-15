import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SERVICE_TEMPLATES } from '../../data/templates';
import {
  addDaysToDateString,
  calculateWorthIt,
  formatCurrency,
  formatCycleLabel,
  formatFriendlyDate,
  normalizeToYearly,
} from '../../lib/money';
import {
  FONT_NUMERIC,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../../theme/theme';
import type { ServiceTemplate } from '../../types/subscription';
import { PeekingTrak } from '../PeekingTrak';
import { ServiceBadge } from '../ServiceBadge';
import { SubtrakMascot } from '../SubtrakMascot';
import { HairlineDivider } from '../ui/Surface';

/**
 * Illustrations for the landing page's feature rows. Each one is drawn with
 * the app's own components (PeekingTrak, ServiceBadge, the money helpers), so
 * what a visitor sees is what the app shows. Anything that depends on today's
 * date takes `today` from the page, which passes it only after hydration.
 */

const tpl = (id: string): ServiceTemplate => {
  const found = SERVICE_TEMPLATES.find((t) => t.id === id);
  if (!found) throw new Error(`Missing template ${id}`);
  return found;
};

function Card({ children }: { children: React.ReactNode }) {
  const { colors, isDark } = useTheme();
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface }, getCardElevation(isDark)]}
    >
      {children}
    </View>
  );
}

function Row({
  template,
  title,
  sub,
  subColor,
  amount,
  amountStruck,
}: {
  template: ServiceTemplate;
  title?: string;
  sub: string;
  subColor?: string;
  amount: string;
  amountStruck?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <ServiceBadge
        templateId={template.id}
        iconText={template.monogram}
        color={template.color}
        name={template.name}
        size={32}
      />
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.text }]}>
          {title ?? template.name}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.rowSub, { color: subColor ?? colors.textSecondary }]}
        >
          {sub}
        </Text>
      </View>
      <Text
        style={[
          styles.rowAmount,
          TABULAR_NUMS,
          {
            color: amountStruck ? colors.textSecondary : colors.text,
            textDecorationLine: amountStruck ? 'line-through' : 'none',
          },
        ]}
      >
        {amount}
      </Text>
    </View>
  );
}

/** Trak peeks over a trial that is about to bill. */
export function TrialVisual({ today }: { today: string }) {
  const { colors } = useTheme();
  const chatgpt = tpl('chatgpt-plus');
  const ends = addDaysToDateString(today, 2);
  return (
    <PeekingTrak
      mood="alert"
      tone="warning"
      pillText="Trial ending"
      message="Cancel before it ends if you won’t keep it."
      compact
    >
      <Card>
        <Row
          template={chatgpt}
          sub={`Free until ${formatFriendlyDate(ends, { weekday: true }, today)}`}
          subColor={colors.warning}
          amount={`${formatCurrency(chatgpt.defaultAmount, chatgpt.defaultCurrency)}/mo`}
        />
      </Card>
    </PeekingTrak>
  );
}

const CALENDAR_SAMPLE: { id: string; day: number }[] = [
  { id: 'netflix', day: 3 },
  { id: 'spotify', day: 9 },
  { id: 'icloud-plus', day: 14 },
  { id: 'youtube-premium', day: 21 },
  { id: 'chatgpt-plus', day: 27 },
];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** This month, with a service icon on each charge day. */
export function CalendarVisual({ today }: { today: string }) {
  const { colors } = useTheme();
  const [y, m, d] = today.split('-').map(Number);
  const first = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: first }, () => null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const byDay = new Map(CALENDAR_SAMPLE.map((s) => [s.day, tpl(s.id)]));

  return (
    <Card>
      <View style={styles.calHeader}>
        <Text style={[styles.calMonth, { color: colors.text }]}>
          {MONTH_NAMES[m - 1]}
        </Text>
        <Text style={[styles.calYear, { color: colors.accent }]}>{y}</Text>
      </View>
      <View style={styles.calGrid}>
        {WEEKDAY_INITIALS.map((w, i) => (
          <Text
            key={`w${i}`}
            style={[styles.calWeekday, { color: colors.textSecondary }]}
          >
            {w}
          </Text>
        ))}
        {cells.map((day, i) => {
          const charge = day ? byDay.get(day) : undefined;
          const isToday = day === d;
          return (
            <View key={`c${i}`} style={styles.calCell}>
              {day ? (
                <>
                  {/* Same marks as the Calendar tab: today is green, not circled. */}
                  <View style={styles.calDayDot}>
                    <Text
                      style={[
                        styles.calDay,
                        TABULAR_NUMS,
                        {
                          color: isToday ? colors.accent : colors.text,
                          fontWeight: isToday ? '700' : '400',
                        },
                      ]}
                    >
                      {day}
                    </Text>
                  </View>
                  {charge ? (
                    <ServiceBadge
                      templateId={charge.id}
                      iconText={charge.monogram}
                      color={charge.color}
                      name={charge.name}
                      size={16}
                    />
                  ) : (
                    <View style={styles.calBadgeSpace} />
                  )}
                </>
              ) : null}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

/** A cancelled plan and the yearly total it adds to. */
export function KeptVisual() {
  const { colors } = useTheme();
  const netflix = tpl('netflix');
  const yearly = normalizeToYearly(
    netflix.defaultAmount,
    netflix.defaultCycleUnit,
    netflix.defaultCycleCount
  );
  return (
    <Card>
      <View style={styles.keptTop}>
        <SubtrakMascot mood="celebrate" size={64} interactive />
        <View style={styles.rowText}>
          <Text style={[styles.keptLabel, { color: colors.textSecondary }]}>
            Kept by cancelling
          </Text>
          <Text
            style={[
              styles.keptAmount,
              TABULAR_NUMS,
              { color: colors.accent, fontFamily: FONT_NUMERIC },
            ]}
          >
            {formatCurrency(yearly, netflix.defaultCurrency)}
            <Text style={[styles.keptUnit, { color: colors.textSecondary }]}>
              {' '}a year
            </Text>
          </Text>
        </View>
      </View>
      <HairlineDivider />
      <Row
        template={netflix}
        sub="Marked as cancelled"
        amount={`${formatCurrency(netflix.defaultAmount, netflix.defaultCurrency)}/mo`}
        amountStruck
      />
    </Card>
  );
}

const LIST_SAMPLE = ['spotify', 'icloud-plus', 'notion', 'canva-pro'];

/** A few plans, the way the Subscriptions tab lists them. */
export function ListVisual() {
  return (
    <Card>
      {LIST_SAMPLE.map((id, idx) => {
        const t = tpl(id);
        return (
          <React.Fragment key={id}>
            {idx > 0 ? <HairlineDivider insetLeft={60} /> : null}
            <Row
              template={t}
              sub={formatCycleLabel(t.defaultCycleUnit, t.defaultCycleCount)}
              amount={formatCurrency(t.defaultAmount, t.defaultCurrency)}
            />
          </React.Fragment>
        );
      })}
    </Card>
  );
}

/** Cost per use from the app's own worth-it calculation. */
export function WorthVisual() {
  const { colors } = useTheme();
  const spotify = tpl('spotify');
  // A fixed reference day keeps this deterministic: 14 uses in the last 30 days.
  const ref = '2026-01-31';
  const checkins = Array.from({ length: 14 }, (_, i) => ({
    id: `u${i}`,
    checkedInAt: addDaysToDateString(ref, -i * 2),
  }));
  const worth = calculateWorthIt(spotify.defaultAmount, checkins, ref);
  const perUse = worth.costPerUse ?? 0;
  return (
    <Card>
      <Row
        template={spotify}
        sub={`Used ${worth.usesLast30Days} times in 30 days`}
        amount={`${formatCurrency(spotify.defaultAmount, spotify.defaultCurrency)}/mo`}
      />
      <HairlineDivider />
      <View style={styles.worthBottom}>
        <Text
          style={[
            styles.keptAmount,
            TABULAR_NUMS,
            { color: colors.text, fontFamily: FONT_NUMERIC },
          ]}
        >
          {formatCurrency(perUse, spotify.defaultCurrency)}
          <Text style={[styles.keptUnit, { color: colors.textSecondary }]}>
            {' '}a use
          </Text>
        </Text>
        <Text style={[styles.worthVerdict, { color: colors.accent }]}>
          {worth.label}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
    width: '100%',
  },
  row: {
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  rowSub: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: FONT_SANS,
  },
  rowAmount: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },

  calHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  calMonth: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  calYear: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 8,
    paddingBottom: 12,
  },
  calWeekday: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
    fontFamily: FONT_SANS,
    paddingBottom: 4,
  },
  calCell: {
    width: `${100 / 7}%`,
    height: 52,
    alignItems: 'center',
    gap: 3,
    paddingTop: 2,
  },
  calDayDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDay: {
    fontSize: 15,
    fontFamily: FONT_SANS,
  },
  calBadgeSpace: {
    height: 16,
  },

  keptTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  keptLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  keptAmount: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
  },
  keptUnit: {
    fontSize: 17,
    fontWeight: '400',
    fontFamily: FONT_SANS,
  },
  worthBottom: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  worthVerdict: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
});
