import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FONT_SANS, useTheme } from '../../theme/theme';
import { AnimatedModalShell } from './AnimatedModalShell';
import { Button } from './Button';

interface AlertDialogProps {
  visible: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function AlertDialog({
  visible,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = true,
  onConfirm,
  onCancel,
}: AlertDialogProps) {
  const { colors } = useTheme();

  return (
    <AnimatedModalShell
      visible={visible}
      onClose={onCancel}
      dismissLabel="Dismiss dialog"
      cardStyle={styles.dialog}
    >
      <View style={styles.body}>
        <Text
          accessibilityRole="header"
          style={[
            styles.title,
            { color: colors.text, fontFamily: FONT_SANS },
          ]}
        >
          {title}
        </Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          {description}
        </Text>
      </View>

      <View style={styles.actions}>
        <Button
          label={cancelLabel}
          variant="secondary"
          size="md"
          onPress={onCancel}
          style={styles.actionBtn}
        />
        <Button
          label={confirmLabel}
          variant={destructive ? 'destructive' : 'primary'}
          size="md"
          onPress={onConfirm}
          style={styles.actionBtn}
        />
      </View>
    </AnimatedModalShell>
  );
}

const styles = StyleSheet.create({
  dialog: {
    maxWidth: 380,
  },
  body: {
    gap: 6,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 23,
    letterSpacing: -0.3,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
  },
});
