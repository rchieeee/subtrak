import { parseLocalDate } from './money';
import type { Subscription } from '../types/subscription';

export interface CalendarBillEvent {
  date: string;
  subscription: Subscription;
  homeAmount: number;
  /** True only on the day a trial converts to its first paid charge. */
  isTrialEnd?: boolean;
}

export interface WeekRhythmBucket {
  weekIndex: number;
  label: string;
  rangeLabel: string;
  totalAmount: number;
  billCount: number;
  trialCount: number;
  shareRatio: number;
  isHeaviest: boolean;
  firstEventDate: string | null;
}

export interface MonthlyWeekRhythm {
  weeks: WeekRhythmBucket[];
  heaviestWeek: WeekRhythmBucket | null;
  trialEventCount: number;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Formats a YYYY-MM-DD local date into a concise human date like `Wed, Dec 16`.
 */
export function formatShortCalendarDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return `${SHORT_WEEKDAYS[d.getDay()]}, ${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/**
 * Aggregates scheduled monthly bills into 4 consistent week buckets (days 1-7, 8-14,
 * 15-21, 22-end) so users spot heavy cash-flow clusters and click to jump directly.
 */
export function computeMonthlyWeekRhythm(
  events: CalendarBillEvent[],
  year: number,
  monthIndexZeroBased: number
): MonthlyWeekRhythm {
  const daysInMonth = new Date(year, monthIndexZeroBased + 1, 0).getDate();
  const monShort = SHORT_MONTHS[monthIndexZeroBased] ?? '';

  const defs = [
    { start: 1, end: 7, label: 'W1' },
    { start: 8, end: 14, label: 'W2' },
    { start: 15, end: 21, label: 'W3' },
    { start: 22, end: daysInMonth, label: 'W4' },
  ];

  const accum = defs.map((def, weekIndex) => ({
    weekIndex,
    label: def.label,
    rangeLabel: `${monShort} ${def.start}–${def.end}`,
    totalAmount: 0,
    billCount: 0,
    trialCount: 0,
    firstEventDate: null as string | null,
  }));

  let trialEventCount = 0;

  for (const ev of events) {
    const parsed = parseLocalDate(ev.date);
    if (
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== monthIndexZeroBased
    ) {
      continue;
    }
    const day = parsed.getDate();
    const bucketIdx = day <= 7 ? 0 : day <= 14 ? 1 : day <= 21 ? 2 : 3;
    const bucket = accum[bucketIdx];

    bucket.totalAmount += ev.homeAmount;
    bucket.billCount += 1;
    if (ev.isTrialEnd ?? ev.subscription.isTrial) {
      bucket.trialCount += 1;
      trialEventCount += 1;
    }
    if (!bucket.firstEventDate || ev.date < bucket.firstEventDate) {
      bucket.firstEventDate = ev.date;
    }
  }

  const maxTotal = Math.max(...accum.map((b) => b.totalAmount), 0);
  const weeks: WeekRhythmBucket[] = accum.map((b) => ({
    ...b,
    shareRatio: maxTotal > 0 ? b.totalAmount / maxTotal : 0,
    isHeaviest: maxTotal > 0 && b.totalAmount === maxTotal,
  }));

  const heaviestWeek = weeks.find((w) => w.isHeaviest) ?? null;

  return { weeks, heaviestWeek, trialEventCount };
}
