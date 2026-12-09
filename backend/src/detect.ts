// Guard alert rules. Pure functions: given what CoinGecko returned this minute and what the
// watch remembers, decide which alerts to raise. Wording rule: describe what
// happened, with the number behind it; never tell the user to buy, sell or wait.

export type AlertKind = "CREATOR_SOLD" | "LIQUIDITY_DROP" | "SELL_PRESSURE"

export interface Trade {
  ts: number // unix seconds
  kind: "buy" | "sell" // relative to the watched token
  wallet: string
  usd: number
  tx: string
}

export interface WatchState {
  mint: string
  symbol: string
  dev: string | null
  baselineReserve: number | null
  /** Pool depth (liquidity with price moves taken out) at the high-water mark; see poolDepth. */
  baselineDepth?: number | null
  lastTradeTs: number
  cooldowns: Partial<Record<AlertKind, number>> // unix seconds until which the kind is muted
}

export interface Alert {
  kind: AlertKind
  title: string
  body: string
  data: Record<string, string | number>
}

export const RULES = {
  /** Liquidity this far below the level when watching started (or last alert). */
  liquidityDrop: 0.4,
  /** Selling at least this many times buying, within the window. */
  sellToBuy: 3,
  sellWindowS: 600,
  /** ...and at least this much sold in USD, or this share of pool liquidity, whichever is larger. */
  sellMinUsd: 1000,
  sellMinShareOfLiquidity: 0.02,
  /** Creator sales below this are dust (fees, tests) and not worth a push. */
  creatorMinUsd: 100,
  // At most one creator-sold push per 10 minutes: a creator selling in many small pieces is one story.
  cooldownS: { CREATOR_SOLD: 600, LIQUIDITY_DROP: 3600, SELL_PRESSURE: 1800 } as Record<AlertKind, number>,
}

/**
 * Pool depth: USD liquidity with price moves taken out. In a constant-product pool the USD reserve
 * moves with the square root of the price, so a falling price alone shrinks it. R / (2·√(pBase·pQuote))
 * stays flat under trading and falls only when liquidity is actually removed. Null without prices.
 */
export function poolDepth(reserveUsd: number | null, basePriceUsd: number | null, quotePriceUsd: number | null): number | null {
  if (reserveUsd == null || !(reserveUsd > 0) || !(basePriceUsd! > 0) || !(quotePriceUsd! > 0)) return null
  return reserveUsd / (2 * Math.sqrt(basePriceUsd! * quotePriceUsd!))
}

