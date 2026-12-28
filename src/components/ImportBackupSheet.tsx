import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { parseBackupJson, type ParsedBackup } from '../lib/backup';
import { pickBackupJsonFile } from '../lib/fileTransfer';
import { formatFriendlyDate, formatLocalDate, isValidDateString } from '../lib/money';
import { FONT_SANS, RADIUS, TABULAR_NUMS, useTheme } from '../theme/theme';
import type { CurrencyCode } from '../types/subscription';
import { AnimatedModalShell } from './ui/AnimatedModalShell';
import { AppIcon } from './ui/AppIcon';
import { Button } from './ui/Button';

interface ImportBackupSheetProps {
  visible: boolean;
  currentCount: number;
  fallbackCurrency: CurrencyCode;
  onRestore: (backup: ParsedBackup) => void;
  onClose: () => void;
}

/**
 * Cross-platform JSON backup restore sheet:
 * - Lets users pick a `.json` file on Web, iOS, iPadOS, and Android.
 * - Offers a paste fallback when a backup was copied from Notes or clipboard.
 * - Shows a clear preview before replacing the current list (with Undo after).
 */
export function ImportBackupSheet({
  visible,
  currentCount,
  fallbackCurrency,
  onRestore,
  onClose,
}: ImportBackupSheetProps) {
  const { colors, isDark } = useTheme();
  const insetFill = isDark ? colors.surfaceStrong : colors.surfaceSubtle;

  const [picking, setPicking] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedBackup | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reset state freshly whenever the sheet opens (never mid-exit).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setPicking(false);
      setShowPaste(false);
      setPastedText('');
      setSourceLabel(null);
      setPreview(null);
      setError(null);
    }
  }

  const inspectText = (raw: string, label: string) => {
    const parsed = parseBackupJson(raw, fallbackCurrency);
    if (!parsed.ok) {
      setPreview(null);
      setError(parsed.error);
      return;
    }
    setError(null);
    setSourceLabel(label);
    setPreview(parsed.backup);
  };

  const handlePickFile = async () => {
    setPicking(true);
    setError(null);
    try {
      const result = await pickBackupJsonFile();
      if (result.status === 'canceled') return;
      if (result.status === 'error') {
        setError(result.error);
        return;
      }
      inspectText(result.content, result.name);
    } finally {
      setPicking(false);
    }
  };

  const handleConfirmRestore = () => {
    if (!preview) return;
    onRestore(preview);
    onClose();
  };

  const exportedDay = (() => {
    const raw = preview?.exportedAt?.trim();
    if (!raw) return undefined;
    if (isValidDateString(raw)) return raw;
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? undefined : formatLocalDate(parsed);
  })();

  return (
    <AnimatedModalShell
      visible={visible}
      onClose={onClose}
      dismissLabel="Close import backup"
      cardStyle={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.headerMeta}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            Import backup
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Restore a .json backup saved from Subtrak on this or another device.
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

      <ScrollView
        showsVerticalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        {preview ? (
          <>
            <View style={[styles.previewCard, { backgroundColor: insetFill }]}>
              <View style={styles.previewRow}>
                <AppIcon name="checkmark-circle" size={18} color={colors.accent} />
                <Text numberOfLines={1} style={[styles.previewTitle, { color: colors.text }]}>
                  {sourceLabel ?? 'Subtrak backup'}
                </Text>
              </View>
              <Text style={[styles.previewLine, TABULAR_NUMS, { color: colors.textSecondary }]}>
                {preview.subscriptions.length === 0
                  ? '0 subscriptions'
                  : `${preview.subscriptions.length} ${
                      preview.subscriptions.length === 1 ? 'subscription' : 'subscriptions'
                    } (${preview.activeCount} active${
                      preview.cancelledCount > 0 ? `, ${preview.cancelledCount} cancelled` : ''
                    })`}
              </Text>
              <Text style={[styles.previewLine, TABULAR_NUMS, { color: colors.textSecondary }]}>
                Home currency: {preview.homeCurrency}
                {exportedDay ? ` · Saved ${formatFriendlyDate(exportedDay)}` : ''}
              </Text>
              {preview.skippedCount > 0 ? (
                <Text style={[styles.previewLine, { color: colors.warning }]}>
                  Skipped {preview.skippedCount} unreadable{' '}
                  {preview.skippedCount === 1 ? 'entry' : 'entries'}.
                </Text>
              ) : null}
            </View>

            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {currentCount > 0
                ? `This replaces the ${currentCount} ${
                    currentCount === 1 ? 'subscription' : 'subscriptions'
                  } currently on this device. You can undo right after.`
                : 'Ready to restore to this device.'}
            </Text>

            <Button
              label={
                preview.subscriptions.length === 0
                  ? 'Restore empty list'
                  : `Restore ${preview.subscriptions.length} ${
                      preview.subscriptions.length === 1 ? 'subscription' : 'subscriptions'
                    }`
              }
              variant="primary"
              size="lg"
              fullWidth
              onPress={handleConfirmRestore}
            />
            <Pressable
              onPress={() => {
                setPreview(null);
                setError(null);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.textBtn, { opacity: pressed ? 0.5 : 1 }]}
            >
              <Text style={[styles.textBtnLabel, { color: colors.accent }]}>
                Choose a different file
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <Button
              label={picking ? 'Opening files…' : 'Choose .json backup file'}
              leftIcon="upload-outline"
              variant="primary"
              size="lg"
              fullWidth
              disabled={picking}
              onPress={() => void handlePickFile()}
            />

            {showPaste ? (
              <View style={styles.pasteBlock}>
                <TextInput
                  value={pastedText}
                  onChangeText={(text) => {
                    setPastedText(text);
                    if (error) setError(null);
                  }}
                  placeholder='Paste backup JSON (starts with { "app": "Subtrak" ... })'
                  placeholderTextColor={colors.textMuted}
                  multiline
                  textAlignVertical="top"
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel="Backup JSON text"
                  style={[styles.pasteInput, { backgroundColor: insetFill, color: colors.text }]}
                />
                <Button
                  label="Check pasted backup"
                  variant="secondary"
                  size="lg"
                  fullWidth
                  disabled={!pastedText.trim()}
                  onPress={() => inspectText(pastedText, 'Pasted backup')}
                />
              </View>
            ) : (
              <Pressable
                onPress={() => setShowPaste(true)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.textBtn, { opacity: pressed ? 0.5 : 1 }]}
              >
                <Text style={[styles.textBtnLabel, { color: colors.accent }]}>
                  Or paste backup JSON
                </Text>
              </Pressable>
            )}

            {error ? (
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={[styles.errorText, { color: colors.danger }]}
              >
                {error}
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>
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
  body: {
    gap: 14,
  },
  previewCard: {
    borderRadius: RADIUS.outer,
    padding: 14,
    gap: 4,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  previewTitle: {
    flex: 1,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
    fontFamily: FONT_SANS,
  },
  previewLine: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  note: {
    fontSize: 13,
    lineHeight: 19,
    paddingHorizontal: 4,
    fontFamily: FONT_SANS,
  },
  pasteBlock: {
    gap: 10,
  },
  pasteInput: {
    minHeight: 120,
    maxHeight: 200,
    borderRadius: RADIUS.control,
    padding: 12,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: FONT_SANS,
  },
  textBtn: {
    alignSelf: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  textBtnLabel: {
    fontSize: 16,
    fontWeight: '500',
    fontFamily: FONT_SANS,
  },
  errorText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    fontFamily: FONT_SANS,
  },
});
