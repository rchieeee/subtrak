import React, { createContext, useContext, useEffect, useMemo } from 'react';
import {
  Platform,
  useColorScheme,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useIsHydrated } from './motion';
import { useSubscriptionStore } from '../store/useSubscriptionStore';

export interface ThemeColors {
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceElevated: string;
  surfaceSubtle: string;
  surfaceStrong: string;
  surfaceHover: string;
  border: string;
  borderStrong: string;
  divider: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  inverseBg: string;
  inverseText: string;
  accent: string;
  accentDark: string;
  accentSoft: string;
  accentBorder: string;
  /** Text/icons placed on an accent fill */
  onAccent: string;
  warning: string;
  warningSoft: string;
  warningBorder: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
  scrim: string;
  badgeRing: string;
}

/**
 * Apple system palette (v4). Values follow iOS semantic colors
 * (systemGroupedBackground, secondarySystemGroupedBackground, label…), with
 * secondary text nudged darker so small copy still clears WCAG AA (Apple's own
 * secondaryLabel is ~3.5:1 on white). Green is the single brand tint: it marks
 * interactive elements and money you keep. Orange means trials, red destroys.
 */
const isWeb = Platform.OS === 'web';

export const LIGHT_COLORS: ThemeColors = {
  isDark: false,
  bg: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSubtle: '#F2F2F7',
  surfaceStrong: '#E5E5EA',
  surfaceHover: '#EBEBF0',
  border: '#E5E5EA',
  borderStrong: '#C7C7CC',
  divider: isWeb ? '#E5E5EA' : '#C6C6C8',
  text: '#000000',
  textSecondary: '#6C6C70',
  textMuted: '#737378',
  inverseBg: '#000000',
  inverseText: '#FFFFFF',
  accent: '#248A3D',
  accentDark: '#1E7A34',
  accentSoft: '#E9F7ED',
  accentBorder: '#C3E8CD',
  onAccent: '#FFFFFF',
  warning: '#B35000',
  warningSoft: '#FFF4E6',
  warningBorder: '#FFD9AD',
  danger: '#D70015',
  dangerSoft: '#FFEDEC',
  dangerBorder: '#FFCBC7',
  scrim: 'rgba(0, 0, 0, 0.4)',
  badgeRing: 'rgba(0, 0, 0, 0.06)',
};

export const DARK_COLORS: ThemeColors = {
  isDark: true,
  bg: '#000000',
  surface: '#1C1C1E',
  surfaceElevated: '#2C2C2E',
  surfaceSubtle: '#2C2C2E',
  surfaceStrong: '#3A3A3C',
  surfaceHover: '#2C2C2E',
  border: '#38383A',
  borderStrong: '#48484A',
  divider: isWeb ? '#2C2C2E' : '#38383A',
  text: '#FFFFFF',
  textSecondary: '#AEAEB2',
  textMuted: '#98989F',
  inverseBg: '#FFFFFF',
  inverseText: '#000000',
  accent: '#30D158',
  accentDark: '#4CDB72',
  accentSoft: '#0E2A16',
  accentBorder: '#1D4A2A',
  onAccent: '#04210E',
  warning: '#FF9F0A',
  warningSoft: '#2B1C05',
  warningBorder: '#58390C',
  danger: '#FF453A',
  dangerSoft: '#2E0E0C',
  dangerBorder: '#5E1C17',
  scrim: 'rgba(0, 0, 0, 0.6)',
  badgeRing: 'rgba(255, 255, 255, 0.10)',
};

/** The iOS switch thumb is white in light and dark appearance. */
export const SWITCH_THUMB = '#FFFFFF';

export const RADIUS = {
  sm: 6,
  outer: 14,
  inner: 10,
  control: 10,
  segmentOuter: 9,
  segmentInner: 7,
  modal: 22,
  pill: 999,
} as const;

export const Z_INDEX = {
  base: 0,
  sticky: 10,
  modal: 50,
  toast: 70,
} as const;

/**
 * San Francisco everywhere: native uses the system font (undefined), web uses
 * the platform UI stack, which resolves to SF on Apple devices, Segoe UI on
 * Windows and Roboto on Android. No web-font download, no third-party request.
 */
const SYSTEM_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const SYSTEM_DISPLAY_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const FONT_DISPLAY = Platform.select({ web: SYSTEM_DISPLAY_STACK, default: undefined });

export const FONT_SANS = Platform.select({ web: SYSTEM_STACK, default: undefined });

/**
 * Figures (prices, counts, dates) use the same system face with tabular digits
 * rather than a monospace font. Pair with TABULAR_NUMS so columns line up.
 */
export const FONT_NUMERIC = FONT_SANS;

export const TABULAR_NUMS: TextStyle = {
  fontVariant: ['tabular-nums'],
};

/**
 * iOS Dynamic Type defaults (Large Title 34, Title 2 22, Headline 17,
 * Body 17, Subheadline 15, Footnote 13). On iOS the system font applies its own
 * optical tracking, so letterSpacing is only set for web/Android.
 */
const tightTracking = (value: number) => (Platform.OS === 'ios' ? undefined : value);

export const TYPE_RULES = {
  h1: {
    fontSize: 34,
    fontWeight: '700' as const,
    lineHeight: 41,
    letterSpacing: tightTracking(-0.6),
    fontFamily: FONT_DISPLAY,
  },
  h2: {
    fontSize: 22,
    fontWeight: '700' as const,
    lineHeight: 28,
    letterSpacing: tightTracking(-0.3),
    fontFamily: FONT_DISPLAY,
  },
  section: { fontSize: 15, fontWeight: '600' as const, lineHeight: 20 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 20 },
  meta: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
} as const;

/**
 * Grouped cards sit on the grouped background without borders, the way iOS
 * Settings and Wallet do. Dark mode relies on the #1C1C1E vs #000 step.
 */
export function getCardElevation(isDark: boolean): ViewStyle {
  if (isDark || Platform.OS !== 'web') {
    return { borderWidth: 0 };
  }
  return {
    borderWidth: 0,
    boxShadow: '0 0.5px 0 rgba(0, 0, 0, 0.04)',
  } as ViewStyle;
}

export function getModalElevation(isDark: boolean): ViewStyle {
  if (isDark) {
    return {
      borderWidth: 0,
    };
  }
  if (Platform.OS === 'web') {
    return {
      borderWidth: 0,
      boxShadow: '0 24px 60px rgba(0, 0, 0, 0.16), 0 2px 8px rgba(0, 0, 0, 0.06)',
    } as ViewStyle;
  }
  return {
    borderWidth: 0,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.14,
    shadowRadius: 28,
    elevation: 8,
  };
}

interface ThemeContextValue {
  colors: ThemeColors;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextValue>({
  colors: LIGHT_COLORS,
  isDark: false,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const themePreference = useSubscriptionStore((s) => s.themePreference);
  const hydrated = useIsHydrated();

  const isDark =
    hydrated &&
    (themePreference === 'dark' ||
      (themePreference === 'system' && systemScheme === 'dark'));

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    }
  }, [isDark]);

  const value = useMemo(
    () => ({
      colors: isDark ? DARK_COLORS : LIGHT_COLORS,
      isDark,
    }),
    [isDark]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
