import React, { useEffect, useState, useSyncExternalStore } from 'react';
import {
  Animated,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import {
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_SPRING,
  useReducedMotion,
} from '../theme/motion';
import {
  FONT_NUMERIC,
  FONT_SANS,
  TABULAR_NUMS,
  useTheme,
} from '../theme/theme';

export interface MarginStubSpec {
  id: string;
  name: string;
  subLabel: string;
  monthlyLabel: string;
  yearlyAmount: number;
  iconUri: string;
  side: 'left' | 'right';
  topPercent: `${number}%`;
  parallaxEnd: number;
  tiltDeg: string;
  isTrial?: boolean;
}

export const MARGIN_STUBS: MarginStubSpec[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    subLabel: 'Monthly · Dec 19',
    monthlyLabel: '-$15.49/mo',
    yearlyAmount: 185.88,
    iconUri: '/icons/netflix.jpg',
    side: 'left',
    topPercent: '21%',
    parallaxEnd: -34,
    tiltDeg: '-1.8deg',
  },
  {
    id: 'canva-pro',
    name: 'Canva Pro',
    subLabel: 'Monthly · Dec 28',
    monthlyLabel: '-$15.00/mo',
    yearlyAmount: 180,
    iconUri: '/icons/canva.jpg',
    side: 'left',
    topPercent: '62%',
    parallaxEnd: -56,
    tiltDeg: '1.5deg',
  },
  {
    id: 'chatgpt-plus',
    name: 'ChatGPT Plus',
    subLabel: 'Trial · 2d left',
    monthlyLabel: '-$20.00/mo',
    yearlyAmount: 240,
    iconUri: '/icons/chatgpt.jpg',
    side: 'right',
    topPercent: '24%',
    parallaxEnd: -40,
    tiltDeg: '1.8deg',
    isTrial: true,
  },
  {
    id: 'spotify',
    name: 'Spotify',
    subLabel: 'Duo · Dec 24',
    monthlyLabel: '-$14.99/mo',
    yearlyAmount: 179.88,
    iconUri: '/icons/spotify.jpg',
    side: 'right',
    topPercent: '66%',
    parallaxEnd: -60,
    tiltDeg: '-1.5deg',
  },
];

interface LandingCycleBackdropProps {
  scrollY: Animated.Value;
  scrollRange?: number;
  snippedIds: string[];
  onToggleStub: (id: string) => void;
}

const emptySubscribe = () => () => {};

function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface MarginStubCardProps {
  stub: MarginStubSpec;
  snipped: boolean;
  reducedMotion: boolean;
  scrollY: Animated.Value;
  clampedRange: number;
  stubWidth: number;
  horizontalInset: number;
  onToggleStub: (id: string) => void;
}

