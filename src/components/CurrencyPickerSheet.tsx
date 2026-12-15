import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CURRENCY_LIST } from '../data/currencies';
import { FONT_SANS, RADIUS, TABULAR_NUMS, useTheme } from '../theme/theme';
import type { CurrencyCode } from '../types/subscription';
import { AnimatedModalShell } from './ui/AnimatedModalShell';
import { AppIcon } from './ui/AppIcon';
import { HairlineDivider } from './ui/Surface';

interface CurrencyPickerSheetProps {
  visible: boolean;
  value: CurrencyCode;
  onChange: (code: CurrencyCode) => void;
  onClose: () => void;
}

/** A checklist of currencies, the way iOS Settings picks one value from many. */
export function CurrencyPickerSheet({
  visible,
  value,
  onChange,
  onClose,
}: CurrencyPickerSheetProps) {
  const { colors, isDark } = useTheme();
  const insetFill = isDark ? colors.surfaceStrong : colors.surfaceSubtle;

  return (
    <AnimatedModalShell
      visible={visible}
      onClose={onClose}
      dismissLabel="Close"
      cardStyle={styles.card}
    >
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          Currency
        </Text>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          style={({ pressed }) => [
            styles.closeBtn,
            { backgroundColor: insetFill, opacity: pressed ? 0.6 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <AppIcon name="close" size={14} color={colors.textSecondary} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        <View
          accessibilityRole="radiogroup"
          style={[styles.list, { backgroundColor: insetFill }]}
        >
          {CURRENCY_LIST.map((cur, idx) => {
            const selected = cur.code === value;
            return (
              <React.Fragment key={cur.code}>
                {idx > 0 ? <HairlineDivider insetLeft={16} /> : null}
                <Pressable
                  onPress={() => {
                    onChange(cur.code);
                    onClose();
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${cur.name}, ${cur.code}`}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && { backgroundColor: colors.surfaceHover },
                  ]}
                >
                  <Text style={[styles.name, { color: colors.text }]}>{cur.name}</Text>
                  <Text
                    style={[styles.code, TABULAR_NUMS, { color: colors.textSecondary }]}
                  >
                    {cur.code}
                  </Text>
                  <View style={styles.check}>
                    {selected ? (
                      <AppIcon name="checkmark" size={18} color={colors.accent} />
                    ) : null}
                  </View>
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>
      </ScrollView>

      <Text style={[styles.note, { color: colors.textSecondary }]}>
        Totals show in this currency. Plans billed in another one are converted
        with fixed exchange rates, not live ones, so treat those totals as
        estimates.
      </Text>
    </AnimatedModalShell>
  );
}

const styles = StyleSheet.create({
  card: {
    maxWidth: 420,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
    maxHeight: 440,
  },
  list: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  row: {
    minHeight: 46,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  name: {
    flex: 1,
    fontSize: 17,
    lineHeight: 22,
    fontFamily: FONT_SANS,
  },
  code: {
    fontSize: 15,
    fontFamily: FONT_SANS,
  },
  check: {
    width: 20,
    alignItems: 'flex-end',
  },
  note: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
});
