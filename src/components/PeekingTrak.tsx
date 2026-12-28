import React, { useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Line, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { impactFeedback, tapFeedback } from '../lib/haptics';
import { playTrakSound, preloadTrakSounds, warmUpTrakSounds } from '../lib/trakSound';
import { FRESH_STREAK, nextChirp } from '../lib/trakVoice';
import { useReducedMotion } from '../theme/motion';
import { FONT_SANS, useTheme, Z_INDEX } from '../theme/theme';
import { MOOD_POSES, PEEK_FACE, originOf } from './trak/geometry';
import { EASE_OUT, GRAVITY, POP, SPRING, bob, floatUp } from './trak/motion';
import { OUTLINE, trakPalette, type TrakPalette } from './trak/palette';
import { DECORATIVE, TrakHead } from './trak/TrakHead';
import { useAppActive, usePointerGaze, useTrakLife } from './trak/useTrakLife';

export type PeekingMood = 'chill' | 'calm' | 'curious' | 'alert' | 'celebrate';
export type PeekingTone = 'neutral' | 'accent' | 'warning';

interface PeekingTrakProps {
  mood: PeekingMood;
  pillText: string;
  message: string;
  tone?: PeekingTone;
  compact?: boolean;
  /** Scroll offset of the screen; Trak ducks a little as you scroll. */
  scrollY?: SharedValue<number>;
  onInteract?: () => void;
  children: React.ReactNode;
}

const BOX = PEEK_FACE.box;
const PAW_BOX = { w: 180, h: 24 };

/**
 * Trak looking over the top edge of a card: his head behind the card's rim,
 * two paws holding on in front of it, and his speech bubble above.
 *
 * He rises into view when the card first appears, ducks a little as the
 * screen scrolls, follows the pointer with his eyes on the web, and hops when
 * tapped. Tapping him or his bubble shows the next tip.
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
  const appActive = useAppActive();
  const alive = !reducedMotion && appActive;
  const palette = trakPalette(isDark, colors.textMuted);

  const [happy, setHappy] = useState(false);
  const [hovered, setHovered] = useState(false);
  const happyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stageRef = useRef<React.ComponentRef<typeof View>>(null);

  const shown: PeekingMood = happy ? 'celebrate' : mood;
  const pose = MOOD_POSES[shown];

  const life = useTrakLife({
    enabled: alive,
    rest: { tilt: shown === 'curious' ? -4 : shown === 'alert' ? 2 : 0, earL: pose.ears.left, earR: pose.ears.right },
    eyesOpen: pose.face === 'open',
  });
  usePointerGaze(stageRef, life, {
    enabled: alive && shown !== 'chill',
    eyes: { x: 0.5, y: 45 / BOX.h },
    reach: 320,
  });

  const headWidth = compact ? 112 : 136;
  const headHeight = Math.round((headWidth * BOX.h) / BOX.w);
  const pawWidth = headWidth;
  const pawHeight = Math.round((pawWidth * PAW_BOX.h) / PAW_BOX.w);

  // Rising into view: starts tucked behind the card once on arrival.
  const rise = useSharedValue(alive ? headHeight * 0.62 : 0);
  const pawsIn = useSharedValue(alive ? 0 : 1);
  const hasEnteredRef = useRef(!alive);
  const hop = useSharedValue(0);
  const sx = useSharedValue(1);
  const sy = useSharedValue(1);
  const grip = useSharedValue(0);
  const bubble = useSharedValue(1);

  useEffect(() => {
    if (!alive) {
      rise.set(0);
      pawsIn.set(1);
      hasEnteredRef.current = true;
    } else if (!hasEnteredRef.current) {
      hasEnteredRef.current = true;
      rise.set(withDelay(140, withSpring(0, SPRING.peek)));
      pawsIn.set(withDelay(330, withSpring(1, SPRING.settle)));
    }
    return () => {
      if (happyTimer.current) clearTimeout(happyTimer.current);
    };
  }, [alive, rise, pawsIn]);

  // The bubble answers a new message with a small pop from Trak's side.
  // Track the last message so returning from a hidden tab never re-pops unchanged copy.
  const lastBubbleKey = useRef(`${pillText}\0${message}`);
  useEffect(() => {
    const key = `${pillText}\0${message}`;
    if (key === lastBubbleKey.current) return;
    lastBubbleKey.current = key;
    if (!alive) return;
    bubble.set(0);
    bubble.set(withSpring(1, SPRING.settle));
  }, [message, pillText, alive, bubble]);

  const handlePressIn = (event: GestureResponderEvent) => {
    warmUpTrakSounds();
    if (!alive) return;
    sx.set(withTiming(1.04, { duration: 90, easing: EASE_OUT }));
    sy.set(withTiming(0.94, { duration: 90, easing: EASE_OUT }));
    const { locationX, locationY } = event.nativeEvent;
    if (Number.isFinite(locationX) && Number.isFinite(locationY)) {
      life.lookToward(locationX - headWidth / 2, locationY - headHeight * 0.58, headWidth * 0.6, 'saccade');
      life.hold(1500);
    }
  };

  const handlePressOut = () => {
    if (!alive) return;
    sx.set(withSpring(1, SPRING.settle));
    sy.set(withSpring(1, SPRING.settle));
  };

  const handlePress = () => {
    setHappy(true);
    onInteract?.();
    if (happyTimer.current) clearTimeout(happyTimer.current);
    happyTimer.current = setTimeout(() => setHappy(false), 1150);

    if (!alive) {
      tapFeedback();
      return;
    }
    const land = () => impactFeedback();
    hop.set(
      withSequence(
        withTiming(-9, { duration: 170, easing: EASE_OUT }),
        withTiming(0, { duration: 150, easing: GRAVITY }, (finished) => {
          if (finished) scheduleOnRN(land);
        })
      )
    );
    sy.set(
      withSequence(
        withTiming(1.07, { duration: 100, easing: EASE_OUT }),
        withTiming(1, { duration: 220 }),
        withTiming(0.93, { duration: 60 }),
        withSpring(1, SPRING.land)
      )
    );
    sx.set(
      withSequence(
        withTiming(0.96, { duration: 100, easing: EASE_OUT }),
        withTiming(1, { duration: 220 }),
        withTiming(1.05, { duration: 60 }),
        withSpring(1, SPRING.land)
      )
    );
    // The paws push off the rim, then hold on again.
    grip.set(withSequence(withTiming(1, { duration: 90 }), withSpring(0, SPRING.land)));
  };

  // Touching Trak himself chirps; the bubble only changes the tip.
  const streak = useRef(FRESH_STREAK);
  const handleHeadPress = () => {
    const chirp = nextChirp(streak.current, Date.now());
    streak.current = chirp.streak;
    playTrakSound('chirp', { pitch: chirp.pitch });
    handlePress();
  };

  const headStyle = useAnimatedStyle(() => {
    const duck = scrollY
      ? interpolate(scrollY.get(), [0, 140], [0, 7], Extrapolation.CLAMP)
      : 0;
    return {
      transform: [
        { translateY: rise.get() + duck + hop.get() },
        { scaleX: sx.get() },
        { scaleY: sy.get() },
      ],
    };
  });
  const pawStyle = useAnimatedStyle(() => ({
    opacity: pawsIn.get(),
    transform: [
      { translateY: (1 - pawsIn.get()) * 6 + grip.get() * 1.5 },
      { scaleY: 1 - grip.get() * 0.1 },
    ],
  }));
  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + bubble.get() * 0.45,
    transform: [{ scale: 0.96 + bubble.get() * 0.04 }],
  }));

  const bubbleBg = isDark ? colors.surfaceElevated : colors.surface;
  const titleTint =
    tone === 'warning' ? colors.warning : tone === 'accent' ? colors.accent : colors.textSecondary;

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

  return (
    <View style={styles.root}>
      <View style={styles.topStage} pointerEvents="box-none">
        <Animated.View style={[styles.bubbleWrap, bubbleStyle]}>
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
                transform: pressed && alive ? [{ scale: 0.98 }] : undefined,
              },
            ]}
          >
            <Text numberOfLines={1} style={[styles.speechTitle, { color: titleTint, fontFamily: FONT_SANS }]}>
              {pillText}
            </Text>
            <Text numberOfLines={2} style={[styles.speechMessage, { color: colors.text, fontFamily: FONT_SANS }]}>
              {message}
            </Text>
          </Pressable>
          <View pointerEvents="none" style={[styles.speechTail, { backgroundColor: bubbleBg }]} />
        </Animated.View>

        {/* Head: behind the card's top edge */}
        <View style={styles.headAnchor} pointerEvents="box-none">
          <Pressable
            onPress={handleHeadPress}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            onHoverIn={() => {
              setHovered(true);
              preloadTrakSounds();
            }}
            onHoverOut={() => setHovered(false)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Trak, the Subtrak cat"
            accessibilityHint="Shows the next tip"
            style={styles.headHitTarget}
          >
            <View ref={stageRef} collapsable={false} style={{ width: headWidth, height: headHeight }}>
              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { transformOrigin: '50% 100%' },
                  headStyle,
                ]}
              >
                <Animated.View
                  pointerEvents="none"
                  style={[
                    StyleSheet.absoluteFill,
                    alive
                      ? {
                          animationName: bob(2),
                          animationDuration: `${pose.breathMs}ms`,
                          animationDirection: 'alternate',
                          animationIterationCount: 'infinite',
                          animationTimingFunction: 'ease-in-out',
                        }
                      : null,
                  ]}
                >
                  <TrakHead
                    face={PEEK_FACE}
                    width={headWidth}
                    height={headHeight}
                    mood={shown}
                    palette={palette}
                    life={life}
                  />
                  <PeekMarks mood={shown} width={headWidth} height={headHeight} palette={palette} alive={alive} />
                </Animated.View>
              </Animated.View>
            </View>
          </Pressable>
        </View>
      </View>

      {/* The card, with Trak's paws holding its top edge */}
      <View style={styles.cardDock}>
        <View style={styles.cardBodyLayer}>{children}</View>

        <View pointerEvents="none" style={styles.pawsOverlay}>
          <Animated.View style={[{ transformOrigin: '50% 100%' }, pawStyle]}>
            <Paws width={pawWidth} height={pawHeight} palette={palette} isDark={isDark} />
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

