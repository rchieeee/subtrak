import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FREE_ACTIVE_LIMIT, PRO_FEATURES } from '../lib/entitlements';
import { FONT_SANS, RADIUS, useTheme } from '../theme/theme';
import { AnimatedModalShell } from './ui/AnimatedModalShell';
import { AppIcon } from './ui/AppIcon';
import { Button } from './ui/Button';
import { HairlineDivider } from './ui/Surface';

interface ProPreviewModalProps {
  visible: boolean;
  onClose: () => void;
  reason?: string;
}

/**
 * Pro is not on sale yet. This sheet says so plainly and lists what is
 * planned; it never collects an email or implies a reservation, because
 * there is no server to send one to.
 */
export function ProPreviewModal({
  visible,
  onClose,
  reason,
}: ProPreviewModalProps) {
  const { colors, isDark } = useTheme();
  // The sheet itself sits on surfaceElevated in dark mode, so inset fills step up once.
  const insetFill = isDark ? colors.surfaceStrong : colors.surfaceSubtle;

  return (
    <AnimatedModalShell
      visible={visible}
      onClose={onClose}
      dismissLabel="Close"
      cardStyle={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.headerMeta}>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.text }]}
          >
            Subtrak Pro
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {reason ||
              `Pro isn’t available yet. Until it is, the free plan tracks up to ${FREE_ACTIVE_LIMIT} active subscriptions.`}
          </Text>
        </View>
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
        <Text style={[styles.listHeader, { color: colors.textSecondary }]}>
          Planned for Pro
        </Text>
        <View style={[styles.list, { backgroundColor: insetFill }]}>
          {PRO_FEATURES.map((feat, idx) => (
            <React.Fragment key={feat.id}>
              {idx > 0 ? <HairlineDivider insetLeft={48} /> : null}
              <View style={styles.row}>
                <View style={styles.rowIcon}>
                  <AppIcon name={feat.icon} size={20} color={colors.textSecondary} />
                </View>
                <View style={styles.rowText}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    {feat.title}
                  </Text>
                  <Text style={[styles.rowBody, { color: colors.textSecondary }]}>
                    {feat.description}
                  </Text>
                </View>
              </View>
            </React.Fragment>
          ))}
        </View>
      </ScrollView>

      <Button label="Done" variant="secondary" size="lg" fullWidth onPress={onClose} />
    </AnimatedModalShell>
  );
}

const styles = StyleSheet.create({
  card: {
    maxWidth: 420,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerMeta: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontFamily: FONT_SANS,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 20,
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
  },
  listHeader: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    fontFamily: FONT_SANS,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  list: {
    borderRadius: RADIUS.outer,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowIcon: {
    width: 22,
    alignItems: 'center',
    paddingTop: 1,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  rowBody: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
});
