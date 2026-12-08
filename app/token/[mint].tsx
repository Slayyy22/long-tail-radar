import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { ChevronLeft, ShieldAlert } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { BuyCard } from '@/components/buy-card'
import { GuardCard, useGuard } from '@/components/guard-card'
import { MiniCandles } from '@/components/mini-candles'
import { BotPanel } from '@/components/bot-panel'
import { SummaryPanel } from '@/components/summary-panel'
import { buildSummary } from '@/lib/summary'
import { botActivity } from '@/lib/bot-activity'
import { EvidenceCard, RiskCell, SectionLabel } from '@/components/ui'
import { colors, fonts, statusColor, t } from '@/constants/theme'
import { fetchCandles, fetchTokenInfo, fetchTokenPools, fetchTopHolders, fetchTrades, isMint } from '@/lib/coingecko'
import { holderView } from '@/lib/holders'
import { fetchMintAccount } from '@/lib/mint-account'
import { age, pct, price, shortAddress } from '@/lib/format'
import { evidenceTag, preflightCells, sellWarning } from '@/lib/preflight'
import { getQuote, SOL_MINT } from '@/lib/jupiter'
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
  const { width } = useWindowDimensions()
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
    queryFn: () => fetchCandles(top!.pool, mint, 'minute', 5, 48),
    enabled: !!top,
    staleTime: 60_000,
  })

  const mintAccount = useQuery({
    queryKey: ['mintAccount', mint],
    queryFn: () => fetchMintAccount(mint),
    staleTime: 300_000,
    retry: 1,
  })
  const topHolders = useQuery({
    queryKey: ['topHolders', mint],
    queryFn: () => fetchTopHolders(mint),
    staleTime: 300_000,
    retry: false,
  })

  // Can the token be swapped back to SOL at all? A ~$5 sell quote from Jupiter.
  const decimals = info.data?.decimals ?? null
  const px = top?.priceUsd ?? null
  const sell = useQuery({
    queryKey: ['sellRoute', mint, decimals, px != null],
    queryFn: () => sellRouteCheck(mint, decimals!, px!),
    enabled: decimals != null && px != null && px > 0,
    staleTime: 120_000,
    retry: false,
  })

  const loading = info.isLoading || pools.isLoading
  // Ages are measured from when the data was fetched, which keeps rendering pure.
  const now = Math.floor(Math.max(pools.dataUpdatedAt, info.dataUpdatedAt, trades.dataUpdatedAt) / 1000)
  const scan = buildScan({
    info: info.data ?? null,
    pools: pools.data ?? [],
    trades: trades.data ?? [],
    now,
    sellRoute: sell.data ?? null,
    holders: topHolders.data
      ? holderView(
          topHolders.data,
          (pools.data ?? []).map((p) => p.pool),
        )
      : null,
    mintAccount: mintAccount.data ?? null,
  })
  const warning = sellWarning(scan.signals)
  const bots = botActivity(trades.data ?? [], info.data?.developer ?? null)
  const [tab, setTab] = useState<'summary' | 'preflight' | 'bots'>('preflight')
  const summary = buildSummary(scan, bots)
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
        <View style={{ paddingTop: 16 }}>
          <View style={{ gap: 2 }}>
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
        </View>
        <View
          style={{
            marginTop: 14,
            paddingVertical: 12,
            borderRadius: 16,
            backgroundColor: colors.card,
            alignItems: 'center',
            gap: 6,
          }}
        >
          {candles.isLoading ? (
            <ActivityIndicator color={colors.accent} style={{ height: 120 }} />
          ) : (candles.data?.length ?? 0) < 2 ? (
            <Text style={[t.mono, { fontSize: 11, color: colors.textFaint, paddingVertical: 50 }]}>
              No chart data yet
            </Text>
          ) : (
            <MiniCandles candles={candles.data ?? []} width={width - 64} height={120} max={48} />
          )}
          <Text style={[t.mono, { fontSize: 9, color: '#56706a' }]}>5-minute candles · last 4 hours</Text>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
        ) : info.error && pools.error ? (
          <Text style={[t.dim, { marginTop: 24 }]}>Could not load this token: {(pools.error as Error).message}</Text>
        ) : (
          <>
            {warning ? (
              <View
                accessibilityRole="alert"
                style={{
                  marginTop: 16,
                  padding: 14,
                  borderRadius: 16,
                  backgroundColor: colors.dangerSoft,
                  borderWidth: 1,
                  borderColor: colors.dangerBorder,
                  flexDirection: 'row',
                  gap: 12,
                }}
              >
                <ShieldAlert size={22} color={colors.danger} strokeWidth={1.8} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[t.h2, { color: colors.dangerText }]}>
                    Selling may not work · {warning.label} {warning.value}
                  </Text>
                  <Text style={[t.dim, { fontSize: 12, color: '#e7b3b3' }]}>{warning.detail}</Text>
                </View>
              </View>
            ) : null}
            <View
              style={[t.row, { marginTop: 18, padding: 4, borderRadius: 14, backgroundColor: colors.card, gap: 4 }]}
              accessibilityRole="tablist"
            >
              {(
                [
                  { key: 'preflight', label: 'Pre-flight', dot: null },
                  { key: 'bots', label: 'Bots', dot: bots?.status ?? null },
                  { key: 'summary', label: 'Summary', dot: null },
                ] as const
              ).map((x) => {
                const on = tab === x.key
                return (
                  <Pressable
                    key={x.key}
                    onPress={() => setTab(x.key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    style={[
                      t.row,
                      {
                        flex: 1,
                        height: 40,
                        borderRadius: 10,
                        justifyContent: 'center',
                        gap: 8,
                        backgroundColor: on ? colors.cardRaised : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: on ? colors.text : colors.textFaint,
                        fontFamily: on ? fonts.semibold : fonts.regular,
                        fontSize: 14,
                      }}
                    >
                      {x.label}
                    </Text>
                    {x.dot && x.dot !== 'ok' && x.dot !== 'unknown' ? (
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColor[x.dot] }} />
                    ) : null}
                  </Pressable>
                )
              })}
            </View>

            {tab === 'summary' ? (
              <SummaryPanel s={summary} />
            ) : tab === 'bots' ? (
              <BotPanel a={bots} loading={trades.isLoading} />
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
                  {scan.signals
                    .filter((s) => s.key !== 'wash')
                    .map((s) => (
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
              </>
            )}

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

/** 'none' when Jupiter says there is no route back to SOL; null when the check itself failed. */
async function sellRouteCheck(mint: string, decimals: number, priceUsd: number): Promise<'found' | 'none' | null> {
  const tokens = Math.max(1, 5 / priceUsd)
  const raw = BigInt(Math.floor(tokens * 10 ** Math.min(decimals, 12))) * 10n ** BigInt(Math.max(0, decimals - 12))
  try {
    await getQuote(mint, SOL_MINT, raw)
    return 'found'
  } catch (e) {
    const msg = (e as Error).message.toLowerCase()
    return msg.includes('route') || msg.includes('not tradable') || msg.includes('not_tradable') ? 'none' : null
  }
}
