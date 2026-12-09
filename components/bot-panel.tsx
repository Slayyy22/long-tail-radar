import { Linking, Pressable, Text, View } from 'react-native'
import { RiskCell, SectionLabel, Tag } from '@/components/ui'
import { colors, fonts, statusColor, t } from '@/constants/theme'
import { BOT_THRESHOLDS, type BotActivity } from '@/lib/bot-activity'
import type { EarlyResult } from '@/lib/early'
import { age, price, shortAddress, usd } from '@/lib/format'
import type { HolderView } from '@/lib/holders'
import type { Status } from '@/lib/scan'

const pct = (v: number) => `${Math.round(v * 100)}%`
const level = (v: number, th: { caution: number; danger: number }): Status =>
  v >= th.danger ? 'danger' : v >= th.caution ? 'caution' : 'ok'

/** The "Trading" tab of the token screen: who is trading, how often and in what sizes. */
export function BotPanel({
  a,
  loading,
  early,
  holders,
  holdersLoading,
  creator,
  priceUsd,
}: {
  a: BotActivity | null
  loading: boolean
  early: EarlyResult | null
  holders: HolderView | null
  holdersLoading: boolean
  creator: string | null
  priceUsd: number | null
}) {
  if (!a) {
    return (
      <Text style={[t.dim, { marginTop: 20 }]}>
        {loading ? 'Loading recent trades…' : 'No recent trades for this pool.'}
      </Text>
    )
  }
  const tag =
    a.status === 'danger'
      ? 'critical'
      : a.status === 'caution'
        ? 'caution'
        : a.status === 'ok'
          ? 'clear'
          : 'unavailable'
  const total = a.boughtUsd + a.soldUsd || 1

  return (
    <View>
      <View
        style={[
          t.card,
          {
            marginTop: 16,
            gap: 8,
            borderWidth: 1,
            borderColor:
              a.status === 'danger'
                ? colors.dangerBorder
                : a.status === 'caution'
                  ? colors.cautionBorder
                  : colors.cardBorder,
          },
        ]}
      >
        <View style={[t.row, { justifyContent: 'space-between' }]}>
          <Text style={t.label}>TOP 5 WALLETS</Text>
          <Tag kind={tag} label={a.status === 'ok' ? 'NO STRONG PATTERN' : undefined} />
        </View>
        <Text
          style={[
            t.monoBold,
            {
              fontSize: 34,
              letterSpacing: -1,
              color: a.status === 'danger' || a.status === 'caution' ? statusColor[a.status] : colors.text,
            },
          ]}
        >
          {pct(a.top5Share)}
          <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: colors.textDim }}> of trades</Text>
        </Text>
        <Text style={[t.dim, { fontSize: 12, color: '#a9bab6' }]}>{a.summary}</Text>
      </View>

      <View style={{ gap: 8, marginTop: 8 }}>
        <View style={[t.row, { gap: 8 }]}>
          <RiskCell label="Trades" value={`${a.trades} · ${age(a.spanSec)}`} status="ok" />
          <RiskCell
            label="Wallets"
            value={String(a.wallets)}
            status={a.status === 'unknown' ? 'ok' : level(1 - a.wallets / a.trades, { caution: 0.8, danger: 0.9 })}
          />
        </View>
        <View style={[t.row, { gap: 8 }]}>
          <RiskCell
            label="Per minute"
            value={a.perMinute >= 10 ? a.perMinute.toFixed(0) : a.perMinute.toFixed(1)}
            status="ok"
          />
          <RiskCell
            label="Repeat size"
            value={pct(a.repeatedSizeShare)}
            status={level(a.repeatedSizeShare, BOT_THRESHOLDS.repeatedSizeShare)}
          />
        </View>
      </View>

      {a.topSeller ? (
        <View style={[t.card, { marginTop: 8, gap: 4 }]}>
          <View style={[t.row, { justifyContent: 'space-between' }]}>
            <Text style={[t.mono, { fontSize: 10, color: colors.textFaint }]}>BIGGEST SELLER</Text>
            {a.topSeller.isCreator ? <Tag kind="critical" label="CREATOR" /> : null}
          </View>
          <Text style={[t.body]}>
            <Text style={[t.monoBold, { color: a.topSeller.share >= 0.4 ? colors.caution : colors.text }]}>
              {pct(a.topSeller.share)}
            </Text>{' '}
            of all selling ({usd(a.topSeller.usd)}) came from one wallet,{' '}
            <Text style={t.mono}>{shortAddress(a.topSeller.wallet)}</Text>
          </Text>
        </View>
      ) : null}

      <View style={[t.card, { marginTop: 8, gap: 8 }]}>
        <View style={[t.row, { justifyContent: 'space-between' }]}>
          <Text style={[t.mono, { fontSize: 11, color: colors.accent }]}>bought {usd(a.boughtUsd)}</Text>
          <Text style={[t.mono, { fontSize: 11, color: colors.danger }]}>sold {usd(a.soldUsd)}</Text>
        </View>
        <View
          style={{
            height: 8,
            borderRadius: 4,
            backgroundColor: a.boughtUsd + a.soldUsd > 0 ? colors.danger : colors.cardBorder,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: `${a.boughtUsd + a.soldUsd > 0 ? (a.boughtUsd / total) * 100 : 0}%`,
              height: 8,
              backgroundColor: colors.accent,
            }}
          />
        </View>
        <Text style={[t.mono, { fontSize: 10, color: colors.textFaint }]}>
          {a.roundTripWallets} of {a.wallets} wallets both bought and sold
        </Text>
      </View>

      <SectionLabel right="first minute of this pool">EARLY BUYERS</SectionLabel>
      <View style={[t.card, { gap: 8 }]}>
        {!early ? (
          <Text style={t.dim}>Loading…</Text>
        ) : !early.available ? (
          <Text style={[t.dim, { fontSize: 12 }]}>{early.reason}</Text>
        ) : (
          <>
            <Text style={t.body}>
              <Text style={t.monoBold}>{early.wallets}</Text> wallets bought in the first minute ({usd(early.boughtUsd)}
              ).
              {early.creatorAmong ? ' The creator wallet is one of them.' : ''}
            </Text>
            <View style={[t.row, { gap: 8 }]}>
              <RiskCell
                label="Sold out"
                value={String(early.exited)}
                status={early.exited * 2 >= early.wallets && early.wallets >= 5 ? 'caution' : 'ok'}
              />
              <RiskCell label="Sold some" value={String(early.partly)} status="ok" />
              <RiskCell label="No sells" value={String(early.holding)} status="ok" />
            </View>
          </>
        )}
      </View>

      <TopHolders holders={holders} loading={holdersLoading} creator={creator} priceUsd={priceUsd} />
      <Text style={[t.mono, { fontSize: 9, color: '#56706a', marginTop: 8 }]}>
        SOURCE · CoinGecko pool trades, last {a.trades} · patterns, not proof of bots
      </Text>
    </View>
  )
}

