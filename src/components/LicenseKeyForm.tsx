import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { PAYMENT_CONFIG } from '../config/payments';
import { useToast } from '../context/ToastContext';
import { successFeedback } from '../lib/haptics';
import { checkLicenseKey, normalizeLicenseKey } from '../lib/license';
import { formatFriendlyDate, getTodayLocalDateString } from '../lib/money';
import { PLAN_NAMES } from '../lib/payments';
import { useSubscriptionStore } from '../store/useSubscriptionStore';
import { FONT_SANS, RADIUS, useTheme } from '../theme/theme';
import { Button } from './ui/Button';

type KeyError = 'malformed' | 'invalid' | 'revoked' | 'ended';

const ERROR_TEXT: Record<Exclude<KeyError, 'ended'>, string> = {
  malformed: 'That isn’t a whole key. Copy everything from SUBTRAK- to the end.',
  invalid: 'That key isn’t valid. Copy it again from the message you got.',
  revoked: 'This key has been turned off. Message us if you think that’s a mistake.',
};

/**
 * Takes a license key and turns Plus or Pro on until the key's last day.
 * The check runs on the device (lib/license.ts), so it works offline and
 * never sends the key anywhere.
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
  const activateLicense = useSubscriptionStore((s) => s.activateLicense);
  const [key, setKey] = useState('');
  const [error, setError] = useState<KeyError | null>(null);
  const [endedOn, setEndedOn] = useState('');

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
    const today = getTodayLocalDateString();
    if (today > result.validUntil) {
      setEndedOn(result.validUntil);
      setError('ended');
      return;
    }
    activateLicense({
      key: normalizeLicenseKey(key),
      serial: result.serial,
      tier: result.tier,
      validUntil: result.validUntil,
      activatedAt: new Date().toISOString(),
    });
    successFeedback();
    showToast({
      message: `Subtrak ${PLAN_NAMES[result.tier]} is on`,
      detail: `Until ${formatFriendlyDate(result.validUntil, { weekday: true }, today)}`,
      tone: 'success',
    });
    setKey('');
    onActivated?.();
  };

  const errorText =
    error === 'ended'
      ? `This key ended on ${formatFriendlyDate(endedOn)}. Pay for another month to get a new one.`
      : error
      ? ERROR_TEXT[error]
      : '';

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
          {errorText}
        </Text>
      ) : null}
      <Button
        label="Use this key"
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
