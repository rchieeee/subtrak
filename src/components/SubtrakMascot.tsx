import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Line, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { impactFeedback, tapFeedback } from '../lib/haptics';
import { playTrakSound, preloadTrakSounds, startPurr, stopPurr, warmUpTrakSounds } from '../lib/trakSound';
import { FRESH_STREAK, nextChirp } from '../lib/trakVoice';
import { useReducedMotion } from '../theme/motion';
import { useTheme } from '../theme/theme';
import {
  FEET_Y,
  LYING_BODY,
  LYING_HEAD,
  MOOD_POSES,
  SEATED_BODY,
  SEATED_FACE,
  TAIL_PATHS,
  originOf,
  splitTail,
  type TailPose,
  type TailSplit,
  type TrakMood,
} from './trak/geometry';
import { BREATHE, EASE_OUT, GRAVITY, POP, SPRING, bob, floatUp, swing } from './trak/motion';
import { OUTLINE, trakPalette, type TrakPalette } from './trak/palette';
import { DECORATIVE, TrakHead } from './trak/TrakHead';
import { useAppActive, usePointerGaze, useTrakLife } from './trak/useTrakLife';

export type MascotMood = TrakMood;

interface SubtrakMascotProps {
  mood: MascotMood;
  size?: number;
  /** Tap to make him hop, hold to pet him, tap a sleeping Trak to wake him. */
  interactive?: boolean;
  animateEntrance?: boolean;
  onInteract?: () => void;
  /** Called once for each pet: a tap, or the start of a hold. */
  onPet?: () => void;
  /** Change this number to make him cheer: two hops and his happy trill. */
  cheerKey?: number;
  /** On the web, his eyes follow the pointer. */
  trackCursor?: boolean;
  /**
   * Idle life: breathing, tail, blinks, glances, ear flicks. Defaults on for
   * sizes ≥ 30, where the motion is visible. Always off under reduced motion.
   */
  idle?: boolean;
}

const BOX = { w: 96, h: 96 };
const FEET = originOf({ x: 48, y: FEET_Y }, BOX);
const SHADOW_ORIGIN = originOf({ x: 48, y: 84 }, BOX);
const TAILS = Object.fromEntries(
  (Object.keys(TAIL_PATHS) as TailPose[]).map((pose) => [pose, splitTail(TAIL_PATHS[pose])])
) as Record<TailPose, TailSplit>;

/** How long a woken Trak stays up before curling back to sleep. */
const AWAKE_MS = 7000;

