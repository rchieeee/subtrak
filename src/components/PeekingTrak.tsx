import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path } from 'react-native-svg';
import { tapFeedback } from '../lib/haptics';
import { MOTION_SPRING, useReducedMotion } from '../theme/motion';
import { FONT_SANS, useTheme, Z_INDEX } from '../theme/theme';
import { useTrakIdle } from './trak/useTrakIdle';

export type PeekingMood = 'chill' | 'calm' | 'curious' | 'alert' | 'celebrate';
export type PeekingTone = 'neutral' | 'accent' | 'warning';

interface PeekingTrakProps {
  mood: PeekingMood;
  pillText: string;
  message: string;
  tone?: PeekingTone;
  compact?: boolean;
  scrollY?: Animated.Value;
  onInteract?: () => void;
  children: React.ReactNode;
}

const PEEK_HEAD_PATH =
  'M 90 25 C 77 25 69 20 60 11 C 52 3 43 7 45 23 L 43 46 C 41 64 56 76 90 76 C 124 76 139 64 137 46 L 135 23 C 137 7 128 3 120 11 C 111 20 103 25 90 25 Z';

/**
 * Hero Over-Rim Peeking Trak:
 * - Upper head sits cleanly above/behind the hero card border (`zIndex: 1`)
 * - Rounded card edge hides Trak's neck naturally (`zIndex: 2`)
 * - Two rounded geometric paws grip over the front border (`zIndex: 4`)
 * - Reacts smoothly to pointer gaze, scroll depth, mood shifts, and taps
 */
