import { describe, expect, it } from 'vitest'
import { extractMint } from '@/lib/scan-input'

describe('extractMint', () => {
  it('finds the address in a bare mint or a link', () => {
    const m = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
    expect(extractMint(m)).toBe(m)
    expect(extractMint(`https://dexscreener.com/solana/${m}?x=1`)).toBe(m)
    expect(extractMint(`check this out pump.fun/coin/${m}`)).toBe(m)
    expect(extractMint('no address here')).toBeNull()
  })

  it('never cuts an address out of a longer string such as a transaction signature', () => {
    const sig = '5'.repeat(88)
    expect(extractMint(`https://solscan.io/tx/${sig}`)).toBeNull()
  })
})

describe('pool link to token', () => {
  it('reads the base token of a pool', async () => {
    const { parsePoolBaseMint } = await import('@/lib/coingecko')
    const m = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
    expect(parsePoolBaseMint({ data: { relationships: { base_token: { data: { id: `solana_${m}` } } } } })).toBe(m)
    expect(parsePoolBaseMint({ data: {} })).toBeNull()
  })
})
