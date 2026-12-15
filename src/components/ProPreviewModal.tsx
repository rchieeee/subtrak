import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useToast } from '../context/ToastContext';
import { FREE_ACTIVE_LIMIT, PRO_FEATURES } from '../lib/entitlements';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import {
  FONT_NUMERIC,
  FONT_SANS,
  RADIUS,
  useTheme,
} from '../theme/theme';
import { AnimatedModalShell } from './ui/AnimatedModalShell';
import { AppIcon } from './ui/AppIcon';
import { SymbolSwap } from './ui/SymbolSwap';

interface ProPreviewModalProps {
  visible: boolean;
  onClose: () => void;
  reason?: string;
}

export function ProPreviewModal({
  visible,
  onClose,
  reason,
}: ProPreviewModalProps) {
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();
  const waitlistEmail = useSubscriptionStore((s) => s.waitlistEmail);
  const joinWaitlist = useSubscriptionStore((s) => s.joinWaitlist);

  const [email, setEmail] = useState(waitlistEmail ?? '');
  const [error, setError] = useState('');
  const [closeHovered, setCloseHovered] = useState(false);

  const handleJoin = () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@') || !trimmed.includes('.')) {
      setError('Enter a valid email address.');
      return;
    }
    setError('');
    joinWaitlist(trimmed);
    showToast({
      message: 'Early-bird spot reserved',
      detail: trimmed.toLowerCase(),
      tone: 'success',
    });
  };

  return (
    <AnimatedModalShell
      visible={visible}
      onClose={onClose}
      dismissLabel="Dismiss Pro preview"
      cardStyle={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.headerMeta}>
          <View style={styles.headerTitleRow}>
            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                { color: colors.text, fontFamily: FONT_SANS },
              ]}
            >
              Subtrak Pro
            </Text>
            <View
              style={[
                styles.badgePill,
                { backgroundColor: colors.accentSoft },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  { color: colors.accentDark, fontFamily: FONT_NUMERIC },
                ]}
              >
                Early bird $49
              </Text>
            </View>
          </View>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {reason ||
              `Free covers up to ${FREE_ACTIVE_LIMIT} active plans. Reserve early-bird lifetime access for $49 (regular $19.99/yr).`}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          onHoverIn={() => setCloseHovered(true)}
          onHoverOut={() => setCloseHovered(false)}
          hitSlop={6}
          style={({ pressed }) => [
            styles.closeBtn,
            {
              backgroundColor: closeHovered
                ? colors.surfaceStrong
                : colors.surfaceSubtle,
              transform: pressed ? [{ scale: 0.95 }] : undefined,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Close dialog"
        >
          <AppIcon name="close" size={15} color={colors.textSecondary} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        <View
          style={[
            styles.featureList,
            {
              borderColor: colors.border,
              backgroundColor: colors.surfaceSubtle,
            },
          ]}
        >
          {PRO_FEATURES.map((feat, idx) => (
            <View
              key={feat.id}
              style={[
                styles.featureRow,
                idx > 0 && {
                  borderTopWidth: 1,
                  borderTopColor: colors.divider,
                },
              ]}
            >
              <Text style={[styles.featureTitle, { color: colors.text }]}>
                {feat.title}
              </Text>
              <Text
                style={[
                  styles.featureDesc,
                  { color: colors.textSecondary },
                ]}
              >
                {feat.description}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>

      {waitlistEmail ? (
        <View
          style={[
            styles.confirmedPill,
            {
              backgroundColor: colors.accentSoft,
              borderColor: colors.accentBorder,
            },
          ]}
        >
          <AppIcon name="checkmark-circle" size={18} color={colors.accent} />
          <Text style={[styles.confirmedText, { color: colors.accentDark }]}>
            On the early-bird list ({waitlistEmail}).
          </Text>
        </View>
      ) : (
        <View style={styles.formWrap}>
          <View
            style={[
              styles.inlineInputBar,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: error ? colors.danger : colors.border,
              },
            ]}
          >
            <TextInput
              value={email}
              onChangeText={(val) => {
                setEmail(val);
                if (error) setError('');
              }}
              placeholder="Enter your email for early bird"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              onSubmitEditing={handleJoin}
              accessibilityLabel="Email address for early-bird waitlist"
              style={[styles.inlineInput, { color: colors.text }]}
            />
            <Pressable
              onPress={handleJoin}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Join early-bird waitlist"
              style={({ pressed }) => [
                styles.submitBtn,
                {
                  backgroundColor: isDark ? colors.accent : colors.accentDark,
                  transform: pressed ? [{ scale: 0.95 }] : undefined,
                },
              ]}
            >
              <SymbolSwap
                name={waitlistEmail ? 'checkmark' : 'arrow-forward'}
                size={15}
                color={isDark ? '#07241A' : '#FFFFFF'}
              />
            </Pressable>
          </View>
          {error ? (
            <View style={styles.errorRow} accessibilityLiveRegion="polite">
              <AppIcon
                name="alert-circle-outline"
                size={14}
                color={colors.danger}
              />
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {error}
              </Text>
            </View>
          ) : null}
        </View>
      )}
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
    gap: 5,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  badgePill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  featureList: {
    borderRadius: RADIUS.inner,
    borderWidth: 1,
    overflow: 'hidden',
  },
  featureRow: {
    padding: 12,
    gap: 2,
  },
  featureTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  featureDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  formWrap: {
    gap: 6,
  },
  inlineInputBar: {
    height: 44,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineInput: {
    flex: 1,
    fontSize: 13,
    height: '100%',
  },
  submitBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '500',
  },
  confirmedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.inner,
    borderWidth: 1,
  },
  confirmedText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
});
