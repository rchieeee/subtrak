import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LicenseKeyForm } from '../../components/LicenseKeyForm';
import { SubtrakMascot } from '../../components/SubtrakMascot';
import { AppIcon } from '../../components/ui/AppIcon';
import { Button } from '../../components/ui/Button';
import { FrostedSurface } from '../../components/ui/FrostedSurface';
import { POLAR_CONFIG } from '../../config/polar';
import { FREE_ACTIVE_LIMIT, isPro } from '../../lib/entitlements';
import { goBackOr } from '../../lib/navigation';
import { isProOnSale } from '../../lib/polar';
import { useSubscriptionStore } from '../../store/useSubscriptionStore';
import {
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TYPE_RULES,
  useTheme,
} from '../../theme/theme';

/**
 * Where Polar sends buyers after checkout
 * (success URL: /app/pro?checkout_id={CHECKOUT_ID}). The key itself lives in
 * Polar's customer portal, so this page explains where to get it and takes it.
 */
export default function ProScreen() {
  const { colors, isDark } = useTheme();
  const { checkout_id: checkoutId } = useLocalSearchParams<{ checkout_id?: string }>();
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const userIsPro = isPro(entitlement);
  const onSale = isProOnSale(POLAR_CONFIG);

  let mood: 'celebrate' | 'curious' | 'calm' = 'curious';
  let title: string;
  let body: string;
  if (userIsPro) {
    mood = 'celebrate';
    title = 'Subtrak Pro is on';
    body = 'Track as many subscriptions as you like on this device.';
  } else if (!onSale) {
    mood = 'calm';
    title = 'Pro isn’t available yet';
    body = `Until it is, the free plan tracks up to ${FREE_ACTIVE_LIMIT} active subscriptions.`;
  } else if (checkoutId) {
    mood = 'celebrate';
    title = 'Thanks for buying Pro';
    body = 'One more step: turn it on here with your license key.';
  } else {
    title = 'Turn on Subtrak Pro';
    body = 'Turn it on here with the license key you got after buying Pro.';
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <FrostedSurface variant="bar" borderEdges="bottom" style={styles.headerBar}>
        <View style={styles.headerInner}>
          <Pressable
            onPress={() => goBackOr('/app/settings')}
            hitSlop={6}
            style={({ pressed }) => [styles.headerBackBtn, { opacity: pressed ? 0.45 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <AppIcon name="chevron-back" size={24} color={colors.accent} />
            <Text style={[styles.headerBackText, { color: colors.accent }]}>Back</Text>
          </Pressable>
          <Text
            style={[styles.headerTitle, { color: colors.text }]}
            numberOfLines={1}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            Subtrak Pro
          </Text>
          <View style={styles.headerSpacer} />
        </View>
      </FrostedSurface>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <SubtrakMascot mood={mood} size={88} />
          <Text
            accessibilityRole="header"
            style={[TYPE_RULES.h2, styles.title, { color: colors.text }]}
          >
            {title}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>{body}</Text>
        </View>

        {userIsPro || !onSale ? (
          <Button
            label={userIsPro ? 'Go to Overview' : 'Back to Subtrak'}
            variant={userIsPro ? 'primary' : 'secondary'}
            size="lg"
            fullWidth
            onPress={() => router.replace('/app')}
          />
        ) : (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface },
                getCardElevation(isDark),
              ]}
            >
              <LicenseKeyForm insetFill={isDark ? colors.surfaceStrong : colors.surfaceSubtle} />
            </View>
            {Platform.OS === 'web' ? (
              <Text style={[styles.note, { color: colors.textSecondary }]}>
                Added Subtrak to your Home Screen? It keeps its own data, so paste the key
                there too: Settings, then Enter license key.
              </Text>
            ) : null}
          </>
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
    minWidth: 72,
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
    fontFamily: FONT_SANS,
    textAlign: 'center',
  },
  headerSpacer: {
    minWidth: 64,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 48,
    gap: 20,
  },
  hero: {
    alignItems: 'center',
    gap: 8,
  },
  title: {
    marginTop: 8,
    textAlign: 'center',
  },
  body: {
    fontSize: 17,
    lineHeight: 22,
    fontFamily: FONT_SANS,
    textAlign: 'center',
  },
  card: {
    borderRadius: RADIUS.outer,
    padding: 16,
  },
  note: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
});
