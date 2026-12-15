import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useReducedMotion } from '../../theme/motion';
import { useTheme } from '../../theme/theme';
import { AppIcon } from './AppIcon';

/** The round + beside a large title, like Reminders and Wallet. */
export function AddCircleButton({
  onPress,
  accessibilityLabel = 'Add subscription',
}: {
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.circle,
        {
          backgroundColor: colors.accent,
          opacity: pressed ? 0.75 : 1,
          transform: pressed && !reducedMotion ? [{ scale: 0.94 }] : undefined,
        },
      ]}
    >
      <AppIcon name="add" size={22} color={colors.onAccent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
