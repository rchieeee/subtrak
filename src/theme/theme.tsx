import React, { createContext, useContext, useMemo } from 'react';
import {
  Platform,
  useColorScheme,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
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
  warning: string;
  warningSoft: string;
  warningBorder: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
  scrim: string;
  badgeRing: string;
}

export const LIGHT_COLORS: ThemeColors = {
  isDark: false,
  bg: '#F7F6F3',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSubtle: '#F2F1ED',
  surfaceStrong: '#EAE8E2',
  surfaceHover: '#EFEEEA',
  border: '#E6E4DD',
  borderStrong: '#D5D2C9',
  divider: '#ECEAE3',
  text: '#141413',
  textSecondary: '#5E5C56',
  textMuted: '#6B6860',
  inverseBg: '#141413',
  inverseText: '#FFFFFF',
  accent: '#059669',
  accentDark: '#047857',
  accentSoft: '#ECFDF5',
  accentBorder: '#C6F1DE',
  warning: '#B45309',
  warningSoft: '#FEF7EC',
  warningBorder: '#F5D6A7',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FACACA',
  scrim: 'rgba(20, 20, 19, 0.45)',
  badgeRing: '#E6E4DD',
};

export const DARK_COLORS: ThemeColors = {
  isDark: true,
  bg: '#0E0E0D',
  surface: '#161614',
  surfaceElevated: '#1C1C19',
  surfaceSubtle: '#1E1E1B',
  surfaceStrong: '#262622',
  surfaceHover: '#232320',
  border: '#272723',
  borderStrong: '#383832',
  divider: '#23231F',
  text: '#F4F3EF',
  textSecondary: '#9D9A92',
  textMuted: '#8F8C84',
  inverseBg: '#F4F3EF',
  inverseText: '#141413',
  accent: '#10B981',
  accentDark: '#34D399',
  accentSoft: '#07281D',
  accentBorder: '#0F4D38',
  warning: '#F59E0B',
  warningSoft: '#241806',
  warningBorder: '#4F340B',
  danger: '#F87171',
  dangerSoft: '#291012',
  dangerBorder: '#571F23',
  scrim: 'rgba(0, 0, 0, 0.72)',
  badgeRing: '#272723',
};

export const RADIUS = {
  sm: 6,
  outer: 16,
  inner: 10,
  control: 10,
  segmentOuter: 10,
  segmentInner: 7,
  modal: 20,
  pill: 999,
} as const;

export const Z_INDEX = {
  base: 0,
  sticky: 10,
  modal: 50,
  toast: 70,
} as const;

export const FONT_DISPLAY = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  default: undefined,
});

export const FONT_SANS = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  default: undefined,
});

export const FONT_MONO = Platform.select({
  web: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export const TABULAR_NUMS: TextStyle = {
  fontVariant: ['tabular-nums'],
};

/**
 * Precision Warm Neutral typography tokens (v3.0):
 * - Crisp Plus Jakarta Sans ('400'–'700') with optical negative tracking
 * - JetBrains Mono for ISO dates, alerts, counts, and step indices
 */
export const TYPE_RULES = {
  h1: {
    fontSize: 36,
    fontWeight: '700' as const,
    lineHeight: 42,
    letterSpacing: -1.1,
    fontFamily: FONT_DISPLAY,
  },
  h2: {
    fontSize: 22,
    fontWeight: '700' as const,
    lineHeight: 28,
    letterSpacing: -0.55,
    fontFamily: FONT_DISPLAY,
  },
  section: { fontSize: 14, fontWeight: '600' as const, lineHeight: 20 },
  body: { fontSize: 14, fontWeight: '500' as const, lineHeight: 21 },
  meta: { fontSize: 12, fontWeight: '500' as const, lineHeight: 17 },
} as const;

export function getCardElevation(isDark: boolean): ViewStyle {
  if (isDark) {
    return {
      borderWidth: 1,
      borderColor: '#272723',
    };
  }
  if (Platform.OS === 'web') {
    return {
      borderWidth: 1,
      borderColor: '#E6E4DD',
      boxShadow: '0 1px 2px rgba(20, 20, 19, 0.03)',
    } as ViewStyle;
  }
  return {
    borderWidth: 1,
    borderColor: '#E6E4DD',
  };
}

export function getModalElevation(isDark: boolean): ViewStyle {
  if (isDark) {
    return {
      borderWidth: 1,
      borderColor: '#383832',
    };
  }
  if (Platform.OS === 'web') {
    return {
      borderWidth: 1,
      borderColor: '#E6E4DD',
      boxShadow:
        '0 20px 50px rgba(20, 20, 19, 0.14), 0 4px 12px rgba(20, 20, 19, 0.06)',
    } as ViewStyle;
  }
  return {
    borderWidth: 1,
    borderColor: '#E6E4DD',
    shadowColor: '#141413',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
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

  const isDark =
    themePreference === 'dark' ||
    (themePreference === 'system' && systemScheme === 'dark');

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