const usd = (v: number) => (v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" : v >= 1000 ? "$" + (v / 1000).toFixed(1) + "K" : "$" + Math.round(v))

/** Parses CoinGecko pool trades (fetched with ?token=<mint>) into Trades. */
export function parseTrades(json: any): Trade[] {
  const out: Trade[] = []
  for (const d of (json?.data ?? []) as any[]) {
    const a = d?.attributes
    if (!a?.tx_from_address || (a.kind !== "buy" && a.kind !== "sell")) continue
    const ts = Math.floor(Date.parse(a.block_timestamp) / 1000)
    const v = Number(a.volume_in_usd)
    if (!Number.isFinite(ts) || !Number.isFinite(v) || a.is_anomalous === true) continue
    out.push({ ts, kind: a.kind, wallet: String(a.tx_from_address), usd: v, tx: String(a.tx_hash ?? "") })
  }
  return out.sort((x, y) => x.ts - y.ts)
}

export interface Evaluation {
  alerts: Alert[]
  next: WatchState
}

export function evaluate(state: WatchState, trades: Trade[], reserveIn: number | null, now: number, depthIn: number | null = null): Evaluation {
  // Zero or missing reserve means CoinGecko had no reading this minute: skip the liquidity rule.
  const reserveUsd = reserveIn != null && reserveIn > 0 ? reserveIn : null
  const depthNow = reserveUsd != null && depthIn != null && depthIn > 0 ? depthIn : null
  const alerts: Alert[] = []
  const cooldowns = { ...state.cooldowns }
  const muted = (k: AlertKind) => (cooldowns[k] ?? 0) > now
  const raise = (a: Alert) => {
    alerts.push(a)
    cooldowns[a.kind] = now + RULES.cooldownS[a.kind]
  }
  const fresh = trades.filter((t) => t.ts > state.lastTradeTs)

  // 1. The creator's wallet sold. One alert per run, summing all of its fresh sells.
  if (state.dev) {
    const sold = fresh.filter((t) => t.kind === "sell" && t.wallet === state.dev)
    if (sold.length && sold.reduce((x, t) => x + t.usd, 0) >= RULES.creatorMinUsd && !muted("CREATOR_SOLD")) {
      const total = sold.reduce((s, t) => s + t.usd, 0)
      raise({
        kind: "CREATOR_SOLD",
        title: `${state.symbol}: creator wallet sold ${usd(total)}`,
        body: `The wallet that created ${state.symbol} sold ${usd(total)} in ${sold.length} trade${sold.length > 1 ? "s" : ""}. Open Long-Tail Radar to see the evidence.`,
        data: { mint: state.mint, kind: "CREATOR_SOLD", usd: Math.round(total), tx: sold[sold.length - 1].tx },
      })
    }
  }

  // 2. Liquidity was pulled. With pool prices, judge on depth (price moves taken out) so a falling price
  //    alone never reads as liquidity leaving; without them, fall back to the USD reserve.
  let baselineReserve = state.baselineReserve
  let baselineDepth = state.baselineDepth ?? null
  if (depthNow != null && reserveUsd != null) {
    if (baselineDepth == null || depthNow > baselineDepth) {
      baselineDepth = depthNow
      baselineReserve = reserveUsd
    } else if (depthNow < baselineDepth * (1 - RULES.liquidityDrop) && !muted("LIQUIDITY_DROP")) {
      const drop = 1 - depthNow / baselineDepth
      raise({
        kind: "LIQUIDITY_DROP",
        title: `${state.symbol}: liquidity pulled, depth down ${Math.round(drop * 100)}%`,
        body: `Pool depth fell ${Math.round(drop * 100)}% beyond what price moves explain; the pool now holds ${usd(reserveUsd)}${baselineReserve ? ` (was ${usd(baselineReserve)})` : ""}. Exits get more expensive.`,
        data: { mint: state.mint, kind: "LIQUIDITY_DROP", from: Math.round(baselineReserve ?? reserveUsd), to: Math.round(reserveUsd), dropPct: Math.round(drop * 100) },
      })
      baselineDepth = depthNow // re-arm from the new level
      baselineReserve = reserveUsd
    }
  } else if (reserveUsd != null) {
    if (baselineReserve == null || reserveUsd > baselineReserve) baselineReserve = reserveUsd
    else if (reserveUsd < baselineReserve * (1 - RULES.liquidityDrop) && !muted("LIQUIDITY_DROP")) {
      const drop = 1 - reserveUsd / baselineReserve
      raise({
        kind: "LIQUIDITY_DROP",
        title: `${state.symbol}: liquidity down ${Math.round(drop * 100)}%`,
        body: `Pool liquidity fell from ${usd(baselineReserve)} to ${usd(reserveUsd)}. Exits get more expensive as liquidity leaves.`,
        data: { mint: state.mint, kind: "LIQUIDITY_DROP", from: Math.round(baselineReserve), to: Math.round(reserveUsd), dropPct: Math.round(drop * 100) },
      })
      baselineReserve = reserveUsd // re-arm from the new level
    }
  }

  // 3. Heavy one-sided selling in the recent window. The creator's own trades are left out: they
  //    have their own alert, and one event should not send two notifications.
  const windowTrades = trades.filter((t) => t.ts > now - RULES.sellWindowS && t.wallet !== state.dev)
  const sells = windowTrades.filter((t) => t.kind === "sell").reduce((s, t) => s + t.usd, 0)
  const buys = windowTrades.filter((t) => t.kind === "buy").reduce((s, t) => s + t.usd, 0)
  const minSell = Math.max(RULES.sellMinUsd, (reserveUsd ?? 0) * RULES.sellMinShareOfLiquidity)
  if (sells >= minSell && sells >= RULES.sellToBuy * buys && !muted("SELL_PRESSURE")) {
    const sellers = new Set(windowTrades.filter((t) => t.kind === "sell").map((t) => t.wallet)).size
    raise({
      kind: "SELL_PRESSURE",
      title: `${state.symbol}: heavy selling`,
      body: `${usd(sells)} sold vs ${usd(buys)} bought in the last ${RULES.sellWindowS / 60} minutes, by ${sellers} wallet${sellers > 1 ? "s" : ""}.`,
      data: { mint: state.mint, kind: "SELL_PRESSURE", sellUsd: Math.round(sells), buyUsd: Math.round(buys) },
    })
  }

  const lastTradeTs = trades.length ? Math.max(state.lastTradeTs, trades[trades.length - 1].ts) : state.lastTradeTs
  return { alerts, next: { ...state, baselineReserve, baselineDepth, lastTradeTs, cooldowns } }
}
