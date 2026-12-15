import { Stack } from 'expo-router';
import React from 'react';
import { useTheme } from '../../theme/theme';

export default function AppSectionLayout() {
  const { colors } = useTheme();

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
    </Stack>
  );
}
