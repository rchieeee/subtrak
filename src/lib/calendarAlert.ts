import { getMonthCharges } from './calendarInsights';
import { downloadTextFile } from './fileDownload';
import {
  addDaysToDateString,
  formatCurrency,
  isTrialEndOccurrence,
  parseLocalDate,
} from './money';
import type { CurrencyCode, Subscription } from '../types/subscription';

function toIcsDate(dateStr: string): string {
  return dateStr.replace(/-/g, '');
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function toSafeSlug(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'subscription';
}

/**
 * Generates an RFC 5545 calendar event (.ics) with a VALARM trigger N days
 * before the billing or trial end date so native calendar apps notify the user.
 */
export function buildRenewalIcs(
  sub: Subscription,
  effectiveDate: string,
  homeAmountFormatted: string
): string {
  const rawLeadDays =
    typeof sub.reminderDaysBefore === 'number' &&
    Number.isFinite(sub.reminderDaysBefore)
      ? sub.reminderDaysBefore
      : 3;
  const leadDays = Math.max(1, Math.min(30, Math.round(rawLeadDays)));
  const startDate = toIcsDate(effectiveDate);
  const endDate = toIcsDate(addDaysToDateString(effectiveDate, 1));
  const isTrial = isTrialEndOccurrence(sub, effectiveDate);
  const actionKind = isTrial ? 'Cancel or review trial' : 'Upcoming renewal';
  const summary = `Subtrak: ${actionKind} — ${sub.name} (${homeAmountFormatted})`;

  const descLines = [
    `${sub.name} (${homeAmountFormatted}) is scheduled on ${effectiveDate}.`,
    `Payment method: ${sub.paymentMethod}.`,
    `Reminder set ${leadDays} ${leadDays === 1 ? 'day' : 'days'} ahead via Subtrak.`,
  ];
  if (sub.cancelUrl) {
    descLines.push(`Cancel / manage billing: ${sub.cancelUrl}`);
  }
  const description = descLines.join('\n');
  const alarmDesc = isTrial
    ? `${sub.name} trial ends soon (${homeAmountFormatted}).`
    : `${sub.name} renews soon (${homeAmountFormatted}).`;

  const dtStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const safeUrl =
    sub.cancelUrl && /^https?:\/\//i.test(sub.cancelUrl.trim())
      ? sub.cancelUrl.trim()
      : null;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Subtrak//Subscription Ledger//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:subtrak-${sub.id}-${startDate}@subtrak.app`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${startDate}`,
    `DTEND;VALUE=DATE:${endDate}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    ...(safeUrl ? [`URL:${safeUrl}`] : []),
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(alarmDesc)}`,
    `TRIGGER:-P${leadDays}D`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function getRenewalReminderFilename(sub: Subscription): string {
  return `subtrak-${toSafeSlug(sub.name)}-reminder.ics`;
}

export function downloadRenewalReminder(
  sub: Subscription,
  effectiveDate: string,
  homeAmountFormatted: string
): { ok: boolean; filename: string } {
  const filename = getRenewalReminderFilename(sub);
  const icsContent = buildRenewalIcs(sub, effectiveDate, homeAmountFormatted);
  return { ok: downloadTextFile(icsContent, filename, 'text/calendar;charset=utf-8'), filename };
}

function leadDaysFor(sub: Subscription): number {
  const raw =
    typeof sub.reminderDaysBefore === 'number' && Number.isFinite(sub.reminderDaysBefore)
      ? sub.reminderDaysBefore
      : 3;
  return Math.max(1, Math.min(30, Math.round(raw)));
}

/**
 * Pro: every charge in the next 12 months as one calendar file. Each event
 * has two reminders: the plan's own lead time (N days before, at the time
 * the calendar app uses for all-day alerts) and 9:00 on the day itself.
 * Event ids are stable per plan and day, so importing again updates events
 * instead of doubling them in most calendar apps.
 */
export function buildYearIcs(
  subscriptions: Subscription[],
  homeCurrency: CurrencyCode,
  today: string
): { content: string; count: number } {
  const end = addDaysToDateString(today, 365);
  const start = parseLocalDate(today);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Subtrak//Renewals//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Subtrak renewals',
  ];
  const dtStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
  let count = 0;
  for (let i = 0; i <= 12; i += 1) {
    const month = new Date(start.getFullYear(), start.getMonth() + i, 1);
    const { events } = getMonthCharges(subscriptions, month.getFullYear(), month.getMonth(), homeCurrency);
    for (const event of events) {
      if (event.date < today || event.date >= end) continue;
      const sub = event.subscription;
      const amount = formatCurrency(event.homeAmount, homeCurrency);
      const lead = leadDaysFor(sub);
      const what = event.isTrialEnd ? `${sub.name} trial ends` : `${sub.name} renews`;
      const description = [
        event.isTrialEnd
          ? `The free trial turns into a paid plan: ${amount}.`
          : `${amount} is charged today.`,
        sub.cancelUrl ? `Cancel or manage: ${sub.cancelUrl}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      const safeUrl =
        sub.cancelUrl && /^https?:\/\//i.test(sub.cancelUrl.trim())
          ? sub.cancelUrl.trim()
          : null;
      lines.push(
        'BEGIN:VEVENT',
        `UID:subtrak-${sub.id}-${toIcsDate(event.date)}@subtrak.app`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART;VALUE=DATE:${toIcsDate(event.date)}`,
        `DTEND;VALUE=DATE:${toIcsDate(addDaysToDateString(event.date, 1))}`,
        `SUMMARY:${escapeIcsText(`${what} (${amount})`)}`,
        `DESCRIPTION:${escapeIcsText(description)}`,
        ...(safeUrl ? [`URL:${safeUrl}`] : []),
        'TRANSP:TRANSPARENT',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`${what} in ${lead} ${lead === 1 ? 'day' : 'days'} (${amount})`)}`,
        `TRIGGER:-P${lead}D`,
        'END:VALARM',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`${what} today (${amount})`)}`,
        'TRIGGER:PT9H',
        'END:VALARM',
        'END:VEVENT'
      );
      count += 1;
    }
  }
  lines.push('END:VCALENDAR', '');
  return { content: lines.join('\r\n'), count };
}
