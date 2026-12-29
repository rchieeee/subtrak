import React, { useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { DOWNLOAD_CONFIG } from '../config/downloads';
import {
  detectInstallPlatform,
  getInstallPromptCopy,
  type InstallPlatform,
  type InstallPromptReason,
} from '../lib/appMode';
import { tapFeedback } from '../lib/haptics';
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
import { SegmentedControl, type SegmentOption } from './ui/SegmentedControl';

interface InstallGuideModalProps {
  visible: boolean;
  onClose: () => void;
  installState: DeviceInstallState;
  hasNativePrompt?: boolean;
  onPromptBrowserInstall?: () => Promise<boolean>;
  reason?: InstallPromptReason;
}

const PLATFORM_OPTIONS: readonly SegmentOption<InstallPlatform>[] = [
  { key: 'android', label: 'Android' },
  { key: 'ios', label: 'iPhone' },
  { key: 'desktop', label: 'Desktop' },
];

export function InstallGuideModal({
  visible,
  onClose,
  installState,
  hasNativePrompt = false,
  onPromptBrowserInstall,
  reason,
}: InstallGuideModalProps) {
  const { colors, isDark } = useTheme();
  const [closeHovered, setCloseHovered] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<InstallPlatform>(() =>
    reason?.preferredPlatform ?? detectInstallPlatform()
  );

  // Reset selected tab cleanly each time the sheet opens.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setSelectedPlatform(reason?.preferredPlatform ?? detectInstallPlatform());
    }
  }

  const defaults = getInstallPromptCopy();
  const title = reason?.title ?? defaults.title ?? 'Install Subtrak';
  const subtitle = reason?.subtitle ?? defaults.subtitle ?? '';
  const appUrl = getShareableAppUrl();
  const insetFill = isDark ? colors.surfaceStrong : colors.surfaceSubtle;

  const hasAndroidApk = DOWNLOAD_CONFIG.androidApkUrl.trim().length > 0;
  const hasIosStoreLink = DOWNLOAD_CONFIG.iosAppStoreUrl.trim().length > 0;

  const handleOpenExternal = (url: string) => {
    tapFeedback();
    void Linking.openURL(url);
  };

  const renderAndroidTab = () => (
    <View style={styles.section}>
      <View style={[styles.calloutBox, { backgroundColor: insetFill }]}>
        <AppIcon name="notifications-outline" size={18} color={colors.accent} />
        <Text style={[styles.calloutText, { color: colors.text }]}>
          Native Android alerts notify you before renewals and free trials end — with an{' '}
          <Text style={styles.bold}>Open billing page</Text> button to cancel right away.
        </Text>
      </View>

      {hasAndroidApk ? (
        <>
          <Button
            label={`Download Android APK (v${DOWNLOAD_CONFIG.version})`}
            leftIcon="download-outline"
            variant="primary"
            size="lg"
            fullWidth
            onPress={() => handleOpenExternal(DOWNLOAD_CONFIG.androidApkUrl)}
          />
          <View style={styles.steps}>
            <StepRow
              number="01"
              title="Download the APK"
              detail="Tap the button above to save subtrak.apk on your Android phone."
            />
            <StepRow
              number="02"
              title="Open the file"
              detail="Tap the finished download. If Android asks, allow installs from your browser once."
            />
            <StepRow
              number="03"
              title="Allow notifications"
              detail="Open Subtrak and allow renewal alerts so you hear before any bill hits."
              last
            />
          </View>
        </>
      ) : (
        <>
          {hasNativePrompt && onPromptBrowserInstall ? (
            <Button
              label="Install Android app now"
              leftIcon="download-outline"
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => void onPromptBrowserInstall()}
            />
          ) : (
            <View style={styles.steps}>
              <StepRow
                number="01"
                title="Open Chrome menu"
                detail="Tap the three dots (⋮) in the top right corner of Chrome."
              />
              <StepRow
                number="02"
                title="Tap Install app"
                detail="Choose Install app or Add to Home screen, then confirm Install."
              />
              <StepRow
                number="03"
                title="Open from Home Screen"
                detail="Launch Subtrak from your app icon to save subscriptions and set alerts."
                last
              />
            </View>
          )}
          <Button
            label="View Android APK releases"
            leftIcon="open-outline"
            variant="secondary"
            size="md"
            fullWidth
            onPress={() => handleOpenExternal(DOWNLOAD_CONFIG.androidReleasesPageUrl)}
          />
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>
            Direct .apk builds are published on GitHub Releases once signed with Expo EAS.
          </Text>
        </>
      )}
    </View>
  );

  const renderIosTab = () => (
    <View style={styles.section}>
      {hasIosStoreLink ? (
        <>
          <Text style={[styles.lead, { color: colors.textSecondary }]}>
            Install the native iPhone &amp; iPad app for automatic lock-screen renewal alerts with direct cancel links.
          </Text>
          <Button
            label="Download for iPhone & iPad"
            leftIcon="download-outline"
            variant="primary"
            size="lg"
            fullWidth
            onPress={() => handleOpenExternal(DOWNLOAD_CONFIG.iosAppStoreUrl)}
          />
        </>
      ) : (
        <>
          <Text style={[styles.lead, { color: colors.textSecondary }]}>
            {installState === 'ios-inapp'
              ? 'Apple only allows home-screen installation from Safari. Switch out of this in-app browser first:'
              : 'Install Subtrak on your iPhone or iPad Home Screen in three taps. No App Store needed.'}
          </Text>
          <View style={styles.steps}>
            {installState === 'ios-inapp' ? (
              <>
                <StepRow
                  number="01"
                  title="Open in Safari"
                  detail="Tap the menu or compass icon in the corner and choose Open in Safari."
                />
                <StepRow
                  number="02"
                  title="Tap Share"
                  detail="Tap the Share button in Safari’s bottom toolbar."
                />
                <StepRow
                  number="03"
                  title="Add to Home Screen"
                  detail="Scroll down, choose Add to Home Screen, then tap Add."
                  last
                />
              </>
            ) : (
              <>
                <StepRow
                  number="01"
                  title="Tap Share in Safari"
                  detail="Tap the Share button at the bottom of Safari."
                />
                <StepRow
                  number="02"
                  title="Add to Home Screen"
                  detail="Scroll down the share sheet and tap Add to Home Screen."
                />
                <StepRow
                  number="03"
                  title="Tap Add"
                  detail="Open Subtrak from your Home Screen — full-screen, offline-ready, no browser bar."
                  last
                />
              </>
            )}
          </View>
          <View style={[styles.calloutBox, { backgroundColor: insetFill }]}>
            <AppIcon name="calendar-outline" size={18} color={colors.accent} />
            <Text style={[styles.calloutText, { color: colors.textSecondary }]}>
              Apple blocks direct website .ipa downloads without the App Store. After adding to Home Screen, tap{' '}
              <Text style={[styles.bold, { color: colors.text }]}>Add to Calendar</Text> on any bill for native iPhone alerts with a clickable billing page link.
            </Text>
          </View>
        </>
      )}
    </View>
  );

  const renderDesktopTab = () => (
    <View style={styles.section}>
      {hasNativePrompt && onPromptBrowserInstall ? (
        <Button
          label="Install Desktop App"
          leftIcon="download-outline"
          variant="primary"
          size="lg"
          fullWidth
          onPress={() => void onPromptBrowserInstall()}
        />
      ) : (
        <View style={[styles.calloutBox, { backgroundColor: insetFill }]}>
          <AppIcon name="apps-outline" size={18} color={colors.accent} />
          <Text style={[styles.calloutText, { color: colors.textSecondary }]}>
            In Chrome or Edge, click the <Text style={[styles.bold, { color: colors.text }]}>Install</Text> icon in the address bar. In Safari on Mac, choose{' '}
            <Text style={[styles.bold, { color: colors.text }]}>File → Add to Dock</Text>.
          </Text>
        </View>
      )}

      <View style={styles.qrCenter}>
        <QRCodeBox
          value={appUrl}
          size={132}
          caption="Scan with your phone camera to install Subtrak on Android or iPhone"
        />
      </View>
    </View>
  );

  return (
    <AnimatedModalShell
      visible={visible}
      onClose={onClose}
      dismissLabel="Dismiss install sheet"
      cardStyle={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.headerMeta}>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.text, fontFamily: FONT_SANS }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {subtitle}
            </Text>
          ) : null}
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
                : insetFill,
              transform: pressed ? [{ scale: 0.95 }] : undefined,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Close dialog"
        >
          <AppIcon name="close" size={16} color={colors.textSecondary} />
        </Pressable>
      </View>

      <SegmentedControl
        options={PLATFORM_OPTIONS}
        value={selectedPlatform}
        onChange={(next) => {
          tapFeedback();
          setSelectedPlatform(next);
        }}
        ariaLabel="Choose device platform"
        fullWidth
      />

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {selectedPlatform === 'android'
          ? renderAndroidTab()
          : selectedPlatform === 'ios'
            ? renderIosTab()
            : renderDesktopTab()}
      </ScrollView>

      <Button label="Done" onPress={onClose} variant="secondary" size="md" fullWidth />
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
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
      ]}
    >
      <View style={[styles.stepBadge, { backgroundColor: colors.accentSoft }]}>
        <Text
          style={[
            styles.stepNum,
            TABULAR_NUMS,
            { color: colors.accent, fontFamily: FONT_NUMERIC },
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
    maxWidth: 440,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerMeta: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: FONT_SANS,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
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
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  calloutBox: {
    borderRadius: RADIUS.control,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  calloutText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
  bold: {
    fontWeight: '600',
  },
  steps: {
    gap: 0,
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
    fontSize: 15,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  stepDetail: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONT_SANS,
  },
  qrCenter: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  footnote: {
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    fontFamily: FONT_SANS,
  },
});
