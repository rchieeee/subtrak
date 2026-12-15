import { BlurTargetView } from 'expo-blur';
import { router, Tabs, usePathname } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandLogo } from '../../../components/BrandLogo';
import { ProPreviewModal } from '../../../components/ProPreviewModal';
import { AppIcon, type AppIconName } from '../../../components/ui/AppIcon';
import { Button } from '../../../components/ui/Button';
import { FrostedSurface } from '../../../components/ui/FrostedSurface';
import { RollingNumber } from '../../../components/ui/RollingNumber';
import { canAddActiveSubscription, LIMIT_REACHED_MESSAGE } from '../../../lib/entitlements';
import { calculateDashboardTotals, formatCurrency } from '../../../lib/money';
import { useSubscriptionStore } from '../../../store/useSubscriptionStore';
import {
  MOTION_SPRING,
  useIsHydrated,
  useReducedMotion,
} from '../../../theme/motion';
import { RADIUS, useTheme, Z_INDEX } from '../../../theme/theme';

const DESKTOP_NAV_ITEMS = [
  { key: 'overview', label: 'Overview', href: '/app' as const },
  {
    key: 'subscriptions',
    label: 'Subscriptions',
    href: '/app/subscriptions' as const,
  },
  { key: 'calendar', label: 'Calendar', href: '/app/calendar' as const },
  { key: 'settings', label: 'Settings', href: '/app/settings' as const },
];

const TAB_META: Record<
  string,
  { label: string; icon: AppIconName; activeIcon: AppIconName }
> = {
  index: {
    label: 'Overview',
    icon: 'pie-chart-outline',
    activeIcon: 'pie-chart',
  },
  subscriptions: {
    label: 'Subs',
    icon: 'layers-outline',
    activeIcon: 'layers',
  },
  calendar: {
    label: 'Calendar',
    icon: 'calendar-outline',
    activeIcon: 'calendar',
  },
  settings: {
    label: 'Settings',
    icon: 'settings-outline',
    activeIcon: 'settings',
  },
};

interface MeasuredRect {
  x: number;
  width: number;
  height: number;
}

type ExpoTabsBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

interface FloatingTabBarExtras {
  isTablet: boolean;
  isCompact: boolean;
  blurTarget?: React.RefObject<React.ComponentRef<typeof View> | null>;
}

interface FloatingTabButtonProps {
  label: string;
  icon: AppIconName;
  activeIcon: AppIconName;
  focused: boolean;
  hovered: boolean;
  hoverBg: string;
  fallbackActiveBg: string;
  hasMeasuredThumb: boolean;
  reducedMotion: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onHoverIn: () => void;
  onHoverOut: () => void;
  onLayout: (evt: LayoutChangeEvent) => void;
}

