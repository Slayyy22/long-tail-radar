import type { RadarPool } from '@/lib/coingecko'

/**
 * Same-name check. Scam launches reuse a famous or trending ticker with a new mint. Among all Solana
 * tokens with the same ticker (CoinGecko's pool search plus the radar), the one listed on CoinGecko
 * (it has a coin page; the oldest if several do) is the reference. That is a checked fact, so the app
 * only ever says "this is not the listed one", never guesses which unlisted token came first.
 */
export interface NameCandidate {
  mint: string
  symbol: string
  coingeckoId: string | null
  /** Earliest pool creation seen for the token (unix seconds). */
  createdAt: number | null
  liquidityUsd: number | null
}

export interface NameVerdict {
  symbol: string
  /** Every distinct token found with this ticker, including the original. */
  tokens: NameCandidate[]
  original: NameCandidate | null
  /** Why the original was picked, in plain words. */
  reason: string | null
}

export type NameRole = 'unique' | 'original' | 'copy' | 'unclear'

export const tickerKey = (s: string) => s.trim().toLowerCase()

/** One candidate per mint with the given ticker: earliest pool, deepest pool, CoinGecko id if any. */
export function candidates(symbol: string, pools: RadarPool[]): NameCandidate[] {
  const key = tickerKey(symbol)
  const by = new Map<string, NameCandidate>()
  for (const p of pools) {
    if (tickerKey(p.symbol) !== key) continue
    const c = by.get(p.mint) ?? {
      mint: p.mint,
      symbol: p.symbol,
      coingeckoId: null,
      createdAt: null,
      liquidityUsd: null,
    }
    c.coingeckoId = c.coingeckoId ?? p.coingeckoId ?? null
    if (p.createdAt != null && (c.createdAt == null || p.createdAt < c.createdAt)) c.createdAt = p.createdAt
    if (p.liquidityUsd != null && (c.liquidityUsd == null || p.liquidityUsd > c.liquidityUsd))
      c.liquidityUsd = p.liquidityUsd
    by.set(p.mint, c)
  }
  return [...by.values()]
}

const oldestFirst = (a: NameCandidate, b: NameCandidate) => (a.createdAt ?? Infinity) - (b.createdAt ?? Infinity)

export function nameVerdict(symbol: string, tokens: NameCandidate[]): NameVerdict {
  const base = { symbol, tokens, original: null, reason: null }
  if (tokens.length < 2) return base
  const listed = tokens.filter((t) => t.coingeckoId).sort(oldestFirst)
  if (listed.length) return { ...base, original: listed[0], reason: 'listed on CoinGecko' }
  return base
}

export function nameRole(mint: string, v: NameVerdict | null): NameRole {
  if (!v || v.tokens.length < 2) return 'unique'
  if (!v.original) return 'unclear'
  return v.original.mint === mint ? 'original' : 'copy'
}
