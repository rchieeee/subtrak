import { getMonthCharges, type CalendarBillEvent } from './calendarInsights';
import { parseLocalDate } from './money';
import type { CurrencyCode, Subscription } from '../types/subscription';

export interface AwaySummary {
  /** Every charge from the day you leave to the day you're back, earliest first. */
  events: CalendarBillEvent[];
  /** Their sum in the home currency. */
  total: number;
  /** The charges that are a free trial turning paid. */
  trialEnds: CalendarBillEvent[];
}

/** Two years is the longest trip Away mode looks at. */
const MAX_MONTHS = 24;

/**
 * What renews while you're away: active plans only, both days included.
 * Built on the calendar's own month charges, so trials and converted trials
 * land on the same days as in the Calendar tab.
 */
export function getChargesBetween(
  subscriptions: Subscription[],
  leaving: string,
  back: string,
  homeCurrency: CurrencyCode
): AwaySummary {
  if (back < leaving) return { events: [], total: 0, trialEnds: [] };
  const start = parseLocalDate(leaving);
  const events: CalendarBillEvent[] = [];
  for (let i = 0; i < MAX_MONTHS; i += 1) {
    const month = new Date(start.getFullYear(), start.getMonth() + i, 1);
    const charges = getMonthCharges(
      subscriptions,
      month.getFullYear(),
      month.getMonth(),
      homeCurrency
    );
    for (const event of charges.events) {
      if (event.date >= leaving && event.date <= back) events.push(event);
    }
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    if (nextMonth > parseLocalDate(back)) break;
  }
  return {
    events,
    total: events.reduce((sum, e) => sum + e.homeAmount, 0),
    trialEnds: events.filter((e) => e.isTrialEnd),
  };
}
