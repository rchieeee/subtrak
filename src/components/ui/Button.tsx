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
import { RADIUS, useTheme } from '../../theme/theme';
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

  const palette = (() => {
    switch (variant) {
      case 'primary':
        return {
          bg: colors.inverseBg,
          border: 'transparent',
          borderWidth: 0,
          fg: colors.inverseText,
          hoverOpacity: 0.9,
        };
      case 'accent':
        return {
          bg: isDark
            ? hovered
              ? colors.accentDark
              : colors.accent
            : hovered
            ? '#065F46'
            : colors.accentDark,
          border: 'transparent',
          borderWidth: 0,
          fg: isDark ? '#07241A' : '#FFFFFF',
          hoverOpacity: 1,
        };
      case 'secondary':
        return {
          bg: hovered ? colors.surfaceHover : colors.surface,
          border: hovered ? colors.borderStrong : colors.border,
          borderWidth: 1,
          fg: colors.text,
          hoverOpacity: 1,
        };
      case 'ghost':
        return {
          bg: hovered ? colors.surfaceStrong : 'transparent',
          border: 'transparent',
          borderWidth: 0,
          fg: hovered ? colors.text : colors.textSecondary,
          hoverOpacity: 1,
        };
      case 'destructive':
        return {
          bg: isDark ? '#DC2626' : colors.danger,
          border: 'transparent',
          borderWidth: 0,
          fg: '#FFFFFF',
          hoverOpacity: 0.9,
        };
      case 'destructive-outline':
        return {
          bg: hovered ? colors.dangerSoft : colors.surface,
          border: colors.dangerBorder,
          borderWidth: 1,
          fg: colors.danger,
          hoverOpacity: 1,
        };
    }
  })();

  const sizeMetrics =
    size === 'sm'
      ? {
          height: Platform.OS === 'web' ? 34 : 38,
          paddingHorizontal: 13,
          borderRadius: RADIUS.control,
          fontSize: 13,
          iconSize: 14,
          hitSlop: 6,
        }
      : size === 'lg'
      ? {
          height: Platform.OS === 'web' ? 46 : 50,
          paddingHorizontal: 18,
          borderRadius: 12,
          fontSize: 14,
          iconSize: 16,
          hitSlop: 2,
        }
      : {
          height: Platform.OS === 'web' ? 40 : 44,
          paddingHorizontal: 15,
          borderRadius: RADIUS.control,
          fontSize: 14,
          iconSize: 15,
          hitSlop: 4,
        };

  const webElevationStyle: ViewStyle | undefined =
    Platform.OS === 'web' && !disabled
      ? variant === 'primary' || variant === 'accent' || variant === 'destructive'
        ? ({
            boxShadow:
              'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 1px 2px rgba(20, 20, 19, 0.08)',
          } as unknown as ViewStyle)
        : variant === 'secondary' && hovered
        ? ({
            boxShadow: '0 2px 6px rgba(20, 20, 19, 0.06)',
          } as unknown as ViewStyle)
        : undefined
      : undefined;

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
    letterSpacing: -0.1,
  },
});
