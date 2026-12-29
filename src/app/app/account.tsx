import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertDialog } from '../../components/ui/AlertDialog';
import { AppIcon } from '../../components/ui/AppIcon';
import { Button } from '../../components/ui/Button';
import { FrostedSurface } from '../../components/ui/FrostedSurface';
import { ListRow, ListSection } from '../../components/ui/GroupedList';
import { useToast } from '../../context/ToastContext';
import {
  completeSignIn,
  deleteAccountEverywhere,
  requestSignInCode,
  resolveConflict,
  signOutAccount,
  syncAccount,
} from '../../lib/accountSync';
import { ACCOUNTS_ON, getBackend, getOwnerBackend, IS_PRACTICE, type PaymentRecord } from '../../lib/backend';
import { formatFriendlyDate, getTodayLocalDateString } from '../../lib/money';
import { goBackOr } from '../../lib/navigation';
import { formatPeso, PLAN_NAMES } from '../../lib/payments';
import { useAccountStore, type SyncStatus } from '../../store/useAccountStore';
import { useSubscriptionStore } from '../../store/useSubscriptionStore';
import { FONT_SANS, getCardElevation, RADIUS, TABULAR_NUMS, useTheme } from '../../theme/theme';

function timeLabel(iso: string): string {
  const date = new Date(iso);
  const today = getTodayLocalDateString();
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return day === today ? time : `${formatFriendlyDate(day, {}, today)}, ${time}`;
}

const STATUS_VALUE: Record<SyncStatus, string> = {
  idle: 'Not saved yet',
  syncing: 'Saving…',
  saved: 'Saved',
  conflict: 'Needs a choice',
  offline: 'Not saved',
  error: 'Not saved',
};

function paymentValue(p: PaymentRecord): string {
  if (p.status === 'pending') return 'Waiting';
  if (p.status === 'approved') return 'Approved';
  return 'Not approved';
}

/**
 * Sign in with a one-time email code (no password), see the plan and
 * payments, and keep the subscription list saved to the account.
 * Only reachable while accounts are on (lib/backend).
 */
