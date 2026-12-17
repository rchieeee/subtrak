import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import {
  releaseVelocity,
  sheetDragOffset,
  shouldDismissSheet,
  type DragSample,
} from '../../lib/sheetPhysics';
import { useReducedMotion } from '../../theme/motion';
import { getModalElevation, RADIUS, useTheme } from '../../theme/theme';

interface AnimatedModalShellProps {
  visible: boolean;
  onClose: () => void;
  dismissLabel?: string;
  cardStyle?: StyleProp<ViewStyle>;
  /**
   * `sheet` (default): on phones it rises from the bottom and can be dragged
   * down to close; on wider screens it sits in the middle.
   * `dialog`: always in the middle, like an alert.
   */
  presentation?: 'sheet' | 'dialog';
  children: React.ReactNode;
}

/** Below this width a sheet comes up from the bottom edge. */
const SHEET_BREAKPOINT = 640;
/** Tall enough to grab with a thumb, kept inside the sheet's top padding. */
const GRAB_ZONE = 30;

// Critically damped: arrives without bouncing, because nothing was thrown.
const OPEN = { dampingRatio: 1, duration: 520 } as const;
// A little bounce only after a throw: the release carried momentum.
const RETURN = { dampingRatio: 0.82, duration: 480 } as const;
const CLOSE = { dampingRatio: 1, duration: 380 } as const;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [role="button"]:not([aria-disabled="true"]), [role="tab"]';

const HIDDEN_FROM_A11Y = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  ...(Platform.OS === 'web' ? { 'aria-hidden': true } : null),
} as const;

type Phase = 'open' | 'closing' | 'closed';

/**
 * Every sheet and dialog in the app.
 *
 * Sheets follow Apple's fluid-interface rules: they spring up from the edge
 * they leave by, follow the finger 1:1 when dragged by the grabber, can be
 * caught mid-flight, rubber-band past fully open, and on release go where the
 * throw was heading, keeping the finger's speed. Under Reduce Motion both
 * kinds cross-fade instead.
 *
 * On the web: focus moves into the dialog, Tab stays inside it, Escape closes
 * it, and focus returns to whatever opened it.
 */
