import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { getCardElevation, RADIUS, useTheme } from '../../theme/theme';

interface SurfaceProps {
  children: React.ReactNode;
  padded?: boolean;
  subtle?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Surface({
  children,
  padded = false,
  subtle = false,
  style,
}: SurfaceProps) {
  const { colors, isDark } = useTheme();

  return (
    <View
      style={[
        styles.surface,
        {
          backgroundColor: subtle ? colors.surfaceSubtle : colors.surface,
        },
        getCardElevation(isDark),
        padded && styles.padded,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function HairlineDivider({
  insetLeft = 0,
  insetRight = 0,
}: {
  insetLeft?: number;
  insetRight?: number;
}) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.divider,
        {
          backgroundColor: colors.divider,
          marginLeft: insetLeft,
          marginRight: insetRight,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  surface: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  padded: {
    padding: 18,
  },
  divider: {
    // 0.5pt on Retina, like UITableView separators
    height: StyleSheet.hairlineWidth,
  },
});
