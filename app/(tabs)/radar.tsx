import { useQuery } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { FlagPill } from '@/components/signal-row'
import { colors, t } from '@/constants/theme'
import { fetchRadar, type RadarFeed, type RadarPool } from '@/lib/coingecko'
import { age, pct, price, usd } from '@/lib/format'
import { quickFlags } from '@/lib/scan'

const FEEDS: { key: RadarFeed; label: string }[] = [
  { key: 'trending', label: 'Trending' },
  { key: 'new', label: 'New pools' },
]

export default function RadarScreen() {
  const [feed, setFeed] = useState<RadarFeed>('trending')
  const q = useQuery({ queryKey: ['radar', feed], queryFn: () => fetchRadar(feed), refetchInterval: 60_000 })
  const now = Math.floor(q.dataUpdatedAt / 1000)

  return (
    <SafeAreaView style={t.screen} edges={['top']}>
      <View style={[t.pad, { gap: 4, paddingTop: 8, paddingBottom: 12 }]}>
        <Text style={t.h1}>Long-Tail Radar</Text>
        <Text style={t.dim}>Solana tokens moving right now. Tap one for a full scan before you buy.</Text>
      </View>
      <View style={[t.pad, t.row, { gap: 8, paddingBottom: 8 }]}>
        {FEEDS.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => setFeed(f.key)}
            style={[
              t.pill,
              {
                paddingHorizontal: 14,
                paddingVertical: 6,
                borderColor: feed === f.key ? colors.accent : colors.cardBorder,
                backgroundColor: feed === f.key ? colors.accent + '22' : 'transparent',
              },
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: feed === f.key }}
          >
            <Text style={{ color: feed === f.key ? colors.accent : colors.textDim, fontWeight: '600' }}>{f.label}</Text>
          </Pressable>
        ))}
      </View>
      {q.isLoading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      ) : q.error ? (
        <Text style={[t.dim, t.pad, { marginTop: 24 }]}>Could not load the radar: {(q.error as Error).message}</Text>
      ) : (
        <FlatList
          data={q.data ?? []}
          keyExtractor={(p) => p.pool}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: 8 }}
          refreshControl={
            <RefreshControl
              refreshing={q.isRefetching}
              onRefresh={() => {
                q.refetch()
              }}
              tintColor={colors.accent}
            />
          }
          renderItem={({ item }) => <RadarRow p={item} now={now} />}
          ListFooterComponent={<Attribution />}
          ListEmptyComponent={<Text style={t.dim}>Nothing on the radar right now.</Text>}
        />
      )}
    </SafeAreaView>
  )
}

function RadarRow({ p, now }: { p: RadarPool; now: number }) {
  const flags = quickFlags(p, now)
  const up = (p.change1h ?? 0) >= 0
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: p.mint, pool: p.pool } })}
      style={({ pressed }) => [t.card, { gap: 8, opacity: pressed ? 0.7 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${p.symbol}, scan`}
    >
      <View style={[t.row, { gap: 10 }]}>
        {p.imageUrl ? (
          <Image source={{ uri: p.imageUrl }} style={{ width: 36, height: 36, borderRadius: 18 }} />
        ) : (
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.cardBorder }} />
        )}
        <View style={{ flex: 1 }}>
          <Text style={t.h2} numberOfLines={1}>
            {p.symbol} <Text style={t.dim}>{p.tokenName}</Text>
          </Text>
          <Text style={t.dim}>
            {price(p.priceUsd)} · liq {usd(p.liquidityUsd)} · {age(p.createdAt != null ? now - p.createdAt : null)}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: up ? colors.ok : colors.danger, fontWeight: '700' }}>{pct(p.change1h)}</Text>
          <Text style={t.dim}>1h</Text>
        </View>
      </View>
      <View style={[t.row, { gap: 6, flexWrap: 'wrap' }]}>
        <Text style={[t.dim, { fontSize: 12 }]}>
          1h: {p.buyers1h} buyers · {p.sellers1h} sellers · vol {usd(p.volume1h)}
        </Text>
        {flags.map((f) => (
          <FlagPill key={f.label} label={f.label} status={f.status} />
        ))}
      </View>
    </Pressable>
  )
}
