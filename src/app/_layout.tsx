import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastStack } from '../components/ui/ToastStack';
import { PwaInstallProvider } from '../context/PwaInstallContext';
import { ToastProvider } from '../context/ToastContext';
import { ThemeProvider, useTheme } from '../theme/theme';

function RootNavigator() {
  const { isDark, colors } = useTheme();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="app" />
        <Stack.Screen name="privacy" />
      </Stack>
      <ToastStack />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ToastProvider>
          <PwaInstallProvider>
            <RootNavigator />
          </PwaInstallProvider>
        </ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