function FloatingTabButton({
  label,
  icon,
  activeIcon,
  focused,
  hovered,
  hoverBg,
  fallbackActiveBg,
  hasMeasuredThumb,
  reducedMotion,
  onPress,
  onLongPress,
  onHoverIn,
  onHoverOut,
  onLayout,
}: FloatingTabButtonProps) {
  const { colors } = useTheme();
  const [activeAnim] = useState(() => new Animated.Value(focused ? 1 : 0));

  useEffect(() => {
    const useNative = Platform.OS !== 'web';
    activeAnim.stopAnimation();
    if (reducedMotion) {
      activeAnim.setValue(focused ? 1 : 0);
      return;
    }
    Animated.spring(activeAnim, {
      toValue: focused ? 1 : 0,
      tension: MOTION_SPRING.snappy.tension,
      friction: MOTION_SPRING.snappy.friction,
      useNativeDriver: useNative,
    }).start();
  }, [focused, reducedMotion, activeAnim]);

  const iconScale = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.07],
  });
  const iconTranslateY = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -1.2],
  });

  return (
    <Pressable
      onLayout={onLayout}
      onPress={onPress}
      onLongPress={onLongPress}
      onHoverIn={onHoverIn}
      onHoverOut={onHoverOut}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.floatTabItem,
        {
          backgroundColor:
            !hasMeasuredThumb && focused
              ? fallbackActiveBg
              : hovered && !focused
              ? hoverBg
              : 'transparent',
          transform:
            pressed && !reducedMotion ? [{ scale: 0.96 }] : undefined,
        },
      ]}
    >
      <Animated.View
        style={{
          transform: reducedMotion
            ? undefined
            : [{ translateY: iconTranslateY }, { scale: iconScale }],
        }}
      >
        <AppIcon
          name={focused ? activeIcon : icon}
          size={19}
          color={
            focused
              ? colors.accent
              : hovered
              ? colors.text
              : colors.textMuted
          }
        />
      </Animated.View>
      <Text
        numberOfLines={1}
        style={[
          styles.floatTabLabel,
          {
            color: focused
              ? colors.accentDark
              : hovered
              ? colors.text
              : colors.textMuted,
            fontWeight: focused ? '600' : '500',
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function FloatingFrostedTabBar({
  state,
  emitter,
  navigateToTab,
  isTablet,
  isCompact,
  blurTarget,
}: ExpoTabsBarProps & FloatingTabBarExtras) {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [tabRects, setTabRects] = useState<Record<string, MeasuredRect>>({});
  const hasAnimatedRef = useRef(false);

  const [thumbX] = useState(() => new Animated.Value(0));
  const [thumbW] = useState(() => new Animated.Value(0));
  const [thumbH] = useState(() => new Animated.Value(48));

  const visibleRoutes = state.routes.filter((r) => Boolean(TAB_META[r.name]));
  const activeRoute = state.routes[state.index];
  const activeRect = activeRoute ? tabRects[activeRoute.name] : undefined;
  const hasMeasuredThumb = Boolean(activeRect && activeRect.width > 0);

  useEffect(() => {
    if (!activeRect || activeRect.width <= 0) return;

    thumbX.stopAnimation();
    thumbW.stopAnimation();
    thumbH.stopAnimation();

    if (!hasAnimatedRef.current || reducedMotion) {
      thumbX.setValue(activeRect.x);
      thumbW.setValue(activeRect.width);
      thumbH.setValue(activeRect.height);
      hasAnimatedRef.current = true;
      return;
    }

    Animated.parallel([
      Animated.spring(thumbX, {
        toValue: activeRect.x,
        tension: MOTION_SPRING.snappy.tension,
        friction: MOTION_SPRING.snappy.friction,
        useNativeDriver: false,
      }),
      Animated.spring(thumbW, {
        toValue: activeRect.width,
        tension: MOTION_SPRING.snappy.tension,
        friction: MOTION_SPRING.snappy.friction,
        useNativeDriver: false,
      }),
      Animated.timing(thumbH, {
        toValue: activeRect.height,
        duration: 140,
        useNativeDriver: false,
      }),
    ]).start();
  }, [activeRect, reducedMotion, thumbX, thumbW, thumbH]);

  const handleTabLayout = (name: string) => (evt: LayoutChangeEvent) => {
    const { x, width, height } = evt.nativeEvent.layout;
    setTabRects((prev) => {
      const existing = prev[name];
      if (
        existing &&
        Math.abs(existing.x - x) < 0.5 &&
        Math.abs(existing.width - width) < 0.5 &&
        Math.abs(existing.height - height) < 0.5
      ) {
        return prev;
      }
      return { ...prev, [name]: { x, width, height } };
    });
  };

  const wrapperWebStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({ position: 'fixed' } as unknown as ViewStyle)
      : styles.floatOuterNative;

  const activePillBg = isDark
    ? 'rgba(255, 255, 255, 0.12)'
    : 'rgba(20, 20, 19, 0.075)';
  const activePillBorder = isDark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(20, 20, 19, 0.06)';
  const hoverPillBg = isDark
    ? 'rgba(255, 255, 255, 0.05)'
    : 'rgba(20, 20, 19, 0.035)';

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.floatOuter,
        wrapperWebStyle,
        {
          paddingBottom: Math.max(10, insets.bottom + 6),
          paddingHorizontal: isCompact ? 10 : 14,
        },
      ]}
    >
      <FrostedSurface
        variant="pill"
        borderEdges="all"
        blurTarget={blurTarget}
        style={[
          styles.floatPill,
          { maxWidth: isTablet ? 440 : 480 },
        ]}
        contentStyle={styles.floatPillContent}
      >
        <View
          style={styles.floatTabList}
          accessibilityRole="tablist"
          accessibilityLabel="App navigation"
        >
          {hasMeasuredThumb ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.floatGlidingThumb,
                {
                  left: thumbX,
                  width: thumbW,
                  height: thumbH,
                  backgroundColor: activePillBg,
                  borderColor: activePillBorder,
                },
              ]}
            />
          ) : null}

          {visibleRoutes.map((route) => {
            const meta = TAB_META[route.name];
            if (!meta) return null;
            const routeIndex = state.routes.findIndex(
              (r) => r.key === route.key
            );
            const focused = state.index === routeIndex;
            const hovered = hoveredKey === route.key;

            const onPress = () => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            };

            const onLongPress = () => {
              emitter.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            };

            return (
              <FloatingTabButton
                key={route.key}
                label={meta.label}
                icon={meta.icon}
                activeIcon={meta.activeIcon}
                focused={focused}
                hovered={hovered}
                hoverBg={hoverPillBg}
                fallbackActiveBg={activePillBg}
                hasMeasuredThumb={hasMeasuredThumb}
                reducedMotion={reducedMotion}
                onLayout={handleTabLayout(route.name)}
                onPress={onPress}
                onLongPress={onLongPress}
                onHoverIn={() => setHoveredKey(route.key)}
                onHoverOut={() =>
                  setHoveredKey((curr) => (curr === route.key ? null : curr))
                }
              />
            );
          })}
        </View>
      </FrostedSurface>
    </View>
  );
}

