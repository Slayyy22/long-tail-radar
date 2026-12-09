import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Image, Text, View } from 'react-native'
import { colors, fonts } from '@/constants/theme'
import { BACKEND_URL } from '@/constants/radar-config'
import { fetchTokenInfo } from '@/lib/coingecko'

/**
 * GeckoTerminal's image CDN refuses the phone's default HTTP client, so those logos come through our
 * backend's /img proxy. Other logos load directly and use the proxy only if the direct load fails.
 */
const viaProxy = (u: string) => (BACKEND_URL ? `${BACKEND_URL}/img?u=${encodeURIComponent(u)}` : u)
const firstTry = (u: string) => (u.startsWith('https://assets.geckoterminal.com/') ? viaProxy(u) : u)

/**
 * A token's logo. Pass `uri` when the list already has it (radar, search); leave it out and the logo is
 * looked up from CoinGecko token info (shared cache with the token screen). Falls back to the first
 * letter of the ticker if there is no logo or it fails to load.
 */
export function TokenAvatar({
  mint,
  symbol,
  uri,
  size = 32,
}: {
  mint: string
  symbol: string
  uri?: string | null
  size?: number
}) {
  const info = useQuery({
    queryKey: ['info', mint],
    queryFn: () => fetchTokenInfo(mint),
    enabled: uri === undefined,
    staleTime: 600_000,
    retry: false,
  })
  const src = uri === undefined ? (info.data?.imageUrl ?? null) : uri
  // Attempts per logo: direct (or proxy for GeckoTerminal), then the proxy, then the letter.
  const [failed, setFailed] = useState<{ src: string; n: number } | null>(null)
  const tries = src ? (failed?.src === src ? failed.n : 0) : 0
  const candidates = src ? [...new Set([firstTry(src), viaProxy(src)])] : []
  const current = candidates[tries]
  const show = !!current
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.cardRaised,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {show ? (
        <Image
          source={{ uri: current }}
          style={{ width: size, height: size }}
          onError={() => setFailed({ src: src!, n: tries + 1 })}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text style={{ color: colors.textDim, fontFamily: fonts.monoBold, fontSize: Math.round(size * 0.4) }}>
          {(symbol || '?').slice(0, 1).toUpperCase()}
        </Text>
      )}
    </View>
  )
}
