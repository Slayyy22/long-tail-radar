import { useQuery } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { Stack, useLocalSearchParams } from 'expo-router'
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { BuyCard } from '@/components/buy-card'
import { GuardCard } from '@/components/guard-card'
import { SignalRow, StatusDot } from '@/components/signal-row'
import { colors, t } from '@/constants/theme'
import { fetchTokenInfo, fetchTokenPools, fetchTrades, isMint } from '@/lib/coingecko'
import { pct, price, shortAddress, usd } from '@/lib/format'
import { buildScan } from '@/lib/scan'

export default function TokenScreen() {
  const { mint } = useLocalSearchParams<{ mint: string; pool?: string }>()
  const valid = typeof mint === 'string' && isMint(mint)

  const info = useQuery({
    queryKey: ['info', mint],
    queryFn: () => fetchTokenInfo(mint),
    enabled: valid,
    staleTime: 300_000,
  })
  const pools = useQuery({
    queryKey: ['pools', mint],
    queryFn: () => fetchTokenPools(mint),
    enabled: valid,
    staleTime: 60_000,
  })
  const top = pools.data?.[0]
  const trades = useQuery({
    queryKey: ['trades', top?.pool, mint],
    queryFn: () => fetchTrades(top!.pool, mint),
    enabled: valid && !!top,
    refetchInterval: 30_000,
  })

  if (!valid) return <Text style={[t.dim, t.pad, { marginTop: 24 }]}>That is not a Solana token address.</Text>

  const loading = info.isLoading || pools.isLoading
  // Ages are measured from when the data was fetched, which keeps rendering pure.
  const now = Math.floor(Math.max(pools.dataUpdatedAt, info.dataUpdatedAt, trades.dataUpdatedAt) / 1000)
  const scan = buildScan({ info: info.data ?? null, pools: pools.data ?? [], trades: trades.data ?? [], now })
  const symbol = info.data?.symbol || top?.name?.split(' / ')[0] || shortAddress(mint)
  const worst = scan.danger ? 'danger' : scan.caution ? 'caution' : 'ok'

  return (
    <ScrollView
      style={t.screen}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={
        <RefreshControl
          refreshing={info.isRefetching || pools.isRefetching}
          onRefresh={() => {
            info.refetch()
            pools.refetch()
            trades.refetch()
          }}
          tintColor={colors.accent}
        />
      }
    >
      <Stack.Screen options={{ title: symbol }} />

      <View style={[t.row, { gap: 12 }]}>
        {info.data?.imageUrl ? (
          <Image source={{ uri: info.data.imageUrl }} style={{ width: 48, height: 48, borderRadius: 24 }} />
        ) : (
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.cardBorder }} />
        )}
        <View style={{ flex: 1 }}>
          <Text style={t.h1}>{symbol}</Text>
          <Text style={t.dim} selectable>
            {info.data?.name ? info.data.name + ' · ' : ''}
            {shortAddress(mint)}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[t.h2, { fontSize: 18 }]}>{price(top?.priceUsd)}</Text>
          <Text style={{ color: (top?.change24h ?? 0) >= 0 ? colors.ok : colors.danger }}>
            {pct(top?.change24h)} 24h
          </Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
      ) : info.error && pools.error ? (
        <Text style={t.dim}>Could not load this token: {(pools.error as Error).message}</Text>
      ) : (
        <>
          <View style={[t.card, t.row, { gap: 12 }]}>
            <StatusDot status={worst} size={32} />
            <View style={{ flex: 1 }}>
              <Text style={t.h2}>{scan.headline}</Text>
              <Text style={t.dim}>
                {scan.signals.length} checks · liquidity {usd(top?.liquidityUsd)} · {pools.data?.length ?? 0} pools
              </Text>
            </View>
          </View>

          <View style={t.card}>
            <Text style={[t.h2, { marginBottom: 4 }]}>Before you buy</Text>
            {scan.signals.map((s) => (
              <SignalRow key={s.key} s={s} />
            ))}
          </View>

          <BuyCard mint={mint} symbol={symbol} decimals={info.data?.decimals ?? null} />
          <GuardCard mint={mint} symbol={symbol} />

          <Text style={[t.dim, { fontSize: 12 }]}>
            Facts from on-chain data, not advice. A clean scan does not make a token safe; red flags are reasons to look
            closer.
          </Text>
        </>
      )}
      <Attribution />
    </ScrollView>
  )
}
