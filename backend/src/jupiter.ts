// Jupiter swap API through the Worker, so the API key stays server side.
//   GET  /jup/quote?inputMint&outputMint&amount&slippageBps   cached for a few seconds
//   POST /jup/swap {quoteResponse, userPublicKey, ...}          builds the transaction (never cached)
// With JUPITER_API_KEY set this uses api.jup.ag; without it, the older keyless lite-api.

export interface JupiterEnv {
  JUPITER_API_KEY?: string
}

const QUOTE_PARAMS = ["inputMint", "outputMint", "amount", "slippageBps", "swapMode", "onlyDirectRoutes", "restrictIntermediateTokens"]
const QUOTE_TTL = 10 // seconds; many phones opening the same token share one quote
const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const cors = { "Access-Control-Allow-Origin": "*" }
const json = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...cors, ...extra } })

export function jupiterBase(env: JupiterEnv): { base: string; headers: Record<string, string> } {
  return env.JUPITER_API_KEY
    ? { base: "https://api.jup.ag/swap/v1", headers: { "x-api-key": env.JUPITER_API_KEY } }
    : { base: "https://lite-api.jup.ag/swap/v1", headers: {} }
}

export async function handleJupiter(req: Request, env: JupiterEnv, ctx: ExecutionContext | null, fetchFn: typeof fetch = fetch): Promise<Response> {
  const url = new URL(req.url)
  const { base, headers } = jupiterBase(env)

  if (url.pathname === "/jup/quote" && req.method === "GET") {
    const q = new URLSearchParams()
    for (const k of QUOTE_PARAMS) {
      const v = url.searchParams.get(k)
      if (v != null && v.length <= 64) q.set(k, v)
    }
    if (!MINT.test(q.get("inputMint") ?? "") || !MINT.test(q.get("outputMint") ?? "") || !/^\d{1,30}$/.test(q.get("amount") ?? ""))
      return json({ error: "inputMint, outputMint and amount are required" }, 400)
    const upstream = `${base}/quote?${q}`
    const cache = typeof caches !== "undefined" ? caches.default : null
    const key = new Request(`https://jup-cache.internal/quote?${q}`)
    if (cache) {
      const hit = await cache.match(key)
      if (hit) return hit
    }
    let r: Response
    try {
      r = await fetchFn(upstream, { headers, signal: AbortSignal.timeout(10000) })
    } catch {
      return json({ error: "jupiter unavailable" }, 502)
    }
    const res = json(await r.text(), r.status, { "cache-control": r.ok ? `public, max-age=${QUOTE_TTL}` : "no-store" })
    if (r.ok && cache && ctx) ctx.waitUntil(cache.put(key, res.clone()))
    return res
  }

  if (url.pathname === "/jup/swap" && req.method === "POST") {
    const body = await req.text()
    if (body.length > 200_000) return json({ error: "body too large" }, 413)
    let r: Response
    try {
      r = await fetchFn(`${base}/swap`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(15000),
      })
    } catch {
      return json({ error: "jupiter unavailable" }, 502)
    }
    return json(await r.text(), r.status, { "cache-control": "no-store" })
  }

  return json({ error: "not found" }, 404)
}
