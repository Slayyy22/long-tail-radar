// Token logo proxy: GET /img?u=<https url on an allowed image host>
// Some image CDNs refuse the phone's default HTTP client, so the app can fall back to this route.
// Only CoinGecko / GeckoTerminal image hosts are allowed, only images are passed on, cached for a day.

const HOSTS = new Set(["assets.geckoterminal.com", "coin-images.coingecko.com", "assets.coingecko.com"])
const TTL = 86400
const MAX_BYTES = 2_000_000

export function allowedImage(raw: string | null): URL | null {
  if (!raw || raw.length > 500) return null
  try {
    const u = new URL(raw)
    return u.protocol === "https:" && HOSTS.has(u.hostname) ? u : null
  } catch {
    return null
  }
}

export async function handleImage(req: Request, ctx: ExecutionContext | null, fetchFn: typeof fetch = fetch): Promise<Response> {
  const target = allowedImage(new URL(req.url).searchParams.get("u"))
  if (!target) return new Response("bad image url", { status: 400 })
  const cache = (globalThis as any).caches?.default as Cache | undefined
  const key = new Request(`https://img.cache/${encodeURIComponent(target.href)}`)
  const hit = await cache?.match(key)
  if (hit) return hit
  const up = await fetchFn(target.href, {
    headers: { accept: "image/png,image/jpeg,image/webp,image/gif,*/*;q=0.5", "user-agent": "Mozilla/5.0 (Linux; Android 14) LongTailRadar/1.0" },
  })
  const type = up.headers.get("content-type") ?? ""
  if (!up.ok || !type.startsWith("image/")) return new Response("not an image", { status: 502 })
  const body = await up.arrayBuffer()
  if (body.byteLength > MAX_BYTES) return new Response("image too large", { status: 502 })
  const res = new Response(body, {
    headers: { "content-type": type, "cache-control": `public, max-age=${TTL}`, "Access-Control-Allow-Origin": "*" },
  })
  if (cache) ctx?.waitUntil(cache.put(key, res.clone()))
  return res
}