/** 1.2B / 41.2M / 830K / 512 tokens. */
function tokens(n: number): string {
  const a = Math.abs(n)
  return a >= 1e9
    ? (n / 1e9).toFixed(1) + 'B'
    : a >= 1e6
      ? (n / 1e6).toFixed(1) + 'M'
      : a >= 1e3
        ? (n / 1e3).toFixed(1) + 'K'
        : a >= 1
          ? n.toFixed(0)
          : n.toPrecision(2)
}

/**
 * The 10 largest wallets (pools and bonding curves left out): how much of the supply each holds, how
 * many tokens that is and what it is worth now, plus the paper profit when CoinGecko reports it.
 */
function TopHolders({
  holders,
  loading,
  creator,
  priceUsd,
}: {
  holders: HolderView | null
  loading: boolean
  creator: string | null
  priceUsd: number | null
}) {
  const list = holders?.real ?? []
  const maxPct = Math.max(0.0001, ...list.map((h) => h.pct))
  return (
    <>
      <SectionLabel right={holders ? `${holders.realTop10Pct.toFixed(1)}% of supply` : undefined}>
        TOP 10 HOLDERS
      </SectionLabel>
      {!list.length ? (
        <Text style={t.dim}>{loading ? 'Loading holders…' : 'CoinGecko has no holder list for this token yet.'}</Text>
      ) : (
        <View style={{ gap: 6 }}>
          {list.map((h, i) => {
            const amount = h.amount ?? (h.valueUsd != null && priceUsd ? h.valueUsd / priceUsd : null)
            const isCreator = !!creator && h.address === creator
            const total =
              h.realizedUsd == null && h.unrealizedUsd == null ? null : (h.realizedUsd ?? 0) + (h.unrealizedUsd ?? 0)
            return (
              <Pressable
                key={h.address}
                onPress={() => (h.explorerUrl ? Linking.openURL(h.explorerUrl).catch(() => {}) : undefined)}
                disabled={!h.explorerUrl}
                accessibilityRole="link"
                accessibilityLabel={`Holder ${i + 1}, ${h.pct.toFixed(1)} percent of supply${h.explorerUrl ? ', open on Solscan' : ''}`}
                style={({ pressed }) => [t.card, { paddingVertical: 10, gap: 6, opacity: pressed ? 0.75 : 1 }]}
              >
                <View style={[t.row, { gap: 10 }]}>
                  <Text style={[t.mono, { fontSize: 11, color: colors.textFaint, width: 18 }]}>{i + 1}</Text>
                  <Text style={[t.monoBold, { fontSize: 12, flex: 1 }]} selectable numberOfLines={1}>
                    {h.label ?? shortAddress(h.address)}
                  </Text>
                  {isCreator ? <Tag kind="critical" label="CREATOR" /> : null}
                  <Text style={[t.monoBold, { fontSize: 13 }]}>{h.pct.toFixed(h.pct >= 10 ? 1 : 2)}%</Text>
                </View>
                <View style={[t.row, { gap: 10 }]}>
                  <View style={{ width: 18 }} />
                  <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.cardRaised }}>
                    <View
                      style={{
                        width: `${(h.pct / maxPct) * 100}%`,
                        height: 4,
                        borderRadius: 2,
                        backgroundColor: colors.blue,
                      }}
                    />
                  </View>
                </View>
                <View style={[t.row, { gap: 10 }]}>
                  <View style={{ width: 18 }} />
                  <Text style={[t.mono, { fontSize: 11, color: colors.textDim, flex: 1 }]} numberOfLines={1}>
                    {amount != null ? `${tokens(amount)} tokens` : 'amount n/a'}
                    {h.valueUsd != null ? ` · worth ${usd(h.valueUsd)}` : ''}
                  </Text>
                  {total != null ? <Text style={[t.monoBold, { fontSize: 12 }]}>PnL {signed(total)}</Text> : null}
                </View>
                {total != null ? (
                  <View style={[t.row, { gap: 10 }]}>
                    <View style={{ width: 18 }} />
                    <Text style={[t.mono, { fontSize: 10, color: colors.textDim, flex: 1 }]} numberOfLines={2}>
                      {h.realizedUsd ? `taken out ${signed(h.realizedUsd)}` : ''}
                      {h.realizedUsd && h.unrealizedUsd != null ? ' · ' : ''}
                      {h.unrealizedUsd != null
                        ? `on paper ${signed(h.unrealizedUsd)}${h.unrealizedPct != null ? ` (${h.unrealizedPct >= 0 ? 'up' : 'down'} ${times(h.unrealizedPct)})` : ''}`
                        : ''}
                      {h.avgBuyUsd != null ? ` · avg buy ${price(h.avgBuyUsd)}` : ''}
                    </Text>
                  </View>
                ) : null}
                {(h.sells ?? 0) > 0 ? (
                  <View style={[t.row, { gap: 10 }]}>
                    <View style={{ width: 18 }} />
                    <Text style={[t.mono, { fontSize: 10, color: colors.cautionText }]}>
                      has sold before · {h.sells} sell{h.sells === 1 ? '' : 's'}, {h.buys ?? 0} buy
                      {h.buys === 1 ? '' : 's'}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            )
          })}
          <Text style={[t.mono, { fontSize: 9, color: '#56706a' }]}>
            SOURCE · CoinGecko top holders · pools and curve accounts left out
            {holders?.excluded.length ? ` (${holders.excluded.length}, ${holders.excludedPct.toFixed(1)}%)` : ''} · PnL
            = profit taken out by selling + profit on paper still held · tap a wallet for Solscan
          </Text>
        </View>
      )}
    </>
  )
}

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${usd(Math.abs(v))}`
/** 240% or, past 1000%, 24×. */
const times = (pct: number) => {
  const a = Math.abs(pct)
  return a >= 1000 ? `${(a / 100).toFixed(0)}×` : `${a.toFixed(0)}%`
}
