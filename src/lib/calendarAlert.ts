import { addDaysToDateString } from './money';
import type { Subscription } from '../types/subscription';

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
  const actionKind = sub.isTrial ? 'Cancel or review trial' : 'Upcoming renewal';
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
  const alarmDesc = sub.isTrial
    ? `${sub.name} trial ends soon (${homeAmountFormatted}).`
    : `${sub.name} renews soon (${homeAmountFormatted}).`;

  const dtStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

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

export function downloadRenewalReminder(
  sub: Subscription,
  effectiveDate: string,
  homeAmountFormatted: string
): { ok: boolean; filename: string } {
  const filename = `subtrak-${toSafeSlug(sub.name)}-reminder.ics`;
  const icsContent = buildRenewalIcs(sub, effectiveDate, homeAmountFormatted);

  if (
    typeof document !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined'
  ) {
    const blob = new Blob([icsContent], {
      type: 'text/calendar;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return { ok: true, filename };
  }

  return { ok: false, filename };
}
