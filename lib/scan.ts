// The scan: CoinGecko facts turned into a short list of signals, each with its number and source.
// Rules: describe what the data shows; never say buy, sell or wait; unknown stays unknown.

import type { RadarPool, TokenInfo, TokenPool, Trade } from '@/lib/coingecko'
import { age, usd } from '@/lib/format'

export type Status = 'ok' | 'caution' | 'danger' | 'unknown'

export interface Signal {
  key: string
  label: string
  status: Status
  value: string
  detail: string
  source: string
}

export interface Scan {
  signals: Signal[]
  danger: number
  caution: number
  ok: number
  unknown: number
  headline: string
}

export const THRESHOLDS = {
  top10: { caution: 30, danger: 50 }, // % of supply in the 10 largest wallets
  creator: { caution: 3, danger: 10 }, // % of supply in the creator wallet
  liquidity: { danger: 10_000, caution: 50_000 }, // USD in the most liquid pool
  poolAge: { danger: 3600, caution: 86400 }, // seconds since the most liquid pool was created
  gtScore: { danger: 30, caution: 60 }, // CoinGecko's GT score, 0-100
  sellToBuy: 2, // recent USD sold vs bought
}

const SRC_INFO = 'CoinGecko token info'
const SRC_POOLS = 'CoinGecko pools'
const SRC_TRADES = 'CoinGecko trades'

export interface ScanInput {
  info: TokenInfo | null
  pools: TokenPool[]
  trades: Trade[]
  now: number
}

