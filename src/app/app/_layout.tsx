import { Stack } from 'expo-router';
import React from 'react';
import { useAccountSync } from '../../lib/accountSync';
import { useRenewalNotifications } from '../../lib/useRenewalNotifications';
import { useTheme } from '../../theme/theme';

export default function AppSectionLayout() {
  const { colors } = useTheme();
  // Keeps a signed-in account in step; does nothing when accounts are off.
  useAccountSync();
  // Schedules on-device renewal/trial alerts on native Android/iOS builds.
  useRenewalNotifications();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen
        name="add"
        options={{
          presentation: 'modal',
        }}
      />
      <Stack.Screen name="detail" />
      <Stack.Screen name="away" />
      <Stack.Screen name="account" />
      <Stack.Screen name="admin" />
    </Stack>
  );
}