export function SubtrakMascot({
  mood,
  size = 64,
  interactive = false,
  animateEntrance = false,
  onInteract,
  onPet,
  cheerKey,
  trackCursor = false,
  idle,
}: SubtrakMascotProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const appActive = useAppActive();
  const alive = (idle ?? size >= 30) && !reducedMotion && appActive;
  const palette = trakPalette(isDark, colors.textMuted);

  const [happy, setHappy] = useState(false);
  const [petting, setPetting] = useState(false);
  const [awake, setAwake] = useState(false);
  const happyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cheerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const purring = useRef(false);
  const streak = useRef(FRESH_STREAK);
  const rootRef = useRef<React.ComponentRef<typeof View>>(null);

  const sleeping = mood === 'chill' && !awake;
  const shown: TrakMood =
    petting || happy
      ? mood === 'confused'
        ? 'confused'
        : 'celebrate'
      : sleeping
        ? 'chill'
        : mood === 'chill'
          ? 'calm'
          : mood;
  const pose = MOOD_POSES[shown];
  const lying = shown === 'chill';

  const life = useTrakLife({
    enabled: alive,
    rest: { tilt: pose.tilt, earL: pose.ears.left, earR: pose.ears.right },
    eyesOpen: pose.face === 'open' || pose.face === 'confused',
  });
  usePointerGaze(rootRef, life, {
    enabled: alive && (trackCursor || interactive) && !lying,
    eyes: { x: 0.5, y: 0.41 },
    reach: 280,
  });

  const unit = size / BOX.w;
  const hop = useSharedValue(0);
  const sx = useSharedValue(1);
  const sy = useSharedValue(1);
  const purr = useSharedValue(1);
  const enter = useSharedValue(animateEntrance ? 0 : 1);

  /** A hop: stretch on take-off, squash on landing, jiggle to rest. */
  const hopUp = (height: number, withHaptic: boolean) => {
    const land = () => {
      if (withHaptic) impactFeedback();
    };
    hop.set(
      withSequence(
        withTiming(-height, { duration: 190, easing: EASE_OUT }),
        withTiming(0, { duration: 170, easing: GRAVITY }, (finished) => {
          if (finished) scheduleOnRN(land);
        })
      )
    );
    sy.set(
      withSequence(
        withTiming(1.08, { duration: 110, easing: EASE_OUT }),
        withTiming(1, { duration: 80 }),
        withTiming(1.02, { duration: 170 }),
        withTiming(0.9, { duration: 60 }),
        withSpring(1, SPRING.land)
      )
    );
    sx.set(
      withSequence(
        withTiming(0.95, { duration: 110, easing: EASE_OUT }),
        withTiming(1, { duration: 80 }),
        withTiming(0.99, { duration: 170 }),
        withTiming(1.08, { duration: 60 }),
        withSpring(1, SPRING.land)
      )
    );
  };

  // Arrive once; a celebrating Trak arrives with two happy hops.
  const entered = useRef(false);
  useEffect(() => {
    if (!animateEntrance) return;
    if (!alive) {
      entered.current = true;
      enter.set(1);
      return;
    }
    if (entered.current) return;
    entered.current = true;
    enter.set(withSpring(1, SPRING.enter));
    if (mood === 'celebrate') {
      cheerTimer.current = setTimeout(() => {
        hopUp(size * 0.14, false);
        cheerTimer.current = setTimeout(() => hopUp(size * 0.09, false), 430);
      }, 160);
    }
    // hopUp only touches shared values; running this once on mount is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animateEntrance, alive]);

  useEffect(() => {
    return () => {
      for (const timer of [happyTimer, sleepTimer, cheerTimer]) {
        if (timer.current) clearTimeout(timer.current);
      }
      if (purring.current) stopPurr();
    };
  }, []);

  const restart = (
    timer: React.RefObject<ReturnType<typeof setTimeout> | null>,
    fn: () => void,
    ms: number
  ) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  };

  // A cheer asked for from outside (a pet milestone): it waits for the tap's
  // own hop to land, then two happy hops with his trill.
  const lastCheer = useRef(cheerKey);
  useEffect(() => {
    if (cheerKey === undefined || cheerKey === lastCheer.current) return;
    lastCheer.current = cheerKey;
    restart(
      cheerTimer,
      () => {
        playTrakSound('cheer');
        setHappy(true);
        restart(happyTimer, () => setHappy(false), 1300);
        if (!alive) return;
        hopUp(size * 0.14, false);
        cheerTimer.current = setTimeout(() => hopUp(size * 0.09, true), 430);
      },
      380
    );
    // hopUp and restart only touch refs and shared values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cheerKey]);

  const wake = () => {
    setAwake(true);
    tapFeedback();
    restart(sleepTimer, () => setAwake(false), AWAKE_MS);
    if (!alive) return;
    // A big stretch, then settle.
    sy.set(withSequence(withTiming(1.12, { duration: 200, easing: EASE_OUT }), withSpring(1, SPRING.land)));
    sx.set(withSequence(withTiming(0.93, { duration: 200, easing: EASE_OUT }), withSpring(1, SPRING.land)));
    life.blinkNow();
  };

  const handlePressIn = (event: GestureResponderEvent) => {
    warmUpTrakSounds();
    if (!alive) return;
    // Anticipation: he crouches the instant a finger lands, and looks at it.
    sx.set(withTiming(1.05, { duration: 90, easing: EASE_OUT }));
    sy.set(withTiming(0.92, { duration: 90, easing: EASE_OUT }));
    const { locationX, locationY } = event.nativeEvent;
    if (!lying && Number.isFinite(locationX) && Number.isFinite(locationY)) {
      life.lookToward(locationX - size * 0.5, locationY - size * 0.41, size * 0.6, 'saccade');
      life.hold(1500);
    }
  };

  const handlePressOut = () => {
    if (purring.current) {
      purring.current = false;
      stopPurr();
    }
    if (petting) {
      setPetting(false);
      purr.set(withTiming(1, { duration: 160 }));
    }
    if (!alive) return;
    sx.set(withSpring(1, SPRING.settle));
    sy.set(withSpring(1, SPRING.settle));
  };

  const handlePress = () => {
    onInteract?.();
    onPet?.();
    if (sleeping) {
      wake();
      playTrakSound('wake');
      return;
    }
    const chirp = nextChirp(streak.current, Date.now());
    streak.current = chirp.streak;
    playTrakSound('chirp', { pitch: chirp.pitch });
    setHappy(true);
    restart(happyTimer, () => setHappy(false), 1100);
    if (mood === 'chill') restart(sleepTimer, () => setAwake(false), AWAKE_MS);
    if (alive) hopUp(size * 0.16, true);
    else tapFeedback();
  };

  const handleLongPress = () => {
    if (mood === 'chill') {
      setAwake(true);
      restart(sleepTimer, () => setAwake(false), AWAKE_MS);
    }
    setPetting(true);
    purring.current = true;
    startPurr();
    onPet?.();
    tapFeedback();
    if (alive) {
      // Purring: a fine, quick tremble.
      purr.set(
        withRepeat(
          withSequence(withTiming(1.014, { duration: 85 }), withTiming(1, { duration: 85 })),
          -1
        )
      );
    }
  };

  const enterStyle = useAnimatedStyle(() => {
    const t = enter.get();
    return {
      opacity: Math.min(1, t * 1.6),
      transform: [{ translateY: (1 - t) * 6 }, { scale: 0.92 + 0.08 * t }],
    };
  });
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: hop.get() }, { scaleX: sx.get() }, { scaleY: sy.get() }],
  }));
  const purrStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: purr.get() }],
  }));
  const shadowStyle = useAnimatedStyle(() => {
    const lift = Math.min(1, Math.max(0, -hop.get() / (size * 0.16)));
    return {
      opacity: 1 - lift * 0.45,
      transform: [{ scaleX: (1 - lift * 0.3) * sx.get() }],
    };
  });

  const loop = (durationMs: number, delayMs = 0) =>
    ({
      animationDuration: `${durationMs}ms`,
      animationDelay: `${delayMs}ms`,
      animationDirection: 'alternate',
      animationIterationCount: 'infinite',
      animationTimingFunction: 'ease-in-out',
    }) as const;

  const tail = TAILS[lying ? 'lying' : (shown as Exclude<TailPose, 'lying'>)];
  const [swingFrom, swingTo] = pose.tailSwing;

  const drawing = (
    <View ref={rootRef} collapsable={false} style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, enterStyle]}>
        {/* Shadow on the ground: shrinks while he is in the air */}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { transformOrigin: SHADOW_ORIGIN }, shadowStyle]}
        >
          <Svg width={size} height={size} viewBox="0 0 96 96" {...DECORATIVE}>
            <Ellipse cx="48" cy="84" rx={lying ? 28 : 25} ry="4.5" fill={palette.shadow} />
          </Svg>
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { transformOrigin: FEET }, bodyStyle]}
        >
          <Tail
            tail={tail}
            size={size}
            palette={palette}
            base={alive ? { animationName: swing(swingFrom, swingTo), ...loop(pose.tailMs) } : null}
            tip={
              alive
                ? {
                    animationName: swing(swingFrom * 1.5, swingTo * 1.5),
                    ...loop(pose.tailMs, Math.round(pose.tailMs * 0.22)),
                  }
                : null
            }
          />

          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { transformOrigin: FEET },
              alive ? { animationName: BREATHE, ...loop(pose.breathMs) } : null,
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { transformOrigin: FEET }, purrStyle]}
            >
              <Svg width={size} height={size} viewBox="0 0 96 96" style={StyleSheet.absoluteFill} {...DECORATIVE}>
                {lying ? (
                  <>
                    <Path
                      d={LYING_BODY}
                      fill={palette.fur}
                      stroke={palette.furStroke}
                      strokeWidth={palette.furStroke ? OUTLINE : 0}
                      strokeLinejoin="round"
                    />
                    <Circle cx="53.5" cy="76" r="3.4" fill={palette.green} />
                  </>
                ) : (
                  <>
                    <Path
                      d={SEATED_BODY}
                      fill={palette.fur}
                      stroke={palette.furStroke}
                      strokeWidth={palette.furStroke ? OUTLINE : 0}
                      strokeLinejoin="round"
                    />
                    {/* Tucked paws */}
                    <Ellipse cx="41" cy="80.5" rx="3.5" ry="2.2" fill={palette.innerEar} />
                    <Ellipse cx="55" cy="80.5" rx="3.5" ry="2.2" fill={palette.innerEar} />
                    {/* Collar: green when all is well, orange when a charge is close */}
                    <Path
                      d="M 34 60.5 Q 48 65.5 62 60.5"
                      fill="none"
                      stroke={shown === 'alert' ? palette.orange : palette.green}
                      strokeWidth={2.4}
                      strokeLinecap="round"
                    />
                    <Circle cx="48" cy="66" r="3.8" fill={shown === 'alert' ? palette.orange : palette.green} />
                  </>
                )}
              </Svg>

              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  lying
                    ? {
                        transform: [
                          { translateX: LYING_HEAD.x * unit },
                          { translateY: LYING_HEAD.y * unit },
                          { rotate: `${LYING_HEAD.rotate}deg` },
                          { scale: LYING_HEAD.scale },
                        ],
                      }
                    : null,
                ]}
              >
                <TrakHead face={SEATED_FACE} width={size} height={size} mood={shown} palette={palette} life={life} />
              </View>
            </Animated.View>
          </Animated.View>

          <Marks mood={shown} size={size} palette={palette} alive={alive} />
        </Animated.View>
      </Animated.View>
    </View>
  );

  if (!interactive) return drawing;

  return (
    <Pressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      onLongPress={handleLongPress}
      onHoverIn={preloadTrakSounds}
      delayLongPress={420}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={sleeping ? 'Trak, asleep' : 'Trak, the Subtrak cat'}
      accessibilityHint={sleeping ? 'Wakes him up' : 'Makes him hop. Hold to pet him.'}
      style={[styles.pressable, { minWidth: Math.max(44, size), minHeight: Math.max(44, size) }]}
    >
      {drawing}
    </Pressable>
  );
}

