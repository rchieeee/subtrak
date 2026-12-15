import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path } from 'react-native-svg';
import { tapFeedback } from '../lib/haptics';
import { MOTION_SPRING, useReducedMotion } from '../theme/motion';
import { useTheme } from '../theme/theme';
import { useTrakIdle } from './trak/useTrakIdle';

export type MascotMood =
  | 'calm'
  | 'curious'
  | 'alert'
  | 'celebrate'
  | 'chill'
  | 'confused';

interface SubtrakMascotProps {
  mood: MascotMood;
  size?: number;
  interactive?: boolean;
  animateEntrance?: boolean;
  showCue?: boolean;
  onInteract?: () => void;
  cueText?: string;
  trackCursor?: boolean;
  /**
   * Idle life: breathing, tail sway, blinks and glances. Defaults on for
   * sizes ≥ 30, where the motion is actually visible. Always off when the
   * system asks for reduced motion.
   */
  idle?: boolean;
}

const VIEWBOX = 96;

const SEATED_HEAD_PATH =
  'M 48 24 C 41 24 36 21 31 15 C 26 9 21 12 22 21 L 21 36 C 19 50 30 59 48 59 C 66 59 77 50 75 36 L 74 21 C 75 12 70 9 65 15 C 60 21 55 24 48 24 Z';

const SEATED_BODY_PATH =
  'M 28 51 C 23 63 23 81 32 83 H 64 C 73 81 73 63 68 51 Z';

const CHILL_BODY_PATH =
  'M 23 83 C 23 60 36 47 56 48 C 72 49 77 64 75 83 Z';

const CHILL_HEAD_PATH =
  'M 36 52 C 32 52 29 49 26 45 C 22 41 19 43 20 49 L 19 59 C 18 71 26 78 36 78 C 46 78 54 71 53 59 L 52 49 C 53 43 50 41 46 45 C 43 49 40 52 36 52 Z';

const TAIL_PATHS: Record<Exclude<MascotMood, 'chill'>, string> = {
  calm: 'M 66 78 C 78 78 83 68 80 57',
  curious: 'M 66 78 C 80 76 85 61 76 50',
  alert: 'M 66 78 C 76 74 80 59 80 43',
  celebrate: 'M 66 78 C 80 74 84 58 78 46',
  confused: 'M 66 78 C 76 79 81 73 84 67',
};
const CHILL_TAIL_PATH = 'M 69 80 C 80 80 83 71 75 66';

// Tail roots, in viewBox units, used as the sway pivot.
const SEATED_TAIL_ROOT = { x: 66, y: 78 };
const CHILL_TAIL_ROOT = { x: 69, y: 80 };

// A happy tail wags quickly, an alarmed one holds still and twitches slowly.
const TAIL_TEMPO_MS: Record<MascotMood, number> = {
  calm: 1500,
  curious: 1100,
  alert: 2200,
  celebrate: 520,
  chill: 2600,
  confused: 1800,
};

