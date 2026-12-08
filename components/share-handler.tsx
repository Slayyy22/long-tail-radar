import { router, useRootNavigationState } from 'expo-router'
import { useEffect, type ReactNode } from 'react'
import { ShareIntent } from '@/lib/native-optional'
import { extractMint } from '@/lib/scan-input'

/** Share-intent support when the installed app has it; otherwise just renders its children. */
export function ShareProvider({ children }: { children: ReactNode }) {
  if (!ShareIntent) return <>{children}</>
  return (
    <ShareIntent.ShareIntentProvider>
      {children}
      <ShareHandler />
    </ShareIntent.ShareIntentProvider>
  )
}

const useShareIntent = () => ShareIntent!.useShareIntentContext()

/** Opens the scan for a token address or link shared to the app from X, Telegram, a browser… */
function ShareHandler() {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent()
  // Navigating before the root navigator is mounted throws, so wait for it.
  const navState = useRootNavigationState()
  const navReady = !!navState?.key

  useEffect(() => {
    if (!hasShareIntent || !navReady) return
    const text = [shareIntent.text, shareIntent.webUrl].filter(Boolean).join(' ')
    resetShareIntent()
    // The development build launches through its own link; that is not a share.
    if (text.includes('expo-development-client')) return
    const mint = extractMint(text)
    if (mint) router.push({ pathname: '/token/[mint]', params: { mint } })
    else router.push({ pathname: '/scan', params: { shared: text.slice(0, 500) } })
  }, [hasShareIntent, navReady, shareIntent, resetShareIntent])

  return null
}