export function AnimatedModalShell({
  visible,
  onClose,
  dismissLabel = 'Dismiss dialog',
  cardStyle,
  presentation = 'sheet',
  children,
}: AnimatedModalShellProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const asSheet = presentation === 'sheet' && width > 0 && width < SHEET_BREAKPOINT;

  const [mounted, setMounted] = useState(visible);
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) setMounted(true);
  }

  const phase = useRef<Phase>(visible ? 'open' : 'closed');
  const visibleRef = useRef(visible);
  const onCloseRef = useRef(onClose);
  const heightRef = useRef(height);
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const drag = useRef<{ startOffset: number; startY: number; samples: DragSample[] } | null>(null);
  useEffect(() => {
    visibleRef.current = visible;
    onCloseRef.current = onClose;
    heightRef.current = height;
  });

  /** Sheet position: 0 is open, the sheet's height is fully closed. */
  const offset = useSharedValue(height);
  const sheetHeight = useSharedValue(height);
  /** Dialog arrival, and the cross-fade used under Reduce Motion. */
  const shown = useSharedValue(visible ? 1 : 0);

  const restoreOpenerFocus = () => {
    if (Platform.OS !== 'web') return;
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener && opener.isConnected && typeof opener.focus === 'function') {
      opener.focus({ preventScroll: true });
    }
  };

  /** A close animation finished: take the modal away. */
  const finishClose = () => {
    if (phase.current !== 'closing') return; // reopened meanwhile
    if (visibleRef.current) {
      // Thrown away, but the screen kept it open: never leave an invisible
      // layer over the app. Bring it back.
      phase.current = 'open';
      offset.set(withSpring(0, OPEN));
      return;
    }
    phase.current = 'closed';
    setMounted(false);
    restoreOpenerFocus();
  };
  const whenDone = (done?: boolean) => {
    'worklet';
    if (done) scheduleOnRN(finishClose);
  };

  /** Slide the sheet out, starting at the given speed (px/s). */
  const slideOut = (velocity: number) => {
    phase.current = 'closing';
    offset.set(withSpring(sheetHeight.get() + 24, { ...CLOSE, velocity }, whenDone));
  };

  useEffect(() => {
    if (visible) {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const active = document.activeElement;
        if (active instanceof HTMLElement && !openerRef.current) openerRef.current = active;
        window.requestAnimationFrame(() => {
          const cardEl = cardRef.current as unknown as HTMLElement | null;
          if (!cardEl || typeof cardEl.querySelector !== 'function') return;
          const firstFocusable = cardEl.querySelector(FOCUSABLE_SELECTOR) as HTMLElement | null;
          (firstFocusable ?? cardEl).focus?.({ preventScroll: true });
        });
      }

      const fresh = phase.current === 'closed';
      phase.current = 'open';
      if (asSheet && !reducedMotion) {
        // Start below the screen on a fresh open; when reopened mid-close,
        // spring back from wherever the sheet is right now.
        if (fresh) offset.set(Math.max(heightRef.current, sheetHeight.get()));
        shown.set(1);
        offset.set(withSpring(0, OPEN));
      } else {
        cancelAnimation(offset);
        offset.set(0);
        shown.set(withTiming(1, reducedMotion ? { duration: 180 } : { duration: 220, easing: EASE_OUT }));
      }
      return;
    }

    // Already leaving (a throw started it) or already gone.
    if (phase.current !== 'open') return;
    if (asSheet && !reducedMotion) {
      slideOut(0);
    } else {
      phase.current = 'closing';
      shown.set(withTiming(0, { duration: 160, easing: EASE_OUT }, whenDone));
    }
    // slideOut and whenDone only use refs and shared values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, asSheet, reducedMotion]);

  // Web keyboard: Escape closes, Tab stays inside the dialog.
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const cardEl = cardRef.current as unknown as HTMLElement | null;
      if (!cardEl || typeof cardEl.querySelectorAll !== 'function') return;
      const focusables = Array.from(cardEl.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (el): el is HTMLElement => el instanceof HTMLElement && el.offsetParent !== null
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
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible]);

  // ─── Dragging by the grabber ──────────────────────────────────────────────
  const onGrabStart = (event: GestureResponderEvent) => {
    if (phase.current !== 'open') return;
    // Catch the sheet wherever it is, even mid-animation.
    cancelAnimation(offset);
    const y = event.nativeEvent.pageY;
    drag.current = { startOffset: offset.get(), startY: y, samples: [{ y, t: Date.now() }] };
  };
  const onGrabMove = (event: GestureResponderEvent) => {
    const d = drag.current;
    if (!d) return;
    const y = event.nativeEvent.pageY;
    const now = Date.now();
    d.samples.push({ y, t: now });
    if (d.samples.length > 8) d.samples.shift();
    offset.set(sheetDragOffset(d.startOffset + (y - d.startY), sheetHeight.get()));
  };
  const onGrabEnd = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const velocity = releaseVelocity(d.samples, Date.now());
    if (shouldDismissSheet(offset.get(), velocity, sheetHeight.get())) {
      // Start leaving on this frame, at the finger's speed; then tell the screen.
      slideOut(velocity);
      onCloseRef.current();
    } else {
      offset.set(withSpring(0, { ...RETURN, velocity }));
    }
  };

  const scrimStyle = useAnimatedStyle(() => {
    if (!asSheet || reducedMotion) return { opacity: shown.get() };
    const h = Math.max(1, sheetHeight.get());
    return { opacity: interpolate(offset.get(), [0, h], [1, 0], Extrapolation.CLAMP) };
  });
  const sheetStyle = useAnimatedStyle(() => ({
    opacity: reducedMotion ? shown.get() : 1,
    transform: [{ translateY: offset.get() }],
  }));
  const dialogStyle = useAnimatedStyle(() => {
    const t = shown.get();
    if (reducedMotion) return { opacity: t };
    return { opacity: t, transform: [{ translateY: (1 - t) * 8 }, { scale: 0.96 + 0.04 * t }] };
  });

  const webDialogProps =
    Platform.OS === 'web'
      ? ({ role: 'dialog', 'aria-modal': true, tabIndex: -1 } as unknown as Record<string, unknown>)
      : ({} as const);

  /**
   * On the web, give the moving layers their own compositor layer, so a frame
   * only moves pixels instead of repainting the sheet and its shadow
   * (measured: 40–80ms stalls without it).
   */
  const promote = (property: 'transform' | 'opacity') => (el: unknown) => {
    if (Platform.OS === 'web' && el && (el as HTMLElement).style) {
      (el as HTMLElement).style.willChange = property;
    }
  };
  const promoteOpacity = promote('opacity');
  const promoteTransform = promote('transform');
  const setCard = (el: React.ComponentRef<typeof View> | null) => {
    cardRef.current = el;
    promoteTransform(el);
  };

  /** On the web: a grab cursor, and no browser scrolling or refresh while the grabber is dragged. */
  const prepareGrabber = (el: unknown) => {
    if (Platform.OS === 'web' && el && (el as HTMLElement).style) {
      (el as HTMLElement).style.touchAction = 'none';
      (el as HTMLElement).style.cursor = 'grab';
    }
  };

  return (
    <Modal
      // `visible` wins so an open request can never be lost; `mounted` only
      // keeps the dialog on screen while it leaves.
      visible={visible || mounted}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={asSheet ? styles.sheetWrap : styles.dialogWrap}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
      >
        <Animated.View
          ref={promoteOpacity}
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, scrimStyle]}
        />
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={dismissLabel} />

        {asSheet ? (
          <Animated.View
            ref={setCard}
            {...webDialogProps}
            onLayout={(event) => sheetHeight.set(event.nativeEvent.layout.height)}
            style={[
              styles.card,
              styles.sheet,
              {
                backgroundColor: colors.surfaceElevated,
                paddingBottom: 22 + insets.bottom,
                maxHeight: Math.max(320, height - insets.top - 12),
              },
              getModalElevation(isDark),
              cardStyle,
              // A sheet always spans the screen, whatever width its content asked for.
              styles.sheetWidth,
              sheetStyle,
            ]}
          >
            <View
              ref={prepareGrabber}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={onGrabStart}
              onResponderMove={onGrabMove}
              onResponderRelease={onGrabEnd}
              onResponderTerminate={onGrabEnd}
              style={styles.grabZone}
              {...HIDDEN_FROM_A11Y}
            >
              <View style={[styles.grabber, { backgroundColor: colors.textMuted }]} />
            </View>
            {children}
          </Animated.View>
        ) : (
          <Animated.View
            ref={cardRef}
            {...webDialogProps}
            style={[
              styles.card,
              styles.dialog,
              { backgroundColor: colors.surfaceElevated },
              getModalElevation(isDark),
              cardStyle,
              dialogStyle,
            ]}
          >
            {children}
          </Animated.View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dialogWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheetWrap: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    padding: 22,
    gap: 16,
  },
  dialog: {
    maxWidth: 400,
    maxHeight: '88%',
    borderRadius: RADIUS.modal,
  },
  sheet: {
    paddingTop: GRAB_ZONE,
    borderTopLeftRadius: RADIUS.modal,
    borderTopRightRadius: RADIUS.modal,
  },
  sheetWidth: {
    maxWidth: '100%',
  },
  grabZone: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: GRAB_ZONE,
    alignItems: 'center',
    paddingTop: 8,
  },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: 2.5,
    opacity: 0.4,
  },
});
