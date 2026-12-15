import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { MOTION_DURATION, MOTION_EASE, useReducedMotion } from '../../theme/motion';
import { getModalElevation, RADIUS, useTheme } from '../../theme/theme';

interface AnimatedModalShellProps {
  visible: boolean;
  onClose: () => void;
  dismissLabel?: string;
  cardStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [role="button"]:not([aria-disabled="true"]), [role="tab"]';

/**
 * Shipbits Better Animations + Better Interactions modal shell:
 * - Animated scrim fade + 0.96 -> 1 modal arrival (reversed gently on exit).
 * - Web focus capture, initial dialog focus, Tab trap, Escape dismissal,
 *   and return of focus to the opener trigger on close.
 */
export function AnimatedModalShell({
  visible,
  onClose,
  dismissLabel = 'Dismiss dialog',
  cardStyle,
  children,
}: AnimatedModalShellProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();

  const [mounted, setMounted] = useState(visible);
  const [prevVisible, setPrevVisible] = useState(visible);
  const seqRef = useRef(0);
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const [progress] = useState(() => new Animated.Value(visible ? 1 : 0));

  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setMounted(true);
    } else if (reducedMotion) {
      setMounted(false);
    }
  }

  useEffect(() => {
    seqRef.current += 1;
    const seq = seqRef.current;
    progress.stopAnimation();

    if (visible) {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const active = document.activeElement;
        if (active instanceof HTMLElement) {
          openerRef.current = active;
        }
        window.requestAnimationFrame(() => {
          const cardEl = cardRef.current as unknown as HTMLElement | null;
          if (!cardEl) return;
          const firstFocusable = cardEl.querySelector(
            FOCUSABLE_SELECTOR
          ) as HTMLElement | null;
          if (firstFocusable && typeof firstFocusable.focus === 'function') {
            firstFocusable.focus({ preventScroll: true });
          } else if (typeof cardEl.focus === 'function') {
            cardEl.focus({ preventScroll: true });
          }
        });
      }

      if (reducedMotion) {
        progress.setValue(1);
        return;
      }

      Animated.timing(progress, {
        toValue: 1,
        duration: MOTION_DURATION.enter,
        easing: MOTION_EASE.enter,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
      return;
    }

    const restoreOpenerFocus = () => {
      if (Platform.OS !== 'web') return;
      const opener = openerRef.current;
      openerRef.current = null;
      if (opener && opener.isConnected && typeof opener.focus === 'function') {
        opener.focus({ preventScroll: true });
      }
    };

    if (reducedMotion) {
      progress.setValue(0);
      restoreOpenerFocus();
      return;
    }

    Animated.timing(progress, {
      toValue: 0,
      duration: MOTION_DURATION.exit,
      easing: MOTION_EASE.exit,
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished && seqRef.current === seq) {
        setMounted(false);
        restoreOpenerFocus();
      }
    });
  }, [visible, reducedMotion, progress]);

  // Web keyboard Escape + Tab focus trap inside modal
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab') {
        const cardEl = cardRef.current as unknown as HTMLElement | null;
        if (!cardEl) return;
        const focusables = Array.from(
          cardEl.querySelectorAll(FOCUSABLE_SELECTOR)
        ).filter(
          (el): el is HTMLElement =>
            el instanceof HTMLElement && el.offsetParent !== null
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || !cardEl.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !cardEl.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const cardScale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1],
    extrapolate: 'clamp',
  });
  const cardTranslateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 0],
    extrapolate: 'clamp',
  });

  const webDialogProps =
    Platform.OS === 'web'
      ? ({
          role: 'dialog',
          'aria-modal': true,
          tabIndex: -1,
        } as unknown as Record<string, unknown>)
      : ({} as const);

  return (
    <Modal
      // `visible` wins so an open request can never be lost; `mounted` only
      // keeps the dialog on screen while the exit animation plays.
      visible={visible || mounted}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.backdropWrap} accessibilityViewIsModal>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.scrim, opacity: progress },
          ]}
        />
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel={dismissLabel}
        />
        <Animated.View
          ref={cardRef}
          {...webDialogProps}
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceElevated,
              opacity: progress,
              transform: [{ scale: cardScale }, { translateY: cardTranslateY }],
            },
            getModalElevation(isDark),
            cardStyle,
          ]}
        >
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdropWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '88%',
    borderRadius: RADIUS.modal,
    padding: 22,
    gap: 16,
  },
});
