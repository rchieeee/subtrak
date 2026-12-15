import React from 'react';
import { isValidDateString } from '../../lib/money';
import { FONT_SANS, RADIUS, useTheme } from '../../theme/theme';
import type { DateFieldProps } from './DateField';

/**
 * Web date field: the browser's own date input, which gives a native picker
 * on iOS Safari, Android Chrome and desktop browsers. Its value is already
 * YYYY-MM-DD, the format the store uses.
 */
export function DateField({
  value,
  onChange,
  accessibilityLabel,
  minimumDate,
  invalid,
}: DateFieldProps) {
  const { colors, isDark } = useTheme();

  return React.createElement('input', {
    type: 'date',
    value: isValidDateString(value) ? value : '',
    min: minimumDate && isValidDateString(minimumDate) ? minimumDate : undefined,
    'aria-label': accessibilityLabel,
    'aria-invalid': invalid || undefined,
    onChange: (event: { target: { value: string } }) =>
      onChange(event.target.value),
    style: {
      boxSizing: 'border-box',
      width: '100%',
      height: 44,
      padding: '0 12px',
      borderRadius: RADIUS.control,
      border: `1px solid ${invalid ? colors.danger : colors.border}`,
      backgroundColor: colors.surfaceSubtle,
      color: colors.text,
      fontFamily: FONT_SANS,
      fontSize: 16,
      colorScheme: isDark ? 'dark' : 'light',
      accentColor: colors.accent,
      outlineColor: colors.accent,
    },
  });
}
