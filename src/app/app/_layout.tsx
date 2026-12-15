import { Stack } from 'expo-router';
import React from 'react';
import { useLicenseRecheck } from '../../hooks/useLicenseRecheck';
import { useTheme } from '../../theme/theme';

export default function AppSectionLayout() {
  const { colors } = useTheme();
  useLicenseRecheck();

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
      <Stack.Screen name="pro" />
    </Stack>
  );
}
