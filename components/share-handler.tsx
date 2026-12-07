import { router } from 'expo-router'
import { useEffect, type ReactNode } from 'react'
import { ShareIntent } from '@/lib/native-optional'
import { extractMint } from '@/lib/scan-input'

/** Share-intent support when the installed app has it; otherwise just renders its children. */
export function ShareProvider({ children }: { children: ReactNode }) {
  if (!ShareIntent) return <>{children}</>
  return (
    <ShareIntent.ShareIntentProvider>
      {children}
      <ShareHandler use={ShareIntent.useShareIntentContext} />
    </ShareIntent.ShareIntentProvider>
  )
}

/** Opens the scan for a token address or link shared to the app from X, Telegram, a browser… */
function ShareHandler({ use }: { use: NonNullable<typeof ShareIntent>['useShareIntentContext'] }) {
  const { hasShareIntent, shareIntent, resetShareIntent } = use()

  useEffect(() => {
    if (!hasShareIntent) return
    const text = [shareIntent.text, shareIntent.webUrl].filter(Boolean).join(' ')
    const mint = extractMint(text)
    resetShareIntent()
    if (mint) router.push({ pathname: '/token/[mint]', params: { mint } })
    else router.push({ pathname: '/scan', params: { shared: text.slice(0, 500) } })
  }, [hasShareIntent, shareIntent, resetShareIntent])

  return null
}
