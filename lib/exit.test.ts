import { describe, expect, it } from 'vitest'
import { exitCheck, rawForUsd } from '@/lib/exit'
import { SOL_MINT, type Quote } from '@/lib/jupiter'

const q = (inAmount: bigint, outAmount: bigint, impact = 0.5): Quote => ({
  inputMint: '',
  outputMint: '',
  inAmount,
  outAmount,
  minOutAmount: outAmount,
  priceImpactPct: impact,
  route: ['Pump.fun Amm'],
  usdValue: null,
  raw: null,
})

describe('exit check', () => {
  it('converts USD to raw token units', () => {
    expect(rawForUsd(5, 0.5, 6)).toBe(10_000_000n)
    expect(rawForUsd(1, 1, 18)).toBe(10n ** 18n)
  })

  it('measures the round-trip loss and the sell sizes', async () => {
    // Buy 0.1 SOL → 1,000,000 raw tokens; selling them back gives 0.093 SOL (7% lost).
    const fake = async (input: string, _out: string, amount: bigint) =>
      input === SOL_MINT ? q(amount, 1_000_000n) : amount === 1_000_000n ? q(amount, 93_000_000n) : q(amount, amount, 2)
    const e = await exitCheck('MINT', 6, 0.0001, 100, fake)
    expect(e.roundTripPct).toBeCloseTo(-7, 5)
    expect(e.sells.map((s) => s.ok)).toEqual([true, true, true])
    expect(e.sells[0].impactPct).toBe(2)
    expect(e.route).toBe('found')
  })

  it('reports no route only when Jupiter says so', async () => {
    const none = async () => {
      throw new Error('Could not find any route')
    }
    expect((await exitCheck('M', 6, 1, 0, none)).route).toBe('none')
    const down = async () => {
      throw new Error('Quote failed (503)')
    }
    const e = await exitCheck('M', 6, 1, 0, down)
    expect(e.route).toBeNull()
    expect(e.roundTripPct).toBeNull()
  })
})
