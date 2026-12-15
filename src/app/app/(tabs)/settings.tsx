import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CurrencyPickerSheet } from '../../../components/CurrencyPickerSheet';
import { ProPreviewModal } from '../../../components/ProPreviewModal';
import { AlertDialog } from '../../../components/ui/AlertDialog';
import { AppIcon } from '../../../components/ui/AppIcon';
import { ListRow, ListSection } from '../../../components/ui/GroupedList';
import { RollingNumber } from '../../../components/ui/RollingNumber';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { usePwaInstall } from '../../../context/PwaInstallContext';
import { useToast } from '../../../context/ToastContext';
import { CURRENCIES } from '../../../data/currencies';
import { POLAR_CONFIG } from '../../../config/polar';
import { FREE_ACTIVE_LIMIT, isPro } from '../../../lib/entitlements';
import { deactivateLicenseKey, isProOnSale } from '../../../lib/polar';
import { calculateDashboardTotals, formatCurrency } from '../../../lib/money';
import { useSubscriptionStore } from '../../../store/useSubscriptionStore';
import { useIsHydrated } from '../../../theme/motion';
import {
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TYPE_RULES,
  useTheme,
} from '../../../theme/theme';
import type { CurrencyCode, ThemePreference } from '../../../types/subscription';

export default function SettingsScreen() {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const isDesktop = hydrated && Platform.OS === 'web' && width >= 1024;
  const { showToast } = useToast();
  const { isInstalled, installState, triggerInstall } = usePwaInstall();

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const themePreference = useSubscriptionStore((s) => s.themePreference);
  const paymentMethods = useSubscriptionStore((s) => s.paymentMethods);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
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
  const clearProLicense = useSubscriptionStore((s) => s.clearProLicense);

  const [newPm, setNewPm] = useState('');
  const [proVisible, setProVisible] = useState(false);
  const [proMode, setProMode] = useState<'buy' | 'key'>('buy');
  const [removeProVisible, setRemoveProVisible] = useState(false);
  const [removingPro, setRemovingPro] = useState(false);
  const [currencyVisible, setCurrencyVisible] = useState(false);
  const [resetDialogVisible, setResetDialogVisible] = useState(false);

  const totals = useMemo(
    () => calculateDashboardTotals(subscriptions, homeCurrency),
    [subscriptions, homeCurrency]
  );

  const userIsPro = isPro(entitlement);
  const proOnSale = isProOnSale(POLAR_CONFIG);
  const deviceLimit = POLAR_CONFIG.activationLimit;
  const canInstall =
    Platform.OS === 'web' && !isInstalled && installState !== 'native-app';
  const pmDraft = newPm.trim();

  const handleAddPm = () => {
    if (!pmDraft) return;
    addPaymentMethod(pmDraft);
    setNewPm('');
    showToast({ message: `Added ${pmDraft}`, tone: 'success' });
  };

  const handleRemovePm = (pm: string) => {
    removePaymentMethod(pm);
    showToast({
      message: `Removed ${pm}`,
      tone: 'info',
      undoLabel: 'Undo',
      onUndo: () => addPaymentMethod(pm),
    });
  };

  const handleChangeCurrency = (code: CurrencyCode) => {
    if (code === homeCurrency) return;
    const prev = homeCurrency;
    setHomeCurrency(code);
    showToast({
      message: `Totals now show in ${code}`,
      tone: 'info',
      undoLabel: 'Undo',
      onUndo: () => setHomeCurrency(prev),
    });
  };

  const handleExport = async () => {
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

    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return;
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
      showToast({ message: 'Backup downloaded', detail: filename, tone: 'success' });
      return;
    }

    // Phones: hand the backup to the share sheet (Save to Files, Notes, Mail…).
    // Only report success when the person actually shared it.
    try {
      const result = await Share.share({ title: 'Subtrak backup', message: payload });
      if (result.action === Share.sharedAction) {
        showToast({ message: 'Backup shared', tone: 'success' });
      }
    } catch {
      showToast({ message: 'Couldn’t open the share sheet', tone: 'warning' });
    }
  };

  const openPro = (mode: 'buy' | 'key') => {
    setProMode(mode);
    setProVisible(true);
  };

  // Frees this device's place on the key so it can be used elsewhere. Pro only
  // goes away once Polar has confirmed, so nothing claims a change that didn't happen.
  const handleRemovePro = async () => {
    const license = entitlement.license;
    if (!license || removingPro) return;
    setRemovingPro(true);
    const result = license.activationId
      ? await deactivateLicenseKey(license.key, license.activationId, POLAR_CONFIG)
      : 'ok';
    setRemovingPro(false);
    setRemoveProVisible(false);
    if (result === 'network') {
      showToast({
        message: 'Couldn’t reach Polar',
        detail: 'Pro is still on here. Try again when you’re online.',
        tone: 'warning',
      });
      return;
    }
    clearProLicense();
    showToast({
      message: 'Removed Pro from this device',
      detail: 'Paste your key on another device to use it there.',
      tone: 'info',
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
      message: 'Loaded sample subscriptions',
      detail: 'One is a trial that ends soon, one is cancelled.',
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
      message: 'Deleted all local data',
      detail: `${prevSnapshot.subscriptions.length} subscriptions removed`,
      tone: 'warning',
      undoLabel: 'Undo',
      onUndo: () => restoreSnapshot(prevSnapshot),
    });
  };

  const hasSavings = totals.cancelledCount > 0 && totals.yearlySavings > 0;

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
        keyboardShouldPersistTaps="handled"
      >
        <Text
          accessibilityRole="header"
          style={[TYPE_RULES.h1, styles.title, { color: colors.text }]}
        >
          Settings
        </Text>

        {/* What cancelling has kept: the one number this screen owns */}
        <View
          style={[
            styles.keptCard,
            { backgroundColor: colors.surface },
            getCardElevation(isDark),
          ]}
        >
          <Text style={[styles.keptLabel, { color: colors.textSecondary }]}>
            Kept by cancelling
          </Text>
          {hasSavings ? (
            <>
              <View style={styles.keptFigureRow}>
                <RollingNumber
                  value={totals.yearlySavings}
                  formatted={formatCurrency(totals.yearlySavings, homeCurrency)}
                  style={[styles.keptFigure, { color: colors.accent }]}
                />
                <Text style={[styles.keptUnit, { color: colors.textSecondary }]}>
                  a year
                </Text>
              </View>
              <Text style={[styles.keptBody, { color: colors.textSecondary }]}>
                {formatCurrency(totals.monthlySavings, homeCurrency)} a month from{' '}
                {totals.cancelledCount}{' '}
                {totals.cancelledCount === 1 ? 'cancelled plan' : 'cancelled plans'}.
              </Text>
            </>
          ) : (
            <Text style={[styles.keptBody, { color: colors.textSecondary }]}>
              When you mark a plan as cancelled, Subtrak adds up what you no
              longer pay here.
            </Text>
          )}
        </View>

        {userIsPro ? (
          <ListSection
            header="Plan"
            footer={
              entitlement.license?.activationId
                ? `Your key works on up to ${deviceLimit} ${deviceLimit === 1 ? 'device' : 'devices'}. Removing it here frees a place for another one.`
                : undefined
            }
          >
            <ListRow icon="sparkles-outline" title="Subtrak Pro" value="On" />
            {entitlement.license ? (
              <ListRow
                icon="key-outline"
                tone="danger"
                destructive
                title="Remove Pro from this device"
                onPress={() => setRemoveProVisible(true)}
              />
            ) : null}
          </ListSection>
        ) : (
          <ListSection header="Plan">
            <ListRow
              icon="sparkles-outline"
              title="Free plan"
              value={`${totals.activeCount} of ${FREE_ACTIVE_LIMIT}`}
              subtitle="Active subscriptions"
              chevron
              onPress={() => openPro('buy')}
              accessibilityLabel={`Free plan, ${totals.activeCount} of ${FREE_ACTIVE_LIMIT} active subscriptions. About Pro`}
            />
            {proOnSale ? (
              <ListRow
                icon="key-outline"
                tone="neutral"
                title="Enter license key"
                chevron
                onPress={() => openPro('key')}
              />
            ) : null}
          </ListSection>
        )}

        <ListSection
          header="Preferences"
          footer="Plans billed in another currency are converted with fixed exchange rates, not live ones, so treat those totals as estimates."
        >
          <ListRow
            icon="globe-outline"
            title="Currency"
            value={CURRENCIES[homeCurrency]?.name ?? homeCurrency}
            chevron
            onPress={() => setCurrencyVisible(true)}
            accessibilityLabel={`Currency, ${CURRENCIES[homeCurrency]?.name ?? homeCurrency}`}
            accessibilityHint="Opens a list of currencies"
          />
          <View style={styles.appearanceRow}>
            <View style={[styles.tile, { backgroundColor: colors.accent }]}>
              <AppIcon name="moon-outline" size={18} color={colors.surface} />
            </View>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Appearance</Text>
            <SegmentedControl
              options={[
                { key: 'system', label: 'Auto' },
                { key: 'light', label: 'Light' },
                { key: 'dark', label: 'Dark' },
              ]}
              value={themePreference}
              onChange={(next: ThemePreference) => setThemePreference(next)}
              ariaLabel="Appearance"
              size="sm"
            />
          </View>
        </ListSection>

        <ListSection
          plain
          header="Payment methods"
          footer="Labels to pick from when you add a subscription. Subtrak never connects to your bank or card."
        >
          {paymentMethods.map((pm) => (
            <ListRow
              key={pm}
              title={pm}
              accessory={
                <Pressable
                  onPress={() => handleRemovePm(pm)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${pm}`}
                  style={({ pressed }) => [
                    styles.removeBtn,
                    { opacity: pressed ? 0.5 : 1 },
                  ]}
                >
                  <AppIcon name="close-circle" size={20} color={colors.borderStrong} />
                </Pressable>
              }
            />
          ))}
          <View style={styles.addRow}>
            <TextInput
              value={newPm}
              onChangeText={setNewPm}
              onSubmitEditing={handleAddPm}
              returnKeyType="done"
              placeholder="Add a payment method"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="New payment method"
              style={[styles.addInput, { color: colors.text }]}
            />
            <Pressable
              onPress={handleAddPm}
              disabled={!pmDraft}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Add payment method"
              accessibilityState={{ disabled: !pmDraft }}
              style={({ pressed }) => [styles.addBtn, { opacity: pressed ? 0.5 : 1 }]}
            >
              <Text
                style={[
                  styles.addBtnText,
                  { color: pmDraft ? colors.accent : colors.textMuted },
                ]}
              >
                Add
              </Text>
            </Pressable>
          </View>
        </ListSection>

        <ListSection
          header="Your data"
          footer="Your list is stored only on this device. Save a backup before you delete it or move to another browser."
        >
          {canInstall ? (
            <ListRow
              icon="add-circle-outline"
              title="Add to Home Screen"
              subtitle="Opens full screen and works offline"
              chevron
              onPress={() => void triggerInstall()}
            />
          ) : null}
          <ListRow
            icon="download-outline"
            tone="neutral"
            title={Platform.OS === 'web' ? 'Download backup' : 'Export backup'}
            subtitle="A .json file of every subscription"
            onPress={() => void handleExport()}
          />
          <ListRow
            icon="flask-outline"
            tone="neutral"
            title="Load sample subscriptions"
            onPress={handleLoadDemo}
          />
          <ListRow
            icon="trash-outline"
            tone="danger"
            destructive
            title="Delete all data"
            onPress={() => setResetDialogVisible(true)}
          />
        </ListSection>

        <ListSection>
          <ListRow
            icon="compass-outline"
            tone="neutral"
            title="About Subtrak"
            chevron
            onPress={() => router.push('/')}
            accessibilityHint="Opens the Subtrak home page"
          />
        </ListSection>
      </ScrollView>

      <ProPreviewModal
        visible={proVisible}
        initialMode={proMode}
        onClose={() => setProVisible(false)}
      />

      <AlertDialog
        visible={removeProVisible}
        title="Remove Pro from this device?"
        description={`This device goes back to the free plan of ${FREE_ACTIVE_LIMIT} active subscriptions. Your subscriptions stay, and you can paste the key here again later.`}
        confirmLabel={removingPro ? 'Removing…' : 'Remove Pro'}
        cancelLabel="Cancel"
        destructive
        onConfirm={() => void handleRemovePro()}
        onCancel={() => setRemoveProVisible(false)}
      />

      <CurrencyPickerSheet
        visible={currencyVisible}
        value={homeCurrency}
        onChange={handleChangeCurrency}
        onClose={() => setCurrencyVisible(false)}
      />

      <AlertDialog
        visible={resetDialogVisible}
        title="Delete all data?"
        description="This removes every subscription, check-in and cancelled plan from this device. You can’t get them back without a backup."
        confirmLabel="Delete all data"
        cancelLabel="Cancel"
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
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 16,
    gap: 28,
  },
  title: {
    paddingHorizontal: 4,
    marginBottom: -12,
  },
  keptCard: {
    borderRadius: RADIUS.outer,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  keptLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
  keptFigureRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  keptFigure: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  keptUnit: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  keptBody: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  appearanceRow: {
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  tile: {
    width: 30,
    height: 30,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    flex: 1,
    fontSize: 17,
    lineHeight: 22,
    fontFamily: FONT_SANS,
  },
  removeBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addRow: {
    minHeight: 46,
    paddingLeft: 16,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addInput: {
    flex: 1,
    height: 44,
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  addBtn: {
    minWidth: 44,
    height: 44,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    fontSize: 17,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
});