function Paws({
  width,
  height,
  palette,
  isDark,
}: {
  width: number;
  height: number;
  palette: TrakPalette;
  isDark: boolean;
}) {
  const shadow = isDark ? 'rgba(0, 0, 0, 0.5)' : 'rgba(0, 0, 0, 0.12)';
  const paw = (cx: number) => (
    <>
      <Ellipse cx={cx} cy="14" rx="14" ry="4.8" fill={shadow} />
      <Path
        d={`M ${cx - 12} 10 C ${cx - 12} 4.5 ${cx + 12} 4.5 ${cx + 12} 10 C ${cx + 12} 16.5 ${cx + 5} 19 ${cx} 19 C ${cx - 5} 19 ${cx - 12} 16.5 ${cx - 12} 10 Z`}
        fill={palette.fur}
        stroke={palette.furStroke}
        strokeWidth={palette.furStroke ? OUTLINE * 0.93 : 0}
      />
      <Line x1={cx - 4} y1="14.5" x2={cx - 4} y2="18.2" stroke={palette.innerEar} strokeWidth={1.6} strokeLinecap="round" />
      <Line x1={cx + 4} y1="14.5" x2={cx + 4} y2="18.2" stroke={palette.innerEar} strokeWidth={1.6} strokeLinecap="round" />
    </>
  );
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${PAW_BOX.w} ${PAW_BOX.h}`} {...DECORATIVE}>
      {paw(64)}
      {paw(116)}
    </Svg>
  );
}

/** Signs over the peeking head, in the head's 180 × 78 drawing. */
function PeekMarks({
  mood,
  width,
  height,
  palette,
  alive,
}: {
  mood: PeekingMood;
  width: number;
  height: number;
  palette: TrakPalette;
  alive: boolean;
}) {
  const layer = (
    key: string,
    origin: { x: number; y: number },
    motion: Record<string, unknown> | null,
    children: React.ReactNode
  ) => (
    <Animated.View
      key={key}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transformOrigin: originOf(origin, BOX) }, motion]}
    >
      <Svg width={width} height={height} viewBox={`0 0 ${BOX.w} ${BOX.h}`} style={StyleSheet.absoluteFill} {...DECORATIVE}>
        {children}
      </Svg>
    </Animated.View>
  );
  const pop = (delayMs: number) =>
    alive
      ? {
          animationName: POP,
          animationDuration: '420ms',
          animationDelay: `${delayMs}ms`,
          animationFillMode: 'both',
          animationTimingFunction: 'ease-out',
        }
      : null;

  if (mood === 'alert') {
    return layer(
      'alert',
      { x: 154, y: 37 },
      pop(0),
      <>
        <Line x1="154" y1="14" x2="154" y2="29" stroke={palette.orange} strokeWidth={4} strokeLinecap="round" />
        <Circle cx="154" cy="36.5" r="2.7" fill={palette.orange} />
      </>
    );
  }
  if (mood === 'celebrate') {
    return (
      <>
        {layer(
          'spark-left',
          { x: 28, y: 24 },
          pop(40),
          <>
            <Line x1="28" y1="19" x2="28" y2="29" stroke={palette.green} strokeWidth={3} strokeLinecap="round" />
            <Line x1="23" y1="24" x2="33" y2="24" stroke={palette.green} strokeWidth={3} strokeLinecap="round" />
          </>
        )}
        {layer(
          'spark-right',
          { x: 152, y: 20 },
          pop(130),
          <>
            <Line x1="152" y1="15" x2="152" y2="25" stroke={palette.green} strokeWidth={3} strokeLinecap="round" />
            <Line x1="147" y1="20" x2="157" y2="20" stroke={palette.green} strokeWidth={3} strokeLinecap="round" />
          </>
        )}
      </>
    );
  }
  if (mood === 'chill') {
    return layer(
      'z',
      { x: 147.5, y: 21.5 },
      alive
        ? {
            animationName: floatUp(height * 0.3),
            animationDuration: '3200ms',
            animationIterationCount: 'infinite',
            animationTimingFunction: 'ease-out',
            animationFillMode: 'both',
          }
        : null,
      <Path
        d="M 142 16 H 153 L 142 27 H 153"
        fill="none"
        stroke={palette.meta}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  return null;
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
  },
  topStage: {
    alignItems: 'center',
    zIndex: 1,
  },
  bubbleWrap: {
    alignItems: 'center',
    transformOrigin: '50% 100%',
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
    marginBottom: -7,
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
