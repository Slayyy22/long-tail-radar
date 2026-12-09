import { describe, expect, it } from 'vitest'
import type { RadarPool } from '@/lib/coingecko'
import { candidates, nameRole, nameVerdict } from '@/lib/copycat'

const DAY = 86400
const p = (mint: string, symbol: string, createdAt: number, extra: Partial<RadarPool> = {}) =>
  ({ pool: mint + createdAt, mint, symbol, createdAt, liquidityUsd: 10_000, coingeckoId: null, ...extra }) as RadarPool

describe('copycat check', () => {
  it('picks the token listed on CoinGecko as the original, even if newer', () => {
    const pools = [
      p('OLD', 'RUMORS', 0),
      p('LISTED', 'rumors', 3 * DAY, { coingeckoId: 'rumors' }),
      p('NEW', 'RUMORS', 4 * DAY),
    ]
    const v = nameVerdict('RUMORS', candidates('RUMORS', pools))
    expect(v.original?.mint).toBe('LISTED')
    expect(nameRole('NEW', v)).toBe('copy')
    expect(nameRole('LISTED', v)).toBe('original')
  })

  it('without a CoinGecko listing nobody is called the original', () => {
    const v = nameVerdict('X', candidates('X', [p('A', 'X', 0, { liquidityUsd: 900_000 }), p('B', 'X', 300 * DAY)]))
    expect(v.original).toBeNull()
    expect(nameRole('B', v)).toBe('unclear')
  })

  it('merges pools of the same token and ignores other tickers', () => {
    const c = candidates('X', [p('A', 'X', 5 * DAY), p('A', 'X', 1 * DAY, { liquidityUsd: 90_000 }), p('Z', 'Y', 0)])
    expect(c).toHaveLength(1)
    expect(c[0]).toMatchObject({ createdAt: DAY, liquidityUsd: 90_000 })
    expect(nameRole('A', nameVerdict('X', c))).toBe('unique')
  })
})
