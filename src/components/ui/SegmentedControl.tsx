import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { MOTION_DURATION, MOTION_EASE, useReducedMotion } from '../../theme/motion';
import { RADIUS, TABULAR_NUMS, useTheme } from '../../theme/theme';

export interface SegmentOption<T extends string> {
  key: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  variant?: 'inverse' | 'elevated';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

interface TabRect {
  x: number;
  width: number;
  height: number;
}

/**
 * Keyboard-accessible segmented control with an interruptible gliding thumb
 * (Shipbits Better Animations: timing, continuity, interrupt).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  variant = 'inverse',
  size = 'md',
  fullWidth = false,
  style,
}: SegmentedControlProps<T>) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();

  const [rects, setRects] = useState<Partial<Record<T, TabRect>>>({});
  const [hoveredKey, setHoveredKey] = useState<T | null>(null);
  const trackRef = useRef<React.ComponentRef<typeof View>>(null);
  const hasAnimatedOnceRef = useRef(false);

  const [thumbX] = useState(() => new Animated.Value(0));
  const [thumbW] = useState(() => new Animated.Value(0));
  const [thumbH] = useState(() => new Animated.Value(0));

  const activeRect = rects[value];
  const hasThumbGeometry = Boolean(activeRect && activeRect.width > 0);

  useEffect(() => {
    if (!activeRect || activeRect.width <= 0) return;

    thumbX.stopAnimation();
    thumbW.stopAnimation();
    thumbH.stopAnimation();

    if (!hasAnimatedOnceRef.current || reducedMotion) {
      thumbX.setValue(activeRect.x);
      thumbW.setValue(activeRect.width);
      thumbH.setValue(activeRect.height);
      hasAnimatedOnceRef.current = true;
      return;
    }

    Animated.parallel([
      Animated.timing(thumbX, {
        toValue: activeRect.x,
        duration: MOTION_DURATION.move,
        easing: MOTION_EASE.move,
        useNativeDriver: false,
      }),
      Animated.timing(thumbW, {
        toValue: activeRect.width,
        duration: MOTION_DURATION.move,
        easing: MOTION_EASE.move,
        useNativeDriver: false,
      }),
      Animated.timing(thumbH, {
        toValue: activeRect.height,
        duration: MOTION_DURATION.move,
        easing: MOTION_EASE.move,
        useNativeDriver: false,
      }),
    ]).start();
  }, [activeRect, reducedMotion, thumbX, thumbW, thumbH]);

  // Web keyboard support: Left/Right/Home/End switch tabs seamlessly
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = trackRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== 'function') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== 'ArrowLeft' &&
        event.key !== 'ArrowRight' &&
        event.key !== 'Home' &&
        event.key !== 'End'
      ) {
        return;
      }

      const idx = options.findIndex((o) => o.key === value);
      if (idx === -1) return;

      let nextIdx = idx;
      if (event.key === 'ArrowRight') {
        nextIdx = (idx + 1) % options.length;
      } else if (event.key === 'ArrowLeft') {
        nextIdx = (idx - 1 + options.length) % options.length;
      } else if (event.key === 'Home') {
        nextIdx = 0;
      } else if (event.key === 'End') {
        nextIdx = options.length - 1;
      }

      if (nextIdx !== idx) {
        event.preventDefault();
        onChange(options[nextIdx].key);
        const tabEls = node.querySelectorAll('[role="tab"]');
        const target = tabEls[nextIdx] as HTMLElement | undefined;
        target?.focus?.();
      }
    };

    node.addEventListener('keydown', handleKeyDown);
    return () => node.removeEventListener('keydown', handleKeyDown);
  }, [options, value, onChange]);

  const handleTabLayout = (key: T) => (evt: LayoutChangeEvent) => {
    const { x, width, height } = evt.nativeEvent.layout;
    setRects((prev) => {
      const existing = prev[key];
      if (
        existing &&
        Math.abs(existing.x - x) < 0.5 &&
        Math.abs(existing.width - width) < 0.5 &&
        Math.abs(existing.height - height) < 0.5
      ) {
        return prev;
      }
      return { ...prev, [key]: { x, width, height } };
    });
  };

  // UISegmentedControl: tertiary-fill track, white (light) / gray (dark) thumb.
  // Both variants share it; "elevated" stays as an alias for older call sites.
  const trackBg = isDark ? 'rgba(118, 118, 128, 0.24)' : 'rgba(118, 118, 128, 0.12)';
  const trackBorder = 'transparent';
  const activeBg = isDark ? '#636366' : '#FFFFFF';
  const activeBorder = isDark ? 'transparent' : 'rgba(0, 0, 0, 0.04)';

  const compactDense = fullWidth && options.length >= 6;
  const tabHeight = size === 'sm' ? 28 : 32;
  const fontSize = compactDense ? (size === 'sm' ? 11 : 12) : size === 'sm' ? 12 : 13;
  const horizontalPad = compactDense ? 2 : size === 'sm' ? 10 : 12;

  return (
    <View
      ref={trackRef}
      style={[
        styles.track,
        {
          backgroundColor: trackBg,
          borderColor: trackBorder,
          borderWidth: 0,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}
      accessibilityRole="tablist"
      accessibilityLabel={ariaLabel}
    >
      {hasThumbGeometry ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              backgroundColor: activeBg,
              borderColor: activeBorder,
              borderWidth: isDark ? 0 : 0.5,
              left: thumbX,
              width: thumbW,
              height: thumbH,
              ...(Platform.OS === 'web'
                ? ({
                    boxShadow: isDark
                      ? '0 1px 2px rgba(0,0,0,0.3)'
                      : '0 3px 8px rgba(0,0,0,0.12), 0 3px 1px rgba(0,0,0,0.04)',
                  } as unknown as ViewStyle)
                : {
                    shadowColor: '#000000',
                    shadowOpacity: isDark ? 0 : 0.12,
                    shadowRadius: 4,
                    shadowOffset: { width: 0, height: 2 },
                    elevation: 1,
                  }),
            },
          ]}
        />
      ) : null}

      {options.map((opt) => {
        const active = opt.key === value;
        const hovered = hoveredKey === opt.key;
        const textColor = active
          ? colors.text
          : hovered
          ? colors.text
          : colors.textSecondary;

        return (
          <Pressable
            key={opt.key}
            onLayout={handleTabLayout(opt.key)}
            onPress={() => onChange(opt.key)}
            onHoverIn={() => setHoveredKey(opt.key)}
            onHoverOut={() =>
              setHoveredKey((curr) => (curr === opt.key ? null : curr))
            }
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.tab,
              fullWidth && styles.tabFlex,
              {
                height: tabHeight,
                paddingHorizontal: horizontalPad,
                backgroundColor:
                  !hasThumbGeometry && active ? activeBg : 'transparent',
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={styles.tabInner}>
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  {
                    fontSize,
                    color: textColor,
                    fontWeight: active ? '600' : '500',
                  },
                ]}
              >
                {opt.label}
              </Text>
              {typeof opt.count === 'number' ? (
                <Text
                  style={[
                    styles.countText,
                    TABULAR_NUMS,
                    {
                      color: colors.textMuted,
                    },
                  ]}
                >
                  {opt.count}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.segmentOuter,
    padding: 3,
    gap: 2,
    position: 'relative',
  },
  fullWidth: {
    width: '100%',
  },
  thumb: {
    position: 'absolute',
    top: 3,
    borderRadius: RADIUS.segmentInner,
  },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.segmentInner,
    zIndex: 1,
  },
  tabFlex: {
    flex: 1,
  },
  tabInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  label: {
    letterSpacing: -0.1,
  },
  countText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
