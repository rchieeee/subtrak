import { SERVICE_TEMPLATES } from '../data/templates';
import type { CurrencyCode, ServiceTemplate, Subscription } from '../types/subscription';
import {
  addDaysToDateString,
  formatCountdownLabel,
  formatCurrency,
  getTodayLocalDateString,
  type DashboardTotals,
} from './money';

/**
 * Curated popular services featured in the first-run onboarding studio.
 * Places the top consumer apps with official icons in an accessible 2-column grid.
 */
export const ONBOARDING_TEMPLATE_IDS = [
  'netflix',
  'spotify',
  'youtube-premium',
  'chatgpt-plus',
  'disney-plus',
  'canva-pro',
  'icloud-plus',
  'claude-pro',
] as const;

export type OnboardingMascotMood = 'chill' | 'curious' | 'alert' | 'celebrate';
export type OverviewMascotMood = 'chill' | 'calm' | 'alert' | 'celebrate';

export interface TrakOnboardingState {
  mood: OnboardingMascotMood;
  statusPill: string;
  headline: string;
  caption: string;
  tone: 'neutral' | 'accent' | 'warning';
}

export interface TrakOverviewState {
  mood: OverviewMascotMood;
  pill: string;
  message: string;
  tone: 'neutral' | 'accent' | 'warning';
  cycleMessages: string[];
}

/**
 * Returns the ordered 8 onboarding templates without duplicating lookups across renders.
 */
export function getOnboardingTemplates(): ServiceTemplate[] {
  const byId = new Map(SERVICE_TEMPLATES.map((tpl) => [tpl.id, tpl]));
  const ordered: ServiceTemplate[] = [];
  for (const id of ONBOARDING_TEMPLATE_IDS) {
    const match = byId.get(id);
    if (match) ordered.push(match);
  }
  return ordered;
}

/**
 * Synthesizes preview Subscription items matching `useSubscriptionStore.addBulkFromTemplates`
 * renewal staggering so live CycleArcCard ticks and currency totals reflect exact results.
 */
export function buildPreviewSubscriptions(
  selectedTemplates: ServiceTemplate[],
  referenceDateStr: string = getTodayLocalDateString()
): Subscription[] {
  const createdAt = `${referenceDateStr}T00:00:00.000Z`;
  return selectedTemplates.map((tpl, idx) => {
    const offsetDays = ((idx * 4 + 5) % 28) + 1;
    const nextBillingDate = addDaysToDateString(referenceDateStr, offsetDays);

    return {
      id: `preview_${tpl.id}`,
      templateId: tpl.id,
      name: tpl.name,
      amount: tpl.defaultAmount,
      currency: tpl.defaultCurrency,
      cycleUnit: tpl.defaultCycleUnit,
      cycleCount: tpl.defaultCycleCount,
      nextBillingDate,
      categoryId: tpl.categoryId,
      paymentMethod: 'Card',
      reminderDaysBefore: 3,
      isTrial: false,
      status: 'active',
      color: tpl.color,
      iconText: tpl.monogram,
      cancelUrl: tpl.cancelUrl,
      cancelSteps: tpl.cancelSteps,
      priceHistory: [],
      usageCheckins: [],
      createdAt,
      updatedAt: createdAt,
    };
  });
}

/**
 * Computes Trak's mood, status badge, headline, and helpful plain-English guidance
 * directly from the user's live onboarding selections.
 */
export function getTrakOnboardingState(params: {
  selectedCount: number;
  monthlyTotal: number;
  yearlyTotal: number;
  homeCurrency: CurrencyCode;
  monthlyUsdEquivalent: number;
}): TrakOnboardingState {
  const {
    selectedCount,
    monthlyTotal,
    yearlyTotal,
    homeCurrency,
    monthlyUsdEquivalent,
  } = params;

  if (selectedCount <= 0) {
    return {
      mood: 'chill',
      statusPill: 'Ready',
      tone: 'neutral',
      headline: 'Tap any apps you pay for',
      caption: "I'll map your 30-day bill radar and yearly total live.",
    };
  }

  const formattedMonthly = formatCurrency(monthlyTotal, homeCurrency);
  const formattedYearly = formatCurrency(yearlyTotal, homeCurrency);

  if (selectedCount >= 4 || monthlyUsdEquivalent >= 65) {
    return {
      mood: 'alert',
      statusPill: 'Watch mode',
      tone: 'warning',
      headline: `${selectedCount} plans · ${formattedMonthly}/mo`,
      caption: `That's ${formattedYearly}/yr. I'll keep an eye on renewal dates and free trials.`,
    };
  }

  return {
    mood: 'curious',
    statusPill: 'Live preview',
    tone: 'accent',
    headline: `${selectedCount} ${selectedCount === 1 ? 'plan' : 'plans'} lined up`,
    caption: `About ${formattedYearly}/yr so far. Add more or start tracking.`,
  };
}

