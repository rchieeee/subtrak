import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from '../../theme/motion';
import { FONT_NUMERIC, useTheme } from '../../theme/theme';
import { AppIcon } from './AppIcon';

interface FormFieldProps {
  label: string;
  hint?: string;
  error?: string;
  shakeKey?: number;
  children: React.ReactNode;
}

export function FormField({
  label,
  hint,
  error,
  shakeKey = 0,
  children,
}: FormFieldProps) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const prevShakeRef = useRef(shakeKey);
  const [translateX] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (shakeKey <= 0 || shakeKey === prevShakeRef.current) {
      prevShakeRef.current = shakeKey;
      return;
    }
    prevShakeRef.current = shakeKey;

    if (reducedMotion || !error) {
      translateX.setValue(0);
      return;
    }

    const useNative = Platform.OS !== 'web';
    translateX.stopAnimation();
    Animated.sequence([
      Animated.timing(translateX, { toValue: -5, duration: 45, useNativeDriver: useNative }),
      Animated.timing(translateX, { toValue: 4, duration: 45, useNativeDriver: useNative }),
      Animated.timing(translateX, { toValue: -3, duration: 40, useNativeDriver: useNative }),
      Animated.timing(translateX, { toValue: 2, duration: 40, useNativeDriver: useNative }),
      Animated.timing(translateX, { toValue: 0, duration: 40, useNativeDriver: useNative }),
    ]).start();
  }, [shakeKey, error, reducedMotion, translateX]);

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        {hint ? (
          <Text
            style={[
              styles.hint,
              { color: colors.textMuted, fontFamily: FONT_NUMERIC },
            ]}
          >
            {hint}
          </Text>
        ) : null}
      </View>
      <Animated.View style={{ transform: [{ translateX }] }}>
        {children}
      </Animated.View>
      {error ? (
        <View style={styles.errorRow} accessibilityLiveRegion="polite">
          <AppIcon
            name="alert-circle-outline"
            size={14}
            color={colors.danger}
          />
          <Text style={[styles.errorText, { color: colors.danger }]}>
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  hint: {
    fontSize: 12,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
  },
});
