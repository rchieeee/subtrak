import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon } from '../components/ui/AppIcon';
import { FrostedSurface } from '../components/ui/FrostedSurface';
import { ListRow, ListSection } from '../components/ui/GroupedList';
import { PAYMENT_CONFIG } from '../config/payments';
import { goBackOr } from '../lib/navigation';
import {
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TYPE_RULES,
  useTheme,
} from '../theme/theme';

/**
 * Plain-English privacy page describing exactly what stays on this device,
 * what optional accounts store, and how to export or delete everything.
 * Works across phone, tablet, and desktop web and native iOS/Android.
 */
export default function PrivacyScreen() {
  const { colors, isDark } = useTheme();
  const supportUrl = PAYMENT_CONFIG.receiptUrl.trim();
  const supportChannel = PAYMENT_CONFIG.receiptChannel.trim();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <FrostedSurface variant="bar" borderEdges="bottom" style={styles.headerBar}>
        <View style={styles.headerInner}>
          <Pressable
            onPress={() => goBackOr('/')}
            hitSlop={6}
            style={({ pressed }) => [styles.headerBackBtn, { opacity: pressed ? 0.45 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <AppIcon name="chevron-back" size={24} color={colors.accent} />
            <Text style={[styles.headerBackText, { color: colors.accent }]}>Back</Text>
          </Pressable>
        </View>
      </FrostedSurface>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heroBlock}>
          <Text accessibilityRole="header" style={[TYPE_RULES.h1, { color: colors.text }]}>
            Privacy
          </Text>
          <Text style={[styles.lead, { color: colors.textSecondary }]}>
            Subtrak has no ads, no analytics trackers, and never connects to your bank or card.
            Here is everything it stores and why.
          </Text>
        </View>

        <View
          style={[
            styles.summaryCard,
            { backgroundColor: colors.surface },
            getCardElevation(isDark),
          ]}
        >
          <View style={styles.summaryRow}>
            <View style={[styles.summaryTile, { backgroundColor: colors.accentSoft }]}>
              <AppIcon name="shield-checkmark-outline" size={20} color={colors.accent} />
            </View>
            <View style={styles.summaryCopy}>
              <Text style={[styles.summaryTitle, { color: colors.text }]}>
                Private by default
              </Text>
              <Text style={[styles.summaryBody, { color: colors.textSecondary }]}>
                Without an account, your subscriptions, prices, and check-ins never leave your
                device.
              </Text>
            </View>
          </View>
        </View>

        <ListSection
          header="On this device"
          footer="In a browser this lives in localStorage; on phones it lives in on-device app storage."
        >
          <ListRow
            icon="layers-outline"
            title="Your subscriptions and settings"
            subtitle="Plans, billing dates, check-ins, payment method labels, currency, theme, and Trak’s sound preference stay on this device."
          />
          <ListRow
            icon="sparkles-outline"
            tone="neutral"
            title="Trak’s shared pet count"
            subtitle="Only when you pet Trak on the home page, a small count is added to the shared total. No name, email, or device ID is sent."
          />
        </ListSection>

        <ListSection
          header="If you sign in to an account"
          footer="Accounts are optional and use Supabase. Tables live in a private schema that only your signed-in session can reach."
        >
          <ListRow
            icon="mail-outline"
            title="Email address"
            subtitle="Used only to send 6-digit one-time sign-in codes. No passwords, no marketing emails, and never sold or shared."
          />
          <ListRow
            icon="cloud-done-outline"
            title="Synced subscription list"
            subtitle="A copy of your list, home currency, and payment labels so your other devices stay in sync. The owner can see when it was saved, never what is in it."
          />
          <ListRow
            icon="qr-code-outline"
            tone="neutral"
            title="Plus and Pro payments"
            subtitle="When you send a GCash reference number while signed in, Subtrak stores the plan, peso amount, reference number, and approval status."
          />
        </ListSection>

        <ListSection header="Your choices">
          <ListRow
            icon="download-outline"
            tone="neutral"
            title="Export or restore anytime"
            subtitle="Download or share a .json backup (and .csv on Plus/Pro) in Settings, and restore a backup on any device."
          />
          <ListRow
            icon="trash-outline"
            tone="danger"
            title="Delete everything"
            subtitle="Delete all local data in Settings anytime. Deleting an account removes your sign-in and synced list immediately; payment records stay without your email for accounting records."
          />
        </ListSection>

        {supportUrl ? (
          <ListSection
            header="Questions"
            footer="Reach out if you have a question about your data or a payment."
          >
            <ListRow
              icon="open-outline"
              tone="neutral"
              title={supportChannel ? `Message us on ${supportChannel}` : 'Contact support'}
              external
              onPress={() => void Linking.openURL(supportUrl)}
            />
          </ListSection>
        ) : (
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            Subtrak collects only what is listed above. When this page changes, it is updated right
            here in the app.
          </Text>
        )}
      </ScrollView>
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
    minWidth: 76,
    marginLeft: -8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerBackText: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 56,
    gap: 24,
  },
  heroBlock: {
    paddingHorizontal: 4,
    gap: 8,
  },
  lead: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: FONT_SANS,
  },
  summaryCard: {
    borderRadius: RADIUS.outer,
    padding: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  summaryTile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  summaryCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  summaryTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  summaryBody: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 19,
    paddingHorizontal: 16,
    fontFamily: FONT_SANS,
  },
});
