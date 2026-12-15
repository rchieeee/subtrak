import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { InstallButton } from '../../../components/InstallButton';
import { ProPreviewModal } from '../../../components/ProPreviewModal';
import { AlertDialog } from '../../../components/ui/AlertDialog';
import { AppIcon } from '../../../components/ui/AppIcon';
import { Button } from '../../../components/ui/Button';
import { RollingNumber } from '../../../components/ui/RollingNumber';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { HairlineDivider } from '../../../components/ui/Surface';
import { useToast } from '../../../context/ToastContext';
import { CURRENCY_LIST } from '../../../data/currencies';
import { FREE_ACTIVE_LIMIT, isPro } from '../../../lib/entitlements';
import { calculateDashboardTotals, formatCurrency } from '../../../lib/money';
import { formatSavingsEquivalent } from '../../../lib/savingsCopy';
import { useSubscriptionStore } from '../../../store/useSubscriptionStore';
import { useIsHydrated, useReducedMotion } from '../../../theme/motion';
import {
  FONT_NUMERIC,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../../../theme/theme';
import type { ThemePreference } from '../../../types/subscription';

export default function SettingsScreen() {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const reducedMotion = useReducedMotion();
  const isDesktop = hydrated && Platform.OS === 'web' && width >= 1024;
  const { showToast } = useToast();

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const themePreference = useSubscriptionStore((s) => s.themePreference);
  const paymentMethods = useSubscriptionStore((s) => s.paymentMethods);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const waitlistEmail = useSubscriptionStore((s) => s.waitlistEmail);
  const hasCompletedOnboarding = useSubscriptionStore(
    (s) => s.hasCompletedOnboarding
  );
  const installNudgeDismissed = useSubscriptionStore(
    (s) => s.installNudgeDismissed
  );

  const setHomeCurrency = useSubscriptionStore((s) => s.setHomeCurrency);
  const setThemePreference = useSubscriptionStore((s) => s.setThemePreference);
  const addPaymentMethod = useSubscriptionStore((s) => s.addPaymentMethod);
  const removePaymentMethod = useSubscriptionStore((s) => s.removePaymentMethod);
  const loadDemoData = useSubscriptionStore((s) => s.loadDemoData);
  const resetAllData = useSubscriptionStore((s) => s.resetAllData);
  const restoreSnapshot = useSubscriptionStore((s) => s.restoreSnapshot);

  const [newPm, setNewPm] = useState('');
  const [proVisible, setProVisible] = useState(false);
  const [resetDialogVisible, setResetDialogVisible] = useState(false);
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);

  const totals = useMemo(
    () => calculateDashboardTotals(subscriptions, homeCurrency),
    [subscriptions, homeCurrency]
  );

  const handleAddPm = () => {
    const label = newPm.trim();
    if (!label) return;
    addPaymentMethod(label);
    setNewPm('');
    showToast({
      message: `Added payment tag "${label}"`,
      tone: 'success',
    });
  };

  const handleRemovePm = (pm: string) => {
    removePaymentMethod(pm);
    showToast({
      message: `Removed "${pm}"`,
      tone: 'info',
      undoLabel: 'Undo',
      onUndo: () => addPaymentMethod(pm),
    });
  };

  const handleChangeCurrency = (code: typeof homeCurrency) => {
    if (code === homeCurrency) return;
    const prev = homeCurrency;
    setHomeCurrency(code);
    showToast({
      message: `Home currency set to ${code}`,
      tone: 'info',
      undoLabel: 'Undo',
      onUndo: () => setHomeCurrency(prev),
    });
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      {
        app: 'Subtrak',
        exportedAt: new Date().toISOString(),
        homeCurrency,
        subscriptions,
      },
      null,
      2
    );

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const filename = `subtrak-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast({
        message: 'Backup JSON downloaded',
        detail: filename,
        tone: 'success',
      });
      return;
    }

    showToast({
      message: `Export ready (${subscriptions.length} subscriptions)`,
      tone: 'success',
    });
  };

  const handleLoadDemo = () => {
    const prevSnapshot = {
      subscriptions,
      hasCompletedOnboarding,
      installNudgeDismissed,
    };
    loadDemoData();
    showToast({
      message: 'Loaded 6 sample subscriptions',
      detail: 'Includes 1 urgent trial and 1 cancelled win',
      tone: 'success',
      undoLabel: 'Undo',
      onUndo: () => restoreSnapshot(prevSnapshot),
    });
  };

  const handleConfirmReset = () => {
    const prevSnapshot = {
      subscriptions,
      hasCompletedOnboarding,
      installNudgeDismissed,
    };
    resetAllData();
    setResetDialogVisible(false);
    showToast({
      message: 'All local data cleared',
      detail: `${prevSnapshot.subscriptions.length} subscriptions removed`,
      tone: 'warning',
      undoLabel: 'Undo',
      onUndo: () => restoreSnapshot(prevSnapshot),
    });
  };

  const userIsPro = isPro(entitlement);
  const equiv = formatSavingsEquivalent(totals.yearlySavings, homeCurrency);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.bg }]}
      edges={isDesktop ? [] : ['top']}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: isDesktop ? 76 : 14,
            paddingBottom: isDesktop ? 48 : 112,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <Text
            accessibilityRole="header"
            style={[
              styles.title,
              { color: colors.text, fontFamily: FONT_SANS },
            ]}
          >
            Settings
          </Text>
          <Button
            label="Landing page ↗"
            size="sm"
            variant="secondary"
            onPress={() => router.push('/')}
          />
        </View>

        {/* 1. Unified Emerald Savings Stash Card (hairline-divided footer — zero nested boxes) */}
        <View
          style={[
            styles.stashCard,
            {
              backgroundColor: colors.accentSoft,
              borderColor: colors.accentBorder,
            },
          ]}
        >
          <View style={styles.stashTop}>
            <View style={styles.stashHeadlineBlock}>
              <Text style={[styles.stashEyebrow, { color: colors.accentDark }]}>
                Yearly savings stash
              </Text>
              <RollingNumber
                value={totals.yearlySavings}
                formatted={`+${formatCurrency(totals.yearlySavings, homeCurrency)}`}
                suffix="/yr"
                style={[
                  styles.stashBig,
                  { color: colors.accent, fontFamily: FONT_SANS },
                ]}
              />
            </View>
            {equiv ? (
              <View
                style={[
                  styles.equivPill,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.accentBorder,
                  },
                ]}
              >
                <Text style={[styles.equivText, { color: colors.accentDark }]}>
                  {equiv}
                </Text>
              </View>
            ) : null}
          </View>

          <View
            style={[
              styles.stashFooterStrip,
              { borderTopColor: colors.accentBorder },
            ]}
          >
            <View style={styles.stashCell}>
              <Text style={[styles.metricLabel, { color: colors.accentDark }]}>
                Monthly kept
              </Text>
              <RollingNumber
                value={totals.monthlySavings}
                formatted={formatCurrency(totals.monthlySavings, homeCurrency)}
                suffix="/mo"
                style={[
                  styles.metricVal,
                  { color: colors.text, fontFamily: FONT_SANS },
                ]}
              />
            </View>
            <View
              style={[
                styles.vDivider,
                { backgroundColor: colors.accentBorder },
              ]}
            />
            <View style={styles.stashCell}>
              <Text style={[styles.metricLabel, { color: colors.accentDark }]}>
                Cancelled plans
              </Text>
              <Text
                style={[
                  styles.metricVal,
                  TABULAR_NUMS,
                  { color: colors.text, fontFamily: FONT_NUMERIC },
                ]}
              >
                {totals.cancelledCount}
              </Text>
            </View>
          </View>
        </View>

        {/* 2. Plan & App */}
        <View style={styles.sectionBlock}>
          <Text
            style={[styles.outsideHeading, { color: colors.textSecondary }]}
          >
            Plan & app
          </Text>
          <View
            style={[
              styles.groupedCard,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            <View style={styles.paddedRow}>
              <View style={styles.flexOne}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {userIsPro ? 'Subtrak Pro' : 'Free plan'}
                </Text>
                <Text
                  style={[
                    styles.rowSub,
                    TABULAR_NUMS,
                    { color: colors.textSecondary },
                  ]}
                >
                  {userIsPro
                    ? 'All Pro features unlocked'
                    : `${totals.activeCount}/${FREE_ACTIVE_LIMIT} active slots used`}
                  {waitlistEmail ? ` · early bird: ${waitlistEmail}` : ''}
                </Text>
              </View>
              <Button
                label="Subtrak Pro"
                size="sm"
                variant="secondary"
                onPress={() => setProVisible(true)}
              />
            </View>

            <HairlineDivider insetLeft={16} />

            <View style={styles.paddedRow}>
              <View style={styles.flexOne}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Install on home screen
                </Text>
                <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                  Run full-screen and offline at zero cost
                </Text>
              </View>
              <InstallButton compact label="Install" />
            </View>
          </View>
        </View>

        {/* 3. Preferences (Currency & Appearance) */}
        <View style={styles.sectionBlock}>
          <Text
            style={[styles.outsideHeading, { color: colors.textSecondary }]}
          >
            Preferences
          </Text>
          <View
            style={[
              styles.groupedCard,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            <View style={styles.paddedBlock}>
              <View style={styles.blockHeaderText}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Home currency
                </Text>
                <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                  Totals convert automatically into your selected currency.
                </Text>
              </View>
              <View style={styles.chipWrap}>
                {CURRENCY_LIST.map((cur) => {
                  const active = homeCurrency === cur.code;
                  const chipHovered = hoveredRow === `cur-${cur.code}`;
                  return (
                    <Pressable
                      key={cur.code}
                      onPress={() => handleChangeCurrency(cur.code)}
                      onHoverIn={() => setHoveredRow(`cur-${cur.code}`)}
                      onHoverOut={() =>
                        setHoveredRow((curr) =>
                          curr === `cur-${cur.code}` ? null : curr
                        )
                      }
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: active
                            ? colors.accent
                            : chipHovered
                            ? colors.surfaceHover
                            : colors.surfaceSubtle,
                          borderColor: active
                            ? colors.accent
                            : chipHovered
                            ? colors.borderStrong
                            : colors.border,
                          transform:
                            pressed && !reducedMotion
                              ? [{ scale: 0.97 }]
                              : undefined,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          {
                            fontFamily: FONT_NUMERIC,
                            color: active ? colors.onAccent : colors.text,
                          },
                        ]}
                      >
                        {cur.symbol} {cur.code}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <HairlineDivider insetLeft={16} />

            <View style={styles.paddedBlock}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Appearance
              </Text>
              <SegmentedControl
                options={[
                  { key: 'system', label: 'System' },
                  { key: 'light', label: 'Light' },
                  { key: 'dark', label: 'Dark' },
                ]}
                value={themePreference}
                onChange={(next: ThemePreference) => setThemePreference(next)}
                ariaLabel="Choose appearance mode"
                style={styles.appearanceControl}
                fullWidth
              />
            </View>
          </View>
        </View>

        {/* 4. Payment Methods */}
        <View style={styles.sectionBlock}>
          <Text
            style={[styles.outsideHeading, { color: colors.textSecondary }]}
          >
            Payment method tags
          </Text>
          <View
            style={[
              styles.cardPadded,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            <View style={styles.chipWrap}>
              {paymentMethods.map((pm) => (
                <View
                  key={pm}
                  style={[
                    styles.tagChip,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: colors.text }]}>
                    {pm}
                  </Text>
                  <Pressable
                    onPress={() => handleRemovePm(pm)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove payment tag ${pm}`}
                    style={({ pressed }) => [
                      styles.tagRemoveBtn,
                      pressed && { opacity: 0.65 },
                    ]}
                  >
                    <AppIcon name="close" size={12} color={colors.textMuted} />
                  </Pressable>
                </View>
              ))}
            </View>
            <View style={styles.addPmRow}>
              <TextInput
                value={newPm}
                onChangeText={setNewPm}
                onSubmitEditing={handleAddPm}
                placeholder="e.g. Visa ••42"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="New payment method tag"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
              <Button
                label="Add"
                size="sm"
                onPress={handleAddPm}
                variant="primary"
              />
            </View>
          </View>
        </View>

        {/* 5. Data & Backup (straight dividers — zero curved corners) */}
        <View style={styles.sectionBlock}>
          <Text
            style={[styles.outsideHeading, { color: colors.textSecondary }]}
          >
            Data & backup
          </Text>
          <View
            style={[
              styles.groupedCard,
              { backgroundColor: colors.surface },
              getCardElevation(isDark),
            ]}
          >
            <Pressable
              onPress={handleLoadDemo}
              onHoverIn={() => setHoveredRow('demo')}
              onHoverOut={() =>
                setHoveredRow((curr) => (curr === 'demo' ? null : curr))
              }
              style={({ pressed }) => [
                styles.actionRow,
                {
                  backgroundColor:
                    pressed || hoveredRow === 'demo'
                      ? colors.surfaceSubtle
                      : 'transparent',
                },
              ]}
              accessibilityRole="button"
            >
              <AppIcon
                name="flask-outline"
                size={16}
                color={colors.textSecondary}
              />
              <Text style={[styles.actionBtnText, { color: colors.text }]}>
                Load sample subscriptions
              </Text>
            </Pressable>

            <HairlineDivider insetLeft={42} />

            <Pressable
              onPress={handleExportJson}
              onHoverIn={() => setHoveredRow('export')}
              onHoverOut={() =>
                setHoveredRow((curr) => (curr === 'export' ? null : curr))
              }
              style={({ pressed }) => [
                styles.actionRow,
                {
                  backgroundColor:
                    pressed || hoveredRow === 'export'
                      ? colors.surfaceSubtle
                      : 'transparent',
                },
              ]}
              accessibilityRole="button"
            >
              <AppIcon
                name="download-outline"
                size={16}
                color={colors.textSecondary}
              />
              <Text style={[styles.actionBtnText, { color: colors.text }]}>
                Export JSON backup
              </Text>
            </Pressable>

            <HairlineDivider insetLeft={42} />

            <Pressable
              onPress={() => setResetDialogVisible(true)}
              onHoverIn={() => setHoveredRow('reset')}
              onHoverOut={() =>
                setHoveredRow((curr) => (curr === 'reset' ? null : curr))
              }
              style={({ pressed }) => [
                styles.actionRow,
                {
                  backgroundColor:
                    pressed || hoveredRow === 'reset'
                      ? colors.dangerSoft
                      : 'transparent',
                },
              ]}
              accessibilityRole="button"
            >
              <AppIcon name="trash-outline" size={16} color={colors.danger} />
              <Text style={[styles.actionBtnText, { color: colors.danger }]}>
                Reset local data
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      <ProPreviewModal
        visible={proVisible}
        onClose={() => setProVisible(false)}
      />

      <AlertDialog
        visible={resetDialogVisible}
        title="Reset all local data?"
        description="This permanently removes all tracked subscriptions, check-ins, and savings history from this device."
        confirmLabel="Yes, clear data"
        cancelLabel="Keep data"
        destructive
        onConfirm={handleConfirmReset}
        onCancel={() => setResetDialogVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 700,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingBottom: 48,
    gap: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.inner,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  bannerClose: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stashCard: {
    borderRadius: RADIUS.outer,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  stashTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  stashHeadlineBlock: {
    gap: 2,
  },
  stashEyebrow: {
    fontSize: 12,
    fontWeight: '600',
  },
  stashBig: {
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.9,
  },
  equivPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  equivText: {
    fontSize: 12,
    fontWeight: '600',
  },
  stashFooterStrip: {
    borderTopWidth: 1,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  stashCell: {
    flex: 1,
    gap: 2,
  },
  vDivider: {
    width: 1,
    height: 28,
    marginHorizontal: 14,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  metricVal: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sectionBlock: {
    gap: 8,
  },
  outsideHeading: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  groupedCard: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  cardPadded: {
    borderRadius: RADIUS.outer,
    padding: 16,
    gap: 12,
  },
  paddedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 16,
  },
  paddedBlock: {
    padding: 16,
    gap: 12,
  },
  flexOne: {
    flex: 1,
    gap: 2,
  },
  blockHeaderText: {
    gap: 2,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 11,
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1,
  },
  tagChip: {
    minHeight: 36,
    paddingLeft: 11,
    paddingRight: 5,
    borderRadius: 9,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tagRemoveBtn: {
    width: 24,
    height: 24,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  appearanceControl: {
    maxWidth: 280,
  },
  segmentTrack: {
    flexDirection: 'row',
    height: 36,
    maxWidth: 280,
    borderRadius: RADIUS.segmentOuter,
    padding: 3,
    gap: 3,
  },
  segmentOption: {
    flex: 1,
    borderRadius: RADIUS.segmentInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
  },
  addPmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 340,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADIUS.control,
    paddingHorizontal: 12,
    height: 36,
    fontSize: 13,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
