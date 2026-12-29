import { router } from 'expo-router';
import React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import { usePwaInstall } from '../context/PwaInstallContext';
import type { InstallPromptReason } from '../lib/appMode';
import { Button, type ButtonSize, type ButtonVariant } from './ui/Button';

interface InstallButtonProps {
  label?: string;
  compact?: boolean;
  size?: ButtonSize;
  variant?: ButtonVariant;
  fullWidth?: boolean;
  reason?: InstallPromptReason;
  style?: StyleProp<ViewStyle>;
}

export function InstallButton({
  label,
  compact = false,
  size = 'md',
  variant = 'primary',
  fullWidth = false,
  reason,
  style,
}: InstallButtonProps) {
  const { isInstalled, installState, triggerInstall } = usePwaInstall();

  const handlePress = () => {
    if (isInstalled || installState === 'native-app') {
      router.push('/app');
      return;
    }
    void triggerInstall(reason);
  };

  const buttonText =
    isInstalled || installState === 'native-app'
      ? 'Open Subtrak'
      : label || 'Install Subtrak';

  return (
    <Button
      label={buttonText}
      onPress={handlePress}
      variant={variant}
      size={compact ? 'sm' : size}
      fullWidth={fullWidth}
      leftIcon={isInstalled ? 'open-outline' : 'download-outline'}
      style={style}
    />
  );
}
