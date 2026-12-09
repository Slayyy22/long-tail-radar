import { describe, expect, it } from "vitest"
import { evaluate, parseTrades, RULES, type Trade, type WatchState } from "../src/detect"

const DEV = "DevWa11et1111111111111111111111111111111111"
const base: WatchState = { mint: "Mint111111111111111111111111111111111111111", symbol: "XYZ", dev: DEV, baselineReserve: 100_000, lastTradeTs: 1000, cooldowns: {} }
const t = (ts: number, kind: "buy" | "sell", usd: number, wallet = "W" + ts): Trade => ({ ts, kind, usd, wallet, tx: "tx" + ts })

describe("evaluate", () => {
  it("raises CREATOR_SOLD once for all fresh sells by the creator wallet", () => {
    const { alerts } = evaluate(base, [t(1100, "sell", 1500, DEV), t(1110, "sell", 900, DEV), t(1120, "buy", 50)], 100_000, 1200)
    const a = alerts.find((x) => x.kind === "CREATOR_SOLD")!
    expect(a.title).toBe("XYZ: creator wallet sold $2.4K")
    expect(a.data.usd).toBe(2400)
  })

  it("skips dust creator sales and sends at most one creator push per 10 minutes", () => {
    expect(evaluate(base, [t(1100, "sell", 40, DEV)], 100_000, 1200).alerts).toHaveLength(0)
    const first = evaluate(base, [t(1100, "sell", 500, DEV)], 100_000, 1200)
    expect(first.alerts).toHaveLength(1)
    const again = evaluate(first.next, [t(1250, "sell", 800, DEV)], 100_000, 1300)
    expect(again.alerts.some((x) => x.kind === "CREATOR_SOLD")).toBe(false)
    const later = evaluate(first.next, [t(1850, "sell", 800, DEV)], 100_000, 1900)
    expect(later.alerts.some((x) => x.kind === "CREATOR_SOLD")).toBe(true)
  })

  it("ignores creator trades already seen in an earlier run", () => {
    const { alerts } = evaluate({ ...base, lastTradeTs: 1200 }, [t(1100, "sell", 1500, DEV)], 100_000, 1300)
    expect(alerts.some((x) => x.kind === "CREATOR_SOLD")).toBe(false)
  })

  it("raises LIQUIDITY_DROP past the threshold, then re-arms from the new level", () => {
    const first = evaluate(base, [], 55_000, 2000)
    expect(first.alerts.map((a) => a.kind)).toEqual(["LIQUIDITY_DROP"])
    expect(first.next.baselineReserve).toBe(55_000)
    // muted during the cooldown even if it keeps falling
    const second = evaluate(first.next, [], 20_000, 2000 + 60)
    expect(second.alerts).toHaveLength(0)
    const later = evaluate(first.next, [], 20_000, 2000 + RULES.cooldownS.LIQUIDITY_DROP + 1)
    expect(later.alerts.map((a) => a.kind)).toEqual(["LIQUIDITY_DROP"])
  })

  it("does not alert on a small dip, and raises the baseline when liquidity grows", () => {
    expect(evaluate(base, [], 70_000, 2000).alerts).toHaveLength(0)
    expect(evaluate(base, [], 150_000, 2000).next.baselineReserve).toBe(150_000)
  })

  it("raises SELL_PRESSURE only for heavy one-sided selling in the window", () => {
    const now = 5000
    const heavy = [t(now - 100, "sell", 2500), t(now - 90, "sell", 1500), t(now - 80, "buy", 500)]
    expect(evaluate(base, heavy, 100_000, now).alerts.map((a) => a.kind)).toContain("SELL_PRESSURE")
    const balanced = [t(now - 100, "sell", 2500), t(now - 80, "buy", 2000)]
    expect(evaluate(base, balanced, 100_000, now).alerts).toHaveLength(0)
    const old = [t(now - 2000, "sell", 9000)]
    expect(evaluate(base, old, 100_000, now).alerts).toHaveLength(0)
  })

  it("scales the selling threshold with pool size", () => {
    const now = 5000
    const trades = [t(now - 100, "sell", 3000)]
    expect(evaluate(base, trades, 100_000, now).alerts.map((a) => a.kind)).toContain("SELL_PRESSURE") // min 2,000
    expect(evaluate(base, trades, 1_000_000, now).alerts).toHaveLength(0) // min 20,000
  })

  it("does not double-report the creator's sells as sell pressure", () => {
    const now = 5000
    const { alerts } = evaluate({ ...base, lastTradeTs: now - 200 }, [t(now - 100, "sell", 9000, DEV), t(now - 90, "buy", 100)], 100_000, now)
    expect(alerts.map((a) => a.kind)).toEqual(["CREATOR_SOLD"])
  })

  it("never tells the user what to do", () => {
    const { alerts } = evaluate(base, [t(1100, "sell", 5000, DEV)], 30_000, 1200)
    for (const a of alerts) expect(`${a.title} ${a.body}`).not.toMatch(/\b(buy now|sell now|you should|exit now|get out)\b/i)
  })
})

describe("parseTrades", () => {
  it("reads CoinGecko trades, oldest first, skipping anomalous ones", () => {
    const json = {
      data: [
        { attributes: { block_timestamp: "2026-12-06T23:40:47Z", kind: "sell", tx_from_address: "A", volume_in_usd: "3.5", tx_hash: "h2" } },
        { attributes: { block_timestamp: "2026-12-06T23:39:00Z", kind: "buy", tx_from_address: "B", volume_in_usd: "10", tx_hash: "h1" } },
        { attributes: { block_timestamp: "2026-12-06T23:41:00Z", kind: "buy", tx_from_address: "C", volume_in_usd: "1e9", is_anomalous: true } },
      ],
    }
    const out = parseTrades(json)
    expect(out.map((x) => x.tx)).toEqual(["h1", "h2"])
    expect(out[1]).toMatchObject({ kind: "sell", wallet: "A", usd: 3.5 })
  })

  it("judges liquidity on depth: a price fall alone does not alert, pulled liquidity does", async () => {
    const { poolDepth } = await import("../src/detect")
    // Constant-product pool: price down 64% shrinks the USD reserve by 40% with no liquidity removed.
    const d0 = poolDepth(100_000, 1, 150)!
    const afterDump = poolDepth(60_000, 0.36, 150)!
    expect(afterDump / d0).toBeCloseTo(1, 5)
    const s0 = { ...base, baselineDepth: d0 }
    expect(evaluate(s0, [], 60_000, 2000, afterDump).alerts).toHaveLength(0)
    // Half the liquidity pulled at the same price: depth halves.
    const pulled = evaluate(s0, [], 50_000, 2000, poolDepth(50_000, 1, 150))
    expect(pulled.alerts.map((a) => a.kind)).toEqual(["LIQUIDITY_DROP"])
    expect(pulled.alerts[0].data).toMatchObject({ from: 100_000, to: 50_000, dropPct: 50 })
  })

  it("never reads a zero reserve (missing CoinGecko data) as liquidity pulled", async () => {
    const { poolDepth } = await import("../src/detect")
    const s0 = { ...base, baselineDepth: poolDepth(100_000, 1, 150)! }
    const gap = evaluate(s0, [], 0, 2000, 0)
    expect(gap.alerts).toHaveLength(0)
    expect(gap.next.baselineDepth).toBe(s0.baselineDepth)
  })
})
