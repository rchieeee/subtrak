/// <reference types="jest" />
import { CURRENCIES } from '../../data/currencies';
import { calculateDashboardTotals, formatCurrency } from '../money';
import {
  buildPreviewSubscriptions,
  getOnboardingTemplates,
  getTrakOnboardingState,
  getTrakOverviewState,
  getTrakPokeReply,
  ONBOARDING_TEMPLATE_IDS,
} from '../onboardingPreview';

describe('onboardingPreview helpers', () => {
  test('getOnboardingTemplates returns all 8 curated services including official icons', () => {
    const templates = getOnboardingTemplates();
    expect(templates).toHaveLength(8);
    expect(templates.map((t) => t.id)).toEqual([...ONBOARDING_TEMPLATE_IDS]);

    const officialIds = [
      'netflix',
      'spotify',
      'youtube-premium',
      'chatgpt-plus',
      'disney-plus',
      'canva-pro',
    ];
    for (const id of officialIds) {
      expect(templates.some((t) => t.id === id)).toBe(true);
    }
  });

  test('buildPreviewSubscriptions generates staggered billing dates and exact USD & PHP totals', () => {
    const templates = getOnboardingTemplates();
    const picked = templates.filter(
      (t) => t.id === 'netflix' || t.id === 'spotify'
    );
    const previewSubs = buildPreviewSubscriptions(picked, '2026-12-01');

    expect(previewSubs).toHaveLength(2);
    expect(previewSubs[0].nextBillingDate).toBe('2026-12-07');
    expect(previewSubs[1].nextBillingDate).toBe('2026-12-11');

    const usdTotals = calculateDashboardTotals(previewSubs, 'USD', '2026-12-01');
    expect(usdTotals.activeCount).toBe(2);
    expect(usdTotals.monthlyTotal).toBeCloseTo(27.48, 2);
    expect(usdTotals.yearlyTotal).toBeCloseTo(329.76, 2);

    const phpTotals = calculateDashboardTotals(previewSubs, 'PHP', '2026-12-01');
    expect(phpTotals.monthlyTotal).toBeCloseTo(
      27.48 * CURRENCIES.PHP.rateFromUsd,
      2
    );
    expect(phpTotals.yearlyTotal).toBeCloseTo(
      329.76 * CURRENCIES.PHP.rateFromUsd,
      2
    );
  });

  test('getTrakOnboardingState transitions smoothly from chill to curious to alert', () => {
    const chill = getTrakOnboardingState({
      selectedCount: 0,
      monthlyTotal: 0,
      yearlyTotal: 0,
      homeCurrency: 'USD',
      monthlyUsdEquivalent: 0,
    });
    expect(chill.mood).toBe('chill');
    expect(chill.statusPill).toBe('Ready');
    expect(chill.tone).toBe('neutral');

    const curious = getTrakOnboardingState({
      selectedCount: 2,
      monthlyTotal: 27.48,
      yearlyTotal: 329.76,
      homeCurrency: 'USD',
      monthlyUsdEquivalent: 27.48,
    });
    expect(curious.mood).toBe('curious');
    expect(curious.statusPill).toBe('Preview');
    expect(curious.tone).toBe('accent');
    // Trak gives the daily figure; the dial beside him already shows month and year.
    expect(curious.caption).toContain(formatCurrency(329.76 / 365, 'USD'));
    expect(curious.caption).not.toContain(formatCurrency(329.76, 'USD'));

    const alertByCount = getTrakOnboardingState({
      selectedCount: 4,
      monthlyTotal: 61.47,
      yearlyTotal: 737.64,
      homeCurrency: 'USD',
      monthlyUsdEquivalent: 61.47,
    });
    expect(alertByCount.mood).toBe('alert');
    expect(alertByCount.statusPill).toBe('Heads up');
    expect(alertByCount.tone).toBe('warning');

    const alertBySpend = getTrakOnboardingState({
      selectedCount: 3,
      monthlyTotal: 68,
      yearlyTotal: 816,
      homeCurrency: 'USD',
      monthlyUsdEquivalent: 68,
    });
    expect(alertBySpend.mood).toBe('alert');
  });

  test('getTrakPokeReply cycles cleanly for empty and populated selections', () => {
    const emptyReply = getTrakPokeReply(0, 1);
    const activeReply = getTrakPokeReply(2, 1);
    expect(emptyReply.length).toBeGreaterThan(10);
    expect(activeReply).not.toBe(emptyReply);
  });

  test('getTrakOverviewState reflects alert, celebrate, calm, and chill states', () => {
    const emptyTotals = calculateDashboardTotals([], 'USD', '2026-12-01');
    const chillOverview = getTrakOverviewState(emptyTotals, 'USD', 0);
    expect(chillOverview.mood).toBe('chill');
    expect(chillOverview.pill).toBe('All quiet');

    const picked = getOnboardingTemplates().slice(0, 2);
    const activeSubs = buildPreviewSubscriptions(picked, '2026-12-01');
    const activeTotals = calculateDashboardTotals(activeSubs, 'USD', '2026-12-01');

    const celebrateOverview = getTrakOverviewState(activeTotals, 'USD', 2);
    expect(celebrateOverview.mood).toBe('celebrate');
    expect(celebrateOverview.pill).toBe('All set');

    const calmOverview = getTrakOverviewState(activeTotals, 'USD', 0);
    expect(calmOverview.mood).toBe('calm');
    expect(calmOverview.cycleMessages.length).toBeGreaterThanOrEqual(2);

    const trialSub = {
      ...activeSubs[0],
      isTrial: true,
      trialEndsAt: '2026-12-03',
    };
    const trialTotals = calculateDashboardTotals(
      [trialSub, activeSubs[1]],
      'USD',
      '2026-12-01'
    );
    const alertOverview = getTrakOverviewState(trialTotals, 'USD', 2);
    expect(alertOverview.mood).toBe('alert');
    expect(alertOverview.tone).toBe('warning');
  });
});
