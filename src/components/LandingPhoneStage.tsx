import React, { useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useIsHydrated } from '../theme/motion';
import {
  FONT_NUMERIC,
  FONT_SANS,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../theme/theme';
import { SubtrakMascot } from './SubtrakMascot';
import { AppIcon, type AppIconName } from './ui/AppIcon';
import { Button } from './ui/Button';
import { RollingNumber } from './ui/RollingNumber';
import { SegmentedControl } from './ui/SegmentedControl';
import { HairlineDivider } from './ui/Surface';

export type PhoneStageTab = 'overview' | 'alerts' | 'calendar' | 'savings';

interface LandingPhoneStageProps {
  snippedTrial: boolean;
  onSnippedChange: (next: boolean) => void;
}

const STAGE_TABS: {
  key: PhoneStageTab;
  label: string;
  navLabel: string;
  icon: AppIconName;
  caption: string;
}[] = [
  {
    key: 'overview',
    label: 'Overview',
    navLabel: 'Overview',
    icon: 'pie-chart-outline',
    caption: 'Your recurring spend gauge, trial countdowns, and next renewals at a glance.',
  },
  {
    key: 'alerts',
    label: 'Trial alerts',
    navLabel: 'Alerts',
    icon: 'notifications-outline',
    caption: 'Early trial warnings surface days before billing with 1-tap cancel actions.',
  },
  {
    key: 'calendar',
    label: 'Calendar',
    navLabel: 'Calendar',
    icon: 'calendar-outline',
    caption: 'Every upcoming bill mapped on one aligned monthly timeline — tap any day.',
  },
  {
    key: 'savings',
    label: 'Savings',
    navLabel: 'Savings',
    icon: 'shield-checkmark-outline',
    caption: 'Every cancelled subscription feeds directly into your running annual stash.',
  },
];

const MINI_ARC_BILL_DAYS = new Set([19, 24, 31]);

const CALENDAR_EVENTS: Record<
  number,
  { name: string; kind: string; amount: string; trial?: boolean }
> = {
  15: { name: 'ChatGPT Plus', kind: 'Trial ends', amount: '$20.00', trial: true },
  19: { name: 'Netflix', kind: 'Monthly renewal', amount: '$15.49' },
  24: { name: 'Spotify', kind: 'Monthly renewal', amount: '$11.99' },
  31: { name: 'iCloud+', kind: 'Monthly renewal', amount: '$2.99' },
};

const ALERT_COPY = {
  '7d': {
    label: '7d',
    time: '7 days early',
    title: 'Heads up: ChatGPT Plus trial ends Dec 15',
    body: 'Plenty of time left before the $20.00/mo plan kicks in.',
  },
  '3d': {
    label: '3d',
    time: '3 days early',
    title: 'ChatGPT Plus trial ends in 3 days',
    body: 'Bills $20.00 on Dec 15 ($240/yr). Direct cancel link is ready.',
  },
  '1d': {
    label: '1d',
    time: '24h warning',
    title: 'Tomorrow: ChatGPT Plus converts to $20.00',
    body: 'Last day to cancel before auto-charge hits Visa.',
  },
} as const;

export function LandingPhoneStage({
  snippedTrial,
  onSnippedChange,
}: LandingPhoneStageProps) {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const isWide = hydrated && width >= 768;

  const [activeTab, setActiveTab] = useState<PhoneStageTab>('overview');
  const [periodView, setPeriodView] = useState<'monthly' | 'yearly'>('monthly');
  const [alertLead, setAlertLead] = useState<'7d' | '3d' | '1d'>('3d');
  const [selectedDay, setSelectedDay] = useState<number>(15);
  const [bonusSnipped, setBonusSnipped] = useState<boolean>(false);
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);

  const activeMeta =
    STAGE_TABS.find((t) => t.key === activeTab) ?? STAGE_TABS[0];

  const decorativeProps =
    Platform.OS === 'web'
      ? ({ 'aria-hidden': true } as Record<string, unknown>)
      : ({ accessibilityElementsHidden: true } as Record<string, unknown>);

  // Live overview totals update when user snips the sample ChatGPT trial
  const activeMonthly = snippedTrial ? 40.47 : 60.47;
  const activeYearly = snippedTrial ? 485.63 : 725.63;
  const heroReadout =
    periodView === 'monthly'
      ? `$${activeMonthly.toFixed(2)}`
      : `$${activeYearly.toFixed(2)}`;

  // Live savings totals update as user toggles snips across overview/alerts/savings
  const yearlySavings =
    420 + (snippedTrial ? 240 : 0) + (bonusSnipped ? 659.88 : 0);
  const monthlySavings = yearlySavings / 12;
  const approxDinners = Math.max(1, Math.round(yearlySavings / 48));

  const miniArc = useMemo(() => {
    const daysInMonth = 31;
    const todayDay = 13;
    const cx = 98;
    const cy = 84;
    const rInner = 64;
    const rOuter = 73;
    const items: {
      day: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      kind: 'elapsed' | 'today' | 'trial' | 'bill' | 'future';
    }[] = [];
    let todayDot: { x: number; y: number } | null = null;

    for (let day = 1; day <= daysInMonth; day += 1) {
      const progress = (day - 1) / (daysInMonth - 1);
      const angle = Math.PI - progress * Math.PI;
      const isToday = day === todayDay;
      const inner = isToday ? rInner - 2 : rInner;
      const outer = isToday ? rOuter + 3 : rOuter;
      const kind = isToday
        ? 'today'
        : day === 15 && !snippedTrial
        ? 'trial'
        : MINI_ARC_BILL_DAYS.has(day)
        ? 'bill'
        : day < todayDay
        ? 'elapsed'
        : 'future';
      if (isToday) {
        todayDot = {
          x: cx + (rOuter + 7) * Math.cos(angle),
          y: cy - (rOuter + 7) * Math.sin(angle),
        };
      }
      items.push({
        day,
        x1: cx + inner * Math.cos(angle),
        y1: cy - inner * Math.sin(angle),
        x2: cx + outer * Math.cos(angle),
        y2: cy - outer * Math.sin(angle),
        kind,
      });
    }
    return { items, todayDot };
  }, [snippedTrial]);

  const phoneShadowStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          boxShadow: isDark
            ? '0 24px 60px rgba(0, 0, 0, 0.55), 0 4px 16px rgba(0, 0, 0, 0.4)'
            : '0 26px 64px rgba(20, 20, 19, 0.12), 0 6px 20px rgba(20, 20, 19, 0.06)',
        } as unknown as ViewStyle)
      : {
          shadowColor: '#141413',
          shadowOpacity: isDark ? 0.45 : 0.14,
          shadowRadius: 28,
          shadowOffset: { width: 0, height: 14 },
          elevation: 8,
        };

  const selectedCalEvent = CALENDAR_EVENTS[selectedDay] ?? null;

  const calendarCells = useMemo(() => {
    // Dec 2026 starts on Tuesday (offset = 2)
    const cells: (number | null)[] = [null, null];
    for (let d = 1; d <= 31; d += 1) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, []);

  const currentAlert = ALERT_COPY[alertLead];

  return (
    <View style={[styles.section, { gap: isWide ? 26 : 20 }]}>
      {/* Monumental Section Header */}
      <View style={styles.headerWrap}>
        <Text
          accessibilityRole="header"
          style={[
            styles.displayTitle,
            isWide ? styles.displayTitleDesktop : styles.displayTitleMobile,
            { color: colors.text, fontFamily: FONT_SANS },
          ]}
        >
          Bills, handled.
        </Text>

        {/* Centered Gliding Segmented Switcher */}
        <SegmentedControl
          options={STAGE_TABS.map((tab) => ({
            key: tab.key,
            label: isWide ? tab.label : tab.navLabel,
          }))}
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Interactive app preview screens"
          variant="elevated"
          size={isWide ? 'md' : 'sm'}
        />

        <Text style={[styles.caption, { color: colors.textSecondary }]}>
          {activeMeta.caption}
        </Text>
      </View>

      {/* Interactive Device Frame */}
      <View
        style={[
          styles.phoneBezel,
          {
            backgroundColor: isDark ? '#141413' : '#171715',
            borderColor: isDark ? '#2D2D29' : '#262623',
          },
          phoneShadowStyle,
        ]}
      >
        <View style={[styles.phoneScreen, { backgroundColor: colors.bg }]}>
          {/* Status Bar */}
          <View style={styles.statusBar}>
            <Text style={[styles.statusTime, { color: colors.text }]}>9:41</Text>
            <View
              style={[
                styles.dynamicIsland,
                { backgroundColor: isDark ? '#090908' : '#141413' },
              ]}
            />
            <View style={styles.statusIcons} {...decorativeProps}>
              <View style={styles.signalBars}>
                <View style={[styles.sigBar, { height: 4, backgroundColor: colors.text }]} />
                <View style={[styles.sigBar, { height: 6, backgroundColor: colors.text }]} />
                <View style={[styles.sigBar, { height: 9, backgroundColor: colors.text }]} />
              </View>
              <View style={[styles.batteryCap, { borderColor: colors.text }]}>
                <View style={[styles.batteryFill, { backgroundColor: colors.accent }]} />
              </View>
            </View>
          </View>

          {/* Interactive Screen Viewport */}
          <View
            style={[
              styles.screenBody,
              { minHeight: isWide ? 446 : 422 },
            ]}
          >
            {activeTab === 'overview' ? (
              <View style={styles.screenStack}>
                {/* Mini Top App Bar */}
                <View style={styles.miniTopBar}>
                  <View style={styles.miniBrand}>
                    <SubtrakMascot mood="calm" size={22} />
                    <Text
                      style={[
                        styles.miniBrandName,
                        { color: colors.text, fontFamily: FONT_SANS },
                      ]}
                    >
                      Subtrak
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.miniStashPill,
                      {
                        backgroundColor: colors.accentSoft,
                        borderColor: colors.accentBorder,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.miniDot,
                        { backgroundColor: colors.accent },
                      ]}
                    />
                    <RollingNumber
                      value={yearlySavings}
                      formatted={`+$${yearlySavings.toFixed(0)}`}
                      style={[
                        styles.miniStashText,
                        { color: colors.accentDark },
                      ]}
                      accessibilityLabel={`$${yearlySavings.toFixed(0)} saved`}
                    />
                  </View>
                </View>

                {/* Spend Gauge Card */}
                <View
                  style={[
                    styles.miniCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.miniArcHeader}>
                    <Text
                      style={[styles.miniEyebrow, { color: colors.textSecondary }]}
                    >
                      {periodView === 'monthly'
                        ? 'Monthly recurring'
                        : 'Yearly recurring'}
                    </Text>
                    <SegmentedControl
                      options={[
                        { key: 'monthly', label: 'Mo' },
                        { key: 'yearly', label: 'Yr' },
                      ]}
                      value={periodView}
                      onChange={setPeriodView}
                      ariaLabel="Preview billing period"
                      size="sm"
                    />
                  </View>

                  <View style={styles.miniArcCenter}>
                    <View style={styles.miniSvgBox} {...decorativeProps}>
                      <Svg width={196} height={96} viewBox="0 0 196 96">
                        {miniArc.items.map((t) => {
                          const stroke =
                            t.kind === 'today'
                              ? colors.accent
                              : t.kind === 'trial'
                              ? colors.warning
                              : t.kind === 'bill'
                              ? colors.text
                              : t.kind === 'elapsed'
                              ? isDark
                                ? 'rgba(16,185,129,0.4)'
                                : 'rgba(5,150,105,0.32)'
                              : isDark
                              ? 'rgba(255,255,255,0.14)'
                              : 'rgba(20,20,19,0.12)';
                          return (
                            <Line
                              key={t.day}
                              x1={t.x1}
                              y1={t.y1}
                              x2={t.x2}
                              y2={t.y2}
                              stroke={stroke}
                              strokeWidth={t.kind === 'today' ? 2.6 : 1.7}
                              strokeLinecap="round"
                            />
                          );
                        })}
                        {miniArc.todayDot ? (
                          <Circle
                            cx={miniArc.todayDot.x}
                            cy={miniArc.todayDot.y}
                            r={2.5}
                            fill={colors.accent}
                          />
                        ) : null}
                      </Svg>
                      <View style={styles.miniArcNumberRow}>
                        <RollingNumber
                          value={periodView === 'monthly' ? activeMonthly : activeYearly}
                          formatted={heroReadout}
                          suffix={periodView === 'monthly' ? '/mo' : '/yr'}
                          style={[
                            styles.miniHeroAmount,
                            { color: colors.text, fontFamily: FONT_SANS },
                          ]}
                          suffixStyle={[
                            styles.miniHeroUnit,
                            { color: colors.textMuted },
                          ]}
                        />
                      </View>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.miniStatStrip,
                      { borderTopColor: colors.divider },
                    ]}
                  >
                    <View style={styles.miniStatCol}>
                      <Text
                        style={[styles.miniStatLbl, { color: colors.textMuted }]}
                      >
                        Active
                      </Text>
                      <Text
                        style={[
                          styles.miniStatVal,
                          TABULAR_NUMS,
                          { color: colors.text },
                        ]}
                      >
                        {snippedTrial ? '4/10' : '5/10'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.miniVDiv,
                        { backgroundColor: colors.divider },
                      ]}
                    />
                    <View style={styles.miniStatCol}>
                      <Text
                        style={[styles.miniStatLbl, { color: colors.textMuted }]}
                      >
                        Trials
                      </Text>
                      <Text
                        style={[
                          styles.miniStatVal,
                          TABULAR_NUMS,
                          {
                            color: snippedTrial ? colors.accentDark : colors.warning,
                          },
                        ]}
                      >
                        {snippedTrial ? '0' : '1'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Upcoming Bills List */}
                <View
                  style={[
                    styles.miniListCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => setActiveTab('alerts')}
                    onHoverIn={() => setHoveredRow('stage-gpt')}
                    onHoverOut={() =>
                      setHoveredRow((curr) => (curr === 'stage-gpt' ? null : curr))
                    }
                    accessibilityRole="button"
                    accessibilityLabel="Inspect ChatGPT Plus trial alert"
                    style={({ pressed }) => [
                      styles.miniSubRow,
                      (pressed || hoveredRow === 'stage-gpt') && {
                        backgroundColor: colors.surfaceHover,
                      },
                    ]}
                  >
                    <View style={styles.miniSubLeft}>
                      <View style={styles.miniIconBox}>
                        <Image
                          source={{ uri: '/icons/chatgpt.jpg' }}
                          style={styles.miniIconImg}
                          resizeMode="cover"
                          accessibilityIgnoresInvertColors
                        />
                        <View
                          pointerEvents="none"
                          style={[
                            styles.miniIconRing,
                            {
                              borderColor: isDark
                                ? 'rgba(255, 255, 255, 0.12)'
                                : 'rgba(17, 17, 17, 0.08)',
                            },
                          ]}
                        />
                      </View>
                      <View>
                        <View style={styles.miniTitleLine}>
                          <Text
                            style={[styles.miniRowTitle, { color: colors.text }]}
                          >
                            ChatGPT Plus
                          </Text>
                          <View
                            style={[
                              styles.miniTag,
                              {
                                backgroundColor: snippedTrial
                                  ? colors.accentSoft
                                  : colors.warningSoft,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniTagText,
                                {
                                  color: snippedTrial
                                    ? colors.accentDark
                                    : colors.warning,
                                },
                              ]}
                            >
                              {snippedTrial ? 'Snipped' : 'Trial · 2d'}
                            </Text>
                          </View>
                        </View>
                        <Text
                          style={[
                            styles.miniRowSub,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {snippedTrial
                            ? 'Cancelled before charge'
                            : 'Tap to preview alert ->'}
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={[
                        styles.miniRowAmt,
                        TABULAR_NUMS,
                        {
                          color: snippedTrial ? colors.textMuted : colors.text,
                          textDecorationLine: snippedTrial
                            ? 'line-through'
                            : 'none',
                        },
                      ]}
                    >
                      $20.00
                    </Text>
                  </Pressable>

                  <HairlineDivider insetLeft={50} />

                  <Pressable
                    onPress={() => {
                      setSelectedDay(19);
                      setActiveTab('calendar');
                    }}
                    onHoverIn={() => setHoveredRow('stage-nf')}
                    onHoverOut={() =>
                      setHoveredRow((curr) => (curr === 'stage-nf' ? null : curr))
                    }
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.miniSubRow,
                      (pressed || hoveredRow === 'stage-nf') && {
                        backgroundColor: colors.surfaceHover,
                      },
                    ]}
                  >
                    <View style={styles.miniSubLeft}>
                      <View style={styles.miniIconBox}>
                        <Image
                          source={{ uri: '/icons/netflix.jpg' }}
                          style={styles.miniIconImg}
                          resizeMode="cover"
                          accessibilityIgnoresInvertColors
                        />
                        <View
                          pointerEvents="none"
                          style={[
                            styles.miniIconRing,
                            {
                              borderColor: isDark
                                ? 'rgba(255, 255, 255, 0.12)'
                                : 'rgba(17, 17, 17, 0.08)',
                            },
                          ]}
                        />
                      </View>
                      <View>
                        <Text
                          style={[styles.miniRowTitle, { color: colors.text }]}
                        >
                          Netflix
                        </Text>
                        <Text
                          style={[
                            styles.miniRowSub,
                            { color: colors.textSecondary },
                          ]}
                        >
                          In 6 days · Dec 19
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={[
                        styles.miniRowAmt,
                        TABULAR_NUMS,
                        { color: colors.text },
                      ]}
                    >
                      $15.49
                    </Text>
                  </Pressable>

                  <HairlineDivider insetLeft={50} />

                  <View style={styles.miniSubRow}>
                    <View style={styles.miniSubLeft}>
                      <View style={styles.miniIconBox}>
                        <Image
                          source={{ uri: '/icons/spotify.jpg' }}
                          style={styles.miniIconImg}
                          resizeMode="cover"
                          accessibilityIgnoresInvertColors
                        />
                        <View
                          pointerEvents="none"
                          style={[
                            styles.miniIconRing,
                            {
                              borderColor: isDark
                                ? 'rgba(255, 255, 255, 0.12)'
                                : 'rgba(17, 17, 17, 0.08)',
                            },
                          ]}
                        />
                      </View>
                      <View>
                        <Text
                          style={[styles.miniRowTitle, { color: colors.text }]}
                        >
                          Spotify
                        </Text>
                        <Text
                          style={[
                            styles.miniRowSub,
                            { color: colors.textSecondary },
                          ]}
                        >
                          In 11 days · Dec 24
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={[
                        styles.miniRowAmt,
                        TABULAR_NUMS,
                        { color: colors.text },
                      ]}
                    >
                      $11.99
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}

            {activeTab === 'alerts' ? (
              <View style={styles.screenStack}>
                <View style={styles.phoneScreenHead}>
                  <SubtrakMascot
                    mood={snippedTrial ? 'celebrate' : 'alert'}
                    size={38}
                  />
                  <View style={styles.flexOne}>
                    <Text
                      style={[
                        styles.phoneHeadTitle,
                        { color: colors.text, fontFamily: FONT_SANS },
                      ]}
                    >
                      Trial guardian
                    </Text>
                    <Text
                      style={[
                        styles.phoneHeadSub,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Alert lead time before renewal
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.miniSegTrackWide,
                    {
                      backgroundColor: colors.surfaceStrong,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  {(['7d', '3d', '1d'] as const).map((k) => {
                    const on = !snippedTrial && alertLead === k;
                    return (
                      <Pressable
                        key={k}
                        onPress={() => {
                          onSnippedChange(false);
                          setAlertLead(k);
                        }}
                        accessibilityRole="button"
                        style={[
                          styles.miniSegBtnWide,
                          on && {
                            backgroundColor: colors.surface,
                            borderColor: colors.borderStrong,
                            borderWidth: 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniSegTextWide,
                            {
                              color: on ? colors.text : colors.textSecondary,
                              fontWeight: on ? '700' : '500',
                            },
                          ]}
                        >
                          {ALERT_COPY[k].label} before
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {snippedTrial ? (
                  <View
                    style={[
                      styles.phoneAlertBox,
                      {
                        backgroundColor: colors.accentSoft,
                        borderColor: colors.accentBorder,
                      },
                    ]}
                  >
                    <View style={styles.phoneAlertBadgeRow}>
                      <AppIcon
                        name="checkmark-circle"
                        size={16}
                        color={colors.accent}
                      />
                      <Text
                        style={[
                          styles.phoneAlertTitle,
                          { color: colors.accentDark },
                        ]}
                      >
                        +$240.00/yr kept in stash
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.phoneAlertBody,
                        { color: colors.textSecondary },
                      ]}
                    >
                      ChatGPT Plus was cancelled ahead of auto-charge and logged straight to your savings total.
                    </Text>
                    <Button
                      label="Replay alert"
                      variant="secondary"
                      size="sm"
                      onPress={() => onSnippedChange(false)}
                      style={styles.selfStart}
                    />
                  </View>
                ) : (
                  <View
                    style={[
                      styles.phoneAlertBox,
                      {
                        backgroundColor: colors.warningSoft,
                        borderColor: colors.warningBorder,
                      },
                    ]}
                  >
                    <View style={styles.phoneAlertTop}>
                      <Text
                        style={[
                          styles.phoneAlertEyebrow,
                          { color: colors.warning, fontFamily: FONT_NUMERIC },
                        ]}
                      >
                        ALERT · {currentAlert.time.toUpperCase()}
                      </Text>
                    </View>
                    <Text
                      style={[styles.phoneAlertTitle, { color: colors.text }]}
                    >
                      {currentAlert.title}
                    </Text>
                    <Text
                      style={[
                        styles.phoneAlertBody,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {currentAlert.body}
                    </Text>
                    <Button
                      label="Snip & keep $240/yr"
                      variant="accent"
                      size="sm"
                      onPress={() => onSnippedChange(true)}
                      style={styles.selfStart}
                    />
                  </View>
                )}

                <View
                  style={[
                    styles.miniCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[styles.miniCalLabel, { color: colors.textMuted }]}
                  >
                    INCLUDES CALENDAR FALLBACK
                  </Text>
                  <Text
                    style={[
                      styles.miniRowSub,
                      { color: colors.textSecondary, marginTop: 2 },
                    ]}
                  >
                    Every active subscription includes a 1-tap .ics calendar alarm so alerts ring natively even offline.
                  </Text>
                </View>
              </View>
            ) : null}

            {activeTab === 'calendar' ? (
              <View style={styles.screenStack}>
                <View style={styles.phoneScreenHead}>
                  <View style={styles.flexOne}>
                    <Text
                      style={[
                        styles.phoneHeadTitle,
                        { color: colors.text, fontFamily: FONT_SANS },
                      ]}
                    >
                      December 2026
                    </Text>
                    <Text
                      style={[
                        styles.phoneHeadSub,
                        TABULAR_NUMS,
                        { color: colors.textSecondary },
                      ]}
                    >
                      $50.47 due across 4 renewals
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.miniCalCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.miniCalDowRow}>
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
                      <Text
                        key={idx}
                        style={[styles.miniCalDow, { color: colors.textMuted }]}
                      >
                        {d}
                      </Text>
                    ))}
                  </View>
                  <View style={styles.miniCalGrid}>
                    {calendarCells.map((day, idx) => {
                      if (day === null) {
                        return <View key={`e-${idx}`} style={styles.miniCalCell} />;
                      }
                      const evt = CALENDAR_EVENTS[day];
                      const selected = selectedDay === day;
                      const dotColor = evt
                        ? evt.trial
                          ? colors.warning
                          : colors.text
                        : null;
                      return (
                        <Pressable
                          key={day}
                          onPress={() => setSelectedDay(day)}
                          accessibilityRole="button"
                          accessibilityLabel={`December ${day}`}
                          style={styles.miniCalCell}
                        >
                          <View
                            style={[
                              styles.miniCalNumBox,
                              selected && {
                                backgroundColor: colors.inverseBg,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniCalNum,
                                TABULAR_NUMS,
                                {
                                  color: selected
                                    ? colors.inverseText
                                    : colors.text,
                                },
                              ]}
                            >
                              {day}
                            </Text>
                          </View>
                          <View style={styles.miniCalDotSlot}>
                            {dotColor ? (
                              <View
                                style={[
                                  styles.miniCalDot,
                                  {
                                    backgroundColor: selected
                                      ? colors.inverseBg
                                      : dotColor,
                                  },
                                ]}
                              />
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View
                    style={[
                      styles.miniCalLegend,
                      { borderTopColor: colors.divider },
                    ]}
                  >
                    <View style={styles.miniCalLegendItem}>
                      <View
                        style={[
                          styles.miniCalDot,
                          { backgroundColor: colors.text },
                        ]}
                      />
                      <Text
                        style={[
                          styles.miniCalLegendText,
                          { color: colors.textMuted },
                        ]}
                      >
                        Renewal
                      </Text>
                    </View>
                    <View style={styles.miniCalLegendItem}>
                      <View
                        style={[
                          styles.miniCalDot,
                          { backgroundColor: colors.warning },
                        ]}
                      />
                      <Text
                        style={[
                          styles.miniCalLegendText,
                          { color: colors.textMuted },
                        ]}
                      >
                        Trial deadline
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.miniCalFooter,
                      {
                        borderTopColor: colors.divider,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}
                  >
                    <View style={styles.flexOne}>
                      <Text
                        style={[
                          styles.miniCalDateTag,
                          TABULAR_NUMS,
                          { color: colors.textMuted, fontFamily: FONT_NUMERIC },
                        ]}
                      >
                        DEC {String(selectedDay).padStart(2, '0')}
                      </Text>
                      <Text
                        style={[styles.miniRowTitle, { color: colors.text }]}
                      >
                        {selectedCalEvent
                          ? selectedCalEvent.name
                          : 'No charges scheduled'}
                      </Text>
                      {selectedCalEvent ? (
                        <Text
                          style={[
                            styles.miniRowSub,
                            {
                              color: selectedCalEvent.trial
                                ? colors.warning
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {selectedCalEvent.kind}
                        </Text>
                      ) : null}
                    </View>
                    {selectedCalEvent ? (
                      <Text
                        style={[
                          styles.miniRowAmt,
                          TABULAR_NUMS,
                          { color: colors.text },
                        ]}
                      >
                        {selectedCalEvent.amount}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>
            ) : null}

            {activeTab === 'savings' ? (
              <View style={styles.screenStack}>
                <View
                  style={[
                    styles.miniSavingsCard,
                    {
                      backgroundColor: colors.accentSoft,
                      borderColor: colors.accentBorder,
                    },
                  ]}
                >
                  <View style={styles.miniSavingsTop}>
                    <View>
                      <Text
                        style={[
                          styles.miniSavingsLabel,
                          { color: colors.accentDark },
                        ]}
                      >
                        Yearly savings stash
                      </Text>
                      <Text
                        style={[
                          styles.miniSavingsBig,
                          TABULAR_NUMS,
                          { color: colors.accentDark, fontFamily: FONT_SANS },
                        ]}
                      >
                        +${yearlySavings.toFixed(2)}/yr
                      </Text>
                    </View>
                    <SubtrakMascot mood="celebrate" size={40} />
                  </View>

                  <View
                    style={[
                      styles.miniEquivPill,
                      {
                        backgroundColor: isDark
                          ? 'rgba(16, 185, 129, 0.14)'
                          : 'rgba(255, 255, 255, 0.72)',
                        borderColor: colors.accentBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniEquivText,
                        TABULAR_NUMS,
                        { color: colors.accentDark },
                      ]}
                    >
                      ≈ {approxDinners} nice dinners kept · ${monthlySavings.toFixed(2)}/mo
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.miniListCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.miniSubRow}>
                    <View style={styles.flexOne}>
                      <Text style={[styles.miniRowTitle, { color: colors.text }]}>
                        Annual gym pass
                      </Text>
                      <Text
                        style={[
                          styles.miniRowSub,
                          { color: colors.textSecondary },
                        ]}
                      >
                        Cancelled · Kept $35.00/mo
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.miniRowAmt,
                        TABULAR_NUMS,
                        { color: colors.accentDark },
                      ]}
                    >
                      +$420/yr
                    </Text>
                  </View>

                  {snippedTrial ? (
                    <>
                      <HairlineDivider insetLeft={14} />
                      <View style={styles.miniSubRow}>
                        <View style={styles.flexOne}>
                          <Text
                            style={[styles.miniRowTitle, { color: colors.text }]}
                          >
                            ChatGPT Plus
                          </Text>
                          <Text
                            style={[
                              styles.miniRowSub,
                              { color: colors.textSecondary },
                            ]}
                          >
                            Trial caught early
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.miniRowAmt,
                            TABULAR_NUMS,
                            { color: colors.accentDark },
                          ]}
                        >
                          +$240/yr
                        </Text>
                      </View>
                    </>
                  ) : null}

                  {bonusSnipped ? (
                    <>
                      <HairlineDivider insetLeft={14} />
                      <View style={styles.miniSubRow}>
                        <View style={styles.flexOne}>
                          <Text
                            style={[styles.miniRowTitle, { color: colors.text }]}
                          >
                            Adobe Creative Cloud
                          </Text>
                          <Text
                            style={[
                              styles.miniRowSub,
                              { color: colors.textSecondary },
                            ]}
                          >
                            Simulated snip
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.miniRowAmt,
                            TABULAR_NUMS,
                            { color: colors.accentDark },
                          ]}
                        >
                          +$659.88/yr
                        </Text>
                      </View>
                    </>
                  ) : null}
                </View>

                <Button
                  label={
                    bonusSnipped
                      ? 'Undo Adobe CC snip'
                      : 'Test snip: Adobe CC ($54.99/mo)'
                  }
                  variant={bonusSnipped ? 'secondary' : 'accent'}
                  size="sm"
                  onPress={() => setBonusSnipped((prev) => !prev)}
                />
              </View>
            ) : null}
          </View>

          {/* Bottom Mini App Tab Bar */}
          <View
            style={[
              styles.phoneTabBar,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.divider,
              },
            ]}
          >
            {STAGE_TABS.map((t) => {
              const active = activeTab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setActiveTab(t.key)}
                  accessibilityRole="button"
                  style={styles.phoneTabBtn}
                >
                  <AppIcon
                    name={t.icon}
                    size={15}
                    color={active ? colors.accentDark : colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.phoneTabLabel,
                      {
                        color: active ? colors.accentDark : colors.textMuted,
                        fontWeight: active ? '700' : '500',
                      },
                    ]}
                  >
                    {t.navLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    alignItems: 'center',
    width: '100%',
  },
  headerWrap: {
    alignItems: 'center',
    gap: 16,
    maxWidth: 640,
  },
  displayTitle: {
    fontWeight: '800',
    textAlign: 'center',
  },
  displayTitleDesktop: {
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -1.4,
  },
  displayTitleMobile: {
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.9,
  },
  tabTrack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tabItem: {
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  tabText: {
    fontSize: 13,
  },
  caption: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 460,
  },
  phoneBezel: {
    width: '100%',
    maxWidth: 344,
    borderRadius: 42,
    borderWidth: 8,
    overflow: 'hidden',
  },
  phoneScreen: {
    borderRadius: 34,
    overflow: 'hidden',
  },
  statusBar: {
    height: 36,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusTime: {
    fontSize: 12,
    fontWeight: '700',
  },
  dynamicIsland: {
    width: 72,
    height: 18,
    borderRadius: 9,
  },
  statusIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  signalBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 1.5,
  },
  sigBar: {
    width: 2.2,
    borderRadius: 1,
  },
  batteryCap: {
    width: 17,
    height: 9,
    borderRadius: 2.5,
    borderWidth: 1,
    padding: 1.5,
    justifyContent: 'center',
  },
  batteryFill: {
    width: '78%',
    height: '100%',
    borderRadius: 1,
  },
  screenBody: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 12,
  },
  screenStack: {
    gap: 10,
  },
  miniTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  miniBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniBrandName: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  miniStashPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  miniDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  miniStashText: {
    fontSize: 11,
    fontWeight: '700',
  },
  miniCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  miniArcHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  miniEyebrow: {
    fontSize: 11,
    fontWeight: '600',
  },
  miniSegTrack: {
    flexDirection: 'row',
    borderRadius: 7,
    padding: 2,
    gap: 2,
  },
  miniSegBtn: {
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  miniSegText: {
    fontSize: 10,
    fontWeight: '600',
  },
  miniArcCenter: {
    alignItems: 'center',
  },
  miniSvgBox: {
    width: 196,
    height: 96,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  miniArcNumberRow: {
    position: 'absolute',
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  miniHeroAmount: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  miniHeroUnit: {
    fontSize: 11,
    fontWeight: '600',
  },
  miniStatStrip: {
    borderTopWidth: 1,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  miniStatCol: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  miniVDiv: {
    width: 1,
    height: 22,
  },
  miniStatLbl: {
    fontSize: 10,
    fontWeight: '500',
  },
  miniStatVal: {
    fontSize: 13,
    fontWeight: '700',
  },
  miniListCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  miniSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  miniSubLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  miniIconBox: {
    width: 30,
    height: 30,
    borderRadius: 6.6,
    overflow: 'hidden',
    position: 'relative',
    flexShrink: 0,
  },
  miniIconImg: {
    width: 30,
    height: 30,
    borderRadius: 6.6,
  },
  miniIconRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 6.6,
    borderWidth: 1,
  },
  miniTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  miniRowTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  miniTag: {
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  miniTagText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  miniRowSub: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  miniRowAmt: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  phoneScreenHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 2,
  },
  flexOne: {
    flex: 1,
  },
  phoneHeadTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  phoneHeadSub: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 1,
  },
  miniSegTrackWide: {
    flexDirection: 'row',
    borderRadius: RADIUS.segmentOuter,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  miniSegBtnWide: {
    flex: 1,
    height: 28,
    borderRadius: RADIUS.segmentInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniSegTextWide: {
    fontSize: 11,
  },
  phoneAlertBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    gap: 8,
  },
  phoneAlertTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  phoneAlertEyebrow: {
    fontSize: 10,
    fontWeight: '700',
  },
  phoneAlertBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  phoneAlertTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  phoneAlertBody: {
    fontSize: 12,
    lineHeight: 17,
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
  miniCalLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  miniCalCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  miniCalDowRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 4,
  },
  miniCalDow: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '600',
  },
  miniCalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  miniCalCell: {
    width: '14.2857%',
    height: 41,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  miniCalLegend: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  miniCalLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  miniCalLegendText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  miniCalNumBox: {
    width: 24,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCalNum: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  miniCalDotSlot: {
    height: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCalDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  miniCalFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniCalDateTag: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 1,
  },
  miniSavingsCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  miniSavingsTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  miniSavingsLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  miniSavingsBig: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.9,
    marginTop: 2,
  },
  miniEquivPill: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  miniEquivText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  phoneTabBar: {
    height: 52,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  phoneTabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    height: '100%',
  },
  phoneTabLabel: {
    fontSize: 10,
  },
});
