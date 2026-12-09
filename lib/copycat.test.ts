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

  it('without a listing, the oldest wins only with a week of head start', () => {
    const clear = nameVerdict('X', candidates('X', [p('A', 'X', 0, { liquidityUsd: 50_000 }), p('B', 'X', 8 * DAY)]))
    expect(clear.original?.mint).toBe('A')
    const close = nameVerdict('X', candidates('X', [p('A', 'X', 0), p('B', 'X', 2 * 3600)]))
    expect(close.original).toBeNull()
    expect(nameRole('B', close)).toBe('unclear')
  })

  it('merges pools of the same token and ignores other tickers', () => {
    const c = candidates('X', [p('A', 'X', 5 * DAY), p('A', 'X', 1 * DAY, { liquidityUsd: 90_000 }), p('Z', 'Y', 0)])
    expect(c).toHaveLength(1)
    expect(c[0]).toMatchObject({ createdAt: DAY, liquidityUsd: 90_000 })
    expect(nameRole('A', nameVerdict('X', c))).toBe('unique')
  })

  it('does not crown a dead namesake from long ago', () => {
    const v = nameVerdict(
      'CLOWN',
      candidates('CLOWN', [
        p('DEAD', 'CLOWN', 0, { liquidityUsd: 2_000 }),
        p('HOT', 'CLOWN', 380 * DAY, { liquidityUsd: 133_000 }),
      ]),
    )
    expect(v.original).toBeNull()
    expect(nameRole('HOT', v)).toBe('unclear')
  })
})