/**
 * Returns a concise, friendly companion hint when the user taps Trak during setup.
 */
export function getTrakPokeReply(selectedCount: number, pokeCount: number): string {
  const tips =
    selectedCount === 0
      ? [
          'Tap any tile to preview your 30-day dial.',
          'Switch currency anytime for live conversion.',
          'Private by default: data stays on your device.',
        ]
      : [
          'Every tick marks an upcoming renewal date.',
          'Switch currency anytime for live conversion.',
          'Trial alerts catch renewals before auto-billing.',
        ];
  const index = Math.abs(pokeCount - 1) % tips.length;
  return tips[index];
}

/**
 * Computes Peeking Trak's populated Overview mood and cycling factual ledger insights.
 */
export function getTrakOverviewState(
  totals: DashboardTotals,
  homeCurrency: CurrencyCode,
  justCommittedCount: number
): TrakOverviewState {
  const cycleMessages: string[] = [];
  const nextTrial = totals.upcomingTrials[0];
  const nextRenewal = totals.upcomingRenewals[0];

  if (nextTrial) {
    cycleMessages.push(
      `${nextTrial.subscription.name} trial ends ${formatCountdownLabel(
        nextTrial.daysUntil
      ).toLowerCase()} · ${formatCurrency(nextTrial.homeAmount, homeCurrency)}`
    );
  }

  if (nextRenewal) {
    cycleMessages.push(
      `Next charge: ${nextRenewal.subscription.name} ${formatCountdownLabel(
        nextRenewal.daysUntil
      ).toLowerCase()} (${formatCurrency(nextRenewal.homeAmount, homeCurrency)})`
    );
  }

  if (totals.yearlySavings > 0) {
    cycleMessages.push(
      `Kept +${formatCurrency(
        totals.yearlySavings,
        homeCurrency
      )}/yr from cancelled subscriptions`
    );
  }

  if (totals.activeCount > 0) {
    cycleMessages.push(
      `${totals.activeCount} active ${
        totals.activeCount === 1 ? 'plan' : 'plans'
      } · ${formatCurrency(totals.yearlyTotal, homeCurrency)}/yr projected`
    );
  }

  if (totals.upcomingTrials.length > 0 && nextTrial) {
    return {
      mood: 'alert',
      pill: `${totals.upcomingTrials.length} trial alert`,
      message: cycleMessages[0],
      tone: 'warning',
      cycleMessages,
    };
  }

  if (justCommittedCount > 0) {
    const celebrateMsg = `Radar locked in · ${justCommittedCount} ${
      justCommittedCount === 1 ? 'plan' : 'plans'
    } now tracked`;
    return {
      mood: 'celebrate',
      pill: 'Radar locked',
      message: celebrateMsg,
      tone: 'accent',
      cycleMessages: [celebrateMsg, ...cycleMessages],
    };
  }

  if (totals.activeCount > 0) {
    const savedPill =
      totals.yearlySavings > 0
        ? `+${formatCurrency(totals.yearlySavings, homeCurrency)} saved`
        : 'Watching';
    return {
      mood: 'calm',
      pill: savedPill,
      message: cycleMessages[0],
      tone: totals.yearlySavings > 0 ? 'accent' : 'neutral',
      cycleMessages,
    };
  }

  return {
    mood: 'chill',
    pill: 'All quiet',
    message: 'Tap + New anytime to track your first subscription',
    tone: 'neutral',
    cycleMessages: ['Tap + New anytime to track your first subscription'],
  };
}
