import { fetchTokenMarkets } from '@/lib/coingecko'
import { rpc, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from '@/lib/rpc'

/** Tokens in a wallet worth guarding: fungible, non-zero, not SOL / stablecoins / SKR, worth at least $1. */

const SKIP = new Set([
  'So11111111111111111111111111111111111111112', // wrapped SOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3', // SKR
])

export interface Holding {
  mint: string
  symbol: string
  amount: number
  valueUsd: number | null
}

/** Fungible token balances from getTokenAccountsByOwner results, merged by mint. */
export function parseBalances(...results: any[]): { mint: string; amount: number }[] {
  const by = new Map<string, number>()
  for (const r of results)
    for (const a of (r?.value ?? []) as any[]) {
      const info = a?.account?.data?.parsed?.info
      const amt = info?.tokenAmount
      const ui = Number(amt?.uiAmount)
      if (!info?.mint || SKIP.has(info.mint) || !(amt?.decimals > 0) || !(ui > 0)) continue
      by.set(info.mint, (by.get(info.mint) ?? 0) + ui)
    }
  return [...by].map(([mint, amount]) => ({ mint, amount }))
}

export async function fetchHoldings(owner: string, minUsd = 1): Promise<Holding[]> {
  const [a, b] = await Promise.all([
    rpc('getTokenAccountsByOwner', [owner, { programId: TOKEN_PROGRAM }, { encoding: 'jsonParsed' }]),
    rpc('getTokenAccountsByOwner', [owner, { programId: TOKEN_2022_PROGRAM }, { encoding: 'jsonParsed' }]),
  ])
  const balances = parseBalances(a, b).slice(0, 60)
  if (!balances.length) return []
  const markets = new Map((await fetchTokenMarkets(balances.map((x) => x.mint))).map((m) => [m.mint, m]))
  return balances
    .map((x) => {
      const m = markets.get(x.mint)
      return {
        mint: x.mint,
        symbol: m?.symbol || `${x.mint.slice(0, 4)}…`,
        amount: x.amount,
        valueUsd: m?.priceUsd != null ? m.priceUsd * x.amount : null,
      }
    })
    .filter((h) => h.valueUsd != null && h.valueUsd >= minUsd)
    .sort((p, q) => (q.valueUsd ?? 0) - (p.valueUsd ?? 0))
}
