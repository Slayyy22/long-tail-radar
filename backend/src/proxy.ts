// CoinGecko onchain API proxy. The app calls this Worker with the same paths it would call on
// CoinGecko (/onchain/networks/solana/...), so no API key ever ships in the APK.
//
// Only an explicit list of read-only Solana endpoints and query parameters is forwarded, and
// responses are cached at the edge so many phones looking at the same token cost one upstream call.

export interface ProxyEnv {
  COINGECKO_API_KEY?: string
  /** "pro" (paid plans, e.g. the hackathon Analyst key) or "demo" (free Demo key). */
  COINGECKO_PLAN?: string
}

const B58 = "[1-9A-HJ-NP-Za-km-z]{32,44}"

/** Allowed paths and how long their responses are cached (seconds). */
export const ROUTES: { re: RegExp; ttl: number }[] = [
  { re: new RegExp(`^/onchain/networks/solana/tokens/${B58}$`), ttl: 60 },
  { re: new RegExp(`^/onchain/networks/solana/tokens/${B58}/info$`), ttl: 300 },
  { re: new RegExp(`^/onchain/networks/solana/tokens/${B58}/pools$`), ttl: 120 },
  { re: new RegExp(`^/onchain/networks/solana/tokens/${B58}/top_holders$`), ttl: 300 },
  { re: new RegExp(`^/onchain/networks/solana/tokens/multi/${B58}(,${B58}){0,29}$`), ttl: 60 },
  { re: new RegExp(`^/onchain/networks/solana/pools/${B58}$`), ttl: 60 },
  { re: new RegExp(`^/onchain/networks/solana/pools/${B58}/trades$`), ttl: 20 },
  { re: new RegExp(`^/onchain/networks/solana/pools/${B58}/ohlcv/(minute|hour|day)$`), ttl: 60 },
  { re: /^\/onchain\/networks\/solana\/(new_pools|trending_pools)$/, ttl: 60 },
  // Pool screener (Analyst plan); the network is always forced to Solana below.
  { re: /^\/onchain\/pools\/megafilter$/, ttl: 60 },
  // Pool search by name or ticker (copycat check); the network is always forced to Solana below.
  { re: /^\/onchain\/search\/pools$/, ttl: 300 },
  { re: /^\/onchain\/simple\/networks\/solana\/token_price\/[1-9A-HJ-NP-Za-km-z,]{32,1400}$/, ttl: 30 },
]

const ALLOWED_QUERY = new Set([
  "token", "aggregate", "limit", "before_timestamp", "currency", "include", "page", "duration",
  "trade_volume_in_usd_greater_than", "include_market_cap", "include_24hr_vol", "include_24hr_price_change", "holders",
  "sort", "checks", "include_pnl_details", "query",
  // CoinGecko pool-screener (megafilter) filters: each value filter has _min/_max, count filters a _duration.
  ...["fdv_usd", "reserve_in_usd", "h24_volume_usd", "pool_created_hour", "tx_count", "buys", "sells",
    "holder_count", "top_10_holders_percentage", "price_change_percentage"].flatMap((k) => [`${k}_min`, `${k}_max`]),
  "tx_count_duration", "buys_duration", "sells_duration", "price_change_percentage_duration",
])

const MEGAFILTER = "/onchain/pools/megafilter"
const SEARCH = "/onchain/search/pools"

export function matchRoute(path: string) {
  return ROUTES.find((r) => r.re.test(path)) ?? null
}

function upstream(env: ProxyEnv, path: string, query: URLSearchParams): { url: string; headers: Record<string, string> } {
  const q = new URLSearchParams()
  for (const [k, v] of query) if (ALLOWED_QUERY.has(k) && v.length <= 200) q.set(k, v)
  if (path === MEGAFILTER) q.set("networks", "solana")
  if (path === SEARCH) q.set("network", "solana")
  const qs = q.toString() ? "?" + q : ""
  const headers: Record<string, string> = { accept: "application/json" }
  if (!env.COINGECKO_API_KEY) {
    // No key yet: CoinGecko's keyless onchain API (GeckoTerminal), same data, lower limits.
    return { url: "https://api.geckoterminal.com/api/v2" + path.replace(/^\/onchain/, "") + qs, headers }
  }
  const demo = env.COINGECKO_PLAN === "demo"
  headers[demo ? "x-cg-demo-api-key" : "x-cg-pro-api-key"] = env.COINGECKO_API_KEY
  return { url: (demo ? "https://api.coingecko.com/api/v3" : "https://pro-api.coingecko.com/api/v3") + path + qs, headers }
}

/** Server-side fetch of a CoinGecko onchain path (used by the watcher too). Throws on non-2xx. */
export async function cgFetch<T = any>(env: ProxyEnv, path: string, query = new URLSearchParams(), fetchFn: typeof fetch = fetch): Promise<T> {
  const { url, headers } = upstream(env, path, query)
  const r = await fetchFn(url, { headers, signal: AbortSignal.timeout(12000) })
  if (!r.ok) throw new Error(`coingecko ${r.status} on ${path}`)
  return r.json() as Promise<T>
}

const cors = { "Access-Control-Allow-Origin": "*" }

export async function handleProxy(req: Request, env: ProxyEnv, ctx: ExecutionContext | null, fetchFn: typeof fetch = fetch): Promise<Response> {
  const url = new URL(req.url)
  const route = matchRoute(url.pathname)
  if (!route) return new Response(JSON.stringify({ error: "path not allowed" }), { status: 404, headers: { "content-type": "application/json", ...cors } })

  const { url: up, headers } = upstream(env, url.pathname, url.searchParams)
  // Key the cache on the filtered upstream URL, so junk query params can't force cache misses.
  const cache = typeof caches !== "undefined" ? caches.default : null
  const cacheKey = new Request(up, { method: "GET" })
  if (cache) {
    const hit = await cache.match(cacheKey)
    if (hit) return hit
  }

  let r: Response
  try {
    r = await fetchFn(up, { headers, signal: AbortSignal.timeout(12000) })
  } catch {
    return new Response(JSON.stringify({ error: "upstream unavailable" }), { status: 502, headers: { "content-type": "application/json", ...cors } })
  }
  // Pass the status through (the app already handles 404 = no pool and 429 = rate limit), never upstream headers.
  const body = await r.text()
  const res = new Response(body, {
    status: r.status,
    headers: {
      "content-type": "application/json",
      "cache-control": r.ok ? `public, max-age=${route.ttl}` : "no-store",
      ...cors,
    },
  })
  if (r.ok && cache && ctx) ctx.waitUntil(cache.put(cacheKey, res.clone()))
  return res
}
