import React, { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { POLAR_CONFIG } from '../config/polar';
import { useToast } from '../context/ToastContext';
import { tapFeedback } from '../lib/haptics';
import {
  activateLicenseKey,
  getCustomerPortalUrl,
  normalizeLicenseKey,
  type ActivationError,
} from '../lib/polar';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import { FONT_SANS, RADIUS, useTheme } from '../theme/theme';
import { Button } from './ui/Button';

/** Shown in Polar's customer portal next to each device the key is used on. */
function getDeviceLabel(): string {
  if (Platform.OS === 'ios') return 'Subtrak on iPhone or iPad';
  if (Platform.OS === 'android') return 'Subtrak on Android';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const device = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
    ? 'iPad'
    : /Android/.test(ua)
    ? 'Android'
    : /Mac/.test(ua)
    ? 'Mac'
    : /Windows/.test(ua)
    ? 'Windows PC'
    : 'a browser';
  return `Subtrak web on ${device}`;
}

function errorText(error: ActivationError, limit: number): string {
  switch (error) {
    case 'not_found':
      return 'That key wasn’t found. Copy it again from the customer portal.';
    case 'limit_reached':
      return `This key is already on ${limit} ${limit === 1 ? 'device' : 'devices'}. Remove it from one of them, in Subtrak’s Settings there or in the customer portal, then try again.`;
    case 'not_permitted':
      return 'This key no longer works. It may have been refunded or turned off.';
    case 'network':
      return 'Couldn’t reach Polar. Check your connection and try again.';
    default:
      return 'Something went wrong on Polar’s side. Try again in a minute.';
  }
}

/** Where to find the key; shown above the field unless the screen already says it. */
export const LICENSE_KEY_HELP =
  'Your key is in Polar’s customer portal. Sign in there with the email you paid with.';

export function LicenseKeyForm({
  onActivated,
  insetFill,
  showHelp = true,
}: {
  onActivated?: () => void;
  /** Field fill: pass the sheet's inset color when shown inside a sheet. */
  insetFill?: string;
  showHelp?: boolean;
}) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const activateProLicense = useSubscriptionStore((s) => s.activateProLicense);

  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActivationError | null>(null);

  const portalUrl = getCustomerPortalUrl(POLAR_CONFIG);
  const cleaned = normalizeLicenseKey(key);
  const fieldFill = insetFill ?? colors.surface;

  const submit = async () => {
    if (!cleaned || busy) return;
    setBusy(true);
    setError(null);
    const result = await activateLicenseKey(cleaned, getDeviceLabel(), POLAR_CONFIG);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const now = new Date().toISOString();
    activateProLicense(
      {
        key: cleaned,
        activationId: result.activationId,
        environment: POLAR_CONFIG.environment,
        activatedAt: now,
        lastCheckedAt: now,
      },
      result.expiresAt
    );
    tapFeedback();
    showToast({
      message: 'Subtrak Pro is on',
      detail: 'You can now track more than 10 subscriptions.',
      tone: 'success',
    });
    setKey('');
    onActivated?.();
  };

  return (
    <View style={styles.wrap}>
      {showHelp ? (
        <Text style={[styles.help, { color: colors.textSecondary }]}>{LICENSE_KEY_HELP}</Text>
      ) : null}
      {portalUrl ? (
        <Pressable
          onPress={() => void Linking.openURL(portalUrl)}
          accessibilityRole="link"
          accessibilityHint="Opens Polar in your browser"
          style={({ pressed }) => [styles.portalLink, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Text style={[styles.portalText, { color: colors.accent }]}>
            Open customer portal
          </Text>
        </Pressable>
      ) : null}

      <TextInput
        value={key}
        onChangeText={(text) => {
          setKey(text);
          if (error) setError(null);
        }}
        onSubmitEditing={() => void submit()}
        placeholder="Paste your license key"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        returnKeyType="done"
        editable={!busy}
        accessibilityLabel="License key"
        style={[
          styles.input,
          {
            backgroundColor: fieldFill,
            color: colors.text,
          },
        ]}
      />
      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[styles.error, { color: colors.danger }]}
        >
          {errorText(error, POLAR_CONFIG.activationLimit)}
        </Text>
      ) : null}

      <Button
        label={busy ? 'Checking…' : 'Turn on Pro'}
        variant="primary"
        size="lg"
        fullWidth
        disabled={!cleaned || busy}
        onPress={() => void submit()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  help: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  portalLink: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },
  portalText: {
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  input: {
    height: 48,
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    fontSize: 17,
    fontFamily: FONT_SANS,
  },
  error: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
});
