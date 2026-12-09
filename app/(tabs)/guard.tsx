import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { Bell, ChevronDown, X } from 'lucide-react-native'
import { useState } from 'react'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { LastCheckClock, PulseShield, type ShieldTone } from '@/components/nightwatch'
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
import { TokenAvatar } from '@/components/token-avatar'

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
  const today = alerts.filter((a) => now - a.ts < 86400)
  const unread = today.length
  const tone: ShieldTone = today.some((a) => a.kind !== 'SELL_PRESSURE') ? 'danger' : unread ? 'caution' : 'ok'
  const bannerFg = tone === 'caution' ? colors.cautionText : colors.dangerText
  // History: one line per token + alert type, with how many times it fired.
  const history: { a: GuardAlert; n: number }[] = []
  for (const a of alerts) {
    const same = history.find((h) => h.a.watch_id === a.watch_id && h.a.kind === a.kind)
    if (same) same.n++
    else history.push({ a, n: 1 })
  }
  const watched = new Set(watches.map((w) => w.mint))
  const unguarded = (holdings.data ?? []).filter((h) => !watched.has(h.mint)).slice(0, 8)

  const header = (
    <View>
      <ScreenHeader eyebrow="NIGHTWATCH · ALERTS AFTER YOU BUY" title="Watching while you sleep" />

      <View style={{ paddingTop: 12, gap: 10 }}>
        <PulseShield count={watches.length} on={!!token.data} tone={tone} />
        {lastCheck ? (
          <LastCheckClock lastCheck={lastCheck} />
        ) : (
          <Text style={[t.mono, { fontSize: 12, color: colors.textDim, textAlign: 'center' }]}>
            Checks every minute
          </Text>
        )}
      </View>

      {unread && alerts[0] ? (
        <Pressable
          onPress={() => openIncident(alerts[0])}
          accessibilityRole="button"
          accessibilityLabel={`${unread} alerts today, open the latest`}
          style={[
            t.row,
            {
              marginTop: 16,
              minHeight: 52,
              paddingHorizontal: 16,
              borderRadius: 16,
              backgroundColor: tone === 'caution' ? colors.cautionSoft : colors.dangerSoft,
              borderWidth: 1,
              borderColor: tone === 'caution' ? colors.cautionBorder : colors.dangerBorder,
              gap: 10,
            },
          ]}
        >
          <Bell size={18} color={bannerFg} strokeWidth={2} />
          <Text style={{ flex: 1, color: bannerFg, fontFamily: fonts.monoBold, fontSize: 13 }}>
            {unread} ALERT{unread > 1 ? 'S' : ''} TODAY
          </Text>
          <Text style={{ color: bannerFg, fontFamily: fonts.monoBold, fontSize: 16 }}>›</Text>
        </Pressable>
      ) : null}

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
      ) : null}
      {enable.error ? (
        <Text style={{ color: colors.dangerText, marginTop: 8 }}>{(enable.error as Error).message}</Text>
      ) : null}

      {unguarded.length ? (
        <>
          <SectionLabel right="not guarded yet">IN YOUR WALLET</SectionLabel>
          <View style={[t.card, { gap: 10 }]}>
            {unguarded.map((h) => {
              const busy = guardMint.isPending && guardMint.variables?.some((x) => x.mint === h.mint)
              return (
                <View key={h.mint} style={[t.row, { gap: 10 }]}>
                  <TokenAvatar mint={h.mint} symbol={h.symbol} size={28} />
                  <View style={{ flex: 1 }}>
                    <Text style={t.h2}>{h.symbol}</Text>
                    <Text style={[t.mono, { fontSize: 11, color: colors.textDim }]}>worth about {usd(h.valueUsd)}</Text>
                  </View>
                  <Pressable
                    onPress={() => guardMint.mutate([h])}
                    disabled={guardMint.isPending}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${h.symbol} to Nightwatch`}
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
                      <Text style={{ color: colors.accent, fontFamily: fonts.monoBold, fontSize: 12 }}>+ WATCH</Text>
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
                <Text style={[t.buttonGhostText, { fontSize: 13 }]}>Watch all {unguarded.length}</Text>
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
          <View style={{ paddingLeft: 6 }}>
            {history.slice(0, 10).map(({ a, n }, i, list) => {
              const sym = watches.find((w) => w.id === a.watch_id)?.symbol ?? a.title.split(':')[0]
              const fg = a.kind === 'SELL_PRESSURE' ? colors.caution : colors.danger
              return (
                <Pressable
                  key={`${a.watch_id}-${a.kind}`}
                  onPress={() => openIncident(a)}
                  accessibilityRole="button"
                  accessibilityLabel={`${sym} ${KIND_LABEL[a.kind]}, ${n} times, open incident`}
                  style={[t.row, { gap: 12, minHeight: 48 }]}
                >
                  <View style={{ width: 10, alignSelf: 'stretch', alignItems: 'center' }}>
                    <View style={{ flex: 1, width: 1, backgroundColor: i ? colors.cardBorder : 'transparent' }} />
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: fg }} />
                    <View
                      style={{
                        flex: 1,
                        width: 1,
                        backgroundColor: i < list.length - 1 ? colors.cardBorder : 'transparent',
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[t.mono, { fontSize: 12, color: colors.text }]} numberOfLines={1}>
                      {sym}{' '}
                      <Text style={{ color: a.kind === 'SELL_PRESSURE' ? colors.cautionText : colors.dangerText }}>
                        {KIND_LABEL[a.kind]}
                        {a.kind === 'CREATOR_SOLD' && a.data.usd ? ` ${usd(Number(a.data.usd))}` : ''}
                      </Text>
                    </Text>
                    <Text style={[t.mono, { fontSize: 10, color: colors.textFaint }]}>
                      latest {age(Math.max(60, now - a.ts))} ago{n > 1 ? ` · ${n} times` : ''}
                    </Text>
                  </View>
                  <Text style={{ color: colors.textFaint, fontFamily: fonts.monoBold, fontSize: 14 }}>›</Text>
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
      {token.data ? (
        <Pressable
          onPress={() => test.mutate()}
          disabled={test.isPending}
          accessibilityRole="button"
          style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'center', marginTop: 10 }}
        >
          <Text style={[t.mono, { fontSize: 11, color: colors.textDim, textDecorationLine: 'underline' }]}>
            {test.isPending ? 'Sending…' : test.data?.ok ? 'Test alert sent ✓' : 'Send a test push'}
          </Text>
        </Pressable>
      ) : null}
      {test.data && !test.data.ok ? (
        <Text style={{ color: colors.dangerText, textAlign: 'center' }}>Push failed: {test.data.error}</Text>
      ) : null}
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
            <Text style={t.dim}>
              Nothing on Nightwatch yet. Open a token and tap “Add to Nightwatch”, or tick it when you buy.
            </Text>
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
  const [open, setOpen] = useState(false)
  const lights = watchLights(w, alerts, now)
  const mine = alerts.filter((a) => a.watch_id === w.id)
  const latest = mine.find((a) => now - a.ts < 86400)
  const hot = lights.includes('danger')
  const kindColor = (a: GuardAlert) => (a.kind === 'SELL_PRESSURE' ? colors.caution : colors.danger)
  return (
    <View
      style={{
        borderRadius: radius.lg,
        backgroundColor: hot ? '#140c0d' : colors.card,
        borderWidth: hot ? 1 : 0,
        borderColor: '#3a1a1d',
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {})
          setOpen((o) => !o)
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${w.symbol}, ${mine.length} alert${mine.length === 1 ? '' : 's'}, ${open ? 'hide' : 'show'} alerts`}
        style={({ pressed }) => [t.row, { gap: 12, padding: 14, opacity: pressed ? 0.8 : 1 }]}
      >
        <TokenAvatar mint={w.mint} symbol={w.symbol} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[t.h2, { fontSize: 15 }]}>
            {w.symbol}
            {mine.length ? (
              <Text style={[t.mono, { fontSize: 11, color: colors.textFaint }]}>
                {'  '}
                {mine.length} alert{mine.length > 1 ? 's' : ''}
              </Text>
            ) : null}
          </Text>
          <Text
            style={[
              t.mono,
              {
                fontSize: 11,
                color: !latest
                  ? colors.textDim
                  : latest.kind === 'SELL_PRESSURE'
                    ? colors.cautionText
                    : colors.dangerText,
              },
            ]}
            numberOfLines={1}
          >
            {latest
              ? `${KIND_LABEL[latest.kind]} · ${age(Math.max(60, now - latest.ts))} ago`
              : `LP at start ${usd(w.startLiquidityUsd ?? w.baselineLiquidityUsd)} · since ${age(Math.max(60, now - w.createdAt))}`}
          </Text>
        </View>
        <StatusLights statuses={lights} />
        <ChevronDown
          size={16}
          color={colors.textFaint}
          strokeWidth={1.8}
          style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}
        />
      </Pressable>

      {open ? (
        <Animated.View entering={FadeInDown.duration(200)} style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 2 }}>
          <View style={{ height: 1, backgroundColor: hot ? '#3a1a1d' : colors.cardBorder, marginBottom: 6 }} />
          {mine.length ? (
            mine.slice(0, 8).map((a, i) => (
              <Pressable
                key={`${a.ts}-${a.kind}-${i}`}
                onPress={() => openIncident(a)}
                accessibilityRole="button"
                accessibilityLabel={`${KIND_LABEL[a.kind]}, ${age(Math.max(60, now - a.ts))} ago, open replay`}
                style={[t.row, { gap: 10, minHeight: 44 }]}
              >
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: kindColor(a) }} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      t.mono,
                      { fontSize: 12, color: a.kind === 'SELL_PRESSURE' ? colors.cautionText : colors.dangerText },
                    ]}
                    numberOfLines={1}
                  >
                    {KIND_LABEL[a.kind]}
                    {a.kind === 'CREATOR_SOLD' && a.data.usd ? ` ${usd(Number(a.data.usd))}` : ''}
                  </Text>
                  <Text style={[t.mono, { fontSize: 10, color: colors.textFaint }]} numberOfLines={1}>
                    {a.body}
                  </Text>
                </View>
                <Text style={[t.mono, { fontSize: 11, color: colors.textFaint }]}>
                  {age(Math.max(60, now - a.ts))} ago ›
                </Text>
              </Pressable>
            ))
          ) : (
            <Text style={[t.mono, { fontSize: 11, color: colors.textDim, paddingVertical: 8 }]}>
              No alerts yet · checked every minute since {age(Math.max(60, now - w.createdAt))} ago
            </Text>
          )}
          <View style={[t.row, { justifyContent: 'space-between', marginTop: 4 }]}>
            <Pressable
              onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: w.mint } })}
              accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={[t.mono, { fontSize: 12, color: colors.accent }]}>Open token scan ›</Text>
            </Pressable>
            <Pressable
              onPress={onStop}
              disabled={stopping}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${w.symbol} from Nightwatch`}
              style={[t.row, { gap: 6, minHeight: 44 }]}
            >
              {stopping ? (
                <ActivityIndicator size="small" color={colors.textFaint} />
              ) : (
                <X size={14} color={colors.textFaint} strokeWidth={1.8} />
              )}
              <Text style={[t.mono, { fontSize: 12, color: colors.textDim }]}>Stop watching</Text>
            </Pressable>
          </View>
        </Animated.View>
      ) : null}
    </View>
  )
}
