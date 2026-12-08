import { TAB_BAR_SPACE } from '@/components/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { StatusDot } from '@/components/signal-row'
import { colors, t } from '@/constants/theme'
import { GUARD_RULES, listWatches, sendTestAlert, stopWatch, type GuardAlert } from '@/lib/guard-api'
import { age, usd } from '@/lib/format'
import { getPushToken, getPushTokenIfAllowed } from '@/lib/push'

const KIND_LABEL: Record<GuardAlert['kind'], string> = {
  CREATOR_SOLD: 'Creator sold',
  LIQUIDITY_DROP: 'Liquidity drop',
  SELL_PRESSURE: 'Heavy selling',
}

export default function GuardScreen() {
  const qc = useQueryClient()
  const token = useQuery({ queryKey: ['pushToken'], queryFn: getPushTokenIfAllowed, retry: false, staleTime: Infinity })
  const data = useQuery({
    queryKey: ['watches', token.data],
    queryFn: () => listWatches(token.data!),
    enabled: !!token.data,
    refetchInterval: 60_000,
  })
  const enable = useMutation({ mutationFn: getPushToken, onSuccess: (tk) => qc.setQueryData(['pushToken'], tk) })
  const test = useMutation({ mutationFn: () => sendTestAlert(token.data!) })
  const stop = useMutation({
    mutationFn: (id: string) => stopWatch(id, token.data!),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['watches'] }),
  })
  const now = Math.floor(data.dataUpdatedAt / 1000)

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <Text style={t.h1}>Guard</Text>
      <Text style={t.dim}>
        Tokens you asked Long-Tail Radar to watch. Every minute it checks CoinGecko pools and trades, and pushes an
        alert when:
      </Text>
      {GUARD_RULES.map((r) => (
        <Text key={r.kind} style={t.body}>
          • {r.text}
        </Text>
      ))}
      {!token.data ? (
        <Pressable
          style={t.button}
          onPress={() => enable.mutate()}
          disabled={enable.isPending}
          accessibilityRole="button"
        >
          <Text style={t.buttonText}>{enable.isPending ? 'Asking…' : 'Turn on push alerts'}</Text>
        </Pressable>
      ) : (
        <Pressable
          style={[t.button, { backgroundColor: colors.card, borderColor: colors.cardBorder, borderWidth: 1 }]}
          onPress={() => test.mutate()}
          disabled={test.isPending}
          accessibilityRole="button"
        >
          <Text style={[t.buttonText, { color: colors.text }]}>
            {test.isPending ? 'Sending…' : test.data?.ok ? 'Test alert sent' : 'Send a test alert'}
          </Text>
        </Pressable>
      )}
      {enable.error ? <Text style={{ color: colors.danger }}>{(enable.error as Error).message}</Text> : null}
      {test.data && !test.data.ok ? <Text style={{ color: colors.danger }}>Push failed: {test.data.error}</Text> : null}
      {data.data?.alerts.length ? <Text style={[t.h2, { marginTop: 8 }]}>Recent alerts</Text> : null}
      {data.data?.alerts.slice(0, 10).map((a, i) => (
        <Pressable
          key={i}
          onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: a.mint } })}
          style={[t.card, { gap: 4 }]}
        >
          <Text style={[t.dim, { color: colors.caution }]}>
            {KIND_LABEL[a.kind]} · {age(now - a.ts)} ago
          </Text>
          <Text style={t.h2}>{a.title}</Text>
          <Text style={t.dim}>{a.body}</Text>
        </Pressable>
      ))}
      <Text style={[t.h2, { marginTop: 8 }]}>Watching</Text>
    </View>
  )

  return (
    <SafeAreaView style={t.screen} edges={['top']}>
      <FlatList
        data={data.data?.watches ?? []}
        keyExtractor={(w) => w.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: TAB_BAR_SPACE }}
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl
            refreshing={data.isRefetching}
            onRefresh={() => {
              data.refetch()
            }}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          data.isLoading && token.data ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <Text style={t.dim}>Nothing guarded yet. Open a token and tap “Guard this token”.</Text>
          )
        }
        renderItem={({ item }) => (
          <View style={[t.card, t.row, { gap: 12 }]}>
            <StatusDot status="ok" />
            <Pressable
              style={{ flex: 1 }}
              onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: item.mint } })}
            >
              <Text style={t.h2}>{item.symbol}</Text>
              <Text style={t.dim}>
                since {age(now - item.createdAt)} ago · liquidity then {usd(item.baselineLiquidityUsd)}
                {item.creatorWallet ? '' : ' · creator wallet unknown'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => stop.mutate(item.id)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Stop guarding ${item.symbol}`}
            >
              <Text style={{ color: colors.textDim }}>Stop</Text>
            </Pressable>
          </View>
        )}
        ListFooterComponent={<Attribution />}
      />
    </SafeAreaView>
  )
}
