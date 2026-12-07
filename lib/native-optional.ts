// Native modules added after the first build (push alerts, share-to-scan). Older installs of the
// app do not contain them; loading them there would crash at startup, so each is loaded only
// when its native side is actually present in the installed app.

import { requireOptionalNativeModule } from 'expo'

const has = (...names: string[]) => names.every((n) => requireOptionalNativeModule(n) != null)

/* eslint-disable @typescript-eslint/no-require-imports */
function load<T>(present: boolean, get: () => T): T | null {
  if (!present) return null
  try {
    return get()
  } catch {
    return null
  }
}

export const Notifications = load(
  has('ExpoPushTokenManager', 'ExpoNotificationsEmitter', 'ExpoNotificationsHandlerModule'),
  () => require('expo-notifications') as typeof import('expo-notifications'),
)
export const Device = load(has('ExpoDevice'), () => require('expo-device') as typeof import('expo-device'))
export const ShareIntent = load(
  has('ExpoShareIntentModule'),
  () => require('expo-share-intent') as typeof import('expo-share-intent'),
)
