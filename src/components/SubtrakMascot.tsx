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
import { MOTION_SPRING, useReducedMotion } from '../theme/motion';
import { useTheme } from '../theme/theme';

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
}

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

export function SubtrakMascot({
  mood,
  size = 64,
  interactive = false,
  animateEntrance = false,
  showCue = false,
  onInteract,
  cueText,
  trackCursor = false,
}: SubtrakMascotProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();

  const [happyBlink, setHappyBlink] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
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

  // Entrance motion honoring `useReducedMotion`
  useEffect(() => {
    if (!animateEntrance) return;
    const nativeDriver = Platform.OS !== 'web';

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
  }, [animateEntrance, reducedMotion, opacity, scale, translateY]);

  // Subtle interruptible micro-settle when mood shifts (effect-only ref read)
  useEffect(() => {
    if (prevMoodRef.current === mood) return;
    prevMoodRef.current = mood;

    if (reducedMotion) {
      moodScale.stopAnimation();
      moodScale.setValue(1);
      return;
    }

    const nativeDriver = Platform.OS !== 'web';
    moodScale.stopAnimation();
    moodScale.setValue(0.95);
    Animated.spring(moodScale, {
      toValue: 1,
      ...MOTION_SPRING.snappy,
      useNativeDriver: nativeDriver,
    }).start();
  }, [mood, reducedMotion, moodScale]);

  useEffect(() => {
    return () => {
      if (blinkTimerRef.current) {
        clearTimeout(blinkTimerRef.current);
      }
    };
  }, []);

  // Desktop cursor tracking cleanly gated on `!reducedMotion`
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
        const gx = Math.cos(angle) * strength * 2.0;
        const gy = Math.sin(angle) * strength * 1.35;
        setGaze({ x: gx, y: gy });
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
    onInteract?.();

    if (!reducedMotion) {
      const nativeDriver = Platform.OS !== 'web';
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
            toValue: -3,
            duration: 95,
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

  const furFill = isDark ? '#272623' : '#181715';
  const furStroke = isDark ? '#66635C' : undefined;
  const innerEar = isDark ? '#3D3B36' : '#2C2A27';
  const eyeWhite = '#FFFFFF';
  const pupilInk = '#181715';
  const coralNose = '#FF8C73';
  const shadowFill = isDark ? 'rgba(0, 0, 0, 0.36)' : 'rgba(23, 19, 14, 0.10)';
  const collarEmerald = isDark ? '#10C97E' : '#009E60';
  const collarAmber = isDark ? '#FFB020' : '#D96B00';
  const metaStroke = colors.textMuted;

  const effectiveMood: MascotMood =
    interactive && happyBlink && mood !== 'confused' ? 'celebrate' : mood;
  const activeGaze = reducedMotion ? { x: 0, y: 0 } : gaze;

  const renderTail = (path: string) => {
    if (isDark) {
      return (
        <Path
          d={path}
          fill="none"
          stroke="#66635C"
          strokeWidth={7.8}
          strokeLinecap="round"
        />
      );
    }
    return (
      <Path
        d={path}
        fill="none"
        stroke={furFill}
        strokeWidth={6}
        strokeLinecap="round"
      />
    );
  };

  const renderStandardEyes = (offsetX = 0, bigAlert = false) => {
    const rOuter = bigAlert ? 6.1 : 5.4;
    const rPupil = bigAlert ? 2.5 : 3.0;
    const lx = 38 + offsetX;
    const rx = 58 + offsetX;
    const gx = trackCursor ? activeGaze.x : offsetX > 0 ? 0.8 : 0;
    const gy = trackCursor ? activeGaze.y : 0;
    return (
      <>
        <Circle cx={lx} cy="39.5" r={rOuter} fill={eyeWhite} />
        <Circle cx={lx + gx} cy={39.5 + gy} r={rPupil} fill={pupilInk} />
        <Circle
          cx={lx + 1.4 + gx * 0.55}
          cy={37.6 + gy * 0.55}
          r="1.35"
          fill={eyeWhite}
        />

        <Circle cx={rx} cy="39.5" r={rOuter} fill={eyeWhite} />
        <Circle cx={rx + gx} cy={39.5 + gy} r={rPupil} fill={pupilInk} />
        <Circle
          cx={rx + 1.4 + gx * 0.55}
          cy={37.6 + gy * 0.55}
          r="1.35"
          fill={eyeWhite}
        />
      </>
    );
  };

  const renderSeatedIllustration = () => {
    const seatedMood = effectiveMood as Exclude<MascotMood, 'chill'>;
    const tailPath = TAIL_PATHS[seatedMood];
    const headRotation =
      seatedMood === 'curious' ? -7 : seatedMood === 'confused' ? 8 : 0;
    const collarColor = seatedMood === 'alert' ? collarAmber : collarEmerald;

    return (
      <>
        <Ellipse cx="48" cy="84" rx="25" ry="4.5" fill={shadowFill} />

        {renderTail(tailPath)}

        {/* Chubby rounded torso */}
        <Path
          d={SEATED_BODY_PATH}
          fill={furFill}
          stroke={furStroke}
          strokeWidth={isDark ? 1.5 : 0}
          strokeLinejoin="round"
        />

        {isDark ? (
          <Path
            d={tailPath}
            fill="none"
            stroke={furFill}
            strokeWidth={5}
            strokeLinecap="round"
          />
        ) : null}

        {/* Subtle tucked paw pads / dividers */}
        <Ellipse cx="41" cy="80.5" rx="3.5" ry="2.2" fill={innerEar} />
        <Ellipse cx="55" cy="80.5" rx="3.5" ry="2.2" fill={innerEar} />

        {/* Collar ring + semantic charm */}
        <Circle cx="48" cy="65" r="4.2" fill={collarColor} />

        {/* Expressive Tilting Head */}
        <G
          transform={
            headRotation ? `rotate(${headRotation} 48 44)` : undefined
          }
        >
          <Path
            d={SEATED_HEAD_PATH}
            fill={furFill}
            stroke={furStroke}
            strokeWidth={isDark ? 1.5 : 0}
            strokeLinejoin="round"
          />

          {/* Soft inner ears */}
          <Path d="M 27 28 L 26.5 18 L 35 24.5 Z" fill={innerEar} />
          <Path d="M 69 28 L 69.5 18 L 61 24.5 Z" fill={innerEar} />

          {seatedMood === 'calm' ? (
            <>
              {renderStandardEyes(0, false)}
              <Circle cx="48" cy="45.2" r="1.9" fill={coralNose} />
              <Path
                d="M 45.2 48.2 Q 48 50.4 50.8 48.2"
                fill="none"
                stroke={eyeWhite}
                strokeWidth={1.5}
                strokeLinecap="round"
              />
            </>
          ) : null}

          {seatedMood === 'curious' ? (
            <>
              {renderStandardEyes(1.2, false)}
              <Circle cx="49" cy="45.2" r="1.9" fill={coralNose} />
            </>
          ) : null}

          {seatedMood === 'alert' ? (
            <>
              {renderStandardEyes(0, true)}
              <Circle cx="48" cy="45.2" r="1.9" fill={coralNose} />
              <Line
                x1="45.5"
                y1="49"
                x2="50.5"
                y2="49"
                stroke={eyeWhite}
                strokeWidth={1.7}
                strokeLinecap="round"
              />
            </>
          ) : null}

          {seatedMood === 'celebrate' ? (
            <>
              <Path
                d="M 33 40.5 Q 38 34.5 43 40.5"
                fill="none"
                stroke={eyeWhite}
                strokeWidth={2.8}
                strokeLinecap="round"
              />
              <Path
                d="M 53 40.5 Q 58 34.5 63 40.5"
                fill="none"
                stroke={eyeWhite}
                strokeWidth={2.8}
                strokeLinecap="round"
              />
              <Circle cx="30" cy="45" r="2.6" fill={coralNose} opacity={0.75} />
              <Circle cx="66" cy="45" r="2.6" fill={coralNose} opacity={0.75} />
              <Circle cx="48" cy="44.8" r="1.8" fill={coralNose} />
              <Path
                d="M 44 48 Q 48 52 52 48"
                fill="none"
                stroke={eyeWhite}
                strokeWidth={2.1}
                strokeLinecap="round"
              />
            </>
          ) : null}

          {seatedMood === 'confused' ? (
            <>
              <Circle cx="37.5" cy="40" r="5.4" fill={eyeWhite} />
              <Circle cx="38" cy="40" r="2.8" fill={pupilInk} />
              <Circle cx="39.4" cy="38.2" r="1.2" fill={eyeWhite} />

              <Path
                d="M 53.5 34.5 Q 58.5 32.5 62.5 35"
                fill="none"
                stroke={eyeWhite}
                strokeWidth={1.8}
                strokeLinecap="round"
              />
              <Circle cx="58" cy="40" r="3.4" fill={eyeWhite} />
              <Circle cx="58" cy="40" r="1.8" fill={pupilInk} />

              <Circle cx="48" cy="45.5" r="1.8" fill={coralNose} />
              <Path
                d="M 45.5 49 Q 48 47.6 50.5 49"
                fill="none"
                stroke={eyeWhite}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            </>
          ) : null}
        </G>

        {/* Minimal tactile mood cues */}
        {seatedMood === 'alert' ? (
          <>
            <Line
              x1="83"
              y1="14"
              x2="83"
              y2="25"
              stroke={collarAmber}
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            <Circle cx="83" cy="30.5" r="2.1" fill={collarAmber} />
          </>
        ) : null}

        {seatedMood === 'celebrate' ? (
          <>
            <Line
              x1="13"
              y1="20"
              x2="13"
              y2="28"
              stroke={collarEmerald}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Line
              x1="9"
              y1="24"
              x2="17"
              y2="24"
              stroke={collarEmerald}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Line
              x1="83"
              y1="15"
              x2="83"
              y2="23"
              stroke={collarEmerald}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Line
              x1="79"
              y1="19"
              x2="87"
              y2="19"
              stroke={collarEmerald}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
          </>
        ) : null}

        {seatedMood === 'confused' ? (
          <>
            <Path
              d="M 79 19.5 A 3.8 3.8 0 1 1 83.8 23.2 C 83 24.4 82 25.2 82 27"
              fill="none"
              stroke={metaStroke}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <Circle cx="82" cy="31.8" r="1.7" fill={metaStroke} />
          </>
        ) : null}
      </>
    );
  };

  const renderChillIllustration = () => {
    const chillTail = 'M 69 80 C 80 80 83 71 75 66';

    return (
      <>
        <Ellipse cx="48" cy="84" rx="28" ry="4.5" fill={shadowFill} />

        {renderTail(chillTail)}

        <Path
          d={CHILL_BODY_PATH}
          fill={furFill}
          stroke={furStroke}
          strokeWidth={isDark ? 1.5 : 0}
          strokeLinejoin="round"
        />

        {isDark ? (
          <Path
            d={chillTail}
            fill="none"
            stroke={furFill}
            strokeWidth={5}
            strokeLinecap="round"
          />
        ) : null}

        <Path
          d={CHILL_HEAD_PATH}
          fill={furFill}
          stroke={furStroke}
          strokeWidth={isDark ? 1.5 : 0}
          strokeLinejoin="round"
        />

        {/* Peaceful closed eyes & blush */}
        <Path
          d="M 25.5 63.5 Q 29 67.2 32.5 63.5"
          fill="none"
          stroke={eyeWhite}
          strokeWidth={2.3}
          strokeLinecap="round"
        />
        <Path
          d="M 38.5 63.5 Q 42 67.2 45.5 63.5"
          fill="none"
          stroke={eyeWhite}
          strokeWidth={2.3}
          strokeLinecap="round"
        />
        <Circle cx="35.5" cy="68.5" r="1.7" fill={coralNose} />

        {/* Collar emerald charm */}
        <Circle cx="53.5" cy="76" r="3.6" fill={collarEmerald} />

        {/* Crisp sleeping z */}
        <Path
          d="M 67 34 H 76 L 67 43 H 76"
          fill="none"
          stroke={metaStroke}
          strokeWidth={2.1}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    );
  };

  const decorativeProps =
    Platform.OS === 'web'
      ? ({ 'aria-hidden': true } as const)
      : ({
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants' as const,
        } as const);

  const svg = (
    <Svg width={size} height={size} viewBox="0 0 96 96" {...decorativeProps}>
      {effectiveMood === 'chill'
        ? renderChillIllustration()
        : renderSeatedIllustration()}
    </Svg>
  );

  const combinedScale = Animated.multiply(
    Animated.multiply(scale, tapScale),
    moodScale
  );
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
        {svg}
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
          accessibilityLabel="Tap Trak the Subtrak cat"
          style={[
            styles.pressable,
            { minWidth: hitMin, minHeight: hitMin },
          ]}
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
            {cueText ?? (happyBlink ? 'purr~ watching your bills' : '↗ tap Trak')}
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
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
});
