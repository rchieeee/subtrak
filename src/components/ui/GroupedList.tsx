import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useReducedMotion } from '../../theme/motion';
import {
  FONT_SANS,
  getCardElevation,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../../theme/theme';
import { AppIcon, type AppIconName } from './AppIcon';
import { HairlineDivider } from './Surface';

/**
 * iOS inset-grouped list: a section header and footer outside the card,
 * rows separated by hairlines that start where the text starts.
 */
export function ListSection({
  header,
  footer,
  plain = false,
  children,
  style,
}: {
  header?: string;
  footer?: string;
  /** Rows without icon tiles: separators start at the row's text edge. */
  plain?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, isDark } = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.section, style]}>
      {header ? (
        <Text
          accessibilityRole="header"
          style={[styles.header, { color: colors.textSecondary }]}
        >
          {header}
        </Text>
      ) : null}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface },
          getCardElevation(isDark),
        ]}
      >
        {rows.map((row, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 ? (
              <HairlineDivider insetLeft={plain ? ROW_PAD : ROW_TEXT_INSET} />
            ) : null}
            {row}
          </React.Fragment>
        ))}
      </View>
      {footer ? (
        <Text style={[styles.footer, { color: colors.textSecondary }]}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

type TileTone = 'accent' | 'neutral' | 'warning' | 'danger';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Right-aligned value, like "USD" or "5 of 10". */
  value?: string;
  icon?: AppIconName;
  tone?: TileTone;
  /** Red title for a destructive action. */
  destructive?: boolean;
  /** Shows a chevron: the row opens something. */
  chevron?: boolean;
  /** An external link: shows an arrow out instead of a chevron. */
  external?: boolean;
  /** Shows a checkmark: the row is the current choice in a picker. */
  checked?: boolean;
  /** Replaces value and chevron, e.g. a button or segmented control. */
  accessory?: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

const TILE = 30;
const ROW_PAD = 16;
const ROW_TEXT_INSET = ROW_PAD + TILE + 14;

export function ListRow({
  title,
  subtitle,
  value,
  icon,
  tone = 'accent',
  destructive = false,
  chevron = false,
  external = false,
  checked,
  accessory,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: ListRowProps) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();

  const tileColor =
    tone === 'danger' || destructive
      ? colors.danger
      : tone === 'warning'
      ? colors.warning
      : tone === 'neutral'
      ? colors.textSecondary
      : colors.accent;

  const body = (pressed: boolean) => (
    <View
      style={[
        styles.row,
        !icon && styles.rowNoIcon,
        { backgroundColor: pressed ? colors.surfaceHover : 'transparent' },
      ]}
    >
      {icon ? (
        <View style={[styles.tile, { backgroundColor: tileColor }]}>
          {/* The card colour reads on every tile tint in both appearances (4.5:1 or better). */}
          <AppIcon name={icon} size={18} color={colors.surface} />
        </View>
      ) : null}
      <View style={styles.text}>
        <Text
          style={[
            styles.title,
            { color: destructive ? colors.danger : colors.text },
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {accessory ?? (
        <View style={styles.trailing}>
          {value ? (
            <Text
              numberOfLines={1}
              style={[styles.value, TABULAR_NUMS, { color: colors.textSecondary }]}
            >
              {value}
            </Text>
          ) : null}
          {checked ? (
            <AppIcon name="checkmark" size={18} color={colors.accent} />
          ) : null}
          {chevron ? (
            <AppIcon name="chevron-forward" size={16} color={colors.borderStrong} />
          ) : null}
          {external ? (
            <AppIcon name="open-outline" size={16} color={colors.textSecondary} />
          ) : null}
        </View>
      )}
    </View>
  );

  if (!onPress) return body(false);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? [title, value, subtitle].filter(Boolean).join(', ')
      }
      accessibilityHint={accessibilityHint}
      accessibilityState={checked !== undefined ? { selected: checked } : undefined}
      style={({ pressed }) =>
        pressed && !reducedMotion ? { opacity: 0.92 } : undefined
      }
    >
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 7,
  },
  header: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
    paddingHorizontal: ROW_PAD,
    fontFamily: FONT_SANS,
  },
  footer: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: ROW_PAD,
    fontFamily: FONT_SANS,
  },
  card: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  row: {
    minHeight: 50,
    paddingHorizontal: ROW_PAD,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  rowNoIcon: {
    minHeight: 46,
  },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    fontFamily: FONT_SANS,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
    maxWidth: '50%',
  },
  value: {
    fontSize: 17,
    lineHeight: 22,
    fontFamily: FONT_SANS,
  },
});
