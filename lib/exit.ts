import { getQuote, SOL_MINT, type Quote } from '@/lib/jupiter'

/**
 * Exit check: what getting out would cost, from live Jupiter quotes.
 * - Round trip: buy with 0.1 SOL, then sell everything straight back. The loss covers price impact,
 *   pool fees and any Token-2022 transfer fee, before the price has moved at all.
 * - Sell sizes: selling $5, $25 and $100 worth of the token back to SOL, with price impact.
 * A quote shows a route exists right now; it does not prove a sale will go through.
 */

export const ROUND_TRIP_SOL = 0.1
export const SELL_SIZES_USD = [5, 25, 100] as const

export interface SellSize {
  usd: number
  ok: boolean
  solOut: number | null
  impactPct: number | null
}

export interface ExitCheck {
  /** Percent lost on buy-then-sell (negative = loss); null if either leg had no route. */
  roundTripPct: number | null
  roundTripSolBack: number | null
  sells: SellSize[]
  /** 'none' only when Jupiter said there is no route; null when the check itself failed. */
  route: 'found' | 'none' | null
  checkedAt: number
}

type QuoteFn = (input: string, output: string, amount: bigint) => Promise<Quote>

const isNoRoute = (e: unknown) => /route|not.?tradable/i.test((e as Error)?.message ?? '')

/** Raw token units for a USD amount, without losing precision on large decimals. */
export function rawForUsd(usd: number, priceUsd: number, decimals: number): bigint {
  const tokens = usd / priceUsd
  const d = Math.min(decimals, 12)
  return BigInt(Math.max(1, Math.floor(tokens * 10 ** d))) * 10n ** BigInt(Math.max(0, decimals - 12))
}

export async function exitCheck(
  mint: string,
  decimals: number,
  priceUsd: number,
  now: number,
  quote: QuoteFn = getQuote,
): Promise<ExitCheck> {
  const lamports = BigInt(Math.round(ROUND_TRIP_SOL * 1e9))
  const settle = <T>(p: Promise<T>) =>
    p.then((v) => ({ ok: true as const, v })).catch((e) => ({ ok: false as const, noRoute: isNoRoute(e) }))

  const [buy, ...sells] = await Promise.all([
    settle(quote(SOL_MINT, mint, lamports)),
    ...SELL_SIZES_USD.map((usd) => settle(quote(mint, SOL_MINT, rawForUsd(usd, priceUsd, decimals)))),
  ])

  let roundTripPct: number | null = null
  let roundTripSolBack: number | null = null
  if (buy.ok) {
    const back = await settle(quote(mint, SOL_MINT, buy.v.outAmount))
    if (back.ok) {
      roundTripSolBack = Number(back.v.outAmount) / 1e9
      roundTripPct = (roundTripSolBack / ROUND_TRIP_SOL - 1) * 100
    }
  }

  const sizes: SellSize[] = SELL_SIZES_USD.map((usd, i) => {
    const s = sells[i]
    return s.ok
      ? { usd, ok: true, solOut: Number(s.v.outAmount) / 1e9, impactPct: s.v.priceImpactPct }
      : { usd, ok: false, solOut: null, impactPct: null }
  })

  const anyOk = sizes.some((s) => s.ok)
  const allNoRoute = sells.every((s) => !s.ok && s.noRoute)
  return {
    roundTripPct,
    roundTripSolBack,
    sells: sizes,
    route: anyOk ? 'found' : allNoRoute ? 'none' : null,
    checkedAt: now,
  }
}

export const EXIT_THRESHOLDS = { caution: -5, danger: -15 } // round-trip loss in percent
/** Price impact of a single trade, in percent: one scale for the exit check and the buy/sell cards. */
export const IMPACT_THRESHOLDS = { caution: 3, danger: 10 }
export const impactLevel = (p: number | null): 'ok' | 'caution' | 'danger' | 'unknown' =>
  p == null ? 'unknown' : p >= IMPACT_THRESHOLDS.danger ? 'danger' : p >= IMPACT_THRESHOLDS.caution ? 'caution' : 'ok'
