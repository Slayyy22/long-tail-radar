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
})