export default function AccountScreen() {
  const { colors, isDark } = useTheme();
  const session = useAccountStore((s) => s.session);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <FrostedSurface variant="bar" borderEdges="bottom" style={styles.headerBar}>
        <View style={styles.headerInner}>
          <Pressable
            onPress={() => goBackOr('/app/settings')}
            hitSlop={6}
            style={({ pressed }) => [styles.headerBackBtn, { opacity: pressed ? 0.45 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Back to Settings"
          >
            <AppIcon name="chevron-back" size={24} color={colors.accent} />
            <Text style={[styles.headerBackText, { color: colors.accent }]}>Settings</Text>
          </Pressable>
          <Text accessibilityRole="header" style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
            Account
          </Text>
          <View style={styles.headerSpacer} />
        </View>
      </FrostedSurface>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!ACCOUNTS_ON ? (
          <View style={[styles.card, styles.pad, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Accounts aren’t available yet</Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              Your list stays on this device. To move it to another one, use{' '}
              {Platform.OS === 'web' ? 'Download backup' : 'Export backup'} and Import backup in Settings.
            </Text>
          </View>
        ) : session ? (
          <SignedIn email={session.email} />
        ) : (
          <SignInForm />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function PracticeNote({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  if (!IS_PRACTICE) return null;
  return (
    <View style={[styles.note, { backgroundColor: colors.surfaceSubtle }]}>
      <AppIcon name="flask-outline" size={18} color={colors.textSecondary} />
      <Text style={[styles.noteText, { color: colors.textSecondary }]}>{children}</Text>
    </View>
  );
}

function SignInForm() {
  const { colors, isDark } = useTheme();
  const leftoverMessage = useAccountStore((s) => (s.status === 'error' ? s.message : null));
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      await requestSignInCode(email);
      setStep('code');
      setCode('');
    });
  const signIn = () => run(() => completeSignIn(email, code));

  const inputStyle = [styles.input, { backgroundColor: colors.surface, color: colors.text }, getCardElevation(isDark)];

  return (
    <View style={styles.stack}>
      <View style={styles.intro}>
        <Text style={[styles.title, { color: colors.text }]}>Keep your list on every device</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Sign in with your email and a 6-digit code. There’s no password to remember or leak.
        </Text>
      </View>

      <PracticeNote>
        Practice server: accounts live on this computer until Subtrak’s real server is set up. Your
        code appears in the admin page (npm run admin), not in your email.
      </PracticeNote>

      {leftoverMessage && !error ? (
        <Text style={[styles.body, { color: colors.warning }]}>{leftoverMessage}</Text>
      ) : null}

      {step === 'email' ? (
        <View style={styles.stack}>
          <Text style={[styles.label, { color: colors.text }]} nativeID="email-label">
            Email
          </Text>
          <TextInput
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setError(null);
            }}
            placeholder="name@example.com"
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={() => email.trim() && void sendCode()}
            accessibilityLabel="Email"
            aria-labelledby="email-label"
            style={inputStyle}
          />
          {error ? <ErrorText text={error} /> : null}
          <Button
            label={busy ? 'Sending…' : 'Send code'}
            variant="primary"
            size="lg"
            fullWidth
            disabled={busy || !email.trim()}
            onPress={() => void sendCode()}
          />
        </View>
      ) : (
        <View style={styles.stack}>
          <Text style={[styles.label, { color: colors.text }]} nativeID="code-label">
            {IS_PRACTICE ? `Code for ${email.trim()}` : `Code sent to ${email.trim()}`}
          </Text>
          <TextInput
            value={code}
            onChangeText={(text) => {
              setCode(text.replace(/\D/g, '').slice(0, 6));
              setError(null);
            }}
            placeholder="6-digit code"
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            returnKeyType="done"
            onSubmitEditing={() => code.length === 6 && void signIn()}
            accessibilityLabel="Sign-in code"
            aria-labelledby="code-label"
            style={[...inputStyle, code ? styles.codeInput : null]}
          />
          {error ? <ErrorText text={error} /> : null}
          <Button
            label={busy ? 'Signing in…' : 'Sign in'}
            variant="primary"
            size="lg"
            fullWidth
            disabled={busy || code.length !== 6}
            onPress={() => void signIn()}
          />
          <View style={styles.row}>
            <Button label="Send a new code" variant="ghost" size="sm" disabled={busy} onPress={() => void sendCode()} />
            <Button
              label="Use a different email"
              variant="ghost"
              size="sm"
              disabled={busy}
              onPress={() => {
                setStep('email');
                setError(null);
              }}
            />
          </View>
        </View>
      )}

      <Text style={[styles.fine, { color: colors.textSecondary }]}>
        An account keeps your email, your plan and payments, and a copy of your subscription list so
        your other devices can load it. You can delete it any time.
      </Text>
      <Pressable
        onPress={() => router.push('/privacy')}
        accessibilityRole="link"
        style={({ pressed }) => [styles.privacyLink, { opacity: pressed ? 0.5 : 1 }]}
      >
        <Text style={[styles.privacyLinkText, { color: colors.accent }]}>Read privacy details</Text>
      </Pressable>
    </View>
  );
}

function ErrorText({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.body, { color: colors.danger }]}>
      {text}
    </Text>
  );
}

function ConflictCard() {
  const { colors, isDark } = useTheme();
  const localCount = useSubscriptionStore((s) => s.subscriptions.length);
  const token = useAccountStore((s) => s.session?.token);
  const [remote, setRemote] = useState<{ count: number; savedAt: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const backend = getBackend();
    if (!backend || !token) return;
    let live = true;
    backend
      .getList(token)
      .then((list) => {
        if (live && list) setRemote({ count: list.data.subscriptions.length, savedAt: list.updatedAt });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [token]);

  const choose = async (keep: 'device' | 'account') => {
    setBusy(true);
    await resolveConflict(keep);
    setBusy(false);
  };
  const plural = (n: number) => `${n} subscription${n === 1 ? '' : 's'}`;

  return (
    <View style={[styles.card, styles.pad, styles.stack, { backgroundColor: colors.surface }, getCardElevation(isDark)]}>
      <Text style={[styles.cardTitle, { color: colors.text }]}>Two different lists</Text>
      <Text style={[styles.body, { color: colors.textSecondary }]}>
        This device has {plural(localCount)}.
        {remote ? ` Your account has ${plural(remote.count)}, saved ${timeLabel(remote.savedAt)}.` : ''} Choose which list to
        keep; the other is replaced.
      </Text>
      <Button label="Keep this device’s list" variant="primary" size="lg" fullWidth disabled={busy} onPress={() => void choose('device')} />
      <Button label="Use the account’s list" variant="secondary" size="lg" fullWidth disabled={busy} onPress={() => void choose('account')} />
    </View>
  );
}

function SignedIn({ email }: { email: string }) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const status = useAccountStore((s) => s.status);
  const message = useAccountStore((s) => s.message);
  const syncedAt = useAccountStore((s) => s.syncedAt);
  const payments = useAccountStore((s) => s.payments);
  const server = useSubscriptionStore((s) => s.entitlement.server);
  const today = getTodayLocalDateString();
  const [confirm, setConfirm] = useState<'signout' | 'delete' | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const session = useAccountStore((s) => s.session);
  const [ownerProbe, setOwnerProbe] = useState<{ token: string; pending: number } | null>(null);

  // Only verified Supabase owners see the Owner dashboard shortcut.
  useEffect(() => {
    const ownerBackend = getOwnerBackend();
    if (!ownerBackend || !session || session.backend !== 'supabase') {
      return;
    }
    let live = true;
    const token = session.token;
    ownerBackend
      .getAdminOverview(token)
      .then((data) => {
        if (live) {
          setOwnerProbe({
            token,
            pending: data.payments.filter((p) => p.status === 'pending').length,
          });
        }
      })
      .catch(() => {
        if (live) setOwnerProbe(null);
      });
    return () => {
      live = false;
    };
  }, [session]);

  const ownerPending =
    session && session.backend === 'supabase' && ownerProbe?.token === session.token
      ? ownerProbe.pending
      : null;

  const grant = server?.grant && server.grant.validUntil >= today ? server.grant : null;
  const listValue =
    status === 'saved' && syncedAt ? `Saved ${timeLabel(syncedAt)}` : STATUS_VALUE[status];
  const pending = payments.some((p) => p.status === 'pending');

  return (
    <View style={styles.stack}>
      <PracticeNote>Practice server: this account lives on this computer, in the admin page’s files.</PracticeNote>

      <ListSection
        header="Account"
        footer={
          grant
            ? `${PLAN_NAMES[grant.plan]} from your payments works through ${formatFriendlyDate(grant.validUntil, { weekday: true }, today)}, on every device you sign in to.`
            : 'Plans you pay for while signed in turn on for every device you sign in to.'
        }
      >
        <ListRow icon="person-circle-outline" title="Email" value={email} />
        <ListRow
          icon="sparkles-outline"
          title="Plan"
          value={grant ? PLAN_NAMES[grant.plan] : 'Free'}
        />
        <ListRow
          icon="cloud-done-outline"
          tone={status === 'conflict' || status === 'offline' || status === 'error' ? 'warning' : 'accent'}
          title="Subscription list"
          value={listValue}
        />
      </ListSection>

      {status === 'conflict' ? <ConflictCard /> : null}
      {(status === 'offline' || status === 'error') && message ? (
        <View style={styles.stack}>
          <Text style={[styles.body, { color: colors.warning }]}>{message}</Text>
          <Button label="Try again" variant="secondary" size="md" onPress={() => void syncAccount()} />
        </View>
      ) : null}

      {payments.length > 0 ? (
        <ListSection
          header="Payments"
          footer={
            pending
              ? IS_PRACTICE
                ? 'Approve it in the admin page to try it. Your plan turns on here within a few seconds.'
                : 'Payments are checked by hand, usually within a day. Your plan turns on here once it’s approved.'
              : undefined
          }
        >
          {payments.slice(0, 5).map((p) => (
            <ListRow
              key={p.id}
              icon="qr-code-outline"
              tone={p.status === 'rejected' ? 'danger' : p.status === 'pending' ? 'warning' : 'accent'}
              title={`${PLAN_NAMES[p.plan]} · ${formatPeso(p.amount)}`}
              subtitle={
                p.status === 'rejected' && p.reason
                  ? p.reason
                  : `Sent ${timeLabel(p.createdAt)} · Ref. ${p.reference}`
              }
              value={paymentValue(p)}
            />
          ))}
        </ListSection>
      ) : null}

      {ownerPending !== null ? (
        <ListSection header="Owner">
          <ListRow
            icon="shield-checkmark-outline"
            tone={ownerPending > 0 ? 'warning' : 'accent'}
            title="Owner dashboard"
            value={ownerPending > 0 ? `${ownerPending} waiting` : 'Open'}
            chevron
            onPress={() => router.push('/app/admin')}
          />
        </ListSection>
      ) : null}

      <ListSection plain>
        <ListRow
          title="Save now"
          onPress={() => {
            void syncAccount().then(() => {
              const s = useAccountStore.getState().status;
              if (s === 'saved') showToast({ message: 'Your list is saved', tone: 'success' });
            });
          }}
        />
        <ListRow title="Sign out" onPress={() => setConfirm('signout')} />
        <ListRow title="Delete account" destructive onPress={() => setConfirm('delete')} />
      </ListSection>
      {deleteError ? <ErrorText text={deleteError} /> : null}

      <AlertDialog
        visible={confirm === 'signout'}
        title="Sign out?"
        description={
          grant
            ? `Your list stays on this device. ${PLAN_NAMES[grant.plan]} from your account turns off here until you sign in again.`
            : 'Your list stays on this device. It stops saving to your account until you sign in again.'
        }
        confirmLabel="Sign out"
        onConfirm={() => {
          setConfirm(null);
          void signOutAccount();
        }}
        onCancel={() => setConfirm(null)}
      />
      <AlertDialog
        visible={confirm === 'delete'}
        title="Delete your account?"
        description="Your sign-in and the list saved to your account are deleted. The list on this device stays. Payment records are kept without your email, for tax records."
        confirmLabel="Delete account"
        destructive
        onConfirm={() => {
          setConfirm(null);
          setDeleteError(null);
          deleteAccountEverywhere()
            .then(() => showToast({ message: 'Account deleted', tone: 'info' }))
            .catch((e: unknown) => setDeleteError(e instanceof Error ? e.message : 'Couldn’t delete the account.'));
        }}
        onCancel={() => setConfirm(null)}
      />
    </View>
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
    minWidth: 88,
  },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 48,
  },
  stack: {
    gap: 12,
  },
  intro: {
    gap: 6,
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  body: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    paddingHorizontal: 4,
    fontFamily: FONT_SANS,
  },
  fine: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 4,
    paddingTop: 8,
    fontFamily: FONT_SANS,
  },
  privacyLink: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  privacyLinkText: {
    fontSize: 14,
    fontWeight: '500',
    fontFamily: FONT_SANS,
  },
  input: {
    minHeight: 50,
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  codeInput: {
    fontSize: 22,
    letterSpacing: 4,
    ...TABULAR_NUMS,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 4,
  },
  note: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    borderRadius: RADIUS.control,
    padding: 12,
  },
  noteText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
  card: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  pad: {
    padding: 16,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
});
