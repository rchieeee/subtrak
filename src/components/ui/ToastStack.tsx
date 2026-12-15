import { usePathname } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePwaInstall } from '../../context/PwaInstallContext';
import { useToast, type ToastItem } from '../../context/ToastContext';
import { useSubscriptionStore } from '../../store/useSubscriptionStore';
import { MOTION_DURATION, MOTION_EASE, useReducedMotion } from '../../theme/motion';
import { FONT_SANS, useTheme, Z_INDEX } from '../../theme/theme';
import { AppIcon } from './AppIcon';

interface ToastCardProps {
  toast: ToastItem;
  index: number;
  onDismiss: (id: string) => void;
  onUndo: (id: string) => void;
}

function ToastCard({ toast, index, onDismiss, onUndo }: ToastCardProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();

  const [paused, setPaused] = useState(false);
  const [undoHovered, setUndoHovered] = useState(false);
  const [closeHovered, setCloseHovered] = useState(false);
  const exitingRef = useRef(false);

  const [opacity] = useState(() => new Animated.Value(reducedMotion ? 1 : 0));
  const [translateY] = useState(
    () => new Animated.Value(reducedMotion ? 0 : 14)
  );
  const [scale] = useState(() => new Animated.Value(reducedMotion ? 1 : 0.96));

  useEffect(() => {
    if (reducedMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      scale.setValue(1);
      return;
    }

    const useNative = Platform.OS !== 'web';
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: MOTION_DURATION.toastEnter,
        easing: MOTION_EASE.enter,
        useNativeDriver: useNative,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: MOTION_DURATION.toastEnter,
        easing: MOTION_EASE.enter,
        useNativeDriver: useNative,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: MOTION_DURATION.toastEnter,
        easing: MOTION_EASE.enter,
        useNativeDriver: useNative,
      }),
    ]).start();
  }, [reducedMotion, opacity, translateY, scale]);

  const animateDismiss = React.useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;

    if (reducedMotion) {
      onDismiss(toast.id);
      return;
    }

    const useNative = Platform.OS !== 'web';
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: MOTION_DURATION.toastExit,
        easing: MOTION_EASE.exit,
        useNativeDriver: useNative,
      }),
      Animated.timing(translateY, {
        toValue: 10,
        duration: MOTION_DURATION.toastExit,
        easing: MOTION_EASE.exit,
        useNativeDriver: useNative,
      }),
      Animated.timing(scale, {
        toValue: 0.96,
        duration: MOTION_DURATION.toastExit,
        easing: MOTION_EASE.exit,
        useNativeDriver: useNative,
      }),
    ]).start(() => {
      onDismiss(toast.id);
    });
  }, [reducedMotion, opacity, translateY, scale, onDismiss, toast.id]);

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => {
      animateDismiss();
    }, toast.durationMs);
    return () => clearTimeout(timer);
  }, [paused, toast.durationMs, animateDismiss]);

  const toneAccent =
    toast.tone === 'success'
      ? colors.accent
      : toast.tone === 'warning'
      ? colors.warning
      : toast.tone === 'danger'
      ? colors.danger
      : colors.textSecondary;

  const toneIcon =
    toast.tone === 'success'
      ? 'checkmark-circle'
      : toast.tone === 'warning' || toast.tone === 'danger'
      ? 'alert-circle-outline'
      : 'checkmark-circle-outline';

  const cardShadow: ViewStyle =
    Platform.OS === 'web'
      ? ({
          boxShadow: isDark
            ? '0 14px 36px rgba(0, 0, 0, 0.56), 0 2px 8px rgba(0, 0, 0, 0.36)'
            : '0 14px 34px rgba(20, 20, 19, 0.14), 0 2px 8px rgba(20, 20, 19, 0.06)',
        } as unknown as ViewStyle)
      : {
          shadowColor: '#141413',
          shadowOpacity: isDark ? 0.45 : 0.16,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 7,
        };

  return (
    <Animated.View
      onPointerEnter={Platform.OS === 'web' ? () => setPaused(true) : undefined}
      onPointerLeave={Platform.OS === 'web' ? () => setPaused(false) : undefined}
      accessibilityLiveRegion="polite"
      style={[
        styles.toastCard,
        cardShadow,
        {
          backgroundColor: colors.surfaceElevated,
          borderColor: colors.borderStrong,
          opacity: index === 0 ? opacity : index === 1 ? 0.94 : 0.86,
          transform: [
            { translateY },
            { scale: index === 0 ? scale : 1 - index * 0.025 },
          ],
        },
      ]}
    >
      <View style={styles.iconSlot}>
        <AppIcon name={toneIcon} size={17} color={toneAccent} />
      </View>

      <View style={styles.copyCol}>
        <Text
          numberOfLines={2}
          style={[
            styles.messageText,
            { color: colors.text, fontFamily: FONT_SANS },
          ]}
        >
          {toast.message}
        </Text>
        {toast.detail ? (
          <Text
            numberOfLines={1}
            style={[styles.detailText, { color: colors.textSecondary }]}
          >
            {toast.detail}
          </Text>
        ) : null}
      </View>

      {toast.onUndo ? (
        <Pressable
          onPress={() => onUndo(toast.id)}
          onHoverIn={() => setUndoHovered(true)}
          onHoverOut={() => setUndoHovered(false)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={toast.undoLabel ?? 'Undo action'}
          style={({ pressed }) => [
            styles.undoBtn,
            {
              backgroundColor: undoHovered
                ? colors.accentSoft
                : colors.surfaceSubtle,
              borderColor: undoHovered
                ? colors.accentBorder
                : colors.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Text style={[styles.undoLabel, { color: colors.accentDark }]}>
            {toast.undoLabel ?? 'Undo'}
          </Text>
        </Pressable>
      ) : null}

      <Pressable
        onPress={animateDismiss}
        onHoverIn={() => setCloseHovered(true)}
        onHoverOut={() => setCloseHovered(false)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Dismiss notification"
        style={[
          styles.closeBtn,
          closeHovered && { backgroundColor: colors.surfaceStrong },
        ]}
      >
        <AppIcon name="close" size={14} color={colors.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

/**
 * Anchored global notification & Undo stack (inspired by Shipbits Staggered
 * Notifications + Better Interactions `outcome` recovery principle).
 */
export function ToastStack() {
  const { toasts, dismissToast, triggerUndo } = useToast();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { isInstalled, installState } = usePwaInstall();
  const subscriptionsCount = useSubscriptionStore(
    (s) => s.subscriptions.length
  );
  const hasCompletedOnboarding = useSubscriptionStore(
    (s) => s.hasCompletedOnboarding
  );

  if (toasts.length === 0) {
    return null;
  }

  const isNarrowWebOrMobile = Platform.OS !== 'web' || width < 1024;
  const onOverviewRoute =
    pathname === '/app' || pathname === '/app/' || pathname === '/app/index';
  const hasMobileCommitDock =
    (Platform.OS !== 'web' || width < 768) &&
    onOverviewRoute &&
    subscriptionsCount === 0 &&
    !hasCompletedOnboarding;
  const onTabsRoute =
    onOverviewRoute ||
    pathname === '/app/subscriptions' ||
    pathname === '/app/calendar' ||
    pathname === '/app/settings';
  const onLandingWithStickyBar =
    pathname === '/' &&
    Platform.OS === 'web' &&
    width < 768 &&
    !isInstalled &&
    installState !== 'native-app';

  const bottomOffset =
    (hasMobileCommitDock
      ? 164
      : isNarrowWebOrMobile && onTabsRoute
      ? 92
      : onLandingWithStickyBar
      ? 72
      : 20) + insets.bottom;

  const wrapperWebProps =
    Platform.OS === 'web'
      ? ({ pointerEvents: 'box-none' } as const)
      : ({ pointerEvents: 'box-none' as const });

  return (
    <View
      {...wrapperWebProps}
      style={[
        styles.host,
        Platform.OS === 'web'
          ? ({ position: 'fixed' } as unknown as ViewStyle)
          : styles.nativeHost,
        { bottom: bottomOffset },
      ]}
    >
      <View style={styles.stack} pointerEvents="box-none">
        {toasts.map((toast, idx) => (
          <ToastCard
            key={toast.id}
            toast={toast}
            index={idx}
            onDismiss={dismissToast}
            onUndo={triggerUndo}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    left: 16,
    right: 16,
    zIndex: Z_INDEX.toast,
    alignItems: 'center',
  },
  nativeHost: {
    position: 'absolute',
  },
  stack: {
    width: '100%',
    maxWidth: 420,
    gap: 8,
  },
  toastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 10,
  },
  iconSlot: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copyCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  messageText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  detailText: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  undoBtn: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  undoLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
