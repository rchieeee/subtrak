import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { MOTION_DURATION, MOTION_EASE, useReducedMotion } from '../../theme/motion';

interface CollapsibleSectionProps {
  expanded: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Interruptible smooth accordion / disclosure container (ported from Shipbits
 * SmoothAccordion & Better Animations `interrupt` principle).
 * Reverses mid-flight when toggled rapidly and unlocks height once settled
 * open so dynamic inner controls never clip.
 */
export function CollapsibleSection({
  expanded,
  children,
  style,
}: CollapsibleSectionProps) {
  const reducedMotion = useReducedMotion();
  const [rendered, setRendered] = useState(expanded);
  const [prevExpanded, setPrevExpanded] = useState(expanded);
  const [isSettledOpen, setIsSettledOpen] = useState(expanded);
  const [measuredHeight, setMeasuredHeight] = useState(0);
  const seqRef = useRef(0);

  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));

  if (expanded !== prevExpanded) {
    setPrevExpanded(expanded);
    if (expanded) {
      setRendered(true);
      setIsSettledOpen(reducedMotion);
    } else {
      setIsSettledOpen(false);
      if (reducedMotion) {
        setRendered(false);
      }
    }
  }

  useEffect(() => {
    seqRef.current += 1;
    const seq = seqRef.current;
    progress.stopAnimation();

    if (expanded) {
      if (reducedMotion) {
        progress.setValue(1);
        return;
      }
      Animated.timing(progress, {
        toValue: 1,
        duration: MOTION_DURATION.enter,
        easing: MOTION_EASE.enter,
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (finished && seqRef.current === seq) {
          setIsSettledOpen(true);
        }
      });
      return;
    }

    if (reducedMotion) {
      progress.setValue(0);
      return;
    }

    Animated.timing(progress, {
      toValue: 0,
      duration: MOTION_DURATION.exit,
      easing: MOTION_EASE.exit,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished && seqRef.current === seq) {
        setRendered(false);
      }
    });
  }, [expanded, reducedMotion, progress]);

  if (!rendered) {
    return null;
  }

  const handleLayout = (evt: LayoutChangeEvent) => {
    const h = Math.ceil(evt.nativeEvent.layout.height);
    if (h > 0 && h !== measuredHeight) {
      setMeasuredHeight(h);
    }
  };

  if (isSettledOpen && expanded) {
    return (
      <View style={style}>
        <View onLayout={handleLayout}>{children}</View>
      </View>
    );
  }

  const maxHeight =
    measuredHeight > 0
      ? progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, measuredHeight],
          extrapolate: 'clamp',
        })
      : undefined;

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-6, 0],
    extrapolate: 'clamp',
  });

  return (
    <Animated.View
      style={[
        styles.clipper,
        style,
        {
          opacity: progress,
          maxHeight,
          transform: [{ translateY }],
        },
      ]}
    >
      <View onLayout={handleLayout}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clipper: {
    overflow: 'hidden',
  },
});
