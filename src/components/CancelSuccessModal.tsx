import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatCurrency } from '../lib/money';
import { formatSavingsEquivalent } from '../lib/savingsCopy';
import { playTrakSound } from '../lib/trakSound';
import {
  FONT_SANS,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../theme/theme';
import type { CurrencyCode } from '../types/subscription';
import { SubtrakMascot } from './SubtrakMascot';
import { AnimatedModalShell } from './ui/AnimatedModalShell';
import { Button } from './ui/Button';
import { RollingNumber } from './ui/RollingNumber';

interface CancelSuccessModalProps {
  visible: boolean;
  onClose: () => void;
  onUndo?: () => void;
  name: string;
  monthlySaved: number;
  yearlySaved: number;
  currency: CurrencyCode;
}

export function CancelSuccessModal({
  visible,
  onClose,
  onUndo,
  name,
  monthlySaved,
  yearlySaved,
  currency,
}: CancelSuccessModalProps) {
  const { colors } = useTheme();
  const equivalent = formatSavingsEquivalent(yearlySaved, currency);
  const formattedYearly = `+${formatCurrency(yearlySaved, currency)}`;

  // He trills with his first happy hop. This only opens after someone taps
  // "Mark as cancelled", so the sound always answers a touch.
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => playTrakSound('cheer'), 160);
    return () => clearTimeout(timer);
  }, [visible]);

  return (
    <AnimatedModalShell
      visible={visible}
      onClose={onClose}
      dismissLabel="Dismiss savings dialog"
      presentation="dialog"
      cardStyle={styles.card}
    >
      <View style={styles.mascotWrap}>
        <SubtrakMascot mood="celebrate" size={78} animateEntrance />
      </View>

      <View style={styles.body}>
        <Text
          accessibilityRole="header"
          style={[
            styles.title,
            { color: colors.text, fontFamily: FONT_SANS },
          ]}
        >
          {name} cancelled
        </Text>

        <RollingNumber
          value={yearlySaved}
          formatted={formattedYearly}
          suffix="/yr"
          style={[
            styles.amount,
            { color: colors.accent, fontFamily: FONT_SANS },
          ]}
          accessibilityLabel={`${formattedYearly} per year saved`}
        />

        {equivalent ? (
          <View
            style={[
              styles.equivPill,
              {
                backgroundColor: colors.accentSoft,
                borderColor: colors.accentBorder,
              },
            ]}
          >
            <Text style={[styles.equivText, { color: colors.accentDark }]}>
              {equivalent}
            </Text>
          </View>
        ) : null}

        <Text
          style={[
            styles.subtitle,
            TABULAR_NUMS,
            { color: colors.textSecondary },
          ]}
        >
          {formatCurrency(monthlySaved, currency)}/mo added to your Subtrak
          savings total.
        </Text>
      </View>

      <View style={styles.actionsCol}>
        <Button
          label="Done"
          onPress={onClose}
          variant="accent"
          size="lg"
          fullWidth
        />
        {onUndo ? (
          <Button
            label="Undo cancellation"
            onPress={() => {
              onUndo();
              onClose();
            }}
            variant="ghost"
            size="md"
            fullWidth
          />
        ) : null}
      </View>
    </AnimatedModalShell>
  );
}

const styles = StyleSheet.create({
  card: {
    maxWidth: 360,
    padding: 24,
  },
  mascotWrap: {
    alignItems: 'center',
  },
  body: {
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  amount: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.9,
    textAlign: 'center',
  },
  equivPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  equivText: {
    fontSize: 12,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 2,
  },
  actionsCol: {
    gap: 6,
  },
});
