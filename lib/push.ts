// Push notifications for Guard alerts (Expo push service; Android delivery goes through FCM).

import Constants from 'expo-constants'
import type { NotificationResponse } from 'expo-notifications'
import { Platform } from 'react-native'
import { Device, Notifications } from '@/lib/native-optional'

export const GUARD_CHANNEL = 'guard'

export const pushAvailable = !!Notifications && !!Device

// Show Guard alerts even while the app is open.
Notifications?.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

let cached: string | null = null

/** Asks for permission once and returns this device's Expo push token. */
export async function getPushToken(): Promise<string> {
  if (cached) return cached
  if (!Notifications || !Device)
    throw new Error('This version of the app has no push support yet: install the latest build')
  if (!Device.isDevice) throw new Error('Push alerts need a real phone, not an emulator')
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(GUARD_CHANNEL, {
      name: 'Nightwatch alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
    })
  }
  let { status } = await Notifications.getPermissionsAsync()
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status
  if (status !== 'granted') throw new Error('Notifications are turned off for Long-Tail Radar')
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId
  if (!projectId) throw new Error('Missing EAS project id in app.json')
  cached = (await Notifications.getExpoPushTokenAsync({ projectId })).data
  return cached
}

/** The push token if notifications are already allowed, without asking; null otherwise. */
export async function getPushTokenIfAllowed(): Promise<string | null> {
  if (cached) return cached
  if (!Notifications || !Device?.isDevice) return null
  const { status } = await Notifications.getPermissionsAsync()
  return status === 'granted' ? getPushToken() : null
}

export interface AlertTap {
  kind: string | null
  mint: string | null
  watchId: string | null
}

/** Reports a tapped Guard notification (also when it launched the app). */
export function onAlertTapped(open: (tap: AlertTap) => void): () => void {
  if (!Notifications) return () => {}
  const handle = (r: NotificationResponse | null) => {
    const d = (r?.notification.request.content.data ?? {}) as Record<string, unknown>
    const str = (v: unknown) => (typeof v === 'string' ? v : null)
    if (r) open({ kind: str(d.kind), mint: str(d.mint), watchId: str(d.watchId) })
  }
  Notifications.getLastNotificationResponseAsync().then(handle)
  const sub = Notifications.addNotificationResponseReceivedListener(handle)
  return () => sub.remove()
}
