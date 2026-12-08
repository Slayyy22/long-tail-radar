import { describe, expect, it } from "vitest"
import { handleJupiter } from "../src/jupiter"

const SOL = "So11111111111111111111111111111111111111112"
const MINT = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"

async function call(env: { JUPITER_API_KEY?: string }, path: string, init?: RequestInit) {
  let seen: { url: string; init?: RequestInit } | null = null
  const fetchFn = (async (url: string, i?: RequestInit) => {
    seen = { url, init: i }
    return new Response('{"outAmount":"1"}', { status: 200 })
  }) as unknown as typeof fetch
  const res = await handleJupiter(new Request(`https://w.dev${path}`, init), env, null, fetchFn)
  return { res, seen: seen as { url: string; init?: RequestInit } | null }
}

describe("jupiter proxy", () => {
  it("uses api.jup.ag with the key server side", async () => {
    const { res, seen } = await call({ JUPITER_API_KEY: "k" }, `/jup/quote?inputMint=${SOL}&outputMint=${MINT}&amount=100&slippageBps=300&evil=1`)
    expect(res.status).toBe(200)
    const u = new URL(seen!.url)
    expect(u.origin + u.pathname).toBe("https://api.jup.ag/swap/v1/quote")
    expect(u.searchParams.get("evil")).toBeNull()
    expect((seen!.init!.headers as Record<string, string>)["x-api-key"]).toBe("k")
  })

  it("falls back to lite-api without a key", async () => {
    const { seen } = await call({}, `/jup/quote?inputMint=${SOL}&outputMint=${MINT}&amount=100`)
    expect(seen!.url.startsWith("https://lite-api.jup.ag/swap/v1/quote")).toBe(true)
  })

  it("rejects bad quote input and forwards swaps", async () => {
    expect((await call({}, `/jup/quote?inputMint=x&outputMint=${MINT}&amount=1`)).res.status).toBe(400)
    const { seen } = await call({ JUPITER_API_KEY: "k" }, "/jup/swap", { method: "POST", body: '{"a":1}' })
    expect(seen!.url).toBe("https://api.jup.ag/swap/v1/swap")
    expect(seen!.init!.method).toBe("POST")
  })
})