function MarginStubCard({
  stub,
  snipped,
  reducedMotion,
  scrollY,
  clampedRange,
  stubWidth,
  horizontalInset,
  onToggleStub,
}: MarginStubCardProps) {
  const { colors, isDark } = useTheme();
  const [hovered, setHovered] = useState(false);
  const [pressedState, setPressedState] = useState(false);
  const [snipAnim] = useState(() => new Animated.Value(snipped ? 1 : 0));
  const [cardScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    snipAnim.stopAnimation();
    if (reducedMotion) {
      snipAnim.setValue(snipped ? 1 : 0);
      return;
    }
    Animated.timing(snipAnim, {
      toValue: snipped ? 1 : 0,
      duration: MOTION_DURATION.enter,
      easing: MOTION_EASE.enter,
      useNativeDriver: false,
    }).start();
  }, [snipped, reducedMotion, snipAnim]);

  useEffect(() => {
    const targetScale = pressedState ? 0.97 : hovered ? 1.02 : 1;
    cardScale.stopAnimation();
    if (reducedMotion) {
      cardScale.setValue(targetScale);
      return;
    }
    if (pressedState) {
      Animated.timing(cardScale, {
        toValue: targetScale,
        duration: MOTION_DURATION.press,
        easing: MOTION_EASE.enter,
        useNativeDriver: false,
      }).start();
    } else {
      Animated.spring(cardScale, {
        toValue: targetScale,
        tension: MOTION_SPRING.tactile.tension,
        friction: MOTION_SPRING.tactile.friction,
        useNativeDriver: false,
      }).start();
    }
  }, [pressedState, hovered, reducedMotion, cardScale]);

  const translateY = reduceParallaxValue(reducedMotion, scrollY, clampedRange, stub.parallaxEnd);
  const tearOffset = snipAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 4],
  });

  const borderColor = snipped
    ? colors.accentBorder
    : hovered
    ? colors.borderStrong
    : stub.isTrial
    ? colors.warningBorder
    : colors.border;

  const bgColor = snipped ? colors.accentSoft : colors.surface;
  const dashColor = snipped ? colors.accentBorder : colors.divider;

  const paperShadow = {
    boxShadow: hovered
      ? isDark
        ? '0 14px 32px rgba(0, 0, 0, 0.56), 0 4px 10px rgba(0, 0, 0, 0.36)'
        : '0 14px 32px rgba(20, 20, 19, 0.10), 0 4px 10px rgba(20, 20, 19, 0.05)'
      : isDark
      ? '0 10px 26px rgba(0, 0, 0, 0.44), 0 2px 6px rgba(0, 0, 0, 0.3)'
      : '0 10px 26px rgba(20, 20, 19, 0.06), 0 2px 6px rgba(20, 20, 19, 0.03)',
  } as unknown as ViewStyle;

  const webPointerAuto = {
    pointerEvents: 'auto',
  } as unknown as ViewStyle;

  return (
    <Animated.View
      pointerEvents="auto"
      style={[
        styles.stubPositioner,
        webPointerAuto,
        {
          top: stub.topPercent,
          width: stubWidth,
          ...(stub.side === 'left'
            ? { left: horizontalInset }
            : { right: horizontalInset }),
          transform: [{ translateY }, { rotate: stub.tiltDeg }],
        },
      ]}
    >
      <Pressable
        onPress={() => onToggleStub(stub.id)}
        onPressIn={() => setPressedState(true)}
        onPressOut={() => setPressedState(false)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        accessibilityRole="button"
        accessibilityLabel={
          snipped
            ? `Undo snip for ${stub.name}`
            : `Snip ${stub.name} ${stub.monthlyLabel}`
        }
      >
        <Animated.View
          style={[
            styles.stubCard,
            paperShadow,
            {
              backgroundColor: bgColor,
              borderColor,
              opacity: snipped || hovered ? 1 : 0.92,
              transform: [{ scale: cardScale }],
            },
          ]}
        >
          {/* Top Section: Official Platform Icon + Cycle Info */}
          <View style={styles.stubTop}>
            <View style={styles.stubHeaderRow}>
              <View
                style={[
                  styles.stubIconBox,
                  snipped && styles.stubIconDimmed,
                ]}
              >
                <Image
                  source={{ uri: stub.iconUri }}
                  style={styles.stubIconImg}
                  resizeMode="cover"
                  accessibilityIgnoresInvertColors
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.stubIconRing,
                    {
                      borderColor: isDark
                        ? 'rgba(255, 255, 255, 0.12)'
                        : 'rgba(17, 17, 17, 0.08)',
                    },
                  ]}
                />
              </View>

              <View style={styles.stubCopyCol}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.stubName,
                    {
                      fontFamily: FONT_SANS,
                      color: snipped
                        ? isDark
                          ? '#8AB8A4'
                          : colors.textMuted
                        : colors.text,
                      textDecorationLine: snipped ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {stub.name}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.stubSub,
                    {
                      color: snipped
                        ? colors.accentDark
                        : stub.isTrial
                        ? colors.warning
                        : colors.textMuted,
                    },
                  ]}
                >
                  {snipped ? 'Snipped early' : stub.subLabel}
                </Text>
              </View>
            </View>
          </View>

          {/* Middle Section: Dashed Perforated Tear Line */}
          <View
            style={[styles.perforation, { borderTopColor: dashColor }]}
          />

          {/* Bottom Section: Separates gently along tear line when snipped; Undo always reachable */}
          <Animated.View
            style={[
              styles.stubBottom,
              { transform: [{ translateY: tearOffset }] },
            ]}
          >
            {snipped ? (
              <>
                <Text
                  style={[
                    styles.savedAmt,
                    TABULAR_NUMS,
                    { color: colors.accentDark, fontFamily: FONT_NUMERIC },
                  ]}
                >
                  +${Math.round(stub.yearlyAmount)}/yr
                </Text>
                <View
                  style={[
                    styles.undoPill,
                    {
                      backgroundColor: isDark
                        ? 'rgba(16, 185, 129, 0.16)'
                        : colors.surface,
                      borderColor: colors.accentBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.undoCue,
                      { color: isDark ? '#A7F3D0' : colors.accentDark },
                    ]}
                  >
                    Undo
                  </Text>
                </View>
              </>
            ) : (
              <>
                <Text
                  style={[
                    styles.priceAmt,
                    TABULAR_NUMS,
                    { color: colors.text, fontFamily: FONT_NUMERIC },
                  ]}
                >
                  {stub.monthlyLabel}
                </Text>
                <View
                  style={[
                    styles.snipTag,
                    {
                      backgroundColor: hovered
                        ? isDark
                          ? colors.accent
                          : colors.accentDark
                        : colors.surfaceSubtle,
                      borderColor: hovered ? 'transparent' : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.snipTagText,
                      {
                        color: hovered
                          ? isDark
                            ? '#07241A'
                            : '#FFFFFF'
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    Snip
                  </Text>
                </View>
              </>
            )}
          </Animated.View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

function reduceParallaxValue(
  reducedMotion: boolean,
  scrollY: Animated.Value,
  clampedRange: number,
  parallaxEnd: number
): number | Animated.AnimatedInterpolation<number> {
  if (reducedMotion) return 0;
  return scrollY.interpolate({
    inputRange: [0, clampedRange],
    outputRange: [0, parallaxEnd],
    extrapolate: 'clamp',
  });
}

export function LandingCycleBackdrop({
  scrollY,
  scrollRange = 2600,
  snippedIds,
  onToggleStub,
}: LandingCycleBackdropProps) {
  const { width } = useWindowDimensions();
  const hydrated = useIsHydrated();
  const reducedMotion = useReducedMotion();

  if (!hydrated || Platform.OS !== 'web' || width < 1200) {
    return null;
  }

  const stubWidth = width >= 1400 ? 168 : 150;
  const horizontalInset = width >= 1400 ? 32 : 16;
  const clampedRange = Math.max(800, scrollRange);

  const webFixedOverlay = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
    zIndex: 5,
  } as unknown as ViewStyle;

  return (
    <View style={webFixedOverlay} pointerEvents="none">
      {MARGIN_STUBS.map((stub) => (
        <MarginStubCard
          key={stub.id}
          stub={stub}
          snipped={snippedIds.includes(stub.id)}
          reducedMotion={reducedMotion}
          scrollY={scrollY}
          clampedRange={clampedRange}
          stubWidth={stubWidth}
          horizontalInset={horizontalInset}
          onToggleStub={onToggleStub}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stubPositioner: {
    position: 'absolute',
  },
  stubCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  stubTop: {
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 9,
  },
  stubHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stubIconBox: {
    width: 24,
    height: 24,
    borderRadius: 5.3,
    overflow: 'hidden',
    position: 'relative',
    flexShrink: 0,
  },
  stubIconDimmed: {
    opacity: 0.45,
  },
  stubIconImg: {
    width: 24,
    height: 24,
    borderRadius: 5.3,
  },
  stubIconRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 5.3,
    borderWidth: 1,
  },
  stubCopyCol: {
    flex: 1,
    minWidth: 0,
    gap: 1.5,
  },
  stubName: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  stubSub: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  perforation: {
    borderTopWidth: 1,
    borderStyle: 'dashed',
  },
  stubBottom: {
    paddingHorizontal: 11,
    paddingTop: 8,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  priceAmt: {
    fontSize: 11,
    fontWeight: '600',
  },
  savedAmt: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  undoPill: {
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  undoCue: {
    fontSize: 10,
    fontWeight: '700',
  },
  snipTag: {
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  snipTagText: {
    fontSize: 10,
    fontWeight: '700',
  },
});
