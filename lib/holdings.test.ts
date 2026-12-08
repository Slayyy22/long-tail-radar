import { describe, expect, it } from 'vitest'
import { parseTokenMarkets } from '@/lib/coingecko'
import { parseBalances } from '@/lib/holdings'

const acct = (mint: string, uiAmount: number, decimals = 6) => ({
  account: { data: { parsed: { info: { mint, tokenAmount: { uiAmount, decimals } } } } },
})

describe('wallet holdings', () => {
  it('keeps fungible non-zero tokens, merges accounts and skips SOL and stablecoins', () => {
    const b = parseBalances(
      { value: [acct('A', 10), acct('A', 5), acct('NFT', 1, 0), acct('ZERO', 0)] },
      { value: [acct('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 50), acct('B', 2)] },
    )
    expect(b).toEqual([
      { mint: 'A', amount: 15 },
      { mint: 'B', amount: 2 },
    ])
  })

  it('reads token market data including launchpad progress', () => {
    const m = parseTokenMarkets({
      data: [
        {
          attributes: {
            address: 'A',
            symbol: 'AAA',
            name: 'A token',
            price_usd: '0.5',
            fdv_usd: '1000000',
            total_reserve_in_usd: '20000',
            launchpad_details: { graduation_percentage: 42.5, completed: false },
          },
        },
      ],
    })
    expect(m[0]).toMatchObject({ symbol: 'AAA', priceUsd: 0.5, fdvUsd: 1_000_000, reserveUsd: 20_000 })
    expect(m[0].launchpad).toEqual({ progressPct: 42.5, completed: false })
    expect(parseTokenMarkets({ data: { attributes: { address: 'B' } } })[0].launchpad).toBeNull()
  })
})
