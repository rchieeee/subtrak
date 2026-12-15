import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  formatFriendlyDate,
  formatLocalDate,
  isValidDateString,
  parseLocalDate,
} from '../../lib/money';
import { FONT_SANS, RADIUS, useTheme } from '../../theme/theme';
import { AppIcon } from './AppIcon';

export interface DateFieldProps {
  /** Local calendar date as YYYY-MM-DD. Invalid or empty shows today. */
  value: string;
  onChange: (next: string) => void;
  accessibilityLabel: string;
  /** Earliest selectable day, YYYY-MM-DD. */
  minimumDate?: string;
  invalid?: boolean;
}

/**
 * Native date field. iOS shows the system compact date button (tap for the
 * calendar popover). Android shows a field that opens the Material date
 * dialog. Web lives in DateField.web.tsx.
 */
export function DateField({
  value,
  onChange,
  accessibilityLabel,
  minimumDate,
  invalid,
}: DateFieldProps) {
  const { colors, isDark } = useTheme();
  const [androidOpen, setAndroidOpen] = useState(false);
  const date = parseLocalDate(value);
  const min =
    minimumDate && isValidDateString(minimumDate)
      ? parseLocalDate(minimumDate)
      : undefined;

  if (Platform.OS === 'ios') {
    return (
      <View style={styles.iosRow} accessibilityLabel={accessibilityLabel}>
        <DateTimePicker
          value={date}
          mode="date"
          display="compact"
          minimumDate={min}
          accentColor={colors.accent}
          themeVariant={isDark ? 'dark' : 'light'}
          onValueChange={(_event, next) => onChange(formatLocalDate(next))}
        />
      </View>
    );
  }

  const label = isValidDateString(value)
    ? formatFriendlyDate(value, { weekday: true })
    : 'Choose a date';

  return (
    <>
      <Pressable
        onPress={() => setAndroidOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}, ${label}`}
        accessibilityHint="Opens a calendar"
        style={({ pressed }) => [
          styles.field,
          {
            backgroundColor: colors.surfaceSubtle,
            borderColor: invalid ? colors.danger : colors.border,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <Text style={[styles.fieldText, { color: colors.text }]}>{label}</Text>
        <AppIcon name="calendar-outline" size={18} color={colors.textSecondary} />
      </Pressable>
      {androidOpen ? (
        <DateTimePicker
          value={date}
          mode="date"
          presentation="dialog"
          minimumDate={min}
          accentColor={colors.accent}
          themeVariant={isDark ? 'dark' : 'light'}
          onValueChange={(_event, next) => {
            setAndroidOpen(false);
            onChange(formatLocalDate(next));
          }}
          onDismiss={() => setAndroidOpen(false)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  iosRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  field: {
    height: 44,
    borderWidth: 1,
    borderRadius: RADIUS.control,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldText: {
    fontSize: 16,
    fontFamily: FONT_SANS,
  },
});
