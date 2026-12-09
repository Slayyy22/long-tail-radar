import { describe, expect, it } from "vitest"
import { handleProxy, matchRoute } from "../src/proxy"
import { isExpoToken } from "../src/push"

const MINT = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"
const POOL = "8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF"

describe("matchRoute", () => {
  it("allows the read-only Solana endpoints the app uses", () => {
    for (const p of [
      `/onchain/networks/solana/tokens/${MINT}/info`,
      `/onchain/networks/solana/tokens/${MINT}/pools`,
      `/onchain/networks/solana/pools/${POOL}/trades`,
      `/onchain/networks/solana/pools/${POOL}/ohlcv/minute`,
      `/onchain/networks/solana/trending_pools`,
    ]) expect(matchRoute(p), p).not.toBeNull()
  })
  it("rejects other networks, other APIs and path tricks", () => {
    for (const p of [
      `/onchain/networks/eth/tokens/${MINT}/info`,
      `/coins/markets`,
      `/onchain/networks/solana/tokens/${MINT}/info/../../../key`,
      `/onchain/networks/solana/pools/${POOL}/ohlcv/second`,
    ]) expect(matchRoute(p), p).toBeNull()
  })
})

describe("handleProxy", () => {
  const call = async (env: any, path: string) => {
    let seen: { url: string; headers: Headers } | null = null
    const fetchFn = (async (url: string, init: RequestInit) => {
      seen = { url, headers: new Headers(init.headers) }
      return new Response(JSON.stringify({ data: [] }), { status: 200 })
    }) as unknown as typeof fetch
    const res = await handleProxy(new Request("https://guard.example" + path), env, null, fetchFn)
    return { res, seen: seen as { url: string; headers: Headers } | null }
  }

  it("adds the pro key server-side and keeps only allowed query parameters", async () => {
    const { res, seen } = await call({ COINGECKO_API_KEY: "secret" }, `/onchain/networks/solana/pools/${POOL}/trades?token=${MINT}&x_cg_pro_api_key=leak`)
    expect(res.status).toBe(200)
    expect(seen!.url).toBe(`https://pro-api.coingecko.com/api/v3/onchain/networks/solana/pools/${POOL}/trades?token=${MINT}`)
    expect(seen!.headers.get("x-cg-pro-api-key")).toBe("secret")
    expect(await res.text()).not.toContain("secret")
  })

  it("falls back to the keyless onchain API without a key", async () => {
    const { seen } = await call({}, `/onchain/networks/solana/tokens/${MINT}/info`)
    expect(seen!.url).toBe(`https://api.geckoterminal.com/api/v2/networks/solana/tokens/${MINT}/info`)
    expect(seen!.headers.get("x-cg-pro-api-key")).toBeNull()
  })

  it("forwards top holders with profit details", async () => {
    const { seen } = await call({ COINGECKO_API_KEY: "secret" }, `/onchain/networks/solana/tokens/${MINT}/top_holders?holders=40&include_pnl_details=true`)
    expect(new URL(seen!.url).searchParams.get("include_pnl_details")).toBe("true")
  })

  it("forwards the pool screener for Solana only", async () => {
    const { seen } = await call({ COINGECKO_API_KEY: "secret" }, "/onchain/pools/megafilter?networks=eth&checks=good_gt_score&sort=h1_trending&include=base_token")
    const u = new URL(seen!.url)
    expect(u.pathname).toBe("/api/v3/onchain/pools/megafilter")
    expect(u.searchParams.get("networks")).toBe("solana")
    expect(u.searchParams.get("checks")).toBe("good_gt_score")
    expect(u.searchParams.get("sort")).toBe("h1_trending")
  })

  it("passes the screener's long-tail filters through", async () => {
    const { seen } = await call({ COINGECKO_API_KEY: "secret" }, "/onchain/pools/megafilter?fdv_usd_max=50000000&reserve_in_usd_min=5000&sells_min=3&sells_duration=1h&evil=1")
    const u = new URL(seen!.url)
    expect(u.searchParams.get("fdv_usd_max")).toBe("50000000")
    expect(u.searchParams.get("reserve_in_usd_min")).toBe("5000")
    expect(u.searchParams.get("sells_duration")).toBe("1h")
    expect(u.searchParams.has("evil")).toBe(false)
  })

  it("forwards pool search for Solana only", async () => {
    const { seen } = await call({ COINGECKO_API_KEY: "secret" }, "/onchain/search/pools?query=RUMORS&network=eth&include=base_token")
    const u = new URL(seen!.url)
    expect(u.pathname).toBe("/api/v3/onchain/search/pools")
    expect(u.searchParams.get("query")).toBe("RUMORS")
    expect(u.searchParams.get("network")).toBe("solana")
  })

  it("refuses paths outside the allow-list without calling upstream", async () => {
    const { res, seen } = await call({ COINGECKO_API_KEY: "secret" }, "/coins/list")
    expect(res.status).toBe(404)
    expect(seen).toBeNull()
  })
})

describe("isExpoToken", () => {
  it("accepts Expo push tokens only", () => {
    expect(isExpoToken("ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]")).toBe(true)
    expect(isExpoToken("ExpoPushToken[abcdefghijklmnop]")).toBe(true)
    expect(isExpoToken("hello")).toBe(false)
    expect(isExpoToken(undefined)).toBe(false)
  })
})
