import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { ChevronLeft, Share2, ShieldAlert } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { addRecent } from '@/lib/recent'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  View,
  useWindowDimensions,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { BuyCard } from '@/components/buy-card'
import { GuardCard, useGuard } from '@/components/guard-card'
import { SellCard } from '@/components/sell-card'
import { MiniCandles } from '@/components/mini-candles'
import { BotPanel } from '@/components/bot-panel'
import { SummaryPanel } from '@/components/summary-panel'
import { buildSummary } from '@/lib/summary'
import { mainFinding } from '@/lib/main-finding'
import { MainFindingPanel } from '@/components/main-finding-panel'
import { botActivity } from '@/lib/bot-activity'
import { earlyBuyers } from '@/lib/early'
import { EvidenceCard, SectionLabel } from '@/components/ui'
import { colors, fonts, statusColor, t } from '@/constants/theme'
import {
  fetchCandles,
  fetchPoolBaseMint,
  fetchTokenInfo,
  fetchTokenMarket,
  fetchTokenPools,
  fetchTopHolders,
  fetchTrades,
  isMint,
  tickerVerdict,
  type RadarPool,
} from '@/lib/coingecko'
import { holderView } from '@/lib/holders'
import { fetchMintAccount } from '@/lib/mint-account'
import { age, pct, price, shortAddress, usd } from '@/lib/format'
import { evidenceTag, sellWarning } from '@/lib/preflight'
import { exitCheck } from '@/lib/exit'
import { buildShareText } from '@/lib/share'
import { ExitCard } from '@/components/exit-card'
import { buildScan, isFlag } from '@/lib/scan'
import { buildChecklist } from '@/lib/checklist'
import { Checklist } from '@/components/checklist'
import { TokenAvatar } from '@/components/token-avatar'
import { SocialLinks } from '@/components/social-links'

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

  // What getting out would cost: round trip and sell sizes, from live Jupiter quotes.
  const decimals = info.data?.decimals ?? null
  const px = top?.priceUsd ?? null
  const market = useQuery({
    queryKey: ['market', mint],
    queryFn: () => fetchTokenMarket(mint),
    staleTime: 60_000,
    retry: false,
  })
  const exit = useQuery({
    queryKey: ['exit', mint, decimals, px != null],
    queryFn: () => exitCheck(mint, decimals!, px!, Math.floor(Date.now() / 1000)),
    enabled: decimals != null && px != null && px > 0,
    staleTime: 60_000,
    retry: false,
  })

  // Not a token? A DexScreener / GeckoTerminal link carries the pool address: open that pool's token instead.
  const notToken = info.isFetched && pools.isFetched && !pools.data?.length
  const asPool = useQuery({
    queryKey: ['poolBase', mint],
    queryFn: () => fetchPoolBaseMint(mint),
    enabled: notToken,
    retry: false,
  })
  useEffect(() => {
    if (asPool.data && asPool.data !== mint)
      router.replace({ pathname: '/token/[mint]', params: { mint: asPool.data } })
  }, [asPool.data, mint])

  const loading = info.isLoading || pools.isLoading || (notToken && asPool.isLoading)
  // Ages are measured from when the data was fetched, which keeps rendering pure.
  const now = Math.floor(Math.max(pools.dataUpdatedAt, info.dataUpdatedAt, trades.dataUpdatedAt) / 1000)
  // Copycat check: every Solana token with this ticker, from CoinGecko's pool search.
  const tickerSym = info.data?.symbol ?? ''
  const nameCheck = useQuery({
    queryKey: ['ticker', tickerSym.toLowerCase()],
    // The token itself is always one of the candidates, even if the search misses it.
    queryFn: () =>
      tickerVerdict(
        tickerSym,
        top
          ? [
              {
                ...top,
                mint,
                symbol: tickerSym,
                coingeckoId: info.data?.coingeckoId ?? null,
              } as unknown as RadarPool,
            ]
          : [],
      ),
    enabled: tickerSym.length > 0,
    staleTime: 300_000,
  })
  const holders = topHolders.data
    ? holderView(
        topHolders.data,
        (pools.data ?? []).map((p) => p.pool),
      )
    : null
  const bots = botActivity(trades.data ?? [], info.data?.developer ?? null)
  const scan = buildScan({
    info: info.data ?? null,
    pools: pools.data ?? [],
    trades: trades.data ?? [],
    now,
    exit: exit.data ?? null,
    holders,
    mintAccount: mintAccount.data ?? null,
    market: market.data ?? null,
    early: trades.data ? earlyBuyers(trades.data, top?.createdAt ?? null, info.data?.developer ?? null) : null,
    name: nameCheck.data ? { mint, verdict: nameCheck.data } : null,
    bots,
  })
  const warning = sellWarning(scan.signals)
  const early = trades.data ? earlyBuyers(trades.data, top?.createdAt ?? null, info.data?.developer ?? null) : null
  const [tab, setTab] = useState<'summary' | 'preflight' | 'bots'>('preflight')
  const summary = buildSummary(scan)
  const [showClear, setShowClear] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  // Same split as the badge and the summary: flags open, everything else (clear, context, no data) folded.
  const evidence = {
    concerns: scan.signals.filter(isFlag),
    rest: scan.signals.filter((x) => !isFlag(x)),
    clear: scan.signals.filter((x) => x.status === 'ok').length,
  }
  const checklist = buildChecklist(scan.signals)
  const symbol = info.data?.symbol || top?.name?.split(' / ')[0] || shortAddress(mint)
  const flags = scan.danger + scan.caution
  const guard = useGuard(mint, symbol)

  // Every check has to land before the flag badge or the haptic: a half-done scan must never read "NO FLAGS".
  const steps = [
    info.isFetched,
    pools.isFetched,
    mintAccount.isFetched,
    topHolders.isFetched,
    market.isFetched,
    pools.isFetched && (!top || trades.isFetched),
    decimals == null || px == null || !(px > 0) ? info.isFetched && pools.isFetched : exit.isFetched,
    !tickerSym || nameCheck.isFetched,
  ]
  const stepsDone = steps.filter(Boolean).length
  const scanDone = stepsDone === steps.length
  const finding = scanDone ? mainFinding(scan) : null

  // Remember the finished scan for the Scan tab's history.
  const qc = useQueryClient()
  const saved = useRef(false)
  useEffect(() => {
    if (!scanDone || saved.current || !info.data) return
    saved.current = true
    addRecent({
      mint,
      symbol: info.data.symbol || mint.slice(0, 4),
      danger: scan.danger,
      caution: scan.caution,
    })
      .then((list) => qc.setQueryData(['recentScans'], list))
      .catch(() => {})
  }, [scanDone, info.data, mint, scan.danger, scan.caution, qc])

  // One haptic as the scan lands: a warning pattern if anything is red, a light tick otherwise.
  const buzzed = useRef(false)
  useEffect(() => {
    if (!scanDone || buzzed.current) return
    buzzed.current = true
    if (scan.danger) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
  }, [scanDone, scan.danger])

  const up = (top?.change24h ?? 0) >= 0
  const badge = !scanDone
    ? { text: `SCANNING ${stepsDone}/${steps.length}`, bg: colors.cardRaised, fg: colors.textDim }
    : flags
      ? {
          text: `${flags} FLAG${flags > 1 ? 'S' : ''}`,
          bg: scan.danger ? colors.dangerSoft : colors.cautionSoft,
          fg: scan.danger ? colors.danger : colors.caution,
        }
      : { text: 'NO FLAGS', bg: colors.accentSoft, fg: colors.accent }

  return (
    <SafeAreaView style={t.screen} edges={['top']}>
      <BackBar>
        <TokenAvatar mint={mint} symbol={symbol} uri={info.data ? info.data.imageUrl : undefined} size={40} />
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
        {loading ? null : (
          <Pressable
            onPress={() =>
              Share.share({
                message: buildShareText({
                  symbol,
                  name: info.data?.name,
                  mint,
                  priceUsd: top?.priceUsd ?? null,
                  liquidityUsd: top?.liquidityUsd ?? null,
                  scan,
                  bots,
                  exit: exit.data ?? null,
                  now,
                }),
              }).catch(() => {})
            }
            accessibilityRole="button"
            accessibilityLabel="Share the facts"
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
            <Share2 size={18} color="#cfd9d6" strokeWidth={1.8} />
          </Pressable>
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
              exit.refetch()
              market.refetch()
              topHolders.refetch()
              mintAccount.refetch()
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
                <Text style={{ color: colors.textFaint }}> · pool {age(now - top.createdAt)}</Text>
              ) : null}
            </Text>
          </View>
          <View style={[t.row, { gap: 8, marginTop: 10 }]}>
            {[
              market.data?.marketCapUsd != null
                ? { k: 'MARKET CAP', v: usd(market.data.marketCapUsd) }
                : { k: 'FDV', v: usd(market.data?.fdvUsd ?? null) },
              // Main pool, the same figure as the Liquidity check and the radar.
              { k: 'LIQUIDITY', v: usd(top?.liquidityUsd || null) },
            ].map((x) => (
              <View
                key={x.k}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderRadius: 12,
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                }}
              >
                <Text style={[t.mono, { fontSize: 9, letterSpacing: 1.2, color: colors.textFaint }]}>{x.k}</Text>
                <Text style={[t.monoBold, { fontSize: 15, marginTop: 2 }]}>{x.v}</Text>
              </View>
            ))}
          </View>
          <SocialLinks info={info.data} />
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
            {finding ? <MainFindingPanel key={`${finding.big}|${finding.text}`} f={finding} /> : null}
            {warning && !finding ? (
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
            {scanDone ? (
              <Pressable
                onPress={() => setTab('summary')}
                accessibilityRole="button"
                accessibilityLabel={`${summary.headline} Open summary`}
                style={[t.row, { marginTop: 16, gap: 8, flexWrap: 'wrap' }]}
              >
                {[
                  { n: summary.concerns.filter((c) => c.status === 'danger').length, l: 'serious', c: colors.danger },
                  {
                    n: summary.concerns.filter((c) => c.status === 'caution').length,
                    l: 'to watch',
                    c: colors.caution,
                  },
                  { n: summary.goodSigns.length, l: 'good', c: colors.accent },
                ].map((x) => (
                  <Text key={x.l} style={{ fontFamily: fonts.mono, fontSize: 12, color: x.n ? x.c : colors.textFaint }}>
                    <Text style={{ fontFamily: fonts.monoBold }}>{x.n}</Text> {x.l}
                  </Text>
                ))}
                <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: colors.textFaint }}>
                  · plain-words summary →
                </Text>
              </Pressable>
            ) : (
              <Text style={[t.mono, { fontSize: 12, color: colors.textFaint, marginTop: 16 }]}>
                Scanning · {stepsDone} of {steps.length} checks in, results may still change
              </Text>
            )}
            <View
              style={[t.row, { marginTop: 10, padding: 4, borderRadius: 14, backgroundColor: colors.card, gap: 4 }]}
              accessibilityRole="tablist"
            >
              {(
                [
                  { key: 'preflight', label: 'Checklist', dot: null },
                  { key: 'bots', label: 'Trading', dot: bots?.status ?? null },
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
              <BotPanel
                a={bots}
                loading={trades.isLoading}
                early={early}
                holders={holders}
                holdersLoading={topHolders.isLoading}
                creator={info.data?.developer ?? null}
                priceUsd={top?.priceUsd ?? null}
              />
            ) : (
              <>
                <SectionLabel right="tap a row for the facts">BEFORE YOU BUY</SectionLabel>
                <Checklist rows={checklist} />

                <Pressable
                  onPress={() => setShowDetails(!showDetails)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showDetails }}
                  style={[
                    t.row,
                    {
                      marginTop: 12,
                      minHeight: 48,
                      paddingHorizontal: 14,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      justifyContent: 'space-between',
                    },
                  ]}
                >
                  <Text style={{ color: colors.textDim, fontFamily: fonts.medium, fontSize: 14 }}>
                    Details · exit quotes and all {scan.signals.length} checks
                  </Text>
                  <Text style={{ color: colors.textDim, fontFamily: fonts.monoBold, fontSize: 14 }}>
                    {showDetails ? '▴' : '▾'}
                  </Text>
                </Pressable>
                {showDetails ? (
                  <>
                    <SectionLabel right="if you sell now">EXIT CHECK</SectionLabel>
                    <ExitCard e={exit.data ?? null} loading={exit.isLoading} />

                    <SectionLabel right={`${scan.signals.length} checks`}>EVIDENCE</SectionLabel>
                    <View style={{ gap: 8 }}>
                      {evidence.concerns.map((s) => (
                        <EvidenceCard
                          key={s.key}
                          title={`${s.label} · ${s.value}`}
                          detail={s.detail}
                          source={s.source}
                          tag={evidenceTag(s)}
                          accent={s.status}
                        />
                      ))}
                      {evidence.rest.length ? (
                        <Pressable
                          onPress={() => setShowClear(!showClear)}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: showClear }}
                          style={[
                            t.row,
                            {
                              minHeight: 48,
                              paddingHorizontal: 14,
                              borderRadius: 14,
                              borderWidth: 1,
                              borderColor: '#24405a',
                              backgroundColor: colors.blueSoft,
                              justifyContent: 'space-between',
                            },
                          ]}
                        >
                          <Text style={{ color: colors.blue, fontFamily: fonts.medium, fontSize: 14 }}>
                            {evidence.clear} check{evidence.clear === 1 ? '' : 's'} clear
                            {evidence.rest.length > evidence.clear
                              ? ` · ${evidence.rest.length - evidence.clear} other`
                              : ''}
                          </Text>
                          <Text style={{ color: colors.blue, fontFamily: fonts.monoBold, fontSize: 14 }}>
                            {showClear ? '▴' : '▾'}
                          </Text>
                        </Pressable>
                      ) : null}
                      {showClear
                        ? evidence.rest.map((s) => (
                            <EvidenceCard
                              key={s.key}
                              title={`${s.label} · ${s.value}`}
                              detail={s.detail}
                              source={s.source}
                              tag={evidenceTag(s)}
                              accent={s.status}
                            />
                          ))
                        : null}
                    </View>
                  </>
                ) : null}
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
              <SellCard mint={mint} symbol={symbol} />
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