export function buildScan({ info, pools, trades, now }: ScanInput): Scan {
  const s: Signal[] = []
  const add = (x: Signal) => s.push(x)

  // Authorities and honeypot.
  const auth = (
    key: string,
    label: string,
    v: TokenInfo['mintAuthority'] | undefined,
    active: string,
    revoked: string,
  ) =>
    add({
      key,
      label,
      source: SRC_INFO,
      status: v === 'yes' ? 'danger' : v === 'no' ? 'ok' : 'unknown',
      value: v === 'yes' ? 'Active' : v === 'no' ? 'Revoked' : 'Unknown',
      detail: v === 'yes' ? active : v === 'no' ? revoked : 'Not reported for this token.',
    })
  auth(
    'mint',
    'Mint authority',
    info?.mintAuthority,
    'Someone can still create new tokens, diluting holders.',
    'No one can create new tokens.',
  )
  auth(
    'freeze',
    'Freeze authority',
    info?.freezeAuthority,
    'Someone can freeze token accounts, so holders could be unable to sell.',
    'No one can freeze token accounts.',
  )
  if (info?.honeypot === 'yes') {
    add({
      key: 'honeypot',
      label: 'Honeypot check',
      status: 'danger',
      value: 'Flagged',
      detail: 'Flagged as a honeypot: selling may be blocked.',
      source: SRC_INFO,
    })
  }

  // Holder concentration.
  const top10 = info?.top10Pct ?? null
  add({
    key: 'top10',
    label: 'Top 10 wallets',
    source: SRC_INFO,
    status:
      top10 == null
        ? 'unknown'
        : top10 >= THRESHOLDS.top10.danger
          ? 'danger'
          : top10 >= THRESHOLDS.top10.caution
            ? 'caution'
            : 'ok',
    value: top10 == null ? 'Unknown' : `${top10.toFixed(1)}%`,
    detail:
      top10 == null
        ? 'Holder distribution not available.'
        : `The 10 largest wallets hold ${top10.toFixed(1)}% of supply${info?.holdersCount ? `, across ${info.holdersCount.toLocaleString('en-US')} holders` : ''}.`,
  })

  // Creator wallet.
  if (info?.developer) {
    const pctDev = info.developerPct
    add({
      key: 'creator',
      label: 'Creator wallet',
      source: SRC_INFO,
      status:
        pctDev == null
          ? 'unknown'
          : pctDev >= THRESHOLDS.creator.danger
            ? 'danger'
            : pctDev >= THRESHOLDS.creator.caution
              ? 'caution'
              : 'ok',
      value: pctDev == null ? 'Unknown' : `${pctDev.toFixed(1)}%`,
      detail:
        pctDev == null
          ? 'The creator wallet is known, its balance is not.'
          : `The wallet that created the token holds ${pctDev.toFixed(1)}% of supply.`,
    })
  }

  // Liquidity and pool age (most liquid pool).
  const top = pools[0]
  const liq = top?.liquidityUsd ?? null
  add({
    key: 'liquidity',
    label: 'Liquidity',
    source: SRC_POOLS,
    status:
      liq == null
        ? 'unknown'
        : liq < THRESHOLDS.liquidity.danger
          ? 'danger'
          : liq < THRESHOLDS.liquidity.caution
            ? 'caution'
            : 'ok',
    value: usd(liq),
    detail:
      liq == null
        ? 'No pool found.'
        : `${usd(liq)} in the most liquid pool${top?.dex ? ` (${top.dex})` : ''}${pools.length > 1 ? `, ${pools.length} pools in total` : ''}. Thin liquidity makes exits expensive.`,
  })
  const created = top?.createdAt ?? null
  if (created != null) {
    const a = now - created
    add({
      key: 'age',
      label: 'Pool age',
      source: SRC_POOLS,
      status: a < THRESHOLDS.poolAge.danger ? 'danger' : a < THRESHOLDS.poolAge.caution ? 'caution' : 'ok',
      value: age(a),
      detail: `The most liquid pool was created ${age(a)} ago.`,
    })
  }

  // CoinGecko's own score.
  if (info?.gtScore != null) {
    const g = info.gtScore
    const parts = Object.entries(info.gtScoreDetails)
      .map(([k, v]) => `${k} ${Math.round(v)}`)
      .join(', ')
    add({
      key: 'gt',
      label: 'GT score',
      source: SRC_INFO,
      status: g < THRESHOLDS.gtScore.danger ? 'danger' : g < THRESHOLDS.gtScore.caution ? 'caution' : 'ok',
      value: `${Math.round(g)}/100`,
      detail: `CoinGecko's GeckoTerminal score${parts ? ` (${parts})` : ''}.`,
    })
  }

  // Recent flow.
  if (trades.length) {
    const buy = trades.filter((t) => t.kind === 'buy').reduce((x, t) => x + t.usd, 0)
    const sell = trades.filter((t) => t.kind === 'sell').reduce((x, t) => x + t.usd, 0)
    const span = Math.max(60, trades[0].ts - trades[trades.length - 1].ts)
    const window = age(span)
    add({
      key: 'flow',
      label: 'Recent flow',
      source: SRC_TRADES,
      status: sell > THRESHOLDS.sellToBuy * buy && sell > 500 ? 'caution' : 'ok',
      value: `${usd(buy)} in · ${usd(sell)} out`,
      detail: `Last ${trades.length} trades over ${window}: ${usd(buy)} bought, ${usd(sell)} sold.`,
    })
    if (info?.developer) {
      const sold = trades.filter((t) => t.kind === 'sell' && t.wallet === info.developer).reduce((x, t) => x + t.usd, 0)
      if (sold > 0)
        add({
          key: 'creatorSold',
          label: 'Creator selling',
          status: 'danger',
          value: usd(sold),
          detail: `The creator wallet sold ${usd(sold)} in the last ${window}.`,
          source: SRC_TRADES,
        })
    }
  }

  const count = (st: Status) => s.filter((x) => x.status === st).length
  const danger = count('danger'),
    caution = count('caution')
  const headline =
    danger + caution === 0
      ? 'No red flags in the checks below'
      : [
          danger ? `${danger} red flag${danger > 1 ? 's' : ''}` : '',
          caution ? `${caution} caution${caution > 1 ? 's' : ''}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
  // Worst first, unknowns last.
  const order: Record<Status, number> = { danger: 0, caution: 1, ok: 2, unknown: 3 }
  s.sort((x, y) => order[x.status] - order[y.status])
  return { signals: s, danger, caution, ok: count('ok'), unknown: count('unknown'), headline }
}

/** Quick flags for a radar row, from the pool list alone (no extra requests). */
export function quickFlags(p: RadarPool, now: number): { label: string; status: Status }[] {
  const out: { label: string; status: Status }[] = []
  if (p.liquidityUsd != null && p.liquidityUsd < THRESHOLDS.liquidity.danger)
    out.push({ label: 'thin liquidity', status: 'danger' })
  else if (p.liquidityUsd != null && p.liquidityUsd < THRESHOLDS.liquidity.caution)
    out.push({ label: 'low liquidity', status: 'caution' })
  if (p.createdAt != null && now - p.createdAt < THRESHOLDS.poolAge.danger)
    out.push({ label: 'under 1h old', status: 'danger' })
  else if (p.createdAt != null && now - p.createdAt < THRESHOLDS.poolAge.caution)
    out.push({ label: 'new pool', status: 'caution' })
  if (p.sellers1h > 0 && p.buyers1h > 0 && p.sellers1h > 2 * p.buyers1h)
    out.push({ label: 'more sellers', status: 'caution' })
  if (p.change1h != null && p.change1h <= -30) out.push({ label: `${p.change1h.toFixed(0)}% in 1h`, status: 'caution' })
  return out
}