export function SubtrakMascot({
  mood,
  size = 64,
  interactive = false,
  animateEntrance = false,
  showCue = false,
  onInteract,
  cueText,
  trackCursor = false,
  idle,
}: SubtrakMascotProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const alive = (idle ?? size >= 30) && !reducedMotion;
  const { blinking, idleGaze } = useTrakIdle(alive);

  const [happyBlink, setHappyBlink] = useState(false);
  const [pointerGaze, setPointerGaze] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<React.ComponentRef<typeof View>>(null);
  const blinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevMoodRef = useRef<MascotMood>(mood);

  const [opacity] = useState(
    () => new Animated.Value(animateEntrance && !reducedMotion ? 0 : 1)
  );
  const [scale] = useState(
    () => new Animated.Value(animateEntrance && !reducedMotion ? 0.92 : 1)
  );
  const [translateY] = useState(
    () => new Animated.Value(animateEntrance && !reducedMotion ? 6 : 0)
  );
  const [tapScale] = useState(() => new Animated.Value(1));
  const [hopY] = useState(() => new Animated.Value(0));
  const [moodScale] = useState(() => new Animated.Value(1));
  const [breathe] = useState(() => new Animated.Value(0));
  const [tailSway] = useState(() => new Animated.Value(0));

  const nativeDriver = Platform.OS !== 'web';

  // Entrance motion honoring reduced motion
  useEffect(() => {
    if (!animateEntrance) return;

    if (reducedMotion) {
      opacity.stopAnimation();
      scale.stopAnimation();
      translateY.stopAnimation();
      opacity.setValue(1);
      scale.setValue(1);
      translateY.setValue(0);
      return;
    }

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: nativeDriver,
      }),
      Animated.spring(scale, {
        toValue: 1,
        ...MOTION_SPRING.snappy,
        useNativeDriver: nativeDriver,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: nativeDriver,
      }),
    ]).start();
  }, [animateEntrance, reducedMotion, opacity, scale, translateY, nativeDriver]);

  // Small squash-and-settle when the mood changes
  useEffect(() => {
    if (prevMoodRef.current === mood) return;
    prevMoodRef.current = mood;

    if (reducedMotion) {
      moodScale.stopAnimation();
      moodScale.setValue(1);
      return;
    }

    moodScale.stopAnimation();
    moodScale.setValue(0.95);
    Animated.spring(moodScale, {
      toValue: 1,
      ...MOTION_SPRING.snappy,
      useNativeDriver: nativeDriver,
    }).start();
  }, [mood, reducedMotion, moodScale, nativeDriver]);

  // Breathing: a slow 3.4s in/out, the cue that something is alive
  useEffect(() => {
    if (!alive) {
      breathe.stopAnimation();
      breathe.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: nativeDriver,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: nativeDriver,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [alive, breathe, nativeDriver]);

  // Tail sway, tempo set by mood
  useEffect(() => {
    if (!alive) {
      tailSway.stopAnimation();
      tailSway.setValue(0);
      return;
    }
    const half = TAIL_TEMPO_MS[mood];
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(tailSway, {
          toValue: 1,
          duration: half,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: nativeDriver,
        }),
        Animated.timing(tailSway, {
          toValue: -1,
          duration: half,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: nativeDriver,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [alive, mood, tailSway, nativeDriver]);

  useEffect(() => {
    return () => {
      if (blinkTimerRef.current) {
        clearTimeout(blinkTimerRef.current);
      }
    };
  }, []);

  // Desktop cursor tracking (web only), gated on reduced motion
  useEffect(() => {
    if (
      !trackCursor ||
      reducedMotion ||
      Platform.OS !== 'web' ||
      typeof window === 'undefined'
    ) {
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;

    const handlePointerMove = (evt: PointerEvent) => {
      if (rafId !== null) return;
      const clientX = evt.clientX;
      const clientY = evt.clientY;

      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (cancelled) return;
        const node = containerRef.current as unknown as {
          getBoundingClientRect?: () => DOMRect;
        } | null;
        const rect = node?.getBoundingClientRect?.();
        if (!rect || rect.width === 0) return;

        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height * 0.44;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const angle = Math.atan2(dy, dx);
        const strength = Math.min(1, Math.hypot(dx, dy) / 280);
        setPointerGaze({
          x: Math.cos(angle) * strength,
          y: Math.sin(angle) * strength,
        });
      });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    return () => {
      cancelled = true;
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [trackCursor, reducedMotion]);

  const handleTap = () => {
    if (!interactive) return;
    setHappyBlink(true);
    tapFeedback();
    onInteract?.();

    if (!reducedMotion) {
      tapScale.stopAnimation();
      hopY.stopAnimation();

      Animated.parallel([
        Animated.sequence([
          Animated.timing(tapScale, {
            toValue: 0.92,
            duration: 85,
            easing: Easing.out(Easing.quad),
            useNativeDriver: nativeDriver,
          }),
          Animated.spring(tapScale, {
            toValue: 1,
            ...MOTION_SPRING.tactile,
            useNativeDriver: nativeDriver,
          }),
        ]),
        Animated.sequence([
          Animated.timing(hopY, {
            toValue: -Math.max(3, size * 0.06),
            duration: 110,
            easing: Easing.out(Easing.quad),
            useNativeDriver: nativeDriver,
          }),
          Animated.spring(hopY, {
            toValue: 0,
            ...MOTION_SPRING.tactile,
            useNativeDriver: nativeDriver,
          }),
        ]),
      ]).start();
    }

    if (blinkTimerRef.current) {
      clearTimeout(blinkTimerRef.current);
    }
    blinkTimerRef.current = setTimeout(() => {
      setHappyBlink(false);
    }, 1000);
  };

  // Neutral blacks that sit right on the system grays
  const furFill = isDark ? '#2C2C2E' : '#1C1C1E';
  const furStroke = isDark ? '#636366' : undefined;
  const innerEar = isDark ? '#48484A' : '#3A3A3C';
  const whisker = isDark ? '#7C7C80' : '#AEAEB2';
  const eyeWhite = '#FFFFFF';
  const pupilInk = '#1C1C1E';
  const coralNose = '#FF8C73';
  const shadowFill = isDark ? 'rgba(0, 0, 0, 0.5)' : 'rgba(0, 0, 0, 0.08)';
  const collarGreen = isDark ? '#30D158' : '#34C759';
  const collarOrange = isDark ? '#FF9F0A' : '#FF9500';
  const metaStroke = colors.textMuted;

  const effectiveMood: MascotMood =
    interactive && happyBlink && mood !== 'confused' ? 'celebrate' : mood;
  const gaze =
    trackCursor && pointerGaze && !reducedMotion ? pointerGaze : idleGaze;

  const renderTailStroke = (path: string) =>
    isDark ? (
      <>
        <Path d={path} fill="none" stroke={furStroke} strokeWidth={7.8} strokeLinecap="round" />
        <Path d={path} fill="none" stroke={furFill} strokeWidth={5} strokeLinecap="round" />
      </>
    ) : (
      <Path d={path} fill="none" stroke={furFill} strokeWidth={6} strokeLinecap="round" />
    );

  const renderWhiskers = () => (
    <>
      <Line x1="25" y1="45" x2="11" y2="43" stroke={whisker} strokeWidth={1.3} strokeLinecap="round" />
      <Line x1="25" y1="49" x2="12" y2="50" stroke={whisker} strokeWidth={1.3} strokeLinecap="round" />
      <Line x1="71" y1="45" x2="85" y2="43" stroke={whisker} strokeWidth={1.3} strokeLinecap="round" />
      <Line x1="71" y1="49" x2="84" y2="50" stroke={whisker} strokeWidth={1.3} strokeLinecap="round" />
    </>
  );

  const renderStandardEyes = (offsetX = 0, bigAlert = false) => {
    const rOuter = bigAlert ? 6.1 : 5.4;
    const rPupil = bigAlert ? 2.5 : 3.0;
    const lx = 38 + offsetX;
    const rx = 58 + offsetX;

    if (blinking) {
      return (
        <>
          <Path d={`M ${lx - 4.6} 40 Q ${lx} 42.6 ${lx + 4.6} 40`} fill="none" stroke={eyeWhite} strokeWidth={2.2} strokeLinecap="round" />
          <Path d={`M ${rx - 4.6} 40 Q ${rx} 42.6 ${rx + 4.6} 40`} fill="none" stroke={eyeWhite} strokeWidth={2.2} strokeLinecap="round" />
        </>
      );
    }

    const maxShift = rOuter - rPupil - 0.4;
    const base = offsetX > 0 ? 0.8 : 0;
    const gx = Math.max(-maxShift, Math.min(maxShift, base + gaze.x * maxShift));
    const gy = Math.max(-maxShift, Math.min(maxShift, gaze.y * maxShift * 0.7));
    return (
      <>
        <Circle cx={lx} cy="39.5" r={rOuter} fill={eyeWhite} />
        <Circle cx={lx + gx} cy={39.5 + gy} r={rPupil} fill={pupilInk} />
        <Circle cx={lx + 1.4 + gx * 0.55} cy={37.6 + gy * 0.55} r="1.35" fill={eyeWhite} />

        <Circle cx={rx} cy="39.5" r={rOuter} fill={eyeWhite} />
        <Circle cx={rx + gx} cy={39.5 + gy} r={rPupil} fill={pupilInk} />
        <Circle cx={rx + 1.4 + gx * 0.55} cy={37.6 + gy * 0.55} r="1.35" fill={eyeWhite} />
      </>
    );
  };

  const renderSeatedFace = (seatedMood: Exclude<MascotMood, 'chill'>) => {
    switch (seatedMood) {
      case 'calm':
        return (
          <>
            {renderStandardEyes(0, false)}
            <Circle cx="48" cy="45.2" r="1.9" fill={coralNose} />
            <Path d="M 45.2 48.2 Q 48 50.4 50.8 48.2" fill="none" stroke={eyeWhite} strokeWidth={1.5} strokeLinecap="round" />
          </>
        );
      case 'curious':
        return (
          <>
            {renderStandardEyes(1.2, false)}
            <Circle cx="49" cy="45.2" r="1.9" fill={coralNose} />
            <Path d="M 46.8 48.6 Q 49 49.6 51.2 48.6" fill="none" stroke={eyeWhite} strokeWidth={1.4} strokeLinecap="round" />
          </>
        );
      case 'alert':
        return (
          <>
            {renderStandardEyes(0, true)}
            <Circle cx="48" cy="45.2" r="1.9" fill={coralNose} />
            <Line x1="45.5" y1="49" x2="50.5" y2="49" stroke={eyeWhite} strokeWidth={1.7} strokeLinecap="round" />
          </>
        );
      case 'celebrate':
        return (
          <>
            <Path d="M 33 40.5 Q 38 34.5 43 40.5" fill="none" stroke={eyeWhite} strokeWidth={2.8} strokeLinecap="round" />
            <Path d="M 53 40.5 Q 58 34.5 63 40.5" fill="none" stroke={eyeWhite} strokeWidth={2.8} strokeLinecap="round" />
            <Circle cx="30" cy="45" r="2.6" fill={coralNose} opacity={0.75} />
            <Circle cx="66" cy="45" r="2.6" fill={coralNose} opacity={0.75} />
            <Circle cx="48" cy="44.8" r="1.8" fill={coralNose} />
            <Path d="M 44 48 Q 48 52 52 48" fill="none" stroke={eyeWhite} strokeWidth={2.1} strokeLinecap="round" />
          </>
        );
      case 'confused':
        return (
          <>
            {blinking ? (
              <Path d="M 33 40.5 Q 37.5 43 42 40.5" fill="none" stroke={eyeWhite} strokeWidth={2.2} strokeLinecap="round" />
            ) : (
              <>
                <Circle cx="37.5" cy="40" r="5.4" fill={eyeWhite} />
                <Circle cx="38" cy="40" r="2.8" fill={pupilInk} />
                <Circle cx="39.4" cy="38.2" r="1.2" fill={eyeWhite} />
              </>
            )}
            <Path d="M 53.5 34.5 Q 58.5 32.5 62.5 35" fill="none" stroke={eyeWhite} strokeWidth={1.8} strokeLinecap="round" />
            <Circle cx="58" cy="40" r="3.4" fill={eyeWhite} />
            <Circle cx="58" cy="40" r="1.8" fill={pupilInk} />
            <Circle cx="48" cy="45.5" r="1.8" fill={coralNose} />
            <Path d="M 45.5 49 Q 48 47.6 50.5 49" fill="none" stroke={eyeWhite} strokeWidth={1.6} strokeLinecap="round" />
          </>
        );
    }
  };

  const renderSeatedBody = () => {
    const seatedMood = effectiveMood as Exclude<MascotMood, 'chill'>;
    const headRotation =
      seatedMood === 'curious' ? -7 : seatedMood === 'confused' ? 8 : 0;
    const collarColor = seatedMood === 'alert' ? collarOrange : collarGreen;

    return (
      <>
        <Path d={SEATED_BODY_PATH} fill={furFill} stroke={furStroke} strokeWidth={isDark ? 1.5 : 0} strokeLinejoin="round" />

        {/* Tucked paws */}
        <Ellipse cx="41" cy="80.5" rx="3.5" ry="2.2" fill={innerEar} />
        <Ellipse cx="55" cy="80.5" rx="3.5" ry="2.2" fill={innerEar} />

        {/* Collar band + charm: green when all is well, orange when a charge is close */}
        <Path d="M 34 60.5 Q 48 65.5 62 60.5" fill="none" stroke={collarColor} strokeWidth={2.4} strokeLinecap="round" />
        <Circle cx="48" cy="66" r="3.8" fill={collarColor} />

        <G transform={headRotation ? `rotate(${headRotation} 48 44)` : undefined}>
          <Path d={SEATED_HEAD_PATH} fill={furFill} stroke={furStroke} strokeWidth={isDark ? 1.5 : 0} strokeLinejoin="round" />
          <Path d="M 27 28 L 26.5 18 L 35 24.5 Z" fill={innerEar} />
          <Path d="M 69 28 L 69.5 18 L 61 24.5 Z" fill={innerEar} />
          {renderWhiskers()}
          {renderSeatedFace(seatedMood)}
        </G>

        {seatedMood === 'alert' ? (
          <>
            <Line x1="83" y1="14" x2="83" y2="25" stroke={collarOrange} strokeWidth={3.2} strokeLinecap="round" />
            <Circle cx="83" cy="30.5" r="2.1" fill={collarOrange} />
          </>
        ) : null}

        {seatedMood === 'celebrate' ? (
          <>
            <Line x1="13" y1="20" x2="13" y2="28" stroke={collarGreen} strokeWidth={2.4} strokeLinecap="round" />
            <Line x1="9" y1="24" x2="17" y2="24" stroke={collarGreen} strokeWidth={2.4} strokeLinecap="round" />
            <Line x1="83" y1="15" x2="83" y2="23" stroke={collarGreen} strokeWidth={2.4} strokeLinecap="round" />
            <Line x1="79" y1="19" x2="87" y2="19" stroke={collarGreen} strokeWidth={2.4} strokeLinecap="round" />
          </>
        ) : null}

        {seatedMood === 'confused' ? (
          <>
            <Path d="M 79 19.5 A 3.8 3.8 0 1 1 83.8 23.2 C 83 24.4 82 25.2 82 27" fill="none" stroke={metaStroke} strokeWidth={2.5} strokeLinecap="round" />
            <Circle cx="82" cy="31.8" r="1.7" fill={metaStroke} />
          </>
        ) : null}
      </>
    );
  };

  const renderChillBody = () => (
    <>
      <Path d={CHILL_BODY_PATH} fill={furFill} stroke={furStroke} strokeWidth={isDark ? 1.5 : 0} strokeLinejoin="round" />
      <Path d={CHILL_HEAD_PATH} fill={furFill} stroke={furStroke} strokeWidth={isDark ? 1.5 : 0} strokeLinejoin="round" />
      {/* Peaceful closed eyes */}
      <Path d="M 25.5 63.5 Q 29 67.2 32.5 63.5" fill="none" stroke={eyeWhite} strokeWidth={2.3} strokeLinecap="round" />
      <Path d="M 38.5 63.5 Q 42 67.2 45.5 63.5" fill="none" stroke={eyeWhite} strokeWidth={2.3} strokeLinecap="round" />
      <Circle cx="35.5" cy="68.5" r="1.7" fill={coralNose} />
      <Circle cx="53.5" cy="76" r="3.4" fill={collarGreen} />
      <Path d="M 67 34 H 76 L 67 43 H 76" fill="none" stroke={metaStroke} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
    </>
  );

  const decorativeProps =
    Platform.OS === 'web'
      ? ({ 'aria-hidden': true } as const)
      : ({
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants' as const,
        } as const);

  const isChill = effectiveMood === 'chill';
  const tailPath = isChill
    ? CHILL_TAIL_PATH
    : TAIL_PATHS[effectiveMood as Exclude<MascotMood, 'chill'>];
  const tailRoot = isChill ? CHILL_TAIL_ROOT : SEATED_TAIL_ROOT;

  // Rotate the tail layer around its root: translate to pivot, rotate, translate back.
  const pivotX = (tailRoot.x / VIEWBOX - 0.5) * size;
  const pivotY = (tailRoot.y / VIEWBOX - 0.5) * size;
  const tailRotate = tailSway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-7deg', '9deg'],
  });

  // Breathing scales from the floor up so Trak never floats off its shadow.
  const breatheScaleY = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] });
  const breatheLift = breathe.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.012] });

  const combinedScale = Animated.multiply(Animated.multiply(scale, tapScale), moodScale);
  const combinedY = Animated.add(translateY, hopY);

  const animatedWrapper = (
    <View ref={containerRef} collapsable={false}>
      <Animated.View
        style={{
          width: size,
          height: size,
          opacity,
          transform: [{ scale: combinedScale }, { translateY: combinedY }],
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 96 96" style={StyleSheet.absoluteFill} {...decorativeProps}>
          <Ellipse cx="48" cy="84" rx={isChill ? 28 : 25} ry="4.5" fill={shadowFill} />
        </Svg>

        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                { translateX: pivotX },
                { translateY: pivotY },
                { rotate: tailRotate },
                { translateX: -pivotX },
                { translateY: -pivotY },
              ],
            },
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 96 96" {...decorativeProps}>
            {renderTailStroke(tailPath)}
          </Svg>
        </Animated.View>

        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transform: [{ translateY: breatheLift }, { scaleY: breatheScaleY }] },
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 96 96" {...decorativeProps}>
            {isChill ? renderChillBody() : renderSeatedBody()}
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );

  if (interactive) {
    const hitMin = Math.max(44, size);
    return (
      <View style={styles.interactiveWrap}>
        <Pressable
          onPress={handleTap}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Trak, the Subtrak cat"
          accessibilityHint="Plays a short animation"
          style={[styles.pressable, { minWidth: hitMin, minHeight: hitMin }]}
        >
          {animatedWrapper}
        </Pressable>
        {showCue ? (
          <Text
            style={[
              styles.cueText,
              {
                color:
                  effectiveMood === 'alert'
                    ? colors.warning
                    : happyBlink || effectiveMood === 'celebrate'
                    ? colors.accentDark
                    : colors.textSecondary,
              },
            ]}
          >
            {cueText ?? (happyBlink ? 'Purr. Watching your bills.' : 'Say hi to Trak')}
          </Text>
        ) : null}
      </View>
    );
  }

  return animatedWrapper;
}

const styles = StyleSheet.create({
  interactiveWrap: {
    alignItems: 'center',
    gap: 4,
  },
  pressable: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cueText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
