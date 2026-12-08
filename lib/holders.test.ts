import { describe, expect, it } from 'vitest'
import { parseTopHolders } from '@/lib/coingecko'
import { holderView } from '@/lib/holders'

const h = (rank: number, address: string, pct: number, label: string | null = null) => ({ rank, address, label, pct })

describe('real-wallet top 10', () => {
  it('parses CoinGecko top holders', () => {
    const list = parseTopHolders({
      data: {
        attributes: {
          holders: [
            { rank: 2, address: 'B', label: null, percentage: '3.5' },
            { rank: 1, address: 'A', label: 'Pump.fun AMM', percentage: '80' },
            { rank: 3, percentage: '1' },
          ],
        },
      },
    })
    expect(list.map((x) => x.address)).toEqual(['A', 'B'])
    expect(list[0]).toMatchObject({ label: 'Pump.fun AMM', pct: 80 })
  })

  it('leaves out pool, curve and AMM accounts', () => {
    const holders = [
      h(1, 'POOL', 60),
      h(2, 'X', 5, 'Pump.fun Bonding Curve'),
      h(3, '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1', 4),
      ...Array.from({ length: 12 }, (_, i) => h(4 + i, `W${i}`, 2)),
    ]
    const v = holderView(holders, ['POOL'])!
    expect(v.excluded.map((x) => x.address)).toEqual(['POOL', 'X', '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1'])
    expect(v.excludedPct).toBe(69)
    expect(v.realTop10Pct).toBe(20)
  })

  it('needs enough holders to say anything', () => {
    expect(holderView([h(1, 'A', 50)], [])).toBeNull()
  })
})

describe('top holder profit', () => {
  it('counts the biggest real wallets that are up 100%+ from CoinGecko PnL', () => {
    const holders = [
      { rank: 1, address: 'POOL', label: null, pct: 50 },
      ...Array.from({ length: 10 }, (_, i) => ({
        rank: i + 2,
        address: `W${i}`,
        label: null,
        pct: 3,
        valueUsd: 1000,
        unrealizedUsd: i < 6 ? 700 : -100, // 6 wallets: 700 profit on 300 paid = +233%
        unrealizedPct: i < 6 ? 233 : -9,
        sells: i === 0 ? 2 : 0,
      })),
    ]
    const v = holderView(holders, ['POOL'])!
    expect(v.pnl).toEqual({ known: 10, upBig: 6, inLoss: 4, upBigSupplyPct: 18, haveSold: 1 })
  })

  it('computes paper profit percent from the USD fields', async () => {
    const { pnlPct } = await import('@/lib/coingecko')
    expect(pnlPct(1000, 700)).toBeCloseTo(233.33, 1)
    expect(pnlPct(1000, -100)).toBeCloseTo(-9.09, 1)
    expect(pnlPct(null, 5)).toBeNull()
  })
})
