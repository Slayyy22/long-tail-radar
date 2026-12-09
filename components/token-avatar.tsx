import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Image, Text, View } from 'react-native'
import { colors, fonts } from '@/constants/theme'
import { fetchTokenInfo } from '@/lib/coingecko'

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
  const [failed, setFailed] = useState<string | null>(null)
  const show = src && failed !== src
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
          source={{ uri: src }}
          style={{ width: size, height: size }}
          onError={() => setFailed(src)}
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
