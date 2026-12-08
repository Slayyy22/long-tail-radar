import { Text, View } from 'react-native'
import { RiskCell, SectionLabel, Tag } from '@/components/ui'
import { colors, fonts, statusColor, t } from '@/constants/theme'
import { BOT_THRESHOLDS, type BotActivity } from '@/lib/bot-activity'
import type { EarlyResult } from '@/lib/early'
import { age, shortAddress, usd } from '@/lib/format'
import type { Status } from '@/lib/scan'

const pct = (v: number) => `${Math.round(v * 100)}%`
const level = (v: number, th: { caution: number; danger: number }): Status =>
  v >= th.danger ? 'danger' : v >= th.caution ? 'caution' : 'ok'

/** The "Trading" tab of the token screen: who is trading, how often and in what sizes. */
export function BotPanel({
  a,
  loading,
  early,
}: {
  a: BotActivity | null
  loading: boolean
  early: EarlyResult | null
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
  const maxTrades = a.top[0]?.trades ?? 1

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
            label="Same size"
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

      <SectionLabel right="by trade count">BUSIEST WALLETS</SectionLabel>
      <View style={{ gap: 6 }}>
        {a.top.map((w, i) => {
          const net = w.boughtUsd - w.soldUsd
          return (
            <View key={w.wallet} style={[t.card, { paddingVertical: 10, gap: 6 }]}>
              <View style={[t.row, { gap: 10 }]}>
                <Text style={[t.mono, { fontSize: 11, color: colors.textFaint, width: 18 }]}>{i + 1}</Text>
                <Text style={[t.monoBold, { fontSize: 12, flex: 1 }]} selectable>
                  {shortAddress(w.wallet)}
                </Text>
                {w.isCreator ? <Tag kind="critical" label="CREATOR" /> : null}
                <Text style={[t.mono, { fontSize: 11, color: colors.textDim }]}>
                  {w.trades} tx · {w.buys}B/{w.sells}S
                </Text>
              </View>
              <View style={[t.row, { gap: 10 }]}>
                <View style={{ width: 18 }} />
                <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.cardRaised }}>
                  <View
                    style={{
                      width: `${(w.trades / maxTrades) * 100}%`,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: colors.blue,
                    }}
                  />
                </View>
                <Text
                  style={[
                    t.mono,
                    { fontSize: 11, color: net >= 0 ? colors.accent : colors.danger, minWidth: 64, textAlign: 'right' },
                  ]}
                >
                  {net >= 0 ? '+' : '−'}
                  {usd(Math.abs(net))}
                </Text>
              </View>
            </View>
          )
        })}
      </View>
      <Text style={[t.mono, { fontSize: 9, color: '#56706a', marginTop: 8 }]}>
        SOURCE · CoinGecko pool trades, last {a.trades} · patterns, not proof of bots
      </Text>
    </View>
  )
}