export default function AppTabsLayout() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const hydrated = useIsHydrated();
  const reducedMotion = useReducedMotion();

  const isDesktopNav = hydrated && Platform.OS === 'web' && width >= 1024;
  const isTabletFloat = hydrated && width >= 768 && !isDesktopNav;
  const isCompactBar = hydrated && width < 360;

  const blurTargetRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const androidBlurTarget =
    Platform.OS === 'android' ? blurTargetRef : undefined;

  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const homeCurrency = useSubscriptionStore((s) => s.homeCurrency);
  const entitlement = useSubscriptionStore((s) => s.entitlement);
  const [proModalVisible, setProModalVisible] = useState(false);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  // Desktop gliding pill state
  const [deskRects, setDeskRects] = useState<Record<string, MeasuredRect>>({});
  const deskAnimatedOnceRef = useRef(false);
  const [deskX] = useState(() => new Animated.Value(0));
  const [deskW] = useState(() => new Animated.Value(0));
  const [deskH] = useState(() => new Animated.Value(36));

  const totals = useMemo(
    () => calculateDashboardTotals(subscriptions, homeCurrency),
    [subscriptions, homeCurrency]
  );

  const handleNewFromNav = () => {
    if (!canAddActiveSubscription(totals.activeCount, entitlement)) {
      setProModalVisible(true);
      return;
    }
    router.push('/app/add');
  };

  const activeDesktopKey = useMemo(() => {
    if (
      pathname === '/app' ||
      pathname === '/app/' ||
      pathname === '/app/index'
    ) {
      return 'overview';
    }
    const found = DESKTOP_NAV_ITEMS.find(
      (i) => i.key !== 'overview' && pathname.startsWith(`/app/${i.key}`)
    );
    return found?.key ?? 'overview';
  }, [pathname]);

  const activeDeskRect = deskRects[activeDesktopKey];
  const hasDesktopThumb = Boolean(activeDeskRect && activeDeskRect.width > 0);

  useEffect(() => {
    if (!isDesktopNav || !activeDeskRect || activeDeskRect.width <= 0) return;

    deskX.stopAnimation();
    deskW.stopAnimation();
    deskH.stopAnimation();

    if (!deskAnimatedOnceRef.current || reducedMotion) {
      deskX.setValue(activeDeskRect.x);
      deskW.setValue(activeDeskRect.width);
      deskH.setValue(activeDeskRect.height);
      deskAnimatedOnceRef.current = true;
      return;
    }

    Animated.parallel([
      Animated.spring(deskX, {
        toValue: activeDeskRect.x,
        tension: MOTION_SPRING.snappy.tension,
        friction: MOTION_SPRING.snappy.friction,
        useNativeDriver: false,
      }),
      Animated.spring(deskW, {
        toValue: activeDeskRect.width,
        tension: MOTION_SPRING.snappy.tension,
        friction: MOTION_SPRING.snappy.friction,
        useNativeDriver: false,
      }),
      Animated.timing(deskH, {
        toValue: activeDeskRect.height,
        duration: 140,
        useNativeDriver: false,
      }),
    ]).start();
  }, [isDesktopNav, activeDeskRect, reducedMotion, deskX, deskW, deskH]);

  const handleDeskTabLayout = (key: string) => (evt: LayoutChangeEvent) => {
    const { x, width: w, height: h } = evt.nativeEvent.layout;
    setDeskRects((prev) => {
      const existing = prev[key];
      if (
        existing &&
        Math.abs(existing.x - x) < 0.5 &&
        Math.abs(existing.width - w) < 0.5 &&
        Math.abs(existing.height - h) < 0.5
      ) {
        return prev;
      }
      return { ...prev, [key]: { x, width: w, height: h } };
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <BlurTargetView ref={blurTargetRef} style={styles.tabsContainer}>
        <Tabs
          tabBar={(tabBarProps) =>
            isDesktopNav ? null : (
              <FloatingFrostedTabBar
                {...tabBarProps}
                isTablet={isTabletFloat}
                isCompact={isCompactBar}
                blurTarget={androidBlurTarget}
              />
            )
          }
          screenOptions={{
            headerShown: false,
            animation: reducedMotion ? 'none' : 'fade',
            tabBarStyle: { display: 'none' },
          }}
        >
          <Tabs.Screen name="index" options={{ title: 'Overview' }} />
          <Tabs.Screen name="subscriptions" options={{ title: 'Subs' }} />
          <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
          <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
        </Tabs>
      </BlurTargetView>

      {isDesktopNav ? (
        <FrostedSurface
          variant="bar"
          borderEdges="bottom"
          blurTarget={androidBlurTarget}
          style={[
            styles.desktopBarOverlay,
            Platform.OS === 'web'
              ? ({ position: 'fixed' } as unknown as ViewStyle)
              : undefined,
          ]}
        >
          <View style={styles.desktopInner}>
            <View style={styles.desktopLeft}>
              <Pressable
                onPress={() => router.push('/')}
                accessibilityRole="link"
                accessibilityLabel="Go to Subtrak home page"
                style={styles.logoTap}
              >
                <BrandLogo size="sm" />
              </Pressable>

              <View
                style={styles.navList}
                accessibilityRole="tablist"
                accessibilityLabel="Tracker sections"
              >
                {hasDesktopThumb ? (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.deskGlidingThumb,
                      {
                        left: deskX,
                        width: deskW,
                        height: deskH,
                        backgroundColor: colors.surfaceStrong,
                        borderColor: colors.border,
                      },
                    ]}
                  />
                ) : null}

                {DESKTOP_NAV_ITEMS.map((item) => {
                  const active = activeDesktopKey === item.key;
                  const hovered = hoveredKey === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onLayout={handleDeskTabLayout(item.key)}
                      onPress={() => router.push(item.href)}
                      onHoverIn={() => setHoveredKey(item.key)}
                      onHoverOut={() =>
                        setHoveredKey((curr) =>
                          curr === item.key ? null : curr
                        )
                      }
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.navItem,
                        {
                          backgroundColor:
                            !hasDesktopThumb && active
                              ? colors.surfaceStrong
                              : hovered && !active
                              ? colors.surfaceSubtle
                              : 'transparent',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.navItemText,
                          {
                            color:
                              active || hovered
                                ? colors.text
                                : colors.textSecondary,
                            fontWeight: active ? '600' : '500',
                          },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.rightActions}>
              {totals.yearlySavings > 0 ? (
                <Pressable
                  onPress={() => router.push('/app/settings')}
                  accessibilityRole="button"
                  accessibilityLabel={`Saved ${formatCurrency(
                    totals.yearlySavings,
                    homeCurrency
                  )} per year`}
                  style={({ pressed }) => [
                    styles.stashBadge,
                    {
                      backgroundColor: colors.accentSoft,
                      borderColor: colors.accentBorder,
                      transform:
                        pressed && !reducedMotion
                          ? [{ scale: 0.97 }]
                          : undefined,
                    },
                  ]}
                >
                  <View
                    style={[styles.stashDot, { backgroundColor: colors.accent }]}
                  />
                  <RollingNumber
                    value={totals.yearlySavings}
                    formatted={`+${formatCurrency(totals.yearlySavings, homeCurrency)}`}
                    style={[styles.stashText, { color: colors.accentDark }]}
                  />
                </Pressable>
              ) : null}

              <Button
                label="New"
                leftIcon="add"
                size="sm"
                variant="primary"
                onPress={handleNewFromNav}
              />
            </View>
          </View>
        </FrostedSurface>
      ) : null}

      <ProPreviewModal
        visible={proModalVisible}
        reason={LIMIT_REACHED_MESSAGE}
        onClose={() => setProModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  tabsContainer: {
    flex: 1,
  },
  desktopBarOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 60,
    zIndex: Z_INDEX.sticky,
  },
  desktopInner: {
    flex: 1,
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  desktopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  logoTap: {
    paddingVertical: 6,
    justifyContent: 'center',
  },
  navList: {
    marginLeft: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    position: 'relative',
  },
  deskGlidingThumb: {
    position: 'absolute',
    top: 0,
    borderRadius: 9,
    borderWidth: 1,
  },
  navItem: {
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 9,
    justifyContent: 'center',
    zIndex: 1,
  },
  navItemText: {
    fontSize: 13,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stashBadge: {
    height: 30,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stashDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  stashText: {
    fontSize: 12,
    fontWeight: '600',
  },
  floatOuter: {
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: Z_INDEX.sticky,
    alignItems: 'center',
  },
  floatOuterNative: {
    position: 'absolute',
  },
  floatPill: {
    width: '100%',
    borderRadius: 26,
  },
  floatPillContent: {
    padding: 5,
  },
  floatTabList: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    position: 'relative',
  },
  floatGlidingThumb: {
    position: 'absolute',
    top: 0,
    borderRadius: 21,
    borderWidth: 1,
  },
  floatTabItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    gap: 2,
    zIndex: 1,
  },
  floatTabLabel: {
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: -0.1,
  },
});
