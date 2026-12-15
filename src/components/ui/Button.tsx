import React, { useEffect, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_SPRING,
  useReducedMotion,
} from '../../theme/motion';
import { FONT_SANS, RADIUS, useTheme } from '../../theme/theme';
import { type AppIconName } from './AppIcon';
import { SymbolSwap } from './SymbolSwap';

export type ButtonVariant =
  | 'primary'
  | 'accent'
  | 'secondary'
  | 'ghost'
  | 'destructive'
  | 'destructive-outline';

export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: AppIconName;
  rightIcon?: AppIconName;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  disabled = false,
  fullWidth = false,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const [hovered, setHovered] = useState(false);
  const [pressScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (disabled || reducedMotion) {
      pressScale.setValue(1);
    }
  }, [disabled, reducedMotion, pressScale]);

  const handlePressIn = () => {
    if (disabled || reducedMotion) return;
    pressScale.stopAnimation();
    Animated.timing(pressScale, {
      toValue: 0.97,
      duration: MOTION_DURATION.press,
      easing: MOTION_EASE.enter,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  const handlePressOut = () => {
    if (reducedMotion) {
      pressScale.setValue(1);
      return;
    }
    pressScale.stopAnimation();
    Animated.spring(pressScale, {
      toValue: 1,
      tension: MOTION_SPRING.tactile.tension,
      friction: MOTION_SPRING.tactile.friction,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  // iOS button styles: "filled" (tint), "gray" (tertiary system fill), "plain".
  const grayFill = isDark ? 'rgba(118, 118, 128, 0.24)' : 'rgba(118, 118, 128, 0.12)';
  const grayFillHover = isDark ? 'rgba(118, 118, 128, 0.32)' : 'rgba(118, 118, 128, 0.18)';
  const filledTint = {
    bg: hovered ? colors.accentDark : colors.accent,
    border: 'transparent',
    borderWidth: 0,
    fg: isDark ? '#04210E' : '#FFFFFF',
    hoverOpacity: 1,
  };

  const palette = (() => {
    switch (variant) {
      case 'primary':
      case 'accent':
        return filledTint;
      case 'secondary':
        return {
          bg: hovered ? grayFillHover : grayFill,
          border: 'transparent',
          borderWidth: 0,
          fg: colors.text,
          hoverOpacity: 1,
        };
      case 'ghost':
        return {
          bg: hovered ? grayFill : 'transparent',
          border: 'transparent',
          borderWidth: 0,
          fg: colors.accent,
          hoverOpacity: 1,
        };
      case 'destructive':
        return {
          bg: colors.danger,
          border: 'transparent',
          borderWidth: 0,
          fg: '#FFFFFF',
          hoverOpacity: 0.9,
        };
      case 'destructive-outline':
        return {
          bg: hovered ? grayFillHover : grayFill,
          border: 'transparent',
          borderWidth: 0,
          fg: colors.danger,
          hoverOpacity: 1,
        };
    }
  })();

  const sizeMetrics =
    size === 'sm'
      ? {
          height: Platform.OS === 'web' ? 32 : 34,
          paddingHorizontal: 14,
          borderRadius: RADIUS.pill,
          fontSize: 15,
          iconSize: 15,
          hitSlop: 8,
        }
      : size === 'lg'
      ? {
          height: 50,
          paddingHorizontal: 20,
          borderRadius: 14,
          fontSize: 17,
          iconSize: 18,
          hitSlop: 2,
        }
      : {
          height: Platform.OS === 'web' ? 40 : 44,
          paddingHorizontal: 16,
          borderRadius: 12,
          fontSize: 16,
          iconSize: 16,
          hitSlop: 4,
        };

  const webElevationStyle: ViewStyle | undefined = undefined;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      hitSlop={sizeMetrics.hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={[fullWidth && styles.fullWidth, style]}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            styles.base,
            webElevationStyle,
            {
              height: sizeMetrics.height,
              paddingHorizontal: sizeMetrics.paddingHorizontal,
              backgroundColor: palette.bg,
              borderColor: palette.border,
              borderWidth: palette.borderWidth,
              borderRadius: sizeMetrics.borderRadius,
              opacity: disabled
                ? 0.45
                : pressed
                ? 0.92
                : hovered
                ? palette.hoverOpacity
                : 1,
              transform: [{ scale: pressScale }],
            },
            fullWidth && styles.fullWidth,
          ]}
        >
          {leftIcon ? (
            <SymbolSwap
              name={leftIcon}
              size={sizeMetrics.iconSize}
              color={palette.fg}
            />
          ) : null}
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              { color: palette.fg, fontSize: sizeMetrics.fontSize },
            ]}
          >
            {label}
          </Text>
          {rightIcon ? (
            <SymbolSwap
              name={rightIcon}
              size={sizeMetrics.iconSize}
              color={palette.fg}
            />
          ) : null}
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  fullWidth: {
    width: '100%',
  },
  label: {
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
});
