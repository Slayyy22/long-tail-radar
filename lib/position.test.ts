import { describe, expect, it } from 'vitest'
import { parseTokenBalance, portion } from '@/lib/position'

const acct = (amount: string, uiAmount: number, decimals = 6) => ({
  account: { data: { parsed: { info: { tokenAmount: { amount, uiAmount, decimals } } } } },
})

describe('position', () => {
  it('sums a token over accounts', () => {
    expect(parseTokenBalance({ value: [acct('1500000', 1.5), acct('500000', 0.5)] })).toEqual({
      raw: 2_000_000n,
      ui: 2,
      decimals: 6,
    })
    expect(parseTokenBalance({ value: [acct('0', 0)] })).toBeNull()
    expect(parseTokenBalance({ value: [] })).toBeNull()
  })

  it('takes a share of a balance exactly', () => {
    expect(portion(2_000_001n, 100)).toBe(2_000_001n)
    expect(portion(2_000_000n, 25)).toBe(500_000n)
  })
})
