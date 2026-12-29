import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CurrencyPickerSheet } from '../../../components/CurrencyPickerSheet';
import { ImportBackupSheet } from '../../../components/ImportBackupSheet';
import { PlansSheet } from '../../../components/PlansSheet';
import { AlertDialog } from '../../../components/ui/AlertDialog';
import { AppIcon } from '../../../components/ui/AppIcon';
import { ListRow, ListSection } from '../../../components/ui/GroupedList';
import { RollingNumber } from '../../../components/ui/RollingNumber';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { usePwaInstall } from '../../../context/PwaInstallContext';
import { useToast } from '../../../context/ToastContext';
import { CURRENCIES } from '../../../data/currencies';
import { isWebPushConfigured } from '../../../config/notifications';
import { PAYMENT_CONFIG } from '../../../config/payments';
import { ACCOUNTS_ON, IS_PRACTICE } from '../../../lib/backend';
import { decodeSession } from '../../../lib/backend/supabase';
import { serializeBackup, type ParsedBackup } from '../../../lib/backup';
import { buildYearIcs } from '../../../lib/calendarAlert';
import { FREE_ACTIVE_LIMIT, getPlanStatus } from '../../../lib/entitlements';
import { buildSubscriptionsCsv } from '../../../lib/exportCsv';
import { saveOrShareTextFile } from '../../../lib/fileTransfer';
import {
  requestNotificationPermission,
  syncScheduledNotifications,
} from '../../../lib/notifications';
import { canEnterLicenseKey, PLAN_NAMES } from '../../../lib/payments';
import { disableWebPush, enableWebPush } from '../../../lib/webPush';
import {
  calculateDashboardTotals,
  formatCurrency,
  formatFriendlyDate,
  getTodayLocalDateString,
} from '../../../lib/money';
import { useAccountStore } from '../../../store/useAccountStore';
import { useSubscriptionStore } from '../../../store/useSubscriptionStore';
import { trakSnapshot, useTrakStore } from '../../../store/useTrakStore';
import { useIsHydrated } from '../../../theme/motion';
import {
  FONT_SANS,
  getCardElevation,
  RADIUS,
  SWITCH_THUMB,
  TYPE_RULES,
  useTheme,
} from '../../../theme/theme';
import type { CurrencyCode, PaidPlan, ThemePreference } from '../../../types/subscription';

function daysLeftLabel(daysLeft: number): string {
  if (daysLeft <= 0) return 'Last day';
  return daysLeft === 1 ? '1 day left' : `${daysLeft} days left`;
}

