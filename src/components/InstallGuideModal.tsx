import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getShareableAppUrl, type DeviceInstallState } from '../lib/pwa';
import {
  FONT_NUMERIC,
  FONT_SANS,
  RADIUS,
  TABULAR_NUMS,
  useTheme,
} from '../theme/theme';
import { QRCodeBox } from './QRCodeBox';
import { AnimatedModalShell } from './ui/AnimatedModalShell';
import { AppIcon } from './ui/AppIcon';
import { Button } from './ui/Button';

interface InstallGuideModalProps {
  visible: boolean;
  onClose: () => void;
  installState: DeviceInstallState;
}

export function InstallGuideModal({
  visible,
  onClose,
  installState,
}: InstallGuideModalProps) {
  const { colors } = useTheme();
  const [closeHovered, setCloseHovered] = useState(false);
  const appUrl = getShareableAppUrl();

  const renderBody = () => {
    if (installState === 'ios-inapp') {
      return (
        <View style={styles.section}>
          <Text style={[styles.lead, { color: colors.textSecondary }]}>
            Apple supports home-screen installation from Safari. Switch out of this in-app browser first:
          </Text>
          <View style={styles.steps}>
            <StepRow
              number="01"
              title="Open in Safari"
              detail="Tap the menu or compass icon in the corner and choose Open in Safari."
            />
            <StepRow
              number="02"
              title="Tap Share"
              detail="Tap the Share icon at the bottom of Safari."
            />
            <StepRow
              number="03"
              title="Add to Home Screen"
              detail="Select Add to Home Screen, then tap Add."
              last
            />
          </View>
        </View>
      );
    }

    if (installState === 'ios-safari') {
      return (
        <View style={styles.section}>
          <Text style={[styles.lead, { color: colors.textSecondary }]}>
            Put Subtrak on your iPhone or iPad home screen in three taps. No App Store needed.
          </Text>
          <View style={styles.steps}>
            <StepRow
              number="01"
              title="Tap Share"
              detail="Tap the Share button in Safari's bottom toolbar."
            />
            <StepRow
              number="02"
              title="Add to Home Screen"
              detail="Scroll down the share sheet and select Add to Home Screen."
            />
            <StepRow
              number="03"
              title="Confirm Add"
              detail="Tap Add in the top right. Subtrak opens full-screen and works offline."
              last
            />
          </View>
        </View>
      );
    }

    return (
      <View style={styles.section}>
        <Text style={[styles.lead, { color: colors.textSecondary }]}>
          Scan with your phone camera, or install straight from desktop Chrome or Edge.
        </Text>
        <View style={styles.qrCenter}>
          <QRCodeBox
            value={appUrl}
            size={140}
            caption="Point your phone camera here to open and install Subtrak"
          />
        </View>
        <View
          style={[
            styles.tipBox,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.tipTitle, { color: colors.text }]}>
            Desktop or Android browser
          </Text>
          <Text style={[styles.tipText, { color: colors.textSecondary }]}>
            Use the install icon in the address bar on desktop, or open the browser menu and tap Install app.
          </Text>
        </View>
      </View>
    );
  };

  return (
    <AnimatedModalShell
      visible={visible}
      onClose={onClose}
      dismissLabel="Dismiss install guide"
      cardStyle={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.headerMeta}>
          <Text
            accessibilityRole="header"
            style={[
              styles.title,
              { color: colors.text, fontFamily: FONT_SANS },
            ]}
          >
            Install Subtrak
          </Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Free progressive web app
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

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {renderBody()}
      </ScrollView>

      <Button label="Got it" onPress={onClose} variant="primary" size="lg" fullWidth />
    </AnimatedModalShell>
  );
}

function StepRow({
  number,
  title,
  detail,
  last = false,
}: {
  number: string;
  title: string;
  detail: string;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.stepRow,
        !last && { borderBottomWidth: 1, borderBottomColor: colors.divider },
      ]}
    >
      <View style={[styles.stepBadge, { backgroundColor: colors.accentSoft }]}>
        <Text
          style={[
            styles.stepNum,
            TABULAR_NUMS,
            { color: colors.accentDark, fontFamily: FONT_NUMERIC },
          ]}
        >
          {number}
        </Text>
      </View>
      <View style={styles.stepContent}>
        <Text style={[styles.stepTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.stepDetail, { color: colors.textSecondary }]}>
          {detail}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    maxWidth: 400,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerMeta: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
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
  section: {
    gap: 14,
  },
  lead: {
    fontSize: 13,
    lineHeight: 19,
  },
  steps: {
    gap: 2,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 11,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNum: {
    fontSize: 11,
    fontWeight: '700',
  },
  stepContent: {
    flex: 1,
    gap: 2,
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  stepDetail: {
    fontSize: 13,
    lineHeight: 18,
  },
  qrCenter: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  tipBox: {
    borderRadius: RADIUS.inner,
    borderWidth: 1,
    padding: 12,
    gap: 3,
  },
  tipTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  tipText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
