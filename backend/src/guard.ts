// Guard: watch registration and the once-a-minute check.

import { cgFetch, type ProxyEnv } from "./proxy"
import { evaluate, parseTrades, poolDepth, type WatchState, type AlertKind } from "./detect"
import { sendPush, isExpoToken, type PushMessage } from "./push"

export interface GuardEnv extends ProxyEnv {
  DB: D1Database
}

export const LIMITS = {
  watchesPerDevice: 20,
  /** All devices together: keeps a flood of fake push tokens from crowding out real watches. */
  activeWatchesTotal: 2000,
  /** One test push per device per this many seconds. */
  testCooldownS: 60,
  watchesPerRun: 40,
  infoTtlS: 1800,
}

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export interface WatchRow {
  id: string
  push_token: string
  owner: string | null
  mint: string
  symbol: string
  pool: string | null
  dev: string | null
  baseline_reserve: number | null
  baseline_depth?: number | null // pool depth high-water mark (price moves taken out)
  start_reserve?: number | null // pool USD liquidity when Guard was turned on; never changes
  last_trade_ts: number
  cooldowns: string
  created_at: number
  last_check: number | null
  info_at: number | null
  active: number
}

interface TokenFacts {
  symbol: string
  dev: string | null
  pool: string | null
  reserveUsd: number | null
  depth: number | null
}

/** Creator wallet (token info) and the most liquid pool with its USD reserve. */
async function tokenFacts(env: GuardEnv, mint: string, needInfo: boolean, fetchFn: typeof fetch): Promise<TokenFacts> {
  const pools: any = await cgFetch(env, `/onchain/networks/solana/tokens/${mint}/pools`, new URLSearchParams(), fetchFn)
  // A reserve of 0 on an actively traded pool is missing data on CoinGecko's side, not an empty pool:
  // such pools are skipped, so a gap in the data can never read as liquidity being pulled.
  let best: any = null
  for (const p of (pools?.data ?? []) as any[]) {
    const r = Number(p?.attributes?.reserve_in_usd)
    if (Number.isFinite(r) && r > 0 && (!best || r > Number(best.attributes.reserve_in_usd))) best = p
  }
  let symbol = ""
  let dev: string | null = null
  if (needInfo) {
    const info: any = await cgFetch(env, `/onchain/networks/solana/tokens/${mint}/info`, new URLSearchParams(), fetchFn)
    const a = info?.data?.attributes ?? {}
    symbol = String(a.symbol ?? "")
    dev = typeof a.developer_address === "string" && B58.test(a.developer_address) ? a.developer_address : null
  }
  return {
    symbol,
    dev,
    pool: best?.attributes?.address ?? null,
    reserveUsd: best ? Number(best.attributes.reserve_in_usd) : null,
    depth: best
      ? poolDepth(Number(best.attributes.reserve_in_usd), Number(best.attributes.base_token_price_usd), Number(best.attributes.quote_token_price_usd))
      : null,
  }
}

