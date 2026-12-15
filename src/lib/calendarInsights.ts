import {
  convertCurrency,
  getOccurrencesInMonth,
  isTrialEndOccurrence,
} from './money';
import type { CurrencyCode, Subscription } from '../types/subscription';

export interface CalendarBillEvent {
  date: string;
  subscription: Subscription;
  homeAmount: number;
  /** True only on the day a trial converts to its first paid charge. */
  isTrialEnd?: boolean;
}

export interface MonthCharges {
  /** Every charge in the month, earliest first. */
  events: CalendarBillEvent[];
  /** The same charges keyed by YYYY-MM-DD. */
  byDate: Map<string, CalendarBillEvent[]>;
  /** Sum of the month's charges in the home currency. */
  total: number;
}

/**
 * Every charge that lands in one calendar month, for active plans only.
 * A trial's end date counts as its first paid charge (isTrialEnd).
 */
export function getMonthCharges(
  subscriptions: Subscription[],
  year: number,
  monthIndexZeroBased: number,
  homeCurrency: CurrencyCode
): MonthCharges {
  const byDate = new Map<string, CalendarBillEvent[]>();
  const events: CalendarBillEvent[] = [];
  let total = 0;

  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;
    const homeAmount = convertCurrency(sub.amount, sub.currency, homeCurrency);
    for (const date of getOccurrencesInMonth(sub, year, monthIndexZeroBased)) {
      const event: CalendarBillEvent = {
        date,
        subscription: sub,
        homeAmount,
        isTrialEnd: isTrialEndOccurrence(sub, date),
      };
      events.push(event);
      total += homeAmount;
      const list = byDate.get(date);
      if (list) list.push(event);
      else byDate.set(date, [event]);
    }
  }

  events.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.subscription.name.localeCompare(b.subscription.name)
  );
  return { events, byDate, total };
}
