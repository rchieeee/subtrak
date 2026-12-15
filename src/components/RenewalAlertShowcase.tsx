import React, { useState } from 'react';
import { useWindowDimensions, StyleSheet, Text, View } from 'react-native';
import { useIsHydrated } from '../theme/motion';
import {
  FONT_NUMERIC,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../theme/theme';
import { SubtrakMascot, type MascotMood } from './SubtrakMascot';
import { AppIcon } from './ui/AppIcon';
import { Button } from './ui/Button';
import { RollingNumber } from './ui/RollingNumber';
import { SegmentedControl } from './ui/SegmentedControl';
import { SymbolSwap } from './ui/SymbolSwap';

type LeadKey = '7d' | '3d' | '1d' | 'today';

interface LeadScenario {
  key: LeadKey;
  tabLabel: string;
  timeStamp: string;
  title: string;
  body: string;
  badgeText: string;
  urgent: boolean;
  mood: MascotMood;
}

const LEAD_SCENARIOS: LeadScenario[] = [
  {
    key: '7d',
    tabLabel: '7d before',
    timeStamp: '7 days early',
    title: 'Heads up: ChatGPT Plus trial ends Dec 15',
    body: 'First early check-in. You have plenty of time to decide before the $20.00/mo charge.',
    badgeText: 'EARLY RADAR',
    urgent: false,
    mood: 'calm',
  },
  {
    key: '3d',
    tabLabel: '3d before',
    timeStamp: '3 days early',
    title: 'ChatGPT Plus trial ends in 3 days',
    body: 'Cancel before Dec 15 to avoid a $20.00 charge ($240/yr). Direct cancel link is ready.',
    badgeText: 'TRIAL GUARDIAN',
    urgent: true,
    mood: 'alert',
  },
  {
    key: '1d',
    tabLabel: 'Tomorrow',
    timeStamp: '24h warning',
    title: 'Last day to cancel ChatGPT Plus trial',
    body: 'Bills $20.00 tomorrow on Visa. Tap Snip below to stop auto-renewal now.',
    badgeText: 'LAST CALL',
    urgent: true,
    mood: 'alert',
  },
  {
    key: 'today',
    tabLabel: 'Due today',
    timeStamp: 'This morning',
    title: 'ChatGPT Plus bills $20.00 today',
    body: 'Final morning alert before the cycle converts. Still eligible to cancel right now.',
    badgeText: 'DUE TODAY',
    urgent: true,
    mood: 'alert',
  },
];

export interface RenewalAlertShowcaseProps {
  snipped?: boolean;
  onSnippedChange?: (next: boolean) => void;
}

export function RenewalAlertShowcase({
  snipped: snippedProp,
  onSnippedChange,
}: RenewalAlertShowcaseProps = {}) {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const compactTabs = hydrated && width < 420;
  const [selectedLead, setSelectedLead] = useState<LeadKey>('3d');
  const [internalSnipped, setInternalSnipped] = useState(false);

  const isControlled = typeof snippedProp === 'boolean';
  const snipped = isControlled ? snippedProp : internalSnipped;

  const setSnipped = (next: boolean) => {
    if (!isControlled) {
      setInternalSnipped(next);
    }
    onSnippedChange?.(next);
  };

  const scenario =
    LEAD_SCENARIOS.find((s) => s.key === selectedLead) ?? LEAD_SCENARIOS[1];

  const handleSnoozeStep = () => {
    const idx = LEAD_SCENARIOS.findIndex((s) => s.key === selectedLead);
    const next = LEAD_SCENARIOS[(idx + 1) % LEAD_SCENARIOS.length];
    setSelectedLead(next.key);
  };

  const mascotMood: MascotMood = snipped ? 'celebrate' : scenario.mood;

  return (
    <View
      style={[
        styles.frame,
        { backgroundColor: colors.surface },
        getCardElevation(isDark),
      ]}
    >
      {/* Top Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <SubtrakMascot mood={mascotMood} size={38} />
          <View>
            <Text
              style={[
                styles.headerTitle,
                { color: colors.text, fontFamily: FONT_SANS },
              ]}
            >
              Before-it-bills alerts
            </Text>
            <Text style={[styles.headerSub, { color: colors.textSecondary }]}>
              Preview how Subtrak warns you ahead of renewal
            </Text>
          </View>
        </View>
      </View>

      {/* Gliding Lead-Time Segmented Scrubber */}
      <SegmentedControl
        options={LEAD_SCENARIOS.map((item) => ({
          key: item.key,
          label: compactTabs
            ? item.key === 'today'
              ? 'Today'
              : item.key
            : item.tabLabel,
        }))}
        value={selectedLead}
        onChange={(nextKey) => {
          setSnipped(false);
          setSelectedLead(nextKey);
        }}
        ariaLabel="Alert lead time preview"
        variant="elevated"
        size="sm"
        fullWidth
      />

      {/* Main Live Notification Preview */}
      {snipped ? (
        <View
          style={[
            styles.caughtCard,
            {
              backgroundColor: colors.accentSoft,
              borderColor: colors.accentBorder,
            },
          ]}
        >
          <View style={styles.caughtTop}>
            <SymbolSwap
              name="checkmark-circle"
              size={20}
              color={colors.accent}
            />
            <View style={styles.caughtCopy}>
              <View style={styles.caughtTitleRow}>
                <Text style={[styles.caughtTitle, { color: colors.accentDark }]}>
                  Caught before billing ·{' '}
                </Text>
                <RollingNumber
                  value={240}
                  formatted="+$240.00"
                  suffix="/yr kept"
                  style={[styles.caughtTitle, { color: colors.accentDark }]}
                />
              </View>
              <Text style={[styles.caughtDesc, { color: colors.textSecondary }]}>
                ChatGPT Plus was cancelled 3 days ahead of charge and logged straight to your savings ledger.
              </Text>
            </View>
          </View>
          <Button
            label="Reset alert preview"
            variant="secondary"
            size="sm"
            onPress={() => {
              setSnipped(false);
              setSelectedLead('3d');
            }}
            style={styles.selfStart}
          />
        </View>
      ) : (
        <View
          style={[
            styles.notifCard,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: scenario.urgent ? colors.warningBorder : colors.border,
            },
          ]}
        >
          <View style={styles.notifTopRow}>
            <View style={styles.notifBrand}>
              <View
                style={[
                  styles.notifAppIcon,
                  { backgroundColor: colors.inverseBg },
                ]}
              >
                <View
                  style={[
                    styles.notifAppDot,
                    {
                      backgroundColor: scenario.urgent
                        ? colors.warning
                        : colors.accent,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.notifAppName, { color: colors.text }]}>
                Subtrak
              </Text>
              <Text
                style={[
                  styles.notifKind,
                  {
                    color: scenario.urgent ? colors.warning : colors.accentDark,
                    fontFamily: FONT_NUMERIC,
                  },
                ]}
              >
                {scenario.badgeText}
              </Text>
            </View>
            <Text
              style={[
                styles.notifTime,
                TABULAR_NUMS,
                { color: colors.textMuted, fontFamily: FONT_NUMERIC },
              ]}
            >
              {scenario.timeStamp}
            </Text>
          </View>

          <Text style={[styles.notifTitle, { color: colors.text }]}>
            {scenario.title}
          </Text>
          <Text
            style={[
              styles.notifBody,
              TABULAR_NUMS,
              { color: colors.textSecondary },
            ]}
          >
            {scenario.body}
          </Text>

          <View style={styles.notifActions}>
            <Button
              label="Snip & keep $240/yr"
              variant="accent"
              size="sm"
              onPress={() => setSnipped(true)}
            />
            <Button
              label="Test next alert"
              variant="secondary"
              size="sm"
              onPress={handleSnoozeStep}
            />
          </View>
        </View>
      )}

      {/* Straight Hairline Capability Footer */}
      <View style={[styles.footerRow, { borderTopColor: colors.divider }]}>
        <View style={styles.footerItem}>
          <AppIcon
            name="notifications-outline"
            size={14}
            color={colors.textSecondary}
          />
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            In-app Trial Radar
          </Text>
        </View>
        <Text style={[styles.footerSep, { color: colors.textMuted }]}>·</Text>
        <View style={styles.footerItem}>
          <AppIcon
            name="calendar-outline"
            size={14}
            color={colors.textSecondary}
          />
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            1-tap Calendar (.ics) alarm
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: RADIUS.outer,
    padding: 18,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
  headerSub: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  leadTrack: {
    flexDirection: 'row',
    borderRadius: RADIUS.segmentOuter,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  leadTab: {
    flex: 1,
    height: 30,
    borderRadius: RADIUS.segmentInner,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  leadTabText: {
    fontSize: 12,
  },
  notifCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  notifTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  notifBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  notifAppIcon: {
    width: 18,
    height: 18,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifAppDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  notifAppName: {
    fontSize: 12,
    fontWeight: '700',
  },
  notifKind: {
    fontSize: 10,
    fontWeight: '600',
  },
  notifTime: {
    fontSize: 11,
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  notifBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  notifActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  caughtCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  caughtTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  caughtCopy: {
    flex: 1,
    gap: 3,
  },
  caughtTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
  },
  caughtTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  caughtDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
  footerRow: {
    borderTopWidth: 1,
    paddingTop: 11,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  footerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  footerText: {
    fontSize: 12,
    fontWeight: '500',
  },
  footerSep: {
    fontSize: 12,
  },
});
