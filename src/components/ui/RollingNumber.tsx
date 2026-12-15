import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import {
  getNumericDirection,
  tokenizeFormattedValue,
} from '../../lib/rollingMath';
import { MOTION_DURATION, MOTION_EASE, useReducedMotion } from '../../theme/motion';
import { TABULAR_NUMS } from '../../theme/theme';

interface RollingNumberProps {
  value: number;
  formatted: string;
  suffix?: string;
  style?: StyleProp<TextStyle>;
  suffixStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}

interface RollingDigitProps {
  char: string;
  numericValue: number;
  reducedMotion: boolean;
  style?: StyleProp<TextStyle>;
}

function RollingDigit({
  char,
  numericValue,
  reducedMotion,
  style,
}: RollingDigitProps) {
  const prevCharRef = useRef(char);
  const prevValueRef = useRef(numericValue);
  const [translateY] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const charChanged = prevCharRef.current !== char;
    const dir = getNumericDirection(prevValueRef.current, numericValue);
    prevCharRef.current = char;
    prevValueRef.current = numericValue;

    if (!charChanged) return;

    translateY.stopAnimation();
    opacity.stopAnimation();

    if (reducedMotion) {
      translateY.setValue(0);
      opacity.setValue(1);
      return;
    }

    const useNative = Platform.OS !== 'web';
    const travel = dir < 0 ? -8 : 8;
    translateY.setValue(travel);
    opacity.setValue(0.18);

    Animated.parallel([
      Animated.timing(translateY, {
        toValue: 0,
        duration: MOTION_DURATION.enter,
        easing: MOTION_EASE.enter,
        useNativeDriver: useNative,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: MOTION_DURATION.enter,
        easing: MOTION_EASE.enter,
        useNativeDriver: useNative,
      }),
    ]).start();
  }, [char, numericValue, reducedMotion, translateY, opacity]);

  return (
    <Animated.Text
      style={[
        style,
        TABULAR_NUMS,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      {char}
    </Animated.Text>
  );
}

/**
 * Shipbits "Update values in place" numeric display:
 * - Uses tabular numerals so neighbors and suffix units (/mo, /yr) never jitter.
 * - Rolls only changed digits along the numeric direction of change.
 * - Exposes a single combined accessible value while hiding decorative slots.
 */
export function RollingNumber({
  value,
  formatted,
  suffix,
  style,
  suffixStyle,
  accessibilityLabel,
}: RollingNumberProps) {
  const reducedMotion = useReducedMotion();
  const tokens = useMemo(() => tokenizeFormattedValue(formatted), [formatted]);

  const hiddenProps =
    Platform.OS === 'web'
      ? ({ 'aria-hidden': true } as const)
      : ({
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants' as const,
        } as const);

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? `${formatted}${suffix ?? ''}`}
      style={styles.row}
    >
      <View style={styles.clipWrap} {...hiddenProps}>
        {tokens.map((tok) =>
          tok.isDigit ? (
            <RollingDigit
              key={tok.key}
              char={tok.char}
              numericValue={value}
              reducedMotion={reducedMotion}
              style={style}
            />
          ) : (
            <Text key={tok.key} style={[style, TABULAR_NUMS]}>
              {tok.char}
            </Text>
          )
        )}
      </View>
      {suffix ? (
        <Text style={[style, suffixStyle, TABULAR_NUMS]} {...hiddenProps}>
          {suffix}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexShrink: 1,
  },
  clipWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    overflow: 'hidden',
  },
});
