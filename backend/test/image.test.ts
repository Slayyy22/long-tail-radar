import { describe, expect, it } from "vitest"
import { allowedImage, handleImage } from "../src/image"

describe("image proxy", () => {
  it("only allows https images on CoinGecko hosts", () => {
    expect(allowedImage("https://assets.geckoterminal.com/abc")).not.toBeNull()
    expect(allowedImage("http://assets.geckoterminal.com/abc")).toBeNull()
    expect(allowedImage("https://evil.example/abc")).toBeNull()
    expect(allowedImage("https://assets.geckoterminal.com.evil.example/x")).toBeNull()
    expect(allowedImage(null)).toBeNull()
  })

  it("passes images through and refuses anything else", async () => {
    const img = async () => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } })
    const ok = await handleImage(new Request("https://w/img?u=" + encodeURIComponent("https://assets.geckoterminal.com/x")), null, img as any)
    expect(ok.status).toBe(200)
    expect(ok.headers.get("content-type")).toBe("image/png")
    const html = async () => new Response("<html>", { headers: { "content-type": "text/html" } })
    const bad = await handleImage(new Request("https://w/img?u=" + encodeURIComponent("https://assets.geckoterminal.com/x")), null, html as any)
    expect(bad.status).toBe(502)
    const host = await handleImage(new Request("https://w/img?u=" + encodeURIComponent("https://evil.example/x")), null, img as any)
    expect(host.status).toBe(400)
  })
})