export async function createWatch(env: GuardEnv, body: any, now: number, fetchFn: typeof fetch = fetch) {
  const pushToken = body?.pushToken, mint = body?.mint
  const owner = typeof body?.owner === "string" && B58.test(body.owner) ? body.owner : null
  if (!isExpoToken(pushToken)) return { status: 400, body: { error: "invalid push token" } }
  if (typeof mint !== "string" || !B58.test(mint)) return { status: 400, body: { error: "invalid mint" } }

  const existing = await env.DB.prepare("SELECT * FROM watches WHERE push_token = ? AND mint = ?").bind(pushToken, mint).first<WatchRow>()
  if (existing) {
    if (existing.active) return { status: 200, body: { watch: publicWatch(existing) } }
    // Turned back on: start fresh, so old trades and an old liquidity level can't raise alerts.
    const f = await tokenFacts(env, mint, true, fetchFn)
    const fresh: WatchRow = {
      ...existing, pool: f.pool ?? existing.pool, dev: f.dev ?? existing.dev, baseline_reserve: f.reserveUsd, baseline_depth: f.depth,
      start_reserve: f.reserveUsd, last_trade_ts: now, cooldowns: "{}", created_at: now, last_check: null, info_at: now, active: 1,
    }
    await env.DB.prepare(
      `UPDATE watches SET active = 1, pool = ?, dev = ?, baseline_reserve = ?, baseline_depth = ?, start_reserve = ?, last_trade_ts = ?,
       cooldowns = '{}', created_at = ?, last_check = NULL, info_at = ? WHERE id = ?`,
    ).bind(fresh.pool, fresh.dev, fresh.baseline_reserve, fresh.baseline_depth, fresh.start_reserve, now, now, now, existing.id).run()
    return { status: 200, body: { watch: publicWatch(fresh) } }
  }
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM watches WHERE push_token = ? AND active = 1").bind(pushToken).first<{ n: number }>()
  if ((count?.n ?? 0) >= LIMITS.watchesPerDevice) return { status: 429, body: { error: `at most ${LIMITS.watchesPerDevice} tokens per device` } }
  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM watches WHERE active = 1").first<{ n: number }>()
  if ((total?.n ?? 0) >= LIMITS.activeWatchesTotal) return { status: 429, body: { error: "Guard is full right now, try again later" } }

  const f = await tokenFacts(env, mint, true, fetchFn)
  const symbol = (typeof body?.symbol === "string" && body.symbol.slice(0, 16)) || f.symbol || mint.slice(0, 4)
  const row: WatchRow = {
    id: crypto.randomUUID(), push_token: pushToken, owner, mint, symbol, pool: f.pool, dev: f.dev,
    baseline_reserve: f.reserveUsd, baseline_depth: f.depth, start_reserve: f.reserveUsd, last_trade_ts: now, cooldowns: "{}", created_at: now, last_check: null, info_at: now, active: 1,
  }
  await env.DB.prepare(
    `INSERT INTO watches (id, push_token, owner, mint, symbol, pool, dev, baseline_reserve, baseline_depth, start_reserve, last_trade_ts, cooldowns, created_at, info_at, active)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`,
  ).bind(row.id, pushToken, owner, mint, symbol, row.pool, row.dev, row.baseline_reserve, row.baseline_depth, row.start_reserve, now, "{}", now, now).run()
  return { status: 201, body: { watch: publicWatch(row) } }
}

export function publicWatch(w: WatchRow) {
  return {
    id: w.id, mint: w.mint, symbol: w.symbol, owner: w.owner, pool: w.pool,
    creatorWallet: w.dev, baselineLiquidityUsd: w.baseline_reserve, startLiquidityUsd: w.start_reserve ?? null, createdAt: w.created_at, lastCheck: w.last_check, active: !!w.active,
  }
}

export async function listWatches(env: GuardEnv, pushToken: string) {
  const { results } = await env.DB.prepare("SELECT * FROM watches WHERE push_token = ? AND active = 1 ORDER BY created_at DESC").bind(pushToken).all<WatchRow>()
  const ids = (results ?? []).map((w) => w.id)
  const alerts = ids.length
    ? (await env.DB.prepare(`SELECT watch_id, mint, kind, title, body, data, ts FROM alerts WHERE watch_id IN (${ids.map(() => "?").join(",")}) ORDER BY ts DESC LIMIT 100`).bind(...ids).all()).results
    : []
  return {
    watches: (results ?? []).map(publicWatch),
    alerts: (alerts ?? []).map((a: any) => ({ ...a, data: JSON.parse(a.data) })),
  }
}

export async function stopWatch(env: GuardEnv, id: string, pushToken: string) {
  const r = await env.DB.prepare("UPDATE watches SET active = 0 WHERE id = ? AND push_token = ?").bind(id, pushToken).run()
  return (r.meta?.changes ?? 0) > 0
}

