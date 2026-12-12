import { Gelasio_400Regular } from '@expo-google-fonts/gelasio/400Regular';
import { Gelasio_700Bold } from '@expo-google-fonts/gelasio/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAppStateFocus } from '@/api/queries';
import { ToastProvider } from '@/components/Toast';
import { sq } from '@/i18n/sq';
import { useReduceMotion } from '@/lib/useReduceMotion';
import { c, font } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 2 } } }));
  const [loaded, error] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Gelasio_400Regular, Gelasio_700Bold });
  const reduceMotion = useReduceMotion();
  useAppStateFocus();

  useEffect(() => {
    if (loaded || error) SplashScreen.hide();
  }, [loaded, error]);
  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: c.cream },
              headerShadowVisible: false,
              headerTintColor: c.forest,
              headerTitleStyle: { fontFamily: font.bold, fontSize: 20 },
              headerTitleAlign: 'center',
              headerBackButtonDisplayMode: 'minimal',
              contentStyle: { backgroundColor: c.cream },
              animation: reduceMotion ? 'none' : 'default',
              animationDuration: 220,
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="address" options={{ title: sq.address.title }} />
            <Stack.Screen name="checkout" options={{ title: sq.checkout.title }} />
            <Stack.Screen name="receipt" options={{ headerShown: false, gestureEnabled: false }} />
          </Stack>
        </ToastProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
