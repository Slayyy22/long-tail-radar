import { describe, expect, it } from 'vitest'
import { fromRaw, parseQuote, toRaw } from '@/lib/jupiter'

describe('amounts', () => {
  it('converts decimal strings to raw integers exactly', () => {
    expect(toRaw('0.05', 9)).toBe(50_000_000n)
    expect(toRaw('1', 6)).toBe(1_000_000n)
    expect(toRaw('0.1234567891', 9)).toBe(123_456_789n)
    expect(() => toRaw('abc', 9)).toThrow()
  })
  it('formats raw integers back', () => {
    expect(fromRaw(32_470_000_000n, 5)).toBe('324,700')
    expect(fromRaw(1_234_500n, 6, 2)).toBe('1.23')
    expect(fromRaw(42n, 9)).toBe('0.000000042')
  })
})

describe('parseQuote', () => {
  it('reads the amounts, impact and route from a Jupiter quote', () => {
    const q = parseQuote({
      inputMint: 'So11111111111111111111111111111111111111112',
      outputMint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
      inAmount: '10000000',
      outAmount: '32470000000',
      otherAmountThreshold: '31495900000',
      priceImpactPct: '0.0123',
      routePlan: [
        { swapInfo: { label: 'Raydium' } },
        { swapInfo: { label: 'Raydium' } },
        { swapInfo: { label: 'Orca' } },
      ],
      swapUsdValue: '0.61',
    })
    expect(q.outAmount).toBe(32_470_000_000n)
    expect(q.minOutAmount).toBe(31_495_900_000n)
    expect(q.priceImpactPct).toBeCloseTo(1.23, 6)
    expect(q.route).toEqual(['Raydium', 'Orca'])
  })
  it('fails clearly when there is no route', () => {
    expect(() => parseQuote({ error: 'No routes found' })).toThrow('No routes found')
  })
})
