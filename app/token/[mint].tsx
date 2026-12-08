import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { useEffect, useRef } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { BuyCard } from '@/components/buy-card'
import { GuardCard, useGuard } from '@/components/guard-card'
import { MiniCandles } from '@/components/mini-candles'
import { EvidenceCard, RiskCell, SectionLabel } from '@/components/ui'
import { colors, fonts, t } from '@/constants/theme'
import { fetchCandles, fetchTokenInfo, fetchTokenPools, fetchTrades, isMint } from '@/lib/coingecko'
import { age, pct, price, shortAddress } from '@/lib/format'
import { evidenceTag, preflightCells } from '@/lib/preflight'
import { buildScan } from '@/lib/scan'

export default function TokenScreen() {
  const { mint } = useLocalSearchParams<{ mint: string; pool?: string }>()
  const valid = typeof mint === 'string' && isMint(mint)
  if (!valid) {
    return (
      <SafeAreaView style={t.screen}>
        <BackBar />
        <Text style={[t.dim, t.pad, { marginTop: 24 }]}>That is not a Solana token address.</Text>
      </SafeAreaView>
    )
  }
  return <TokenCase mint={mint} />
}

function BackBar({ children }: { children?: React.ReactNode }) {
  return (
    <View style={[t.row, t.pad, { gap: 12, paddingTop: 12 }]}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/radar'))}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={6}
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          backgroundColor: colors.card,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ChevronLeft size={20} color="#cfd9d6" strokeWidth={1.8} />
      </Pressable>
      {children}
    </View>
  )
}

function TokenCase({ mint }: { mint: string }) {
  const info = useQuery({ queryKey: ['info', mint], queryFn: () => fetchTokenInfo(mint), staleTime: 300_000 })
  const pools = useQuery({ queryKey: ['pools', mint], queryFn: () => fetchTokenPools(mint), staleTime: 60_000 })
  const top = pools.data?.[0]
  const trades = useQuery({
    queryKey: ['trades', top?.pool, mint],
    queryFn: () => fetchTrades(top!.pool, mint),
    enabled: !!top,
    refetchInterval: 30_000,
  })
  const candles = useQuery({
    queryKey: ['candles', top?.pool, mint],
    queryFn: () => fetchCandles(top!.pool, mint, 'minute', 5, 24),
    enabled: !!top,
    staleTime: 60_000,
  })

  const loading = info.isLoading || pools.isLoading
  // Ages are measured from when the data was fetched, which keeps rendering pure.
  const now = Math.floor(Math.max(pools.dataUpdatedAt, info.dataUpdatedAt, trades.dataUpdatedAt) / 1000)
  const scan = buildScan({ info: info.data ?? null, pools: pools.data ?? [], trades: trades.data ?? [], now })
  const cells = preflightCells(scan.signals)
  const symbol = info.data?.symbol || top?.name?.split(' / ')[0] || shortAddress(mint)
  const flags = scan.danger + scan.caution
  const guard = useGuard(mint, symbol)

  // One haptic as the scan lands: a warning pattern if anything is red, a light tick otherwise.
  const buzzed = useRef(false)
  useEffect(() => {
    if (loading || buzzed.current) return
    buzzed.current = true
    if (scan.danger) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
  }, [loading, scan.danger])

  const up = (top?.change24h ?? 0) >= 0
  const badge = flags
    ? {
        text: `${flags} FLAG${flags > 1 ? 'S' : ''}`,
        bg: scan.danger ? colors.dangerSoft : colors.cautionSoft,
        fg: scan.danger ? colors.danger : colors.caution,
      }
    : { text: 'NO FLAGS', bg: colors.accentSoft, fg: colors.accent }

  return (
    <SafeAreaView style={t.screen} edges={['top']}>
      <BackBar>
        <View style={{ flex: 1 }}>
          <Text style={[t.mono, { fontSize: 10, letterSpacing: 2, color: colors.textFaint }]} selectable>
            CASE · {shortAddress(mint)}
          </Text>
          <Text style={[t.h1, { fontSize: 22 }]} numberOfLines={1}>
            {symbol}
            {info.data?.name ? (
              <Text style={{ color: colors.textFaint, fontFamily: fonts.regular, fontSize: 14 }}>
                {' '}
                {info.data.name}
              </Text>
            ) : null}
          </Text>
        </View>
        {loading ? null : (
          <View style={{ backgroundColor: badge.bg, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Text style={{ color: badge.fg, fontFamily: fonts.monoBold, fontSize: 11 }}>{badge.text}</Text>
          </View>
        )}
      </BackBar>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={info.isRefetching || pools.isRefetching}
            onRefresh={() => {
              info.refetch()
              pools.refetch()
              trades.refetch()
              candles.refetch()
            }}
            tintColor={colors.accent}
          />
        }
      >
        <View style={[t.row, { justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: 16, gap: 12 }]}>
          <View style={{ gap: 2, flexShrink: 1 }}>
            <Text style={[t.monoBold, { fontSize: 28, letterSpacing: -1 }]} numberOfLines={1} adjustsFontSizeToFit>
              {price(top?.priceUsd)}
            </Text>
            <Text style={[t.mono, { fontSize: 12, color: up ? colors.accent : colors.danger }]}>
              {pct(top?.change24h)} · 24h
              {top?.createdAt != null ? (
                <Text style={{ color: colors.textFaint }}> pool {age(now - top.createdAt)}</Text>
              ) : null}
            </Text>
          </View>
          <MiniCandles candles={candles.data ?? []} />
        </View>

        {loading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
        ) : info.error && pools.error ? (
          <Text style={[t.dim, { marginTop: 24 }]}>Could not load this token: {(pools.error as Error).message}</Text>
        ) : (
          <>
            <SectionLabel right="worst first">PRE-FLIGHT</SectionLabel>
            <View style={{ gap: 8 }}>
              {[0, 3].map((i) => (
                <View key={i} style={[t.row, { gap: 8 }]}>
                  {cells.slice(i, i + 3).map((c) => (
                    <RiskCell key={c.key} label={c.label} value={c.value} status={c.status} />
                  ))}
                </View>
              ))}
            </View>

            <SectionLabel right={`${scan.signals.length} checks`}>EVIDENCE</SectionLabel>
            <View style={{ gap: 8 }}>
              {scan.signals.map((s) => (
                <EvidenceCard
                  key={s.key}
                  title={`${s.label} · ${s.value}`}
                  detail={s.detail}
                  source={s.source}
                  tag={evidenceTag(s)}
                  accent={s.status}
                />
              ))}
            </View>

            <View style={{ gap: 12, marginTop: 20 }}>
              <BuyCard
                mint={mint}
                symbol={symbol}
                decimals={info.data?.decimals ?? null}
                guarded={guard.guarded}
                onBought={(_sig, arm) => {
                  if (arm) guard.start()
                }}
              />
              <GuardCard guard={guard} symbol={symbol} />
            </View>

            <Text style={[t.dim, { fontSize: 11, marginTop: 14 }]}>
              Facts from on-chain data, not advice. A clean scan does not make a token safe; red flags are reasons to
              look closer.
            </Text>
          </>
        )}
        <Attribution />
      </ScrollView>
    </SafeAreaView>
  )
}
