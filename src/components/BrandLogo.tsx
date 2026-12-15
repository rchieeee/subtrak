import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { FONT_SANS, useTheme } from '../theme/theme';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export function BrandLogo({
  size = 'md',
  showTagline = false,
}: BrandLogoProps) {
  const { colors } = useTheme();
  const markSize = size === 'sm' ? 20 : size === 'lg' ? 26 : 22;
  const fontSize = size === 'sm' ? 16 : size === 'lg' ? 21 : 18;

  const decorativeProps =
    Platform.OS === 'web'
      ? ({ 'aria-hidden': true } as const)
      : ({
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants' as const,
        } as const);

  return (
    <View style={styles.row}>
      <Svg
        width={markSize}
        height={markSize}
        viewBox="0 0 24 24"
        {...decorativeProps}
      >
        <Path
          d="M 12 6.2 C 9.4 6.2 7.6 4.7 5.7 2.8 C 4.2 1.3 3.1 2.4 3.4 5.2 L 3.1 9.9 C 2.4 14.3 6.2 17.3 12 17.3 C 17.8 17.3 21.6 14.3 20.9 9.9 L 20.6 5.2 C 20.9 2.4 19.8 1.3 18.3 2.8 C 16.4 4.7 14.6 6.2 12 6.2 Z"
          fill={colors.text}
        />
        <Circle cx="8.9" cy="11.3" r="1.5" fill={colors.bg} />
        <Circle cx="15.1" cy="11.3" r="1.5" fill={colors.bg} />
        <Circle cx="12" cy="20.4" r="1.9" fill={colors.accent} />
      </Svg>
      <View>
        <Text
          style={[
            styles.wordmark,
            {
              fontSize,
              color: colors.text,
              fontFamily: FONT_SANS,
            },
          ]}
        >
          Subtrak
        </Text>
        {showTagline ? (
          <Text style={[styles.tagline, { color: colors.textSecondary }]}>
            Subscription tracker
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wordmark: {
    fontWeight: '700',
    letterSpacing: -0.45,
  },
  tagline: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: -1,
  },
});
