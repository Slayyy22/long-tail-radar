import type { Trade } from '@/lib/coingecko'
import type { Status } from '@/lib/scan'

/**
 * Bot activity from a pool's recent trades: who trades, how often, in what sizes.
 * Facts only: counts, shares and amounts. Nothing here says a wallet is a bot; it shows the patterns bots leave.
 */

export interface WalletActivity {
  wallet: string
  trades: number
  buys: number
  sells: number
  boughtUsd: number
  soldUsd: number
  isCreator: boolean
}

export interface BotActivity {
  trades: number
  wallets: number
  spanSec: number
  perMinute: number
  boughtUsd: number
  soldUsd: number
  /** Share of all trades made by the 5 busiest wallets, 0–1. */
  top5Share: number
  /** Share of trades where one wallet repeats the same USD size at least 3 times, 0–1. */
  repeatedSizeShare: number
  /** Wallets that both bought and sold in the window. */
  roundTripWallets: number
  /** The wallet that sold the most USD, and its share of all USD sold (0–1); null with no sells. */
  topSeller: { wallet: string; share: number; usd: number; isCreator: boolean } | null
  top: WalletActivity[]
  status: Status
  summary: string
}

export const BOT_THRESHOLDS = {
  minTrades: 30,
  top5Share: { caution: 0.4, danger: 0.7 },
  repeatedSizeShare: { caution: 0.3, danger: 0.6 },
}

export function botActivity(trades: Trade[], creator: string | null, topN = 8): BotActivity | null {
  if (!trades.length) return null
  const by = new Map<string, WalletActivity>()
  for (const t of trades) {
    const w = t.wallet || 'unknown'
    const a =
      by.get(w) ??
      ({
        wallet: w,
        trades: 0,
        buys: 0,
        sells: 0,
        boughtUsd: 0,
        soldUsd: 0,
        isCreator: !!creator && w === creator,
      } as WalletActivity)
    a.trades++
    if (t.kind === 'buy') {
      a.buys++
      a.boughtUsd += t.usd
    } else {
      a.sells++
      a.soldUsd += t.usd
    }
    by.set(w, a)
  }
  const ranked = [...by.values()].sort(
    (x, y) => y.trades - x.trades || y.boughtUsd + y.soldUsd - (x.boughtUsd + x.soldUsd),
  )
  const ts = trades.map((t) => t.ts)
  const spanSec = Math.max(60, Math.max(...ts) - Math.min(...ts))

  // The same wallet trading the same dollar size again and again is a bot. Across different wallets it
  // is not: launchpads offer preset amounts (0.1 / 0.5 / 1 SOL), so strangers often buy identical sizes.
  const sizes = new Map<string, number>()
  for (const t of trades) {
    const k = `${t.wallet}|${t.usd.toFixed(2)}`
    sizes.set(k, (sizes.get(k) ?? 0) + 1)
  }
  const repeated = [...sizes.values()].filter((n) => n >= 3).reduce((x, n) => x + n, 0)

  const top5Share = ranked.slice(0, 5).reduce((x, a) => x + a.trades, 0) / trades.length
  const repeatedSizeShare = repeated / trades.length
  const boughtUsd = trades.filter((t) => t.kind === 'buy').reduce((x, t) => x + t.usd, 0)
  const soldUsd = trades.filter((t) => t.kind === 'sell').reduce((x, t) => x + t.usd, 0)

  const enough = trades.length >= BOT_THRESHOLDS.minTrades
  const level = (v: number, th: { caution: number; danger: number }): Status =>
    v >= th.danger ? 'danger' : v >= th.caution ? 'caution' : 'ok'
  const worst = [level(top5Share, BOT_THRESHOLDS.top5Share), level(repeatedSizeShare, BOT_THRESHOLDS.repeatedSizeShare)]
  const status: Status = !enough
    ? 'unknown'
    : worst.includes('danger')
      ? 'danger'
      : worst.includes('caution')
        ? 'caution'
        : 'ok'

  const pctTxt = (v: number) => `${Math.round(v * 100)}%`
  const summary = !enough
    ? `Only ${trades.length} recent trades: too few to read a pattern.`
    : status === 'ok'
      ? `Trading is spread across ${by.size} wallets; no strong bot pattern in the last ${trades.length} trades.`
      : `The 5 busiest wallets made ${pctTxt(top5Share)} of the last ${trades.length} trades; ${pctTxt(repeatedSizeShare)} of trades are one wallet repeating the same size.`

  const biggest = [...by.values()].sort((x, y) => y.soldUsd - x.soldUsd)[0]
  const topSeller =
    soldUsd > 0 && biggest && biggest.soldUsd > 0
      ? { wallet: biggest.wallet, share: biggest.soldUsd / soldUsd, usd: biggest.soldUsd, isCreator: biggest.isCreator }
      : null

  return {
    trades: trades.length,
    wallets: by.size,
    spanSec,
    perMinute: trades.length / (spanSec / 60),
    boughtUsd,
    soldUsd,
    top5Share,
    repeatedSizeShare,
    roundTripWallets: ranked.filter((a) => a.buys > 0 && a.sells > 0).length,
    topSeller,
    top: ranked.slice(0, topN),
    status,
    summary,
  }
}
