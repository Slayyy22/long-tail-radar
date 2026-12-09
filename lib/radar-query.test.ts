import { describe, expect, it } from 'vitest'
import { markSameName, onePerToken, radarQuery, type RadarPool } from '@/lib/coingecko'

describe('radar screener query', () => {
  it('defaults to 1-hour trending', () => {
    expect(radarQuery([])).toEqual({
      sort: 'h1_trending',
      include: 'base_token',
      fdv_usd_max: '50000000',
      reserve_in_usd_min: '5000',
    })
  })

  it('combines filters into one CoinGecko screener query', () => {
    expect(radarQuery(['new', 'gt75', 'social'])).toEqual({
      sort: 'h1_trending',
      include: 'base_token',
      fdv_usd_max: '50000000',
      reserve_in_usd_min: '5000',
      checks: 'good_gt_score,has_social',
      pool_created_hour_max: '24',
    })
  })

  it('uses the 75+ screener check as the base for 90+', () => {
    expect(radarQuery(['gt90']).checks).toBe('good_gt_score')
  })

  it('keeps one row per token (its most liquid pool) and drops wrapped or stable tokens', () => {
    const p = (pool: string, mint: string, liq: number) => ({ pool, mint, liquidityUsd: liq }) as RadarPool
    const out = onePerToken([
      p('a1', 'MintA111111111111111111111111111111111111', 40_000),
      p('b1', 'MintB111111111111111111111111111111111111', 9_000),
      p('a2', 'MintA111111111111111111111111111111111111', 120_000),
      p('w', '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs', 3_000_000),
    ])
    expect(out.map((x) => x.pool)).toEqual(['a2', 'b1'])
  })

  it('counts other tokens that reuse the same ticker', () => {
    const p = (pool: string, mint: string, symbol: string) => ({ pool, mint, symbol, liquidityUsd: 1 }) as RadarPool
    const out = markSameName([
      p('1', 'M1', 'RUMORS'),
      p('2', 'M2', 'rumors '),
      p('3', 'M1', 'RUMORS'), // a second pool of the same token is not a copycat
      p('4', 'M3', 'OTHER'),
    ])
    expect(out.map((x) => x.sameName)).toEqual([1, 1, 1, 0])
  })
})
