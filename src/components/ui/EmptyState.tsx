import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FONT_SANS, useTheme } from '../../theme/theme';
import { SubtrakMascot } from '../SubtrakMascot';
import { type AppIconName } from './AppIcon';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: AppIconName;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.mascotWrap}>
        <SubtrakMascot mood="chill" size={72} interactive />
      </View>
      <Text
        style={[
          styles.title,
          { color: colors.text, fontFamily: FONT_SANS },
        ]}
      >
        {title}
      </Text>
      <Text style={[styles.description, { color: colors.textSecondary }]}>
        {description}
      </Text>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant="primary"
          size="md"
          style={styles.cta}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: 30,
    paddingHorizontal: 18,
    gap: 6,
  },
  mascotWrap: {
    marginBottom: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.25,
    textAlign: 'center',
  },
  description: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 340,
  },
  cta: {
    marginTop: 10,
  },
});
