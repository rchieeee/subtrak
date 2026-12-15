import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { PAYMENT_CONFIG } from '../../config/payments';
import { PLAN_FEATURES, type PlanFeature } from '../../lib/entitlements';
import { formatFriendlyDate } from '../../lib/money';
import {
  formatPeso,
  getLaunchOffer,
  getPlanPrice,
  PLAN_NAMES,
} from '../../lib/payments';
import { FONT_SANS, getCardElevation, RADIUS, TABULAR_NUMS, useTheme } from '../../theme/theme';
import type { EntitlementPlan } from '../../types/subscription';
import { AppIcon } from '../ui/AppIcon';

/**
 * Free, Plus and Pro side by side, with the launch offer while it runs.
 * Shown only when the plans are on sale. No buttons in the cards: plans are
 * bought inside the app, so the page keeps its one "Open Subtrak" action.
 */
export function PlansSection({ isWide, today }: { isWide: boolean; today: string | null }) {
  const { colors, isDark } = useTheme();
  // Dates come from the visitor's clock; before it is known, show no offer.
  const offer = today ? getLaunchOffer(PAYMENT_CONFIG.launchOffer, today) : null;
  const plans: EntitlementPlan[] = ['free', 'plus', 'pro'];

  return (
    <View style={styles.section}>
      <View style={[styles.head, isWide && styles.headWide]}>
        <Text
          accessibilityRole="header"
          style={[styles.title, isWide && styles.titleWide, { color: colors.text }]}
        >
          Free, Plus and Pro
        </Text>
        <Text style={[styles.body, isWide && styles.bodyWide, { color: colors.textSecondary }]}>
          Start free. Plus and Pro are paid a month at a time with GCash, Maya
          or your bank app, and nothing renews on its own.
        </Text>
        {offer ? (
          <Text
            style={[styles.offer, isWide && [styles.bodyWide, styles.offerWide], { color: colors.textSecondary }]}
          >
            <Text style={{ color: colors.accent, fontWeight: '600' }}>
              Launch offer: {offer.percentOff}% off your first month of Plus or Pro.
            </Text>{' '}
            {offer.daysLeft === 0
              ? 'Ends today.'
              : offer.daysLeft === 1
              ? 'Ends tomorrow.'
              : `Ends ${formatFriendlyDate(offer.endsOn, { weekday: true }, today ?? undefined)}, in ${offer.daysLeft} days.`}
            {offer.permitNumber ? ` Per DTI Fair Trade Permit No. ${offer.permitNumber}.` : ''}
          </Text>
        ) : null}
      </View>

      <View style={[styles.cards, isWide && styles.cardsWide]}>
        {plans.map((plan) => {
          const price =
            plan === 'free' ? null : getPlanPrice(PAYMENT_CONFIG, plan, today ?? '', true);
          const shownPrice = price ? price.firstMonth ?? price.monthly : 0;
          const priceNote = !price
            ? 'No account needed'
            : price.firstMonth !== null
            ? `for the first month, then ${formatPeso(price.monthly)} a month`
            : 'a month';
          const features: PlanFeature[] =
            plan === 'pro'
              ? [{ title: 'Everything in Plus', icon: 'checkmark' }, ...PLAN_FEATURES.pro]
              : PLAN_FEATURES[plan];
          return (
            <View
              key={plan}
              style={[
                styles.card,
                isWide && styles.cardWide,
                { backgroundColor: colors.surface },
                getCardElevation(isDark),
              ]}
            >
              <Text style={[styles.planName, { color: colors.text }]}>
                {plan === 'free' ? 'Free' : PLAN_NAMES[plan]}
              </Text>
              <View style={styles.priceRow}>
                <Text style={[styles.price, TABULAR_NUMS, { color: colors.text }]}>
                  {formatPeso(shownPrice)}
                </Text>
                <Text style={[styles.priceNote, { color: colors.textSecondary }]}>{priceNote}</Text>
              </View>
              <View style={[styles.rule, { backgroundColor: colors.border }]} />
              <View style={styles.features}>
                {features.map((f) => (
                  <View key={f.title} style={styles.feature}>
                    <AppIcon name={f.icon} size={18} color={colors.accent} />
                    <Text style={[styles.featureText, { color: colors.text }]}>{f.title}</Text>
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 24,
  },
  head: {
    gap: 8,
  },
  headWide: {
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: Platform.OS === 'web' ? -0.3 : undefined,
    fontFamily: FONT_SANS,
  },
  titleWide: {
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: Platform.OS === 'web' ? -0.8 : undefined,
    textAlign: 'center',
  },
  body: {
    fontSize: 17,
    lineHeight: 24,
    fontFamily: FONT_SANS,
  },
  bodyWide: {
    fontSize: 19,
    lineHeight: 27,
    textAlign: 'center',
    maxWidth: 640,
  },
  offer: {
    fontSize: 17,
    lineHeight: 24,
    fontFamily: FONT_SANS,
  },
  offerWide: {
    maxWidth: 820,
  },
  cards: {
    gap: 16,
  },
  cardsWide: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  card: {
    borderRadius: RADIUS.outer,
    padding: 20,
    gap: 12,
  },
  cardWide: {
    flex: 1,
  },
  planName: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  priceRow: {
    gap: 2,
  },
  price: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  priceNote: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  rule: {
    height: StyleSheet.hairlineWidth,
  },
  features: {
    gap: 10,
  },
  feature: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  featureText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
});
