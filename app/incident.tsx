import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useEffect, useRef } from 'react'
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import { router, useLocalSearchParams } from 'expo-router'
import { ChevronLeft, ExternalLink, ShieldAlert } from 'lucide-react-native'
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { SellCard } from '@/components/sell-card'
import { colors, fonts, statusColor, t } from '@/constants/theme'
import { fetchTokenPools, fetchTrades } from '@/lib/coingecko'
import { age, usd } from '@/lib/format'
import { listWatches } from '@/lib/guard-api'
import { buildIncident, LIQUIDITY_ALERT_DROP } from '@/lib/incident'
import { getPushTokenIfAllowed } from '@/lib/push'

const clock = (ts: number) => {
  const d = new Date(ts * 1000)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const clockSec = (ts: number) => `${clock(ts)}:${String(new Date(ts * 1000).getSeconds()).padStart(2, '0')}`

/** Opened from a Guard push or the alert history: what happened, step by step. */
export default function IncidentScreen() {
  const { mint, watchId, kind } = useLocalSearchParams<{ mint: string; watchId?: string; kind?: string }>()
  const token = useQuery({ queryKey: ['pushToken'], queryFn: getPushTokenIfAllowed, retry: false, staleTime: Infinity })
  const data = useQuery({
    queryKey: ['watches', token.data],
    queryFn: () => listWatches(token.data!),
    enabled: !!token.data,
  })
  const alert =
    data.data?.alerts.find(
      (a) => a.mint === mint && (!watchId || a.watch_id === watchId) && (!kind || a.kind === kind),
    ) ??
    data.data?.alerts.find((a) => a.mint === mint) ??
    null
  const watch = data.data?.watches.find((w) => w.id === (alert?.watch_id ?? watchId)) ?? null
  const pools = useQuery({ queryKey: ['pools', mint], queryFn: () => fetchTokenPools(mint), staleTime: 60_000 })
  const pool = watch?.pool ?? pools.data?.[0]?.pool
  const trades = useQuery({
    queryKey: ['trades', pool, mint],
    queryFn: () => fetchTrades(pool!, mint),
    enabled: !!pool,
  })

  const symbol = watch?.symbol ?? ''
  const incident = alert
    ? buildIncident({ watch, alert, trades: trades.data ?? [], liquidityNow: pools.data?.[0]?.liquidityUsd ?? null })
    : null
  const loading = token.isLoading || data.isLoading
  const reduceMotion = useReducedMotion()
  // One warning buzz when the incident is on screen.
  const buzzed = useRef(false)
  useEffect(() => {
    if (!incident || buzzed.current) return
    buzzed.current = true
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
  }, [incident])

  const caution = incident?.tone === 'caution'
  const toneFg = caution ? colors.caution : colors.danger
  const toneText = caution ? colors.cautionText : colors.dangerText
  const toneHead = caution ? '#1d170b' : '#1d0d10'
  const toneBox = caution ? { bg: '#16120a', border: '#3a2e14' } : { bg: '#140c0d', border: '#3a1a1d' }

  return (
    <SafeAreaView style={t.screen} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(350)}
          style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 22, backgroundColor: toneHead, gap: 14 }}
        >
          <View style={[t.row, { justifyContent: 'space-between' }]}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/guard'))}
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={6}
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor: 'rgba(255,255,255,0.06)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ChevronLeft size={20} color={colors.text} strokeWidth={1.8} />
            </Pressable>
            <Text style={[t.mono, { fontSize: 10, letterSpacing: 2, color: toneText }]}>
              INCIDENT{symbol ? ` · ${symbol.toUpperCase()}` : ''}
            </Text>
            <Text style={[t.mono, { fontSize: 11, color: '#a9bab6' }]}>{alert ? clock(alert.ts) : ''}</Text>
          </View>
          <View style={[t.row, { gap: 14 }]}>
            <View
              style={{
                width: 58,
                height: 58,
                borderRadius: 29,
                borderWidth: 2,
                borderColor: toneFg,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: toneFg + '1a',
              }}
            >
              <ShieldAlert size={26} color={toneFg} strokeWidth={1.8} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[t.h1, { fontSize: 24 }]}>{incident?.headline ?? 'Nightwatch alert'}</Text>
              {incident?.sub ? <Text style={[t.mono, { fontSize: 12, color: toneText }]}>{incident.sub}</Text> : null}
            </View>
          </View>
        </Animated.View>

        {loading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
        ) : !incident ? (
          <Text style={[t.dim, t.pad, { marginTop: 24 }]}>
            {token.data
              ? 'This alert is no longer in your Nightwatch history.'
              : 'Turn on push alerts on the Nightwatch tab to see incidents.'}
          </Text>
        ) : (
          <View style={t.pad}>
            <Text style={[t.label, { paddingTop: 16, paddingBottom: 10 }]}>REPLAY</Text>
            {incident.steps.map((s, i) => {
              const last = i === incident.steps.length - 1
              const color = s.status === 'unknown' ? colors.cardBorder : statusColor[s.status]
              return (
                <Animated.View
                  key={i}
                  entering={reduceMotion ? undefined : FadeInDown.delay(350 + i * 180).duration(260)}
                  style={{ flexDirection: 'row', gap: 12 }}
                >
                  <View style={{ width: 14, alignItems: 'center' }}>
                    <View style={{ width: 12, height: 12, borderRadius: 6, marginTop: 4, backgroundColor: color }} />
                    {last ? null : (
                      <View
                        style={{
                          flex: 1,
                          width: 2,
                          backgroundColor:
                            s.status === 'danger'
                              ? colors.dangerBorder
                              : s.status === 'caution'
                                ? colors.cautionBorder
                                : colors.cardBorder,
                        }}
                      />
                    )}
                  </View>
                  <View style={{ flex: 1, paddingBottom: last ? 0 : 16, gap: 8 }}>
                    <View style={[t.row, { justifyContent: 'space-between', gap: 8 }]}>
                      <Text
                        style={[
                          t.body,
                          { flex: 1, color: s.status === 'unknown' ? colors.textDim : colors.text },
                          (s.status === 'danger' || s.status === 'caution') && { fontFamily: fonts.semibold },
                        ]}
                      >
                        {s.title}
                      </Text>
                      {s.ts ? (
                        <Text style={[t.mono, { fontSize: 11, color: colors.textFaint }]}>{clock(s.ts)}</Text>
                      ) : null}
                    </View>
                    {s.trades?.length ? (
                      <View
                        style={{
                          padding: 10,
                          borderRadius: 12,
                          backgroundColor: toneBox.bg,
                          borderWidth: 1,
                          borderColor: toneBox.border,
                          gap: 4,
                        }}
                      >
                        {s.trades.map((tr) => (
                          <View key={tr.tx} style={[t.row, { justifyContent: 'space-between' }]}>
                            <Text style={[t.mono, { fontSize: 11, color: '#a9bab6', width: 76 }]}>
                              {clockSec(tr.ts)}
                            </Text>
                            <Text
                              style={[
                                t.mono,
                                {
                                  flex: 1,
                                  textAlign: 'center',
                                  fontSize: 11,
                                  color: tr.kind === 'sell' ? colors.danger : colors.accent,
                                },
                              ]}
                            >
                              {tr.kind.toUpperCase()}
                            </Text>
                            <Text style={[t.mono, { fontSize: 11, width: 76, textAlign: 'right' }]}>{usd(tr.usd)}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                </Animated.View>
              )
            })}

            {incident.liquidity ? <LiquidityBar l={incident.liquidity} /> : null}

            <View style={[t.row, { gap: 8, marginTop: 20 }]}>
              <Pressable
                onPress={() => router.push({ pathname: '/token/[mint]', params: { mint } })}
                accessibilityRole="button"
                style={{
                  flex: 1,
                  height: 50,
                  borderRadius: 14,
                  backgroundColor: colors.text,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: colors.bg, fontFamily: fonts.semibold, fontSize: 14 }}>Open token</Text>
              </Pressable>
              {incident.tx ? (
                <Pressable
                  onPress={() => Linking.openURL(`https://solscan.io/tx/${incident.tx}`)}
                  accessibilityRole="link"
                  style={[
                    t.row,
                    {
                      flex: 1,
                      height: 50,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: '#2a3a3e',
                      justifyContent: 'center',
                      gap: 6,
                    },
                  ]}
                >
                  <ExternalLink size={14} color={colors.text} strokeWidth={1.8} />
                  <Text style={{ color: colors.text, fontFamily: fonts.medium, fontSize: 14 }}>Transaction</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={{ marginTop: 16 }}>
              <SellCard mint={mint} symbol={symbol || 'token'} />
            </View>
            {alert ? (
              <Text style={[t.mono, { fontSize: 10, color: colors.textFaint, marginTop: 12 }]}>
                Alert {age(Math.max(60, Math.floor(data.dataUpdatedAt / 1000) - alert.ts))} ago · what happened, not
                what to do
              </Text>
            ) : null}
          </View>
        )}
        <Attribution />
      </ScrollView>
    </SafeAreaView>
  )
}

function LiquidityBar({ l }: { l: { start: number; now: number; changePct: number } }) {
  const ratio = Math.max(0, Math.min(1.2, l.now / l.start)) / 1.2
  // The bar starts at the Guard-start level and slides to where liquidity is now.
  const reduceMotion = useReducedMotion()
  const w = useSharedValue(reduceMotion ? ratio : 1 / 1.2)
  useEffect(() => {
    w.value = reduceMotion
      ? ratio
      : withDelay(900, withTiming(ratio, { duration: 900, easing: Easing.out(Easing.cubic) }))
  }, [w, ratio, reduceMotion])
  const barStyle = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }))
  const alertAt = (1 - LIQUIDITY_ALERT_DROP) / 1.2
  const down = l.changePct < 0
  return (
    <View style={[t.card, { marginTop: 18, gap: 10 }]}>
      <View style={[t.row, { justifyContent: 'space-between' }]}>
        <Text style={[t.mono, { fontSize: 11, letterSpacing: 1, color: '#a9bab6' }]}>LIQUIDITY VS WATCH START</Text>
        <Text style={[t.monoBold, { fontSize: 12, color: down ? colors.caution : colors.accent }]}>
          {l.changePct >= 0 ? '+' : ''}
          {Math.round(l.changePct)}%
        </Text>
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.cardBorder }}>
        <Animated.View
          style={[
            {
              height: 10,
              borderRadius: 5,
              backgroundColor:
                l.changePct <= -LIQUIDITY_ALERT_DROP * 100 ? colors.danger : down ? colors.caution : colors.accent,
            },
            barStyle,
          ]}
        />
        <View
          style={{
            position: 'absolute',
            left: `${alertAt * 100}%`,
            top: -4,
            width: 2,
            height: 18,
            backgroundColor: colors.danger,
          }}
        />
      </View>
      <View style={[t.row, { justifyContent: 'space-between' }]}>
        <Text style={[t.mono, { fontSize: 10, color: colors.textFaint }]}>{usd(l.now)} now</Text>
        <Text style={[t.mono, { fontSize: 10, color: colors.dangerText }]}>alert at −40%</Text>
        <Text style={[t.mono, { fontSize: 10, color: colors.textFaint }]}>{usd(l.start)} start</Text>
      </View>
    </View>
  )
}