type LoopStyle = Record<string, unknown> | null;

/**
 * The tail in two pieces: the tip swings a beat behind the base, so it moves
 * as a wave. In dark mode the outline is its own layer under the fur, driven
 * by the same loops, so the joint never shows.
 */
function Tail({
  tail,
  size,
  palette,
  base,
  tip,
}: {
  tail: TailSplit;
  size: number;
  palette: TrakPalette;
  base: LoopStyle;
  tip: LoopStyle;
}) {
  const rootOrigin = originOf(tail.root, BOX);
  const jointOrigin = originOf(tail.joint, BOX);

  const strokeLayer = (color: string, width: number) => (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transformOrigin: rootOrigin }, base]}
    >
      <Svg width={size} height={size} viewBox="0 0 96 96" style={StyleSheet.absoluteFill} {...DECORATIVE}>
        <Path d={tail.base} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" />
      </Svg>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { transformOrigin: jointOrigin }, tip]}
      >
        <Svg width={size} height={size} viewBox="0 0 96 96" style={StyleSheet.absoluteFill} {...DECORATIVE}>
          <Path d={tail.tip} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" />
        </Svg>
      </Animated.View>
    </Animated.View>
  );

  return palette.furStroke ? (
    <>
      {strokeLayer(palette.furStroke, 7.8)}
      {strokeLayer(palette.fur, 5)}
    </>
  ) : (
    strokeLayer(palette.fur, 6)
  );
}

