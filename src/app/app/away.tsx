import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PlansSheet } from '../../components/PlansSheet';
import { ServiceBadge } from '../../components/ServiceBadge';
import { SubtrakMascot } from '../../components/SubtrakMascot';
import { AppIcon } from '../../components/ui/AppIcon';
import { Button } from '../../components/ui/Button';
import { DateField } from '../../components/ui/DateField';
import { FrostedSurface } from '../../components/ui/FrostedSurface';
import { HairlineDivider } from '../../components/ui/Surface';
import { getChargesBetween } from '../../lib/away';
import { hasPro } from '../../lib/entitlements';
import {
  addDaysToDateString,
  formatCurrency,
  formatFriendlyDate,
  getTodayLocalDateString,
  isValidDateString,
} from '../../lib/money';
import { goBackOr } from '../../lib/navigation';
import { useSubscriptionStore } from '../../store/useSubscriptionStore';
import {
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../../theme/theme';

/**
 * Pro: pick the days you're away and see every charge that lands while
 * you're gone, its total, and which free trials turn paid, so you can pause
 * or cancel before you leave. Each row opens the plan with its cancel steps.
 */
export default function AwayScreen() {
  const { colors, isDark } = useTheme();
  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const today = getTodayLocalDateString();
  const unlocked = hasPro(entitlement, today);

  const [leaving, setLeaving] = useState(today);
  const [back, setBack] = useState(addDaysToDateString(today, 14));
  const [plansVisible, setPlansVisible] = useState(false);

  // Ignore cleared/invalid web date inputs, and keep the range non-empty.
  const changeLeaving = (next: string) => {
    if (!isValidDateString(next)) return;
    setLeaving(next);
    if (next > back) setBack(next);
  };

  const changeBack = (next: string) => {
    if (!isValidDateString(next)) return;
    setBack(next);
    if (next < leaving) setLeaving(next);
  };

  const summary = useMemo(
    () => getChargesBetween(subscriptions, leaving, back, homeCurrency),
    [subscriptions, leaving, back, homeCurrency]
  );
  const range = `${formatFriendlyDate(leaving, { weekday: true }, today)} to ${formatFriendlyDate(back, { weekday: true }, today)}`;
  const count = summary.events.length;
  const trials = summary.trialEnds.length;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <FrostedSurface variant="bar" borderEdges="bottom" style={styles.headerBar}>
        <View style={styles.headerInner}>
          <Pressable
            onPress={() => goBackOr('/app/calendar')}
            hitSlop={6}
            style={({ pressed }) => [styles.headerBackBtn, { opacity: pressed ? 0.45 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Back to Calendar"
          >
            <AppIcon name="chevron-back" size={24} color={colors.accent} />
            <Text style={[styles.headerBackText, { color: colors.accent }]}>Calendar</Text>
          </Pressable>
          <Text
            accessibilityRole="header"
            style={[styles.headerTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            Away mode
          </Text>
          <View style={styles.headerSpacer} />
        </View>
      </FrostedSurface>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.intro, { color: colors.textSecondary }]}>
          Pick the days you’ll be away. Subtrak lists what renews while you’re
          gone, so you can pause or cancel before you leave.
        </Text>

        {!unlocked ? (
          <View
            style={[styles.card, styles.locked, { backgroundColor: colors.surface }, getCardElevation(isDark)]}
          >
            <SubtrakMascot mood="calm" size={56} />
            <Text style={[styles.lockedText, { color: colors.text }]}>
              Away mode comes with Pro.
            </Text>
            <Button
              label="See Pro"
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => setPlansVisible(true)}
            />
          </View>
        ) : (
          <>
            <View style={styles.group}>
              <Text accessibilityRole="header" style={[styles.groupHeader, { color: colors.textSecondary }]}>
                Your trip
              </Text>
              <View style={[styles.card, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
                <View style={styles.dateRow}>
                  <Text style={[styles.dateLabel, { color: colors.text }]}>Leaving</Text>
                  <DateField
                    value={leaving}
                    onChange={changeLeaving}
                    minimumDate={today}
                    accessibilityLabel="Day you leave"
                  />
                </View>
                <HairlineDivider insetLeft={16} />
                <View style={styles.dateRow}>
                  <Text style={[styles.dateLabel, { color: colors.text }]}>Back</Text>
                  <DateField
                    value={back}
                    onChange={changeBack}
                    minimumDate={leaving}
                    accessibilityLabel="Day you’re back"
                  />
                </View>
              </View>
            </View>

            <View style={[styles.card, styles.totalCard, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
              <Text style={[styles.totalLabel, { color: colors.textSecondary }]}>
                Renews while you’re away
              </Text>
              <Text style={[styles.totalFigure, TABULAR_NUMS, { color: colors.text }]}>
                {formatCurrency(summary.total, homeCurrency)}
              </Text>
              <Text style={[styles.totalBody, { color: colors.textSecondary }]}>
                {count === 0
                  ? `Nothing charges from ${range}.`
                  : `${count} ${count === 1 ? 'charge' : 'charges'} from ${range}.`}
              </Text>
              {trials > 0 ? (
                <Text style={[styles.totalBody, { color: colors.warning }]}>
                  {trials === 1
                    ? 'One free trial turns paid while you’re gone.'
                    : `${trials} free trials turn paid while you’re gone.`}
                </Text>
              ) : null}
            </View>

            {count > 0 ? (
              <View style={styles.group}>
                <View style={[styles.card, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
                  {summary.events.map((ev, idx) => {
                    const date = formatFriendlyDate(ev.date, { weekday: true }, today);
                    const amount = formatCurrency(ev.homeAmount, homeCurrency);
                    return (
                      <React.Fragment key={`${ev.subscription.id}-${ev.date}`}>
                        {idx > 0 ? <HairlineDivider insetLeft={70} /> : null}
                        <Pressable
                          onPress={() => router.push(`/app/detail?id=${ev.subscription.id}`)}
                          accessibilityRole="button"
                          accessibilityLabel={`${ev.subscription.name}, ${amount}, ${ev.isTrialEnd ? `trial ends ${date}` : date}`}
                          accessibilityHint="Opens the plan and how to cancel it"
                          style={({ pressed }) => [
                            styles.row,
                            pressed && { backgroundColor: colors.surfaceHover },
                          ]}
                        >
                          <ServiceBadge
                            templateId={ev.subscription.templateId}
                            name={ev.subscription.name}
                            iconText={ev.subscription.iconText}
                            color={ev.subscription.color}
                            size={40}
                          />
                          <View style={styles.rowText}>
                            <Text numberOfLines={1} style={[styles.rowName, { color: colors.text }]}>
                              {ev.subscription.name}
                            </Text>
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.rowSub,
                                TABULAR_NUMS,
                                { color: ev.isTrialEnd ? colors.warning : colors.textSecondary },
                              ]}
                            >
                              {ev.isTrialEnd ? `Trial ends ${date}` : date}
                            </Text>
                          </View>
                          <Text style={[styles.rowPrice, TABULAR_NUMS, { color: colors.text }]}>
                            {amount}
                          </Text>
                          <AppIcon name="chevron-forward" size={16} color={colors.textMuted} />
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </View>
                <Text style={[styles.footnote, { color: colors.textSecondary }]}>
                  Open a plan to see how to cancel it.
                </Text>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <PlansSheet
        visible={plansVisible}
        initialPlan="pro"
        reason="Away mode comes with Pro. Pick your travel dates and see everything that renews while you’re gone."
        onClose={() => setPlansVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  headerBar: {
    height: 52,
  },
  headerInner: {
    flex: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerBackBtn: {
    minHeight: 44,
    minWidth: 88,
    marginLeft: -8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerBackText: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: FONT_SANS,
  },
  headerSpacer: {
    minWidth: 80,
  },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 48,
    gap: 22,
  },
  intro: {
    fontSize: 15,
    lineHeight: 20,
    paddingHorizontal: 4,
    fontFamily: FONT_SANS,
  },
  card: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  locked: {
    padding: 20,
    alignItems: 'center',
    gap: 14,
  },
  lockedText: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: FONT_SANS,
  },
  group: {
    gap: 6,
  },
  groupHeader: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 16,
    fontFamily: FONT_SANS,
  },
  dateRow: {
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  dateLabel: {
    minWidth: 72,
    fontSize: 17,
    lineHeight: 22,
    fontFamily: FONT_SANS,
  },
  totalCard: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  totalLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
  totalFigure: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  totalBody: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 11,
    paddingLeft: 16,
    paddingRight: 12,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowName: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  rowSub: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  rowPrice: {
    fontSize: 17,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 16,
    fontFamily: FONT_SANS,
  },
});
