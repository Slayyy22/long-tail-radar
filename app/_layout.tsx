import { router, Stack } from 'expo-router'
import { useEffect } from 'react'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { ShareProvider } from '@/components/share-handler'
import { colors } from '@/constants/theme'
import { onAlertTapped } from '@/lib/push'

export default function RootLayout() {
  // A tapped Guard alert opens that token's scan.
  useEffect(() => onAlertTapped((mint) => router.push({ pathname: '/token/[mint]', params: { mint } })), [])

  return (
    <AppProviders>
      <ShareProvider>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.text,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="token/[mint]" options={{ title: 'Scan' }} />
        </Stack>
        <StatusBar style="light" />
      </ShareProvider>
    </AppProviders>
  )
}
