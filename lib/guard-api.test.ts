import { afterEach, describe, expect, it, vi } from 'vitest'
import { listWatches, startWatch, stopWatch } from '@/lib/guard-api'

const TOKEN = 'ExponentPushToken[abcdefghijklmnop]'
const MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

afterEach(() => vi.unstubAllGlobals())

describe('guard api', () => {
  it('registers a watch with the push token, mint and symbol', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ watch: { id: 'w1', mint: MINT, symbol: 'BONK' } }), { status: 201 }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const w = await startWatch(TOKEN, MINT, 'BONK', null)
    expect(w.id).toBe('w1')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/guard\/watch$/)
    expect(JSON.parse(String(init.body))).toEqual({ pushToken: TOKEN, mint: MINT, symbol: 'BONK' })
  })

  it('encodes the push token in query strings and surfaces backend errors', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: 'invalid push token' }), { status: 400 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(listWatches(TOKEN)).rejects.toThrow('invalid push token')
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toContain(
      'pushToken=ExponentPushToken%5Babcdefghijklmnop%5D',
    )
    await expect(stopWatch('w1', TOKEN)).rejects.toThrow('invalid push token')
  })
})
