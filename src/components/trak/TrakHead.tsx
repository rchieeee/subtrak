import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import {
  originOf,
  pupilTravel,
  type EarGeometry,
  type FaceGeometry,
  type TrakMood,
} from './geometry';
import { OUTLINE, type TrakPalette } from './palette';
import type { TrakLife } from './useTrakLife';

/** Hide the drawing from screen readers; the pressable around it is labelled. */
export const DECORATIVE =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants' as const,
      } as const);

interface LayerProps {
  face: FaceGeometry;
  width: number;
  height: number;
  children: React.ReactNode;
}

/** One full-size drawing layer; every layer shares the face's box. */
function Layer({ face, width, height, children }: LayerProps) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 ${face.box.w} ${face.box.h}`}
      style={StyleSheet.absoluteFill}
      {...DECORATIVE}
    >
      {children}
    </Svg>
  );
}

function Ear({
  ear,
  angle,
  face,
  width,
  height,
  palette,
}: {
  ear: EarGeometry;
  angle: TrakLife['earL'];
  face: FaceGeometry;
  width: number;
  height: number;
  palette: TrakPalette;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.get()}deg` }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transformOrigin: originOf(ear.pivot, face.box) }, style]}
    >
      <Layer face={face} width={width} height={height}>
        <Path
          d={ear.outer}
          fill={palette.fur}
          stroke={palette.furStroke}
          strokeWidth={palette.furStroke ? OUTLINE : 0}
          strokeLinejoin="round"
        />
        <Path d={ear.inner} fill={palette.innerEar} />
      </Layer>
    </Animated.View>
  );
}

interface TrakHeadProps {
  face: FaceGeometry;
  width: number;
  height: number;
  mood: TrakMood;
  palette: TrakPalette;
  life: TrakLife;
}

/**
 * Trak's head as layers that move on their own: ears turn at their roots,
 * the head tilts at the neck, lids close over the eyes, pupils travel inside
 * them and the eye shine trails the pupils. Faces without open eyes (happy,
 * asleep) have nothing to blink.
 */
export function TrakHead({ face, width, height, mood, palette, life }: TrakHeadProps) {
  const unit = width / face.box.w;
  const wide = mood === 'alert';
  const travel = pupilTravel(face, wide) * unit;
  const openEyes = mood === 'calm' || mood === 'curious' || mood === 'alert' || (mood === 'confused' && !face.confused);
  const puzzled = mood === 'confused' && face.confused;
  // Curious Trak looks a little to his left side, like the old drawing did.
  const lean = mood === 'curious' ? 0.35 : 0;

  const tiltStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${life.tilt.get()}deg` }],
  }));
  const blinkStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: life.blink.get() }],
  }));
  const pupilStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: Math.max(-1, Math.min(1, life.gazeX.get() + lean)) * travel },
      { translateY: life.gazeY.get() * travel * 0.7 },
    ],
  }));
  const shineStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: Math.max(-1, Math.min(1, life.gazeX.get() + lean)) * travel * 0.55 },
      { translateY: life.gazeY.get() * travel * 0.7 * 0.55 },
    ],
  }));

  const e = face.eyes;
  const eyeR = wide ? e.rAlert : e.r;
  const pupilR = wide ? e.pupilAlert : e.pupil;
  const eyeLine = originOf({ x: face.box.w / 2, y: e.left.y }, face.box);

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transformOrigin: originOf(face.neck, face.box) }, tiltStyle]}
    >
      {palette.furStroke ? (
        // Outline under everything, so ears and head read as one silhouette
        <Layer face={face} width={width} height={height}>
          <Path
            d={face.base}
            fill="none"
            stroke={palette.furStroke}
            strokeWidth={OUTLINE * 2}
            strokeLinejoin="round"
          />
        </Layer>
      ) : null}

      <Ear ear={face.ears.left} angle={life.earL} face={face} width={width} height={height} palette={palette} />
      <Ear ear={face.ears.right} angle={life.earR} face={face} width={width} height={height} palette={palette} />

      <Layer face={face} width={width} height={height}>
        <Path d={face.base} fill={palette.fur} />
        {face.whiskers.map(([x1, y1, x2, y2]) => (
          <Line
            key={`${x1}-${y1}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={palette.whisker}
            strokeWidth={face.stroke.whisker}
            strokeLinecap="round"
          />
        ))}
        <FaceMarks face={face} mood={mood} palette={palette} />
      </Layer>

      {openEyes || puzzled ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { transformOrigin: eyeLine }, blinkStyle]}
        >
          <Layer face={face} width={width} height={height}>
            {puzzled && face.confused ? (
              <>
                <Circle cx={face.confused.big.x} cy={face.confused.big.y} r={face.confused.big.r} fill={palette.eyeWhite} />
                <Circle cx={face.confused.small.x} cy={face.confused.small.y} r={face.confused.small.r} fill={palette.eyeWhite} />
              </>
            ) : (
              <>
                <Circle cx={e.left.x} cy={e.left.y} r={eyeR} fill={palette.eyeWhite} />
                <Circle cx={e.right.x} cy={e.right.y} r={eyeR} fill={palette.eyeWhite} />
              </>
            )}
          </Layer>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, pupilStyle]}>
            <Layer face={face} width={width} height={height}>
              {puzzled && face.confused ? (
                <>
                  <Circle cx={face.confused.big.x + 0.5} cy={face.confused.big.y} r={face.confused.big.pupil} fill={palette.pupil} />
                  <Circle cx={face.confused.small.x} cy={face.confused.small.y} r={face.confused.small.pupil} fill={palette.pupil} />
                </>
              ) : (
                <>
                  <Circle cx={e.left.x} cy={e.left.y} r={pupilR} fill={palette.pupil} />
                  <Circle cx={e.right.x} cy={e.right.y} r={pupilR} fill={palette.pupil} />
                </>
              )}
            </Layer>
          </Animated.View>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shineStyle]}>
            <Layer face={face} width={width} height={height}>
              {puzzled && face.confused ? (
                <Circle cx={face.confused.big.x + 1.9} cy={face.confused.big.y - 1.8} r={e.shine.r * 0.9} fill={palette.eyeWhite} />
              ) : (
                <>
                  <Circle cx={e.left.x + e.shine.dx} cy={e.left.y + e.shine.dy} r={e.shine.r} fill={palette.eyeWhite} />
                  <Circle cx={e.right.x + e.shine.dx} cy={e.right.y + e.shine.dy} r={e.shine.r} fill={palette.eyeWhite} />
                </>
              )}
            </Layer>
          </Animated.View>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/** Nose, mouth and the eyes that never blink (happy arcs, sleeping lids). */