/** One check of every active watch (oldest-checked first). Called by the cron trigger each minute. */
export async function runChecks(env: GuardEnv, now: number, fetchFn: typeof fetch = fetch) {
  const { results } = await env.DB.prepare("SELECT * FROM watches WHERE active = 1 ORDER BY COALESCE(last_check, 0) LIMIT ?")
    .bind(LIMITS.watchesPerRun).all<WatchRow>()
  const report = { checked: 0, alerts: 0, errors: 0 }
  const pending: { w: WatchRow; msg: PushMessage; alertId: number }[] = []

  for (const w of results ?? []) {
    try {
      const needInfo = !w.info_at || now - w.info_at > LIMITS.infoTtlS
      const f = await tokenFacts(env, w.mint, needInfo, fetchFn)
      const pool = f.pool ?? w.pool
      const trades = pool
        ? parseTrades(await cgFetch(env, `/onchain/networks/solana/pools/${pool}/trades`, new URLSearchParams({ token: w.mint }), fetchFn))
        : []
      const state: WatchState = {
        mint: w.mint, symbol: w.symbol, dev: needInfo ? f.dev : w.dev,
        baselineReserve: w.baseline_reserve, baselineDepth: w.baseline_depth ?? null, lastTradeTs: w.last_trade_ts,
        cooldowns: JSON.parse(w.cooldowns || "{}") as Partial<Record<AlertKind, number>>,
      }
      const { alerts, next } = evaluate(state, trades, f.reserveUsd, now, f.depth)
      await env.DB.prepare(
        "UPDATE watches SET pool = ?, dev = ?, baseline_reserve = ?, baseline_depth = ?, last_trade_ts = ?, cooldowns = ?, last_check = ?, info_at = ? WHERE id = ?",
      ).bind(pool, next.dev, next.baselineReserve, next.baselineDepth ?? null, next.lastTradeTs, JSON.stringify(next.cooldowns), now, needInfo ? now : w.info_at, w.id).run()
      for (const a of alerts) {
        const ins = await env.DB.prepare("INSERT INTO alerts (watch_id, mint, kind, title, body, data, ts) VALUES (?,?,?,?,?,?,?)")
          .bind(w.id, w.mint, a.kind, a.title, a.body, JSON.stringify(a.data), now).run()
        pending.push({ w, msg: { to: w.push_token, title: `Nightwatch · ${a.title}`, body: a.body, data: { ...a.data, watchId: w.id } }, alertId: Number(ins.meta?.last_row_id) })
      }
      report.checked++
      report.alerts += alerts.length
    } catch (e) {
      report.errors++
      console.error("watch", w.id, String(e))
      await env.DB.prepare("UPDATE watches SET last_check = ? WHERE id = ?").bind(now, w.id).run()
    }
  }

  if (pending.length) {
    const res = await sendPush(pending.map((p) => p.msg), fetchFn).catch(() => pending.map(() => ({ ok: false, unregistered: false, error: "send failed" })))
    for (let i = 0; i < pending.length; i++) {
      const r = res[i]
      await env.DB.prepare("UPDATE alerts SET push_status = ? WHERE id = ?").bind(r.ok ? "sent" : r.error ?? "failed", pending[i].alertId).run()
      if (r.unregistered) await env.DB.prepare("UPDATE watches SET active = 0 WHERE push_token = ?").bind(pending[i].w.push_token).run()
    }
  }
  return report
}

/** A clearly labelled test notification, to check that push delivery works on a device. */
export async function sendTest(pushToken: string, fetchFn: typeof fetch = fetch) {
  if (!isExpoToken(pushToken)) return { ok: false, error: "invalid push token" }
  // Rate limit per device with the edge cache (best effort; the cache is per location).
  const cache = typeof caches !== "undefined" ? caches.default : null
  const key = new Request(`https://guard-test.internal/${encodeURIComponent(pushToken)}`)
  if (cache) {
    if (await cache.match(key)) return { ok: false, error: `one test per ${LIMITS.testCooldownS} seconds` }
    await cache.put(key, new Response("1", { headers: { "cache-control": `max-age=${LIMITS.testCooldownS}` } }))
  }
  const [r] = await sendPush([{ to: pushToken, title: "Nightwatch · test alert", body: "Push delivery works. This is a test, not a market event.", data: { kind: "TEST" } }], fetchFn)
  return r
}
