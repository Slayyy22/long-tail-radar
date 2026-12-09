import type { TopHolder } from '@/lib/coingecko'

/**
 * Top-10 concentration in real wallets: pool vaults, bonding curves and AMM authorities hold tokens
 * for everyone, so counting them makes a healthy token look 90%+ concentrated.
 */

// Program-owned accounts that hold pool reserves for many pools at once.
const KNOWN_POOL_OWNERS = new Set([
  '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1', // Raydium AMM v4 authority
  'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL', // Raydium CPMM authority
  'WLHv2UAZm6z4KyaaELi5pjdbJh6RESMva1Rnn8pJVVh', // Raydium LaunchLab authority
])

const POOL_LABEL =
  /pool|amm|liquidity|bonding|curve|vault|raydium|pump|meteora|orca|lifinity|phoenix|openbook|whirlpool|dlmm|lp\b/i

export interface HolderView {
  /** % of supply held by the 10 largest wallets that are not pools. */
  realTop10Pct: number
  /** The 10 largest wallets that are not pools, largest first. */
  real: TopHolder[]
  /** Pool / curve accounts left out, and what they hold. */
  excluded: TopHolder[]
  excludedPct: number
  /** Profit picture of the 10 largest real wallets, where CoinGecko reports it. */
  pnl: { known: number; upBig: number; inLoss: number; upBigSupplyPct: number; haveSold: number } | null
}

export const PNL_BIG = 100 // percent paper profit counted as "up a lot"

export function isPoolHolder(h: TopHolder, poolAddresses: Set<string>): boolean {
  return poolAddresses.has(h.address) || KNOWN_POOL_OWNERS.has(h.address) || (!!h.label && POOL_LABEL.test(h.label))
}

export function holderView(holders: TopHolder[], poolAddresses: string[]): HolderView | null {
  if (holders.length < 10) return null
  const pools = new Set(poolAddresses)
  const excluded = holders.filter((h) => isPoolHolder(h, pools))
  const real = holders.filter((h) => !isPoolHolder(h, pools)).slice(0, 10)
  if (real.length < 10 && holders.length < 40) return null
  const known = real.filter((h) => h.unrealizedPct != null)
  const pnl =
    known.length >= 5
      ? {
          known: known.length,
          upBig: known.filter((h) => h.unrealizedPct! >= PNL_BIG).length,
          inLoss: known.filter((h) => h.unrealizedPct! < 0).length,
          upBigSupplyPct: known.filter((h) => h.unrealizedPct! >= PNL_BIG).reduce((x, h) => x + h.pct, 0),
          haveSold: real.filter((h) => (h.sells ?? 0) > 0).length,
        }
      : null
  return {
    pnl,
    realTop10Pct: real.reduce((x, h) => x + h.pct, 0),
    real,
    excluded,
    excludedPct: excluded.reduce((x, h) => x + h.pct, 0),
  }
}