export default function SettingsScreen() {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const isDesktop = hydrated && Platform.OS === 'web' && width >= 1024;
  const { showToast } = useToast();
  const { isInstalled, isBrowserDemo, installState, openInstallModal } = usePwaInstall();
  const accountSession = useAccountStore((s) => s.session);
  const accountEmail = accountSession?.email ?? null;
  const accountStatus = useAccountStore((s) => s.status);
  const accountPending = useAccountStore((s) => s.payments.some((p) => p.status === 'pending'));

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const themePreference = useSubscriptionStore((s) => s.themePreference);
  const paymentMethods = useSubscriptionStore((s) => s.paymentMethods);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const storedNotificationsOn = useSubscriptionStore((s) => s.notificationsEnabled);
  const notificationsOn = hydrated ? storedNotificationsOn : Platform.OS !== 'web';
  const hasCompletedOnboarding = useSubscriptionStore(
    (s) => s.hasCompletedOnboarding
  );
  const installNudgeDismissed = useSubscriptionStore(
    (s) => s.installNudgeDismissed
  );

  const setHomeCurrency = useSubscriptionStore((s) => s.setHomeCurrency);
  const setThemePreference = useSubscriptionStore((s) => s.setThemePreference);
  const setNotificationsEnabled = useSubscriptionStore(
    (s) => s.setNotificationsEnabled
  );
  const addPaymentMethod = useSubscriptionStore((s) => s.addPaymentMethod);
  const removePaymentMethod = useSubscriptionStore((s) => s.removePaymentMethod);
  const loadDemoData = useSubscriptionStore((s) => s.loadDemoData);
  const resetAllData = useSubscriptionStore((s) => s.resetAllData);
  const storedSoundsOn = useTrakStore((s) => s.soundsOn);
  const trakSoundsOn = hydrated ? storedSoundsOn : true;
  const setTrakSoundsOn = useTrakStore((s) => s.setSoundsOn);
  const resetTrak = useTrakStore((s) => s.resetTrak);
  const restoreTrak = useTrakStore((s) => s.restoreTrak);
  const restoreSnapshot = useSubscriptionStore((s) => s.restoreSnapshot);

  const [newPm, setNewPm] = useState('');
  const [plansVisible, setPlansVisible] = useState(false);
  const [plansOpenedWith, setPlansOpenedWith] = useState<{
    mode: 'plans' | 'key';
    plan?: PaidPlan;
    reason?: string;
  }>({ mode: 'plans' });
  const [currencyVisible, setCurrencyVisible] = useState(false);
  const [importVisible, setImportVisible] = useState(false);
  const [resetDialogVisible, setResetDialogVisible] = useState(false);

  const totals = useMemo(
    () => calculateDashboardTotals(subscriptions, homeCurrency),
    [subscriptions, homeCurrency]
  );

  const today = getTodayLocalDateString();
  const planStatus = getPlanStatus(entitlement, today);
  const paidPlan = planStatus.plan === 'free' ? null : planStatus.plan;
  const keysAccepted = canEnterLicenseKey(PAYMENT_CONFIG);
  const canInstall =
    Platform.OS === 'web' && !isInstalled && installState !== 'native-app';
  const webPushReady = Platform.OS === 'web' && isWebPushConfigured();
  const pmDraft = newPm.trim();

  const handleToggleAlerts = async (next: boolean) => {
    if (Platform.OS !== 'web') {
      if (!next) {
        setNotificationsEnabled(false);
        await syncScheduledNotifications(subscriptions, homeCurrency, false);
        showToast({ message: 'Renewal alerts turned off', tone: 'info' });
        return;
      }
      const perm = await requestNotificationPermission();
      if (perm !== 'granted') {
        setNotificationsEnabled(false);
        showToast({
          message: 'Allow notifications in phone Settings',
          detail: 'Subtrak needs permission to alert you before renewals.',
          tone: 'warning',
        });
        return;
      }
      setNotificationsEnabled(true);
      const res = await syncScheduledNotifications(subscriptions, homeCurrency, true);
      showToast({
        message: 'Renewal alerts on',
        detail:
          res.scheduled > 0
            ? `${res.scheduled} upcoming ${res.scheduled === 1 ? 'alert' : 'alerts'} scheduled`
            : 'Alerts will schedule automatically as you add plans.',
        tone: 'success',
      });
      return;
    }

    if (!webPushReady) return;
    const accessToken = accountSession?.token
      ? decodeSession(accountSession.token)?.access ?? null
      : null;
    if (!next) {
      await disableWebPush(accessToken);
      setNotificationsEnabled(false);
      showToast({ message: 'Push alerts turned off', tone: 'info' });
      return;
    }
    const res = await enableWebPush(accessToken, subscriptions, homeCurrency);
    if (!res.ok) {
      setNotificationsEnabled(false);
      showToast({ message: res.reason ?? 'Couldn’t enable push alerts', tone: 'warning' });
      return;
    }
    setNotificationsEnabled(true);
    showToast({ message: 'Push alerts enabled on this device', tone: 'success' });
  };

  const handleAddPm = () => {
    if (!pmDraft) return;
    if (paymentMethods.some((pm) => pm.toLowerCase() === pmDraft.toLowerCase())) {
      setNewPm('');
      showToast({ message: `${pmDraft} is already in your list`, tone: 'info' });
      return;
    }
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
    const payload = serializeBackup({
      homeCurrency,
      paymentMethods,
      subscriptions,
    });
    const filename = `subtrak-backup-${today}.json`;
    const res = await saveOrShareTextFile({
      content: payload,
      filename,
      mimeType: 'application/json',
      uti: 'public.json',
      dialogTitle: 'Save Subtrak backup',
    });
    showToast(
      res.ok
        ? {
            message: res.method === 'download' ? 'Backup downloaded' : 'Backup ready to save',
            detail: filename,
            tone: 'success',
          }
        : { message: 'Couldn’t export the backup right now', tone: 'warning' }
    );
  };

  const handleRestoreBackup = (backup: ParsedBackup) => {
    const prevSnapshot = {
      subscriptions,
      homeCurrency,
      paymentMethods,
      hasCompletedOnboarding,
      installNudgeDismissed,
    };
    restoreSnapshot({
      subscriptions: backup.subscriptions,
      homeCurrency: backup.homeCurrency,
      paymentMethods: backup.paymentMethods,
      hasCompletedOnboarding: true,
      installNudgeDismissed,
    });
    showToast({
      message:
        backup.subscriptions.length === 0
          ? 'Restored empty backup'
          : `Restored ${backup.subscriptions.length} ${
              backup.subscriptions.length === 1 ? 'subscription' : 'subscriptions'
            }`,
      detail: `Totals are in ${backup.homeCurrency}`,
      tone: 'success',
      undoLabel: 'Undo',
      onUndo: () => restoreSnapshot(prevSnapshot),
    });
  };

  const openPlans = (options: { mode?: 'plans' | 'key'; plan?: PaidPlan; reason?: string } = {}) => {
    setPlansOpenedWith({ mode: options.mode ?? 'plans', plan: options.plan, reason: options.reason });
    setPlansVisible(true);
  };

  // Plus: every subscription as a spreadsheet file (Web, iOS, iPadOS, Android).
  const handleExportCsv = async () => {
    if (!paidPlan) {
      openPlans({ plan: 'plus', reason: 'Spreadsheet export comes with Plus and Pro.' });
      return;
    }
    const csv = buildSubscriptionsCsv(subscriptions, homeCurrency, today);
    const filename = `subtrak-${today}.csv`;
    // The byte-order mark makes Excel read ₱, € and ¥ correctly.
    const res = await saveOrShareTextFile({
      content: `\uFEFF${csv}`,
      filename,
      mimeType: 'text/csv',
      uti: 'public.comma-separated-values-text',
      dialogTitle: 'Export Subtrak spreadsheet',
    });
    showToast(
      res.ok
        ? {
            message:
              res.method === 'download' ? 'Spreadsheet downloaded' : 'Spreadsheet ready to save',
            detail: filename,
            tone: 'success',
          }
        : { message: 'Couldn’t save the spreadsheet', tone: 'warning' }
    );
  };

  // Pro: a year of renewals as one calendar file (Web, iOS, iPadOS, Android).
  const handleYearCalendar = async () => {
    if (paidPlan !== 'pro') {
      openPlans({ plan: 'pro', reason: 'A year of renewals in your calendar comes with Pro.' });
      return;
    }
    const { content, count } = buildYearIcs(subscriptions, homeCurrency, today);
    if (count === 0) {
      showToast({ message: 'Nothing renews in the next year', tone: 'info' });
      return;
    }
    const res = await saveOrShareTextFile({
      content,
      filename: 'subtrak-renewals.ics',
      mimeType: 'text/calendar',
      uti: 'com.apple.ical.ics',
      dialogTitle: 'Add renewals to Calendar',
    });
    showToast(
      res.ok
        ? {
            message:
              res.method === 'download'
                ? `Downloaded ${count} ${count === 1 ? 'renewal' : 'renewals'}`
                : `${count} ${count === 1 ? 'renewal' : 'renewals'} ready for Calendar`,
            detail:
              res.method === 'download'
                ? 'Open the file to add them to your calendar.'
                : 'Pick Calendar or Save to Files in the share sheet.',
            tone: 'success',
          }
        : { message: 'Couldn’t save the calendar file', tone: 'warning' }
    );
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
    const prevTrak = trakSnapshot();
    resetAllData();
    resetTrak();
    setResetDialogVisible(false);
    showToast({
      message: 'Deleted all local data',
      detail: `${prevSnapshot.subscriptions.length} subscriptions removed`,
      tone: 'warning',
      undoLabel: 'Undo',
      onUndo: () => {
        restoreSnapshot(prevSnapshot);
        restoreTrak(prevTrak);
      },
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

        {ACCOUNTS_ON ? (
          <ListSection
            header="Account"
            footer={IS_PRACTICE ? 'Practice server: accounts live on this computer for now.' : undefined}
          >
            <ListRow
              icon="person-circle-outline"
              title={accountEmail ?? 'Sign in'}
              subtitle={
                !accountEmail
                  ? 'Keep your list on every device'
                  : accountStatus === 'conflict'
                  ? 'Choose which list to keep'
                  : accountPending
                  ? 'Payment waiting to be checked'
                  : accountStatus === 'offline' || accountStatus === 'error'
                  ? 'Your list isn’t saved right now'
                  : 'Your list is saved to your account'
              }
              tone={accountEmail && (accountStatus === 'conflict' || accountStatus === 'offline' || accountStatus === 'error') ? 'warning' : 'accent'}
              chevron
              onPress={() => router.push('/app/account')}
            />
          </ListSection>
        ) : null}

        {paidPlan && planStatus.validUntil ? (
          <ListSection
            header="Plan"
            footer={
              planStatus.source === 'account'
                ? `Your plan works through ${formatFriendlyDate(planStatus.validUntil, { weekday: true }, today)}. Sign in on your other devices to use ${PLAN_NAMES[paidPlan]} there too.`
                : `Your key works through ${formatFriendlyDate(planStatus.validUntil, { weekday: true }, today)}. Paste it on your other devices to use ${PLAN_NAMES[paidPlan]} there too.`
            }
          >
            <ListRow
              icon="sparkles-outline"
              title={`Subtrak ${PLAN_NAMES[paidPlan]}`}
              value={daysLeftLabel(planStatus.daysLeft ?? 0)}
              chevron
              onPress={() => openPlans()}
              accessibilityHint="Renew or switch plans"
            />
            <ListRow
              icon="key-outline"
              tone="neutral"
              title="Enter a new key"
              chevron
              onPress={() => openPlans({ mode: 'key' })}
            />
          </ListSection>
        ) : (
          <ListSection
            header="Plan"
            footer={
              planStatus.ended
                ? `Your ${PLAN_NAMES[planStatus.ended.plan]} plan ended on ${formatFriendlyDate(planStatus.ended.on, {}, today)}. Every subscription you added is still here.`
                : undefined
            }
          >
            <ListRow
              icon="sparkles-outline"
              title="Free plan"
              value={`${totals.activeCount} of ${FREE_ACTIVE_LIMIT}`}
              subtitle="Active subscriptions"
              chevron
              onPress={() => openPlans()}
              accessibilityLabel={`Free plan, ${totals.activeCount} of ${FREE_ACTIVE_LIMIT} active subscriptions. See Plus and Pro`}
            />
            {keysAccepted ? (
              <ListRow
                icon="key-outline"
                tone="neutral"
                title="Enter license key"
                chevron
                onPress={() => openPlans({ mode: 'key' })}
              />
            ) : null}
          </ListSection>
        )}

        <ListSection
          header="Preferences"
          footer={
            Platform.OS !== 'web'
              ? 'Renewal alerts fire before each bill or free trial ends and include an Open billing page button. Foreign currencies use fixed exchange rates.'
              : 'Plans billed in another currency use fixed exchange rates, not live ones. Install the app on your phone for renewal alerts with direct cancel links.'
          }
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
          {Platform.OS !== 'web' || webPushReady ? (
            <ListRow
              icon="notifications-outline"
              title="Renewal alerts"
              subtitle="Notifies before bills with a link to cancel"
              accessory={
                <Switch
                  value={notificationsOn}
                  onValueChange={(next) => void handleToggleAlerts(next)}
                  trackColor={{ false: colors.borderStrong, true: colors.accent }}
                  thumbColor={SWITCH_THUMB}
                  ios_backgroundColor={colors.borderStrong}
                  {...({ activeThumbColor: SWITCH_THUMB } as object)}
                  accessibilityLabel="Renewal alerts"
                />
              }
            />
          ) : isBrowserDemo ? (
            <ListRow
              icon="notifications-outline"
              title="Renewal alerts"
              subtitle="Direct cancel links on your phone"
              value="Install app"
              chevron
              onPress={() =>
                openInstallModal({
                  title: 'Install Subtrak for renewal alerts',
                  subtitle:
                    'Phone notifications with an Open billing page button work in the installed app.',
                })
              }
            />
          ) : (
            <ListRow
              icon="notifications-outline"
              title="Renewal alerts"
              subtitle="Use Add to Calendar for alerts with billing links"
              value="Calendar (.ics)"
            />
          )}
          <ListRow
            icon="volume-high-outline"
            title="Trak’s sounds"
            subtitle="Only when you tap or hold him"
            accessory={
              <Switch
                value={trakSoundsOn}
                onValueChange={setTrakSoundsOn}
                trackColor={{ false: colors.borderStrong, true: colors.accent }}
                thumbColor={SWITCH_THUMB}
                ios_backgroundColor={colors.borderStrong}
                // react-native-web draws the "on" thumb teal unless told otherwise.
                {...({ activeThumbColor: SWITCH_THUMB } as object)}
                accessibilityLabel="Trak’s sounds"
              />
            }
          />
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
          footer={
            accountEmail
              ? 'Your list is on this device and saved to your account. A backup file is a copy you keep yourself.'
              : 'Your list is stored only on this device. Save a backup before you delete it or move to another browser.'
          }
        >
          {canInstall ? (
            <ListRow
              icon="add-circle-outline"
              title="Install Subtrak"
              subtitle="Android APK, iPhone Home Screen, or Desktop app"
              chevron
              onPress={() => openInstallModal()}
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
            icon="upload-outline"
            tone="neutral"
            title="Import backup"
            subtitle="Restore from a .json backup file"
            chevron
            onPress={() => setImportVisible(true)}
          />
          <ListRow
            icon="table-outline"
            tone="neutral"
            title="Export spreadsheet"
            subtitle="A .csv file for Excel, Numbers or Google Sheets"
            value={paidPlan ? undefined : 'Plus'}
            onPress={() => void handleExportCsv()}
          />
          <ListRow
            icon="calendar-clear-outline"
            tone="neutral"
            title="Add a year of renewals to Calendar"
            subtitle="One .ics file, two reminders for each charge"
            value={paidPlan === 'pro' ? undefined : 'Pro'}
            onPress={() => void handleYearCalendar()}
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
          <ListRow
            icon="shield-checkmark-outline"
            tone="neutral"
            title="Privacy"
            chevron
            onPress={() => router.push('/privacy')}
            accessibilityHint="Opens Subtrak’s privacy details"
          />
        </ListSection>
      </ScrollView>

      <PlansSheet
        visible={plansVisible}
        initialMode={plansOpenedWith.mode}
        initialPlan={plansOpenedWith.plan}
        reason={plansOpenedWith.reason}
        onClose={() => setPlansVisible(false)}
      />

      <CurrencyPickerSheet
        visible={currencyVisible}
        value={homeCurrency}
        onChange={handleChangeCurrency}
        onClose={() => setCurrencyVisible(false)}
      />

      <ImportBackupSheet
        visible={importVisible}
        currentCount={subscriptions.length}
        fallbackCurrency={homeCurrency}
        onRestore={handleRestoreBackup}
        onClose={() => setImportVisible(false)}
      />

      <AlertDialog
        visible={resetDialogVisible}
        title="Delete all data?"
        description={
          accountEmail
            ? 'This removes every subscription, check-in and cancelled plan from this device and from your account. You can’t get them back without a backup.'
            : 'This removes every subscription, check-in and cancelled plan from this device. You can’t get them back without a backup.'
        }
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
