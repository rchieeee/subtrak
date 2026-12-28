import { BlurView, type BlurViewProps } from 'expo-blur';
import React from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme/theme';

export type FrostedVariant = 'bar' | 'pill' | 'dock' | 'card';
export type FrostedBorderEdges = 'all' | 'bottom' | 'top' | 'none';

interface FrostedSurfaceProps {
  children: React.ReactNode;
  intensity?: number;
  variant?: FrostedVariant;
  borderEdges?: FrostedBorderEdges;
  blurTarget?: BlurViewProps['blurTarget'];
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  pointerEvents?: ViewProps['pointerEvents'];
}

function resolveBorderStyles(
  edges: FrostedBorderEdges,
  borderColor: string
): ViewStyle {
  switch (edges) {
    case 'none':
      return { borderWidth: 0 };
    case 'bottom':
      return {
        borderBottomWidth: 1,
        borderBottomColor: borderColor,
      };
    case 'top':
      return {
        borderTopWidth: 1,
        borderTopColor: borderColor,
      };
    case 'all':
    default:
      return {
        borderWidth: 1,
        borderColor,
      };
  }
}

/**
 * Cross-platform Apple-style translucent frosted material:
 * - Web: `backdropFilter: blur(20px) saturate(180%)` + Precision Warm Neutral translucency
 * - iOS/Android: Expo SDK 58 `<BlurView>` with subtle contrast-safe tint overlay + hairline border
 */
export function FrostedSurface({
  children,
  intensity,
  variant = 'bar',
  borderEdges,
  blurTarget,
  style,
  contentStyle,
  pointerEvents,
}: FrostedSurfaceProps) {
  const { isDark } = useTheme();

  const resolvedEdges: FrostedBorderEdges =
    borderEdges ?? (variant === 'bar' ? 'bottom' : 'all');
  const isFloating = variant === 'pill' || variant === 'dock';
  const effectiveIntensity = intensity ?? (isDark ? 66 : 58);

  const webBg = isDark
    ? variant === 'bar'
      ? 'rgba(0, 0, 0, 0.72)'
      : variant === 'dock'
      ? 'rgba(28, 28, 30, 0.86)'
      : 'rgba(28, 28, 30, 0.74)'
    : variant === 'bar'
    ? 'rgba(242, 242, 247, 0.80)'
    : variant === 'dock'
    ? 'rgba(255, 255, 255, 0.88)'
    : 'rgba(255, 255, 255, 0.78)';

  const borderColor = isDark
    ? 'rgba(255, 255, 255, 0.10)'
    : 'rgba(0, 0, 0, 0.08)';

  const borderStyle = resolveBorderStyles(resolvedEdges, borderColor);

  if (Platform.OS === 'web') {
    const blurValue =
      variant === 'dock'
        ? 'blur(24px) saturate(180%)'
        : 'blur(20px) saturate(180%)';
    const webBlurAndShadow = {
      backdropFilter: blurValue,
      WebkitBackdropFilter: blurValue,
      ...(isFloating
        ? {
            boxShadow: isDark
              ? 'inset 0 0.5px 0 rgba(255, 255, 255, 0.12), 0 8px 28px rgba(0, 0, 0, 0.5)'
              : 'inset 0 0.5px 0 rgba(255, 255, 255, 0.9), 0 8px 28px rgba(0, 0, 0, 0.10), 0 1px 3px rgba(0, 0, 0, 0.04)',
          }
        : {}),
    } as unknown as ViewStyle;

    const webDataProps = {
      dataSet: { frosted: variant, frostedTheme: isDark ? 'dark' : 'light' },
    } as unknown as ViewProps;

    return (
      <View
        {...webDataProps}
        pointerEvents={pointerEvents}
        style={[
          { backgroundColor: webBg },
          borderStyle,
          webBlurAndShadow,
          style,
        ]}
      >
        {contentStyle ? (
          <View pointerEvents={pointerEvents} style={contentStyle}>
            {children}
          </View>
        ) : (
          children
        )}
      </View>
    );
  }

  const flattened = StyleSheet.flatten(style);
  const clipRadiusStyle: ViewStyle =
    typeof flattened?.borderRadius === 'number'
      ? { borderRadius: flattened.borderRadius }
      : {};

  const nativeShadowStyle: ViewStyle = isFloating
    ? {
        shadowColor: '#000000',
        shadowOpacity: isDark ? 0.42 : 0.12,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
        elevation: 8,
      }
    : {};

  // Ensures WCAG AA legibility on Android devices without real-time BlurTargetView capture
  const nativeOverlayFill = isDark
    ? Platform.OS === 'android' && !blurTarget
      ? 'rgba(28, 28, 30, 0.88)'
      : 'rgba(28, 28, 30, 0.46)'
    : Platform.OS === 'android' && !blurTarget
    ? 'rgba(255, 255, 255, 0.88)'
    : 'rgba(255, 255, 255, 0.50)';

  return (
    <View pointerEvents={pointerEvents} style={[nativeShadowStyle, style]}>
      <View
        pointerEvents={pointerEvents}
        style={[styles.nativeClip, clipRadiusStyle, borderStyle]}
      >
        <BlurView
          intensity={effectiveIntensity}
          tint={isDark ? 'dark' : 'light'}
          blurMethod={blurTarget ? 'dimezisBlurViewSdk31Plus' : 'none'}
          blurTarget={blurTarget}
          style={styles.absFill}
        />
        <View
          pointerEvents="none"
          style={[styles.absFill, { backgroundColor: nativeOverlayFill }]}
        />
        <View pointerEvents={pointerEvents} style={contentStyle}>
          {children}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nativeClip: {
    overflow: 'hidden',
    position: 'relative',
  },
  absFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
});