/** The little signs above his head: ! (a charge is close), + (a win), ? and z. */
function Marks({
  mood,
  size,
  palette,
  alive,
}: {
  mood: TrakMood;
  size: number;
  palette: TrakPalette;
  alive: boolean;
}) {
  const pop = (delayMs: number) =>
    alive
      ? ({
          animationName: POP,
          animationDuration: '420ms',
          animationDelay: `${delayMs}ms`,
          animationFillMode: 'both',
          animationTimingFunction: 'ease-out',
        } as const)
      : null;

  const layer = (key: string, origin: { x: number; y: number }, motion: LoopStyle, children: React.ReactNode) => (
    <Animated.View
      key={key}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transformOrigin: originOf(origin, BOX) }, motion]}
    >
      <Svg width={size} height={size} viewBox="0 0 96 96" style={StyleSheet.absoluteFill} {...DECORATIVE}>
        {children}
      </Svg>
    </Animated.View>
  );

  switch (mood) {
    case 'alert':
      return layer(
        'alert',
        { x: 83, y: 31 },
        pop(0),
        <>
          <Line x1="83" y1="14" x2="83" y2="25" stroke={palette.orange} strokeWidth={3.2} strokeLinecap="round" />
          <Circle cx="83" cy="30.5" r="2.1" fill={palette.orange} />
        </>
      );
    case 'celebrate':
      return (
        <>
          {layer(
            'spark-left',
            { x: 13, y: 24 },
            pop(40),
            <>
              <Line x1="13" y1="20" x2="13" y2="28" stroke={palette.green} strokeWidth={2.4} strokeLinecap="round" />
              <Line x1="9" y1="24" x2="17" y2="24" stroke={palette.green} strokeWidth={2.4} strokeLinecap="round" />
            </>
          )}
          {layer(
            'spark-right',
            { x: 83, y: 19 },
            pop(130),
            <>
              <Line x1="83" y1="15" x2="83" y2="23" stroke={palette.green} strokeWidth={2.4} strokeLinecap="round" />
              <Line x1="79" y1="19" x2="87" y2="19" stroke={palette.green} strokeWidth={2.4} strokeLinecap="round" />
            </>
          )}
        </>
      );
    case 'confused':
      return layer(
        'confused',
        { x: 82, y: 25 },
        alive
          ? {
              animationName: bob(size * 0.025),
              animationDuration: '1400ms',
              animationDirection: 'alternate',
              animationIterationCount: 'infinite',
              animationTimingFunction: 'ease-in-out',
            }
          : null,
        <>
          <Path
            d="M 79 19.5 A 3.8 3.8 0 1 1 83.8 23.2 C 83 24.4 82 25.2 82 27"
            fill="none"
            stroke={palette.meta}
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Circle cx="82" cy="31.8" r="1.7" fill={palette.meta} />
        </>
      );
    case 'chill': {
      const drift = (delayMs: number) =>
        alive
          ? {
              animationName: floatUp(size * 0.16),
              animationDuration: '3200ms',
              animationDelay: `${delayMs}ms`,
              animationIterationCount: 'infinite',
              animationTimingFunction: 'ease-out',
              animationFillMode: 'both',
            }
          : null;
      return (
        <>
          {layer(
            'z-big',
            { x: 71.5, y: 38.5 },
            drift(0),
            <Path d="M 67 34 H 76 L 67 43 H 76" fill="none" stroke={palette.meta} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
          )}
          {alive
            ? layer(
                'z-small',
                { x: 62.5, y: 41 },
                drift(1600),
                <Path d="M 60 38.5 H 65 L 60 43.5 H 65" fill="none" stroke={palette.meta} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
              )
            : null}
        </>
      );
    }
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  pressable: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
