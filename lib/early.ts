import type { Trade } from '@/lib/coingecko'

/**
 * Early buyers ("snipers"): wallets whose first trade in a young pool was a buy within the first
 * minute(s) after the pool was created, and what they have done since. Only possible while the recent
 * trades (CoinGecko returns up to 300) still reach back to the pool's start.
 */

export const EARLY_WINDOW_S = 60

export interface EarlyBuyers {
  available: true
  windowSec: number
  wallets: number
  boughtUsd: number
  /** Early wallets that sold at least 90% of the tokens they bought since (USD if amounts are missing). */
  exited: number
  /** Sold some, less than 90%. */
  partly: number
  /** No sells seen. */
  holding: number
  /** Early wallets that are the creator. */
  creatorAmong: boolean
}

export type EarlyResult = EarlyBuyers | { available: false; reason: string }

export function earlyBuyers(
  trades: Trade[],
  poolCreatedAt: number | null,
  creator: string | null,
  windowSec = EARLY_WINDOW_S,
): EarlyResult {
  if (poolCreatedAt == null) return { available: false, reason: 'Pool start time unknown.' }
  if (!trades.length) return { available: false, reason: 'No recent trades.' }
  const oldest = Math.min(...trades.map((t) => t.ts))
  if (oldest > poolCreatedAt + windowSec)
    return { available: false, reason: 'Recent trades no longer reach back to the launch of this pool.' }

  const sorted = [...trades].sort((a, b) => a.ts - b.ts)
  const first = new Map<string, Trade>()
  for (const t of sorted) if (t.wallet && !first.has(t.wallet)) first.set(t.wallet, t)
  const early = [...first.values()]
    .filter((t) => t.kind === 'buy' && t.ts <= poolCreatedAt + windowSec)
    .map((t) => t.wallet)

  let exited = 0
  let partly = 0
  let holding = 0
  let boughtUsd = 0
  for (const w of early) {
    const mine = sorted.filter((t) => t.wallet === w)
    boughtUsd += mine.filter((t) => t.kind === 'buy').reduce((x, t) => x + t.usd, 0)
    // Compare token amounts, not dollars: after a 10× pump, selling a tenth of the tokens is not "sold out".
    const byTokens = mine.every((t) => t.tokens != null)
    const amt = (t: Trade) => (byTokens ? t.tokens! : t.usd)
    const bought = mine.filter((t) => t.kind === 'buy').reduce((x, t) => x + amt(t), 0)
    const sold = mine.filter((t) => t.kind === 'sell').reduce((x, t) => x + amt(t), 0)
    if (sold <= 0) holding++
    else if (sold >= bought * 0.9) exited++
    else partly++
  }
  return {
    available: true,
    windowSec,
    wallets: early.length,
    boughtUsd,
    exited,
    partly,
    holding,
    creatorAmong: !!creator && early.includes(creator),
  }
}