export function PeekingTrak({
  mood,
  pillText,
  message,
  tone = 'neutral',
  compact = false,
  scrollY,
  onInteract,
  children,
}: PeekingTrakProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const { blinking, idleGaze } = useTrakIdle(!reducedMotion);

  const [happyBlink, setHappyBlink] = useState(false);
  const [hovered, setHovered] = useState(false);
  // null until a pointer moves (web); phones use idle glances instead
  const [gaze, setGaze] = useState<{ x: number; y: number } | null>(null);
  const stageRef = useRef<React.ComponentRef<typeof View>>(null);
  const blinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevMoodRef = useRef<PeekingMood>(mood);

  const [breatheY] = useState(() => new Animated.Value(0));
  const [hopY] = useState(() => new Animated.Value(0));
  const [tapScale] = useState(() => new Animated.Value(1));
  const [moodPop] = useState(() => new Animated.Value(1));

  // Calm slow sinusoidal idle breathe when reduced-motion is off
  useEffect(() => {
    if (reducedMotion) {
      breatheY.stopAnimation();
      breatheY.setValue(0);
      return;
    }

    const useNative = Platform.OS !== 'web';
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breatheY, {
          toValue: -2,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(breatheY, {
          toValue: 0,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      breatheY.stopAnimation();
    };
  }, [reducedMotion, breatheY]);

  // Subtle perk on real mood transitions
  useEffect(() => {
    if (prevMoodRef.current === mood) return;
    prevMoodRef.current = mood;

    if (reducedMotion) {
      moodPop.stopAnimation();
      moodPop.setValue(1);
      return;
    }

    const useNative = Platform.OS !== 'web';
    moodPop.stopAnimation();
    moodPop.setValue(0.94);
    Animated.spring(moodPop, {
      toValue: 1,
      tension: MOTION_SPRING.snappy.tension,
      friction: MOTION_SPRING.snappy.friction,
      useNativeDriver: useNative,
    }).start();
  }, [mood, reducedMotion, moodPop]);

  useEffect(() => {
    return () => {
      if (blinkTimerRef.current) clearTimeout(blinkTimerRef.current);
    };
  }, []);

  // Cursor gaze tracking on Desktop Web
  useEffect(() => {
    if (
      reducedMotion ||
      Platform.OS !== 'web' ||
      typeof window === 'undefined'
    ) {
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;

    const handleMove = (evt: PointerEvent) => {
      if (rafId !== null) return;
      const clientX = evt.clientX;
      const clientY = evt.clientY;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (cancelled) return;
        const node = stageRef.current as unknown as {
          getBoundingClientRect?: () => DOMRect;
        } | null;
        const rect = node?.getBoundingClientRect?.();
        if (!rect || rect.width === 0) return;

        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height * 0.55;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const angle = Math.atan2(dy, dx);
        const strength = Math.min(1, Math.hypot(dx, dy) / 300);
        setGaze({
          x: Math.cos(angle) * strength * 2.8,
          y: Math.sin(angle) * strength * 1.9,
        });
      });
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => {
      cancelled = true;
      window.removeEventListener('pointermove', handleMove);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const handlePress = () => {
    setHappyBlink(true);
    tapFeedback();
    onInteract?.();

    if (!reducedMotion) {
      const useNative = Platform.OS !== 'web';
      tapScale.stopAnimation();
      hopY.stopAnimation();

      Animated.parallel([
        Animated.sequence([
          Animated.timing(tapScale, {
            toValue: 0.94,
            duration: 85,
            easing: Easing.out(Easing.quad),
            useNativeDriver: useNative,
          }),
          Animated.spring(tapScale, {
            toValue: 1,
            tension: MOTION_SPRING.tactile.tension,
            friction: MOTION_SPRING.tactile.friction,
            useNativeDriver: useNative,
          }),
        ]),
        Animated.sequence([
          Animated.timing(hopY, {
            toValue: -7,
            duration: 110,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: useNative,
          }),
          Animated.spring(hopY, {
            toValue: 0,
            tension: MOTION_SPRING.tactile.tension,
            friction: MOTION_SPRING.tactile.friction,
            useNativeDriver: useNative,
          }),
        ]),
      ]).start();
    }

    if (blinkTimerRef.current) clearTimeout(blinkTimerRef.current);
    blinkTimerRef.current = setTimeout(() => {
      setHappyBlink(false);
    }, 1150);
  };

  const effectiveMood: PeekingMood = happyBlink ? 'celebrate' : mood;
  const activeGaze = reducedMotion
    ? { x: 0, y: 0 }
    : gaze ?? { x: idleGaze.x * 2.8, y: idleGaze.y * 1.9 };

  const furFill = isDark ? '#2C2C2E' : '#1C1C1E';
  const furStroke = isDark ? '#636366' : undefined;
  const innerEar = isDark ? '#48484A' : '#3A3A3C';
  const whisker = isDark ? '#7C7C80' : '#AEAEB2';
  const eyeWhite = '#FFFFFF';
  const pupilInk = '#1C1C1E';
  const coralNose = '#FF8C73';
  const pawShadow = isDark ? 'rgba(0, 0, 0, 0.5)' : 'rgba(0, 0, 0, 0.12)';
  const amber = isDark ? '#FF9F0A' : '#FF9500';
  const emerald = isDark ? '#30D158' : '#34C759';

  const headWidth = compact ? 112 : 136;
  const headHeight = compact ? 52 : 62;
  const pawWidth = headWidth;
  const pawHeight = compact ? 16 : 19;

  const duckTranslateY: Animated.AnimatedInterpolation<number> | number =
    !reducedMotion && scrollY
      ? scrollY.interpolate({
          inputRange: [0, 140],
          outputRange: [0, 7],
          extrapolate: 'clamp',
        })
      : 0;

  const combinedHeadY = Animated.add(breatheY, hopY);
  const combinedScale = Animated.multiply(tapScale, moodPop);

  const bubbleBg = isDark ? colors.surfaceElevated : colors.surface;
  const titleTint =
    tone === 'warning'
      ? colors.warning
      : tone === 'accent'
      ? colors.accent
      : colors.textSecondary;

  const bubbleShadow: ViewStyle =
    Platform.OS === 'web'
      ? ({
          boxShadow: isDark
            ? '0 6px 20px rgba(0, 0, 0, 0.5)'
            : hovered
            ? '0 1px 2px rgba(0, 0, 0, 0.06), 0 8px 22px rgba(0, 0, 0, 0.09)'
            : '0 1px 2px rgba(0, 0, 0, 0.05), 0 6px 18px rgba(0, 0, 0, 0.06)',
        } as unknown as ViewStyle)
      : {
          shadowColor: '#000000',
          shadowOpacity: isDark ? 0.4 : 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 3,
        };

  const decorativeProps =
    Platform.OS === 'web'
      ? ({ 'aria-hidden': true } as const)
      : ({
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants' as const,
        } as const);

  const headRotation =
    effectiveMood === 'curious' ? -4 : effectiveMood === 'alert' ? 2 : 0;

  const renderEyes = (big = false) => {
    const rOuter = big ? 8.8 : 7.8;
    const rPupil = big ? 3.7 : 4.2;
    const lx = 72;
    const rx = 108;
    const gx = activeGaze.x;
    const gy = activeGaze.y;
    if (blinking) {
      return (
        <>
          <Path d={`M ${lx - 7} 45.5 Q ${lx} 50 ${lx + 7} 45.5`} fill="none" stroke={eyeWhite} strokeWidth={3} strokeLinecap="round" />
          <Path d={`M ${rx - 7} 45.5 Q ${rx} 50 ${rx + 7} 45.5`} fill="none" stroke={eyeWhite} strokeWidth={3} strokeLinecap="round" />
        </>
      );
    }
    return (
      <>
        <Circle cx={lx} cy="45" r={rOuter} fill={eyeWhite} />
        <Circle cx={lx + gx} cy={45 + gy} r={rPupil} fill={pupilInk} />
        <Circle
          cx={lx + 2.0 + gx * 0.5}
          cy={42.2 + gy * 0.5}
          r="2"
          fill={eyeWhite}
        />

        <Circle cx={rx} cy="45" r={rOuter} fill={eyeWhite} />
        <Circle cx={rx + gx} cy={45 + gy} r={rPupil} fill={pupilInk} />
        <Circle
          cx={rx + 2.0 + gx * 0.5}
          cy={42.2 + gy * 0.5}
          r="2"
          fill={eyeWhite}
        />
      </>
    );
  };

  return (
    <View style={styles.root}>
      {/* Interactive Speech Pill + Peeking Stage */}
      <View style={styles.topStage} pointerEvents="box-none">
        <Pressable
          onPress={handlePress}
          onHoverIn={() => setHovered(true)}
          onHoverOut={() => setHovered(false)}
          accessibilityRole="button"
          accessibilityLabel={`Trak says: ${pillText}. ${message}`}
          accessibilityHint="Shows the next tip"
          style={({ pressed }) => [
            styles.speechBubble,
            bubbleShadow,
            {
              backgroundColor: bubbleBg,
              transform:
                pressed && !reducedMotion ? [{ scale: 0.98 }] : undefined,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[styles.speechTitle, { color: titleTint, fontFamily: FONT_SANS }]}
          >
            {pillText}
          </Text>
          <Text
            numberOfLines={2}
            style={[styles.speechMessage, { color: colors.text, fontFamily: FONT_SANS }]}
          >
            {message}
          </Text>
        </Pressable>
        <View
          pointerEvents="none"
          style={[styles.speechTail, { backgroundColor: bubbleBg }]}
        />

        {/* Peeking Head (Layered cleanly behind top border of card rim) */}
        <View style={styles.headAnchor} pointerEvents="box-none">
          <Pressable
            onPress={handlePress}
            onHoverIn={() => setHovered(true)}
            onHoverOut={() => setHovered(false)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Trak, the Subtrak cat"
            accessibilityHint="Shows the next tip"
            style={styles.headHitTarget}
          >
            <View ref={stageRef} collapsable={false}>
              <Animated.View
                style={{
                  transform: [
                    { translateY: duckTranslateY },
                    { translateY: combinedHeadY },
                    { scale: combinedScale },
                  ],
                }}
              >
                <Svg
                  width={headWidth}
                  height={headHeight}
                  viewBox="0 0 180 78"
                  {...decorativeProps}
                >
                  <G
                    transform={
                      headRotation
                        ? `rotate(${headRotation} 90 54)`
                        : undefined
                    }
                  >
                    <Path
                      d={PEEK_HEAD_PATH}
                      fill={furFill}
                      stroke={furStroke}
                      strokeWidth={isDark ? 1.5 : 0}
                      strokeLinejoin="round"
                    />
                    <Path
                      d="M 52 30 L 51 16 L 64 25 Z"
                      fill={innerEar}
                    />
                    <Path
                      d="M 128 30 L 129 16 L 116 25 Z"
                      fill={innerEar}
                    />

                    {/* Subtle Whiskers */}
                    <Line
                      x1="28"
                      y1="52"
                      x2="45"
                      y2="54"
                      stroke={whisker}
                      strokeWidth={1.8}
                      strokeLinecap="round"
                    />
                    <Line
                      x1="26"
                      y1="60"
                      x2="44"
                      y2="59"
                      stroke={whisker}
                      strokeWidth={1.8}
                      strokeLinecap="round"
                    />
                    <Line
                      x1="152"
                      y1="52"
                      x2="135"
                      y2="54"
                      stroke={whisker}
                      strokeWidth={1.8}
                      strokeLinecap="round"
                    />
                    <Line
                      x1="154"
                      y1="60"
                      x2="136"
                      y2="59"
                      stroke={whisker}
                      strokeWidth={1.8}
                      strokeLinecap="round"
                    />

                    {effectiveMood === 'chill' ? (
                      <>
                        <Path
                          d="M 65 46 Q 72 52 79 46"
                          fill="none"
                          stroke={eyeWhite}
                          strokeWidth={3}
                          strokeLinecap="round"
                        />
                        <Path
                          d="M 101 46 Q 108 52 115 46"
                          fill="none"
                          stroke={eyeWhite}
                          strokeWidth={3}
                          strokeLinecap="round"
                        />
                        <Circle cx="90" cy="54" r="2.7" fill={coralNose} />
                        <Path
                          d="M 142 16 H 153 L 142 27 H 153"
                          fill="none"
                          stroke={colors.textMuted}
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </>
                    ) : null}

                    {effectiveMood === 'calm' || effectiveMood === 'curious' ? (
                      <>
                        {renderEyes(false)}
                        <Circle cx="90" cy="54" r="2.7" fill={coralNose} />
                        <Path
                          d="M 85.5 58.5 Q 90 62 94.5 58.5"
                          fill="none"
                          stroke={eyeWhite}
                          strokeWidth={2.1}
                          strokeLinecap="round"
                        />
                      </>
                    ) : null}

                    {effectiveMood === 'alert' ? (
                      <>
                        {renderEyes(true)}
                        <Circle cx="90" cy="54" r="2.7" fill={coralNose} />
                        <Line
                          x1="86"
                          y1="60"
                          x2="94"
                          y2="60"
                          stroke={eyeWhite}
                          strokeWidth={2.3}
                          strokeLinecap="round"
                        />
                      </>
                    ) : null}

                    {effectiveMood === 'celebrate' ? (
                      <>
                        <Path
                          d="M 64 46.5 Q 72 37.5 80 46.5"
                          fill="none"
                          stroke={eyeWhite}
                          strokeWidth={3.4}
                          strokeLinecap="round"
                        />
                        <Path
                          d="M 100 46.5 Q 108 37.5 116 46.5"
                          fill="none"
                          stroke={eyeWhite}
                          strokeWidth={3.4}
                          strokeLinecap="round"
                        />
                        <Circle
                          cx="58"
                          cy="53"
                          r="3.8"
                          fill={coralNose}
                          opacity={0.78}
                        />
                        <Circle
                          cx="122"
                          cy="53"
                          r="3.8"
                          fill={coralNose}
                          opacity={0.78}
                        />
                        <Circle cx="90" cy="53" r="2.6" fill={coralNose} />
                        <Path
                          d="M 84 58 Q 90 64 96 58"
                          fill="none"
                          stroke={eyeWhite}
                          strokeWidth={2.5}
                          strokeLinecap="round"
                        />
                      </>
                    ) : null}
                  </G>

                  {/* Alert / Celebrate Sparkles outside head group */}
                  {effectiveMood === 'alert' ? (
                    <>
                      <Line
                        x1="154"
                        y1="14"
                        x2="154"
                        y2="29"
                        stroke={amber}
                        strokeWidth={4}
                        strokeLinecap="round"
                      />
                      <Circle cx="154" cy="36.5" r="2.7" fill={amber} />
                    </>
                  ) : null}

                  {effectiveMood === 'celebrate' ? (
                    <>
                      <Line
                        x1="28"
                        y1="19"
                        x2="28"
                        y2="29"
                        stroke={emerald}
                        strokeWidth={3}
                        strokeLinecap="round"
                      />
                      <Line
                        x1="23"
                        y1="24"
                        x2="33"
                        y2="24"
                        stroke={emerald}
                        strokeWidth={3}
                        strokeLinecap="round"
                      />
                      <Line
                        x1="152"
                        y1="15"
                        x2="152"
                        y2="25"
                        stroke={emerald}
                        strokeWidth={3}
                        strokeLinecap="round"
                      />
                      <Line
                        x1="147"
                        y1="20"
                        x2="157"
                        y2="20"
                        stroke={emerald}
                        strokeWidth={3}
                        strokeLinecap="round"
                      />
                    </>
                  ) : null}
                </Svg>
              </Animated.View>
            </View>
          </Pressable>
        </View>
      </View>

      {/* Main Card + Foreground Gripping Paws Layered Cleanly on Top Border */}
      <View style={styles.cardDock}>
        <View style={styles.cardBodyLayer}>{children}</View>

        <View pointerEvents="none" style={styles.pawsOverlay}>
          <Animated.View
            style={{
              transform: [{ scale: combinedScale }],
            }}
          >
            <Svg
              width={pawWidth}
              height={pawHeight}
              viewBox="0 0 180 24"
              {...decorativeProps}
            >
              {/* Soft contact shadows onto the top border */}
              <Ellipse cx="64" cy="14" rx="14" ry="4.8" fill={pawShadow} />
              <Ellipse cx="116" cy="14" rx="14" ry="4.8" fill={pawShadow} />

              {/* Left Gripping Paw */}
              <Path
                d="M 52 10 C 52 4.5 76 4.5 76 10 C 76 16.5 69 19 64 19 C 59 19 52 16.5 52 10 Z"
                fill={furFill}
                stroke={furStroke}
                strokeWidth={isDark ? 1.4 : 0}
              />
              <Line
                x1="60"
                y1="14.5"
                x2="60"
                y2="18.2"
                stroke={innerEar}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
              <Line
                x1="68"
                y1="14.5"
                x2="68"
                y2="18.2"
                stroke={innerEar}
                strokeWidth={1.6}
                strokeLinecap="round"
              />

              {/* Right Gripping Paw */}
              <Path
                d="M 104 10 C 104 4.5 128 4.5 128 10 C 128 16.5 121 19 116 19 C 111 19 104 16.5 104 10 Z"
                fill={furFill}
                stroke={furStroke}
                strokeWidth={isDark ? 1.4 : 0}
              />
              <Line
                x1="112"
                y1="14.5"
                x2="112"
                y2="18.2"
                stroke={innerEar}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
              <Line
                x1="120"
                y1="14.5"
                x2="120"
                y2="18.2"
                stroke={innerEar}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            </Svg>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
  },
  topStage: {
    alignItems: 'center',
    zIndex: 1,
  },
  speechBubble: {
    alignItems: 'center',
    maxWidth: 320,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 2,
  },
  speechTitle: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  speechMessage: {
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 20,
    textAlign: 'center',
  },
  speechTail: {
    width: 12,
    height: 12,
    marginTop: -7,
    marginBottom: 2,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  headAnchor: {
    alignItems: 'center',
    marginBottom: -14,
  },
  headHitTarget: {
    minWidth: 110,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  cardDock: {
    position: 'relative',
    zIndex: 2,
  },
  cardBodyLayer: {
    zIndex: 2,
  },
  pawsOverlay: {
    position: 'absolute',
    top: -8,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: Z_INDEX.sticky,
  },
});
