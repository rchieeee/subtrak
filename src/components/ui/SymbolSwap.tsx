import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { MOTION_DURATION, MOTION_EASE, useReducedMotion } from '../../theme/motion';
import { AppIcon, type AppIconName } from './AppIcon';

interface SymbolSwapProps {
  name: AppIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

/**
 * Fixed-box icon swap (inspired by Shipbits SymbolSwap).
 * Crossfades and gently scales an incoming icon inside a stationary frame
 * so adjacent text never shifts.
 */
export function SymbolSwap({
  name,
  size = 16,
  color = '#141413',
  strokeWidth = 1.6,
}: SymbolSwapProps) {
  const reducedMotion = useReducedMotion();
  const prevNameRef = useRef<AppIconName>(name);
  const [animScale] = useState(() => new Animated.Value(1));
  const [animOpacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (prevNameRef.current === name) return;
    prevNameRef.current = name;

    animScale.stopAnimation();
    animOpacity.stopAnimation();

    if (reducedMotion) {
      animScale.setValue(1);
      animOpacity.setValue(1);
      return;
    }

    const useNative = Platform.OS !== 'web';
    animScale.setValue(0.72);
    animOpacity.setValue(0);

    Animated.parallel([
      Animated.timing(animScale, {
        toValue: 1,
        duration: MOTION_DURATION.swap,
        easing: MOTION_EASE.enter,
        useNativeDriver: useNative,
      }),
      Animated.timing(animOpacity, {
        toValue: 1,
        duration: MOTION_DURATION.swap,
        easing: MOTION_EASE.enter,
        useNativeDriver: useNative,
      }),
    ]).start();
  }, [name, reducedMotion, animScale, animOpacity]);

  const hiddenProps =
    Platform.OS === 'web'
      ? ({ 'aria-hidden': true } as const)
      : ({
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants' as const,
        } as const);

  return (
    <View style={[styles.box, { width: size, height: size }]} {...hiddenProps}>
      <Animated.View
        style={{
          opacity: animOpacity,
          transform: [{ scale: animScale }],
        }}
      >
        <AppIcon
          name={name}
          size={size}
          color={color}
          strokeWidth={strokeWidth}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
