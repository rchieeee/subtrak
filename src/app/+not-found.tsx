import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SubtrakMascot } from '../components/SubtrakMascot';
import { Button } from '../components/ui/Button';
import {
  FONT_NUMERIC,
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../theme/theme';

export default function NotFoundScreen() {
  const { colors, isDark } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface },
          getCardElevation(isDark),
        ]}
      >
        <SubtrakMascot mood="confused" size={76} animateEntrance />
        <Text
          style={[
            styles.code,
            TABULAR_NUMS,
            { color: colors.textMuted, fontFamily: FONT_NUMERIC },
          ]}
        >
          404
        </Text>
        <Text
          accessibilityRole="header"
          style={[
            styles.title,
            { color: colors.text, fontFamily: FONT_SANS },
          ]}
        >
          Page not found
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Trak couldn&apos;t find that page. Your subscriptions are
          still where you left them.
        </Text>
        <View style={styles.actions}>
          <Button
            label="Open Subtrak"
            variant="accent"
            size="md"
            onPress={() => router.push('/app')}
            fullWidth
          />
          <Button
            label="Go to home page"
            variant="secondary"
            size="md"
            onPress={() => router.push('/')}
            fullWidth
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.modal,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  code: {
    fontSize: 24,
    fontWeight: '600',
    marginTop: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 8,
  },
  actions: {
    width: '100%',
    gap: 8,
    marginTop: 6,
  },
});
