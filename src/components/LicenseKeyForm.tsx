import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { PAYMENT_CONFIG } from '../config/payments';
import { useToast } from '../context/ToastContext';
import { FREE_ACTIVE_LIMIT } from '../lib/entitlements';
import { successFeedback } from '../lib/haptics';
import { checkLicenseKey, normalizeLicenseKey } from '../lib/license';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import { FONT_SANS, RADIUS, useTheme } from '../theme/theme';
import { Button } from './ui/Button';

type KeyError = 'malformed' | 'invalid' | 'revoked';

const ERROR_TEXT: Record<KeyError, string> = {
  malformed: 'That isn’t a whole key. Copy everything from SUBTRAK- to the end.',
  invalid: 'That key isn’t valid. Copy it again from the message you got.',
  revoked: 'This key has been turned off. Message us if you think that’s a mistake.',
};

/**
 * Takes a license key and turns Pro on. The check runs on the device
 * (lib/license.ts), so it works offline and never sends the key anywhere.
 */
export function LicenseKeyForm({
  onActivated,
  insetFill,
}: {
  onActivated?: () => void;
  /** Field fill: pass the sheet's inset color when shown inside a sheet. */
  insetFill?: string;
}) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const activateProLicense = useSubscriptionStore((s) => s.activateProLicense);
  const [key, setKey] = useState('');
  const [error, setError] = useState<KeyError | null>(null);

  const hasText = key.trim().length > 0;

  const submit = () => {
    if (!hasText) return;
    const result = checkLicenseKey(
      key,
      PAYMENT_CONFIG.licensePublicKey,
      PAYMENT_CONFIG.revokedSerials
    );
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    activateProLicense({
      key: normalizeLicenseKey(key),
      serial: result.serial,
      tier: result.tier,
      activatedAt: new Date().toISOString(),
    });
    successFeedback();
    showToast({
      message: 'Subtrak Pro is on',
      detail: `You can now track more than ${FREE_ACTIVE_LIMIT} subscriptions.`,
      tone: 'success',
    });
    setKey('');
    onActivated?.();
  };

  return (
    <View style={styles.wrap}>
      <TextInput
        value={key}
        onChangeText={(text) => {
          setKey(text);
          if (error) setError(null);
        }}
        placeholder="SUBTRAK-…"
        placeholderTextColor={colors.textMuted}
        multiline
        autoCapitalize="characters"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        blurOnSubmit
        onSubmitEditing={submit}
        returnKeyType="done"
        accessibilityLabel="License key"
        style={[styles.input, { backgroundColor: insetFill ?? colors.surface, color: colors.text }]}
      />
      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[styles.error, { color: colors.danger }]}
        >
          {ERROR_TEXT[error]}
        </Text>
      ) : null}
      <Button
        label="Turn on Pro"
        variant="primary"
        size="lg"
        fullWidth
        disabled={!hasText}
        onPress={submit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  input: {
    minHeight: 88,
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 17,
    lineHeight: 22,
    fontFamily: FONT_SANS,
    textAlignVertical: 'top',
  },
  error: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
});