function FaceMarks({ face, mood, palette }: { face: FaceGeometry; mood: TrakMood; palette: TrakPalette }) {
  const n = face.nose;
  const s = face.stroke;
  const white = palette.eyeWhite;

  if (mood === 'celebrate') {
    return (
      <>
        <Path d={face.happyEyes[0]} fill="none" stroke={white} strokeWidth={s.happyEye} strokeLinecap="round" />
        <Path d={face.happyEyes[1]} fill="none" stroke={white} strokeWidth={s.happyEye} strokeLinecap="round" />
        <Circle cx={face.cheeks.left.x} cy={face.cheeks.left.y} r={face.cheeks.r} fill={palette.nose} opacity={0.75} />
        <Circle cx={face.cheeks.right.x} cy={face.cheeks.right.y} r={face.cheeks.r} fill={palette.nose} opacity={0.75} />
        <Circle cx={n.x} cy={n.y - 0.4} r={n.r * 0.95} fill={palette.nose} />
        <Path d={face.mouth.happy} fill="none" stroke={white} strokeWidth={s.mouth * 1.4} strokeLinecap="round" />
      </>
    );
  }

  if (mood === 'chill') {
    return (
      <>
        <Path d={face.sleepEyes[0]} fill="none" stroke={white} strokeWidth={s.blinkEye} strokeLinecap="round" />
        <Path d={face.sleepEyes[1]} fill="none" stroke={white} strokeWidth={s.blinkEye} strokeLinecap="round" />
        <Circle cx={n.x} cy={n.y} r={n.r} fill={palette.nose} />
      </>
    );
  }

  if (mood === 'confused' && face.confused) {
    return (
      <>
        <Path d={face.confused.brow} fill="none" stroke={white} strokeWidth={s.mouth * 1.2} strokeLinecap="round" />
        <Circle cx={n.x} cy={n.y + 0.3} r={n.r * 0.95} fill={palette.nose} />
        <Path d={face.confused.mouth} fill="none" stroke={white} strokeWidth={s.mouth * 1.05} strokeLinecap="round" />
      </>
    );
  }

  return (
    <>
      <Circle cx={n.x + (mood === 'curious' ? 1 : 0)} cy={n.y} r={n.r} fill={palette.nose} />
      {mood === 'alert' ? (
        <Line
          x1={face.mouth.alert[0].x}
          y1={face.mouth.alert[0].y}
          x2={face.mouth.alert[1].x}
          y2={face.mouth.alert[1].y}
          stroke={white}
          strokeWidth={s.mouth * 1.12}
          strokeLinecap="round"
        />
      ) : (
        <Path
          d={mood === 'curious' ? face.mouth.curious : face.mouth.calm}
          fill="none"
          stroke={white}
          strokeWidth={s.mouth}
          strokeLinecap="round"
        />
      )}
    </>
  );
}
