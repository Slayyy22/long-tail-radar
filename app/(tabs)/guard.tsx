import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Bell, ShieldCheck, X } from 'lucide-react-native'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { ScreenHeader, SectionLabel, StatusLights, TAB_BAR_SPACE } from '@/components/ui'
import { colors, fonts, radius, t } from '@/constants/theme'
import { age, usd } from '@/lib/format'
import {
  GUARD_RULES,
  listWatches,
  sendTestAlert,
  startWatch,
  stopWatch,
  type GuardAlert,
  type Watch,
} from '@/lib/guard-api'
import { fetchHoldings, type Holding } from '@/lib/holdings'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { watchLights } from '@/lib/incident'
import { getPushToken, getPushTokenIfAllowed } from '@/lib/push'

const KIND_LABEL: Record<GuardAlert['kind'], string> = {
  CREATOR_SOLD: 'creator sold',
  LIQUIDITY_DROP: 'liquidity drop',
  SELL_PRESSURE: 'heavy selling',
}

const openIncident = (a: GuardAlert) =>
  router.push({ pathname: '/incident', params: { mint: a.mint, watchId: a.watch_id, kind: a.kind } })

export default function GuardScreen() {
  const qc = useQueryClient()
  const token = useQuery({ queryKey: ['pushToken'], queryFn: getPushTokenIfAllowed, retry: false, staleTime: Infinity })
  const data = useQuery({
    queryKey: ['watches', token.data],
    queryFn: () => listWatches(token.data!),
    enabled: !!token.data,
    refetchInterval: 30_000,
  })
  const enable = useMutation({ mutationFn: getPushToken, onSuccess: (tk) => qc.setQueryData(['pushToken'], tk) })
  const test = useMutation({ mutationFn: () => sendTestAlert(token.data!) })
  const stop = useMutation({
    mutationFn: (id: string) => stopWatch(id, token.data!),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['watches'] }),
  })
  const { account } = useSeekerWallet()
  const holdings = useQuery({
    queryKey: ['holdings', account?.address],
    queryFn: () => fetchHoldings(String(account!.address)),
    enabled: !!account && !!token.data,
    staleTime: 120_000,
  })
  const guardMint = useMutation({
    mutationFn: async (list: Holding[]) => {
      for (const h of list) await startWatch(token.data!, h.mint, h.symbol, account?.address)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['watches'] }),
  })
  const now = Math.floor(data.dataUpdatedAt / 1000)
  const watches = data.data?.watches ?? []
  const alerts = data.data?.alerts ?? []
  const lastCheck = Math.max(0, ...watches.map((w) => w.lastCheck ?? 0))
  const unread = alerts.filter((a) => now - a.ts < 86400).length
  const watched = new Set(watches.map((w) => w.mint))
  const unguarded = (holdings.data ?? []).filter((h) => !watched.has(h.mint)).slice(0, 8)

  const header = (
    <View>
      <ScreenHeader eyebrow="GUARD" title="Watching while you sleep" />

      <View style={[t.row, { gap: 20, paddingTop: 18 }]}>
        <View style={{ width: 120, height: 120, alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              position: 'absolute',
              width: 120,
              height: 120,
              borderRadius: 60,
              borderWidth: 1,
              borderColor: 'rgba(126,224,168,0.15)',
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: 96,
              height: 96,
              borderRadius: 48,
              borderWidth: 1,
              borderColor: 'rgba(126,224,168,0.3)',
            }}
          />
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: token.data ? '#123026' : colors.card,
              borderWidth: 1,
              borderColor: token.data ? colors.accent : colors.cardBorder,
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: colors.accent,
              shadowOpacity: token.data ? 0.6 : 0,
              shadowRadius: 18,
              elevation: token.data ? 8 : 0,
            }}
          >
            <ShieldCheck size={34} color={token.data ? colors.accent : colors.textFaint} strokeWidth={1.6} />
          </View>
        </View>
        <View style={{ flex: 1, gap: 8 }}>
          <View style={[t.row, { gap: 8, alignItems: 'baseline' }]}>
            <Text style={[t.monoBold, { fontSize: 40, lineHeight: 44 }]}>{watches.length}</Text>
            <Text style={[t.dim, { fontSize: 14 }]}>token{watches.length === 1 ? '' : 's'} watched</Text>
          </View>
          <Text style={[t.mono, { fontSize: 11, color: colors.textDim }]}>
            {lastCheck ? `last check ${age(Math.max(60, now - lastCheck))} ago` : 'checks every minute'}
          </Text>
          {unread ? (
            <View
              style={{
                alignSelf: 'flex-start',
                backgroundColor: colors.dangerSoft,
                borderRadius: 6,
                paddingHorizontal: 8,
                paddingVertical: 4,
              }}
            >
              <Text style={{ color: colors.dangerText, fontFamily: fonts.monoBold, fontSize: 10 }}>
                {unread} ALERT{unread > 1 ? 'S' : ''} TODAY
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {!token.data ? (
        <Pressable
          style={[t.button, t.row, { justifyContent: 'center', gap: 8, marginTop: 18 }]}
          onPress={() => enable.mutate()}
          disabled={enable.isPending}
          accessibilityRole="button"
        >
          <Bell size={18} color={colors.accentInk} strokeWidth={2} />
          <Text style={t.buttonText}>{enable.isPending ? 'Asking…' : 'Turn on push alerts'}</Text>
        </Pressable>
      ) : (
        <Pressable
          style={[t.buttonGhost, { marginTop: 18, paddingVertical: 11 }]}
          onPress={() => test.mutate()}
          disabled={test.isPending}
          accessibilityRole="button"
        >
          <Text style={[t.buttonGhostText, { fontSize: 14 }]}>
            {test.isPending ? 'Sending…' : test.data?.ok ? 'Test alert sent ✓' : 'Send a test alert'}
          </Text>
        </Pressable>
      )}
      {enable.error ? (
        <Text style={{ color: colors.dangerText, marginTop: 8 }}>{(enable.error as Error).message}</Text>
      ) : null}
      {test.data && !test.data.ok ? (
        <Text style={{ color: colors.dangerText, marginTop: 8 }}>Push failed: {test.data.error}</Text>
      ) : null}

      {unguarded.length ? (
        <>
          <SectionLabel right="not guarded yet">IN YOUR WALLET</SectionLabel>
          <View style={[t.card, { gap: 10 }]}>
            {unguarded.map((h) => {
              const busy = guardMint.isPending && guardMint.variables?.some((x) => x.mint === h.mint)
              return (
                <View key={h.mint} style={[t.row, { gap: 10 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={t.h2}>{h.symbol}</Text>
                    <Text style={[t.mono, { fontSize: 11, color: colors.textDim }]}>worth about {usd(h.valueUsd)}</Text>
                  </View>
                  <Pressable
                    onPress={() => guardMint.mutate([h])}
                    disabled={guardMint.isPending}
                    accessibilityRole="button"
                    accessibilityLabel={`Guard ${h.symbol}`}
                    style={{
                      height: 34,
                      paddingHorizontal: 14,
                      borderRadius: 10,
                      backgroundColor: colors.accentSoft,
                      justifyContent: 'center',
                    }}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color={colors.accent} />
                    ) : (
                      <Text style={{ color: colors.accent, fontFamily: fonts.monoBold, fontSize: 12 }}>GUARD</Text>
                    )}
                  </Pressable>
                </View>
              )
            })}
            {unguarded.length > 1 ? (
              <Pressable
                onPress={() => guardMint.mutate(unguarded)}
                disabled={guardMint.isPending}
                accessibilityRole="button"
                style={[t.buttonGhost, { paddingVertical: 10, marginTop: 2 }]}
              >
                <Text style={[t.buttonGhostText, { fontSize: 13 }]}>Guard all {unguarded.length}</Text>
              </Pressable>
            ) : null}
            {guardMint.error ? (
              <Text style={{ color: colors.dangerText, fontSize: 12 }}>{(guardMint.error as Error).message}</Text>
            ) : null}
          </View>
        </>
      ) : null}

      <SectionLabel right="creator · LP · flow">WATCHLIST</SectionLabel>
    </View>
  )

  const footer = (
    <View>
      {alerts.length ? (
        <>
          <SectionLabel>HISTORY</SectionLabel>
          <View style={{ gap: 6 }}>
            {alerts.slice(0, 12).map((a, i) => {
              const sym = watches.find((w) => w.id === a.watch_id)?.symbol ?? a.title.split(':')[0]
              return (
                <Pressable
                  key={`${a.watch_id}-${a.ts}-${i}`}
                  onPress={() => openIncident(a)}
                  accessibilityRole="button"
                  style={[t.row, { justifyContent: 'space-between', paddingVertical: 8, gap: 10 }]}
                >
                  <Text
                    style={[
                      t.mono,
                      {
                        fontSize: 12,
                        flex: 1,
                        color: a.kind === 'SELL_PRESSURE' ? colors.cautionText : colors.dangerText,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {sym} · {KIND_LABEL[a.kind]}
                    {a.kind === 'CREATOR_SOLD' && a.data.usd ? ` ${usd(Number(a.data.usd))}` : ''}
                  </Text>
                  <Text style={[t.mono, { fontSize: 11, color: colors.textFaint }]}>
                    {age(Math.max(60, now - a.ts))} ago
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </>
      ) : null}

      <SectionLabel>RULES</SectionLabel>
      <View style={[t.card, { gap: 6 }]}>
        {GUARD_RULES.map((r) => (
          <Text key={r.kind} style={[t.mono, { fontSize: 11, color: '#a9bab6' }]}>
            · {r.text}
          </Text>
        ))}
        <Text style={[t.mono, { fontSize: 9, color: '#56706a', marginTop: 4 }]}>
          Checked every minute on CoinGecko pools and trades · alerts describe, never advise
        </Text>
      </View>
      <Attribution />
    </View>
  )

  return (
    <SafeAreaView style={t.screen} edges={['top']}>
      <FlatList
        data={watches}
        keyExtractor={(w) => w.id}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: TAB_BAR_SPACE }}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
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
            <Text style={t.dim}>Nothing guarded yet. Open a token and turn on Guard, or tick it when you buy.</Text>
          )
        }
        renderItem={({ item }) => (
          <WatchRow
            w={item}
            alerts={alerts}
            now={now}
            onStop={() => stop.mutate(item.id)}
            stopping={stop.isPending && stop.variables === item.id}
          />
        )}
      />
    </SafeAreaView>
  )
}

function WatchRow({
  w,
  alerts,
  now,
  onStop,
  stopping,
}: {
  w: Watch
  alerts: GuardAlert[]
  now: number
  onStop: () => void
  stopping: boolean
}) {
  const lights = watchLights(w, alerts, now)
  const latest = alerts.find((a) => a.watch_id === w.id && now - a.ts < 86400)
  const hot = lights.includes('danger')
  return (
    <Pressable
      onPress={() =>
        latest ? openIncident(latest) : router.push({ pathname: '/token/[mint]', params: { mint: w.mint } })
      }
      accessibilityRole="button"
      accessibilityLabel={`${w.symbol}${latest ? ', open incident' : ''}`}
      style={({ pressed }) => [
        t.row,
        {
          gap: 12,
          padding: 14,
          borderRadius: radius.lg,
          backgroundColor: hot ? '#140c0d' : colors.card,
          borderWidth: hot ? 1 : 0,
          borderColor: '#3a1a1d',
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[t.h2, { fontSize: 15 }]}>{w.symbol}</Text>
        <Text style={[t.mono, { fontSize: 11, color: latest ? colors.dangerText : colors.textDim }]} numberOfLines={1}>
          {latest
            ? `${KIND_LABEL[latest.kind]} · ${age(Math.max(60, now - latest.ts))} ago`
            : `LP at start ${usd(w.startLiquidityUsd ?? w.baselineLiquidityUsd)} · since ${age(Math.max(60, now - w.createdAt))}`}
        </Text>
      </View>
      <StatusLights statuses={lights} />
      <Pressable
        onPress={onStop}
        disabled={stopping}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`Stop guarding ${w.symbol}`}
        style={{ padding: 4 }}
      >
        {stopping ? (
          <ActivityIndicator size="small" color={colors.textFaint} />
        ) : (
          <X size={16} color={colors.textFaint} strokeWidth={1.8} />
        )}
      </Pressable>
    </Pressable>
  )
}
