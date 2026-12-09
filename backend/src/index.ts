// Long-Tail Radar backend Worker.
//
//   GET  /onchain/networks/solana/...          CoinGecko onchain proxy (allow-listed, cached)
//   GET  /jup/quote, POST /jup/swap               Jupiter swap API (API key server side)
//   GET  /img?u=<url>                             token logo proxy (CoinGecko image hosts only)
//   POST /guard/watch      {pushToken, mint, owner?, symbol?}   start watching a token
//   GET  /guard/watches?pushToken=...           this device's watches and recent alerts
//   DELETE /guard/watch/:id?pushToken=...       stop watching
//   POST /guard/test       {pushToken}          send a labelled test notification
//   cron (every minute)                          check all active watches, push alerts
//
// Data by CoinGecko API.

import { handleProxy, type ProxyEnv } from "./proxy"
import { createWatch, listWatches, stopWatch, runChecks, sendTest, type GuardEnv } from "./guard"
import { isExpoToken } from "./push"
import { handleJupiter, type JupiterEnv } from "./jupiter"
import { handleImage } from "./image"

export interface Env extends GuardEnv, ProxyEnv, JupiterEnv {}

const HEADERS = { "content-type": "application/json", "Access-Control-Allow-Origin": "*" }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS })
const now = () => Math.floor(Date.now() / 1000)

async function route(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url)
  const p = url.pathname

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: { ...HEADERS, "Access-Control-Allow-Methods": "GET, POST, DELETE", "Access-Control-Allow-Headers": "content-type" } })
  }
  if (p.startsWith("/onchain/") && req.method === "GET") return handleProxy(req, env, ctx)
  if (p.startsWith("/jup/")) return handleJupiter(req, env, ctx)
  if (p === "/img" && req.method === "GET") return handleImage(req, ctx)

  if (p === "/guard/watch" && req.method === "POST") {
    const body = await req.json().catch(() => null)
    const r = await createWatch(env, body, now())
    return json(r.body, r.status)
  }
  if (p === "/guard/watches" && req.method === "GET") {
    const t = url.searchParams.get("pushToken")
    if (!isExpoToken(t)) return json({ error: "invalid push token" }, 400)
    return json(await listWatches(env, t))
  }
  const del = p.match(/^\/guard\/watch\/([0-9a-f-]{36})$/)
  if (del && req.method === "DELETE") {
    const t = url.searchParams.get("pushToken")
    if (!isExpoToken(t)) return json({ error: "invalid push token" }, 400)
    return (await stopWatch(env, del[1], t)) ? json({ ok: true }) : json({ error: "not found" }, 404)
  }
  if (p === "/guard/test" && req.method === "POST") {
    const body: any = await req.json().catch(() => null)
    return json(await sendTest(body?.pushToken))
  }
  if (p === "/" || p === "/health") return json({ ok: true, service: "long-tail-radar", attribution: "Data by CoinGecko API" })
  return json({ error: "not found" }, 404)
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    try {
      return await route(req, env, ctx)
    } catch (e) {
      console.error(e)
      return json({ error: "internal error" }, 500)
    }
  },
  async scheduled(_e: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runChecks(env, now()).then((r) => console.log(JSON.stringify(r))))
  },
}
