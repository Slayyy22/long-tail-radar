// End-to-end check of the watcher against a real local D1 (via wrangler's platform proxy),
// with CoinGecko and Expo push replaced by a fake fetch.
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { getPlatformProxy } from "wrangler"
import { readFileSync } from "node:fs"
import { createWatch, listWatches, runChecks, stopWatch } from "../src/guard"

const MINT = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"
const POOL = "8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF"
const DEV = "Hdfk1EqAkf8scWx1u8viZMB3Ec1R2LEtUg7PgfLETkM9"
const TOKEN = "ExponentPushToken[test-device-0001]"

let proxy: Awaited<ReturnType<typeof getPlatformProxy>>
let env: any

/** Fake upstream: pool reserve and trades are mutable between runs; pushes are recorded. */
const world = { reserve: 100_000, trades: [] as any[], pushes: [] as any[] }
const fakeFetch = (async (url: string, init?: RequestInit) => {
  const u = String(url)
  const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 })
  if (u.includes("exp.host")) {
    const msgs = JSON.parse(String(init?.body))
    world.pushes.push(...msgs)
    return ok({ data: msgs.map(() => ({ status: "ok" })) })
  }
  if (u.endsWith(`/tokens/${MINT}/info`)) return ok({ data: { attributes: { symbol: "BONK", developer_address: DEV } } })
  if (u.endsWith(`/tokens/${MINT}/pools`)) return ok({ data: [{ attributes: { address: POOL, reserve_in_usd: String(world.reserve) } }] })
  if (u.includes(`/pools/${POOL}/trades`)) return ok({ data: world.trades.map((a) => ({ attributes: a })) })
  return new Response("not found", { status: 404 })
}) as unknown as typeof fetch

const trade = (iso: string, kind: string, usd: number, wallet: string) => ({
  block_timestamp: iso, kind, tx_from_address: wallet, volume_in_usd: String(usd), tx_hash: "tx-" + iso,
})

beforeAll(async () => {
  proxy = await getPlatformProxy({ configPath: "wrangler.jsonc", persist: false })
  env = { DB: (proxy.env as any).DB }
  const sql = readFileSync("sql/schema.sql", "utf8").replace(/--[^\n]*/g, "")
  for (const stmt of sql.split(";").map((s) => s.trim()).filter(Boolean)) await env.DB.prepare(stmt).run()
})
afterAll(async () => { await proxy?.dispose() })

describe("guard", () => {
  const t0 = Math.floor(Date.parse("2026-12-07T10:00:00Z") / 1000)
  let watchId = ""

  it("registers a watch with the creator wallet and baseline liquidity", async () => {
    const r = await createWatch(env, { pushToken: TOKEN, mint: MINT }, t0, fakeFetch)
    expect(r.status).toBe(201)
    const w = (r.body as any).watch
    watchId = w.id
    expect(w).toMatchObject({ symbol: "BONK", creatorWallet: DEV, baselineLiquidityUsd: 100_000, pool: POOL })
    // the same device and token again returns the same watch
    const again = await createWatch(env, { pushToken: TOKEN, mint: MINT }, t0, fakeFetch)
    expect((again.body as any).watch.id).toBe(watchId)
  })

  it("rejects bad input", async () => {
    expect((await createWatch(env, { pushToken: "nope", mint: MINT }, t0, fakeFetch)).status).toBe(400)
    expect((await createWatch(env, { pushToken: TOKEN, mint: "not-a-mint" }, t0, fakeFetch)).status).toBe(400)
  })

  it("stays quiet on normal trading", async () => {
    world.trades = [trade("2026-12-07T10:00:30Z", "buy", 300, "A"), trade("2026-12-07T10:00:40Z", "sell", 200, "B")]
    const r = await runChecks(env, t0 + 60, fakeFetch)
    expect(r).toMatchObject({ checked: 1, alerts: 0, errors: 0 })
    expect(world.pushes).toHaveLength(0)
  })

  it("pushes when the creator wallet sells, once", async () => {
    world.trades.push(trade("2026-12-07T10:01:30Z", "sell", 1800, DEV))
    const r = await runChecks(env, t0 + 120, fakeFetch)
    expect(r.alerts).toBe(1)
    expect(world.pushes).toHaveLength(1)
    expect(world.pushes[0]).toMatchObject({ to: TOKEN, title: "Nightwatch · BONK: creator wallet sold $1.8K", data: { kind: "CREATOR_SOLD", mint: MINT } })
    // the same trade is not reported again next minute
    await runChecks(env, t0 + 180, fakeFetch)
    expect(world.pushes).toHaveLength(1)
  })

  it("pushes when liquidity is pulled", async () => {
    world.reserve = 45_000
    await runChecks(env, t0 + 240, fakeFetch)
    expect(world.pushes.at(-1)).toMatchObject({ title: "Nightwatch · BONK: liquidity down 55%" })
  })

  it("lists the watch with its alert history, and stops it", async () => {
    const l = await listWatches(env, TOKEN)
    expect(l.watches).toHaveLength(1)
    expect(l.alerts.map((a: any) => a.kind).sort()).toEqual(["CREATOR_SOLD", "LIQUIDITY_DROP"])
    expect(await stopWatch(env, watchId, "ExponentPushToken[someone-else-01]")).toBe(false)
    expect(await stopWatch(env, watchId, TOKEN)).toBe(true)
    expect((await runChecks(env, t0 + 300, fakeFetch)).checked).toBe(0)
  })
})
