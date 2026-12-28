import { CATEGORIES } from '../data/categories';
import {
  convertCurrency,
  formatCycleLabel,
  getEffectiveChargeDate,
  getTrialEndDate,
  isTrialActive,
  normalizeToMonthly,
} from './money';
import type { CurrencyCode, Subscription } from '../types/subscription';

/**
 * Quotes a cell when it needs it, and defuses text a spreadsheet would run
 * as a formula (a name like "=HYPERLINK(...)" typed into Subtrak).
 */
export function csvCell(value: string | number, { text = true } = {}): string {
  let out = String(value);
  if (text && /^[=+\-@\t\r]/.test(out)) out = `'${out}`;
  return /[",\r\n]/.test(out) ? `"${out.replace(/"/g, '""')}"` : out;
}

/**
 * Every subscription as CSV for Excel, Numbers or Google Sheets. Dates stay
 * YYYY-MM-DD so spreadsheets read them as dates; amounts stay plain numbers.
 */
export function buildSubscriptionsCsv(
  subscriptions: Subscription[],
  homeCurrency: CurrencyCode,
  today: string
): string {
  const header = [
    'Name',
    'Status',
    'Price',
    'Currency',
    'Billing',
    'Next charge',
    `Monthly cost (${homeCurrency})`,
    'Category',
    'Payment method',
    'Trial ends',
    'Cancelled on',
    'Notes',
  ];
  const rows = [...subscriptions]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((sub) => {
      const active = sub.status === 'active';
      const monthly = active
        ? normalizeToMonthly(
            convertCurrency(sub.amount, sub.currency, homeCurrency),
            sub.cycleUnit,
            sub.cycleCount
          )
        : null;
      return [
        csvCell(sub.name),
        csvCell(active ? 'Active' : 'Cancelled'),
        csvCell(sub.amount, { text: false }),
        csvCell(sub.currency),
        csvCell(formatCycleLabel(sub.cycleUnit, sub.cycleCount)),
        csvCell(active ? getEffectiveChargeDate(sub, today) : ''),
        csvCell(monthly === null ? '' : monthly.toFixed(2), { text: false }),
        csvCell(CATEGORIES[sub.categoryId]?.label ?? ''),
        csvCell(sub.paymentMethod ?? ''),
        csvCell(isTrialActive(sub, today) ? getTrialEndDate(sub) ?? '' : ''),
        csvCell(sub.cancelledAt ?? ''),
        csvCell(sub.notes ?? ''),
      ].join(',');
    });
  return [header.map((h) => csvCell(h)).join(','), ...rows].join('\r\n') + '\r\n';
}
