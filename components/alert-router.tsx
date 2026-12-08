import { router, useRootNavigationState } from 'expo-router'
import { useEffect, useRef } from 'react'
import { onAlertTapped, type AlertTap } from '@/lib/push'

const go = ({ kind, mint, watchId }: AlertTap) => {
  if (kind === 'TEST' || !mint) router.push('/guard')
  else
    router.push({ pathname: '/incident', params: { mint, ...(watchId ? { watchId } : {}), ...(kind ? { kind } : {}) } })
}

/**
 * A tapped Guard alert opens its incident replay; the test notification opens the Guard tab.
 * A tap that launched the app is held until the navigator is mounted.
 */
export function AlertRouter() {
  const ready = !!useRootNavigationState()?.key
  const readyRef = useRef(false)
  const pending = useRef<AlertTap | null>(null)

  useEffect(
    () =>
      onAlertTapped((tap) => {
        if (readyRef.current) go(tap)
        else pending.current = tap
      }),
    [],
  )

  useEffect(() => {
    readyRef.current = ready
    if (ready && pending.current) {
      const tap = pending.current
      pending.current = null
      go(tap)
    }
  }, [ready])

  return null
}
