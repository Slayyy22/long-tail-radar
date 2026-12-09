import { describe, expect, it } from 'vitest'
import { markSameName, onePerToken, radarQuery, type RadarPool } from '@/lib/coingecko'

describe('radar screener query', () => {
  it('defaults to 1-hour trending small caps', () => {
    expect(radarQuery('trending')).toEqual({
      include: 'base_token',
      fdv_usd_max: '50000000',
      reserve_in_usd_min: '5000',
      sort: 'h1_trending',
    })
  })

  it('just launched: young, active pools, newest first', () => {
    expect(radarQuery('launched')).toMatchObject({
      sort: 'pool_created_at_desc',
      pool_created_hour_max: '6',
      tx_count_min: '50',
      tx_count_duration: '1h',
    })
  })

  it('adds every safety filter; easy exit raises the liquidity floor', () => {
    expect(radarQuery('hot', ['exit', 'spread', 'crowd', 'twoway'])).toEqual({
      include: 'base_token',
      fdv_usd_max: '50000000',
      reserve_in_usd_min: '50000',
      sort: 'm5_trending',
      top_10_holders_percentage_max: '30',
      holder_count_min: '500',
      sells_min: '30',
      sells_duration: '1h',
    })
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

  it('drops bridged coins and tokenized stocks by their CoinGecko id or name', () => {
    const p = (pool: string, mint: string, extra: Partial<RadarPool>) =>
      ({ pool, mint, symbol: 'X', tokenName: '', liquidityUsd: 1, ...extra }) as RadarPool
    const out = onePerToken([
      p('hype', 'M1', { coingeckoId: 'wormhole-bridged-hype', tokenName: 'HYPE' }),
      p('mu', 'M2', { tokenName: 'Micron Technology - Backpack Securities' }),
      p('pre', 'M4', { coingeckoId: 'neuralink-prestocks', tokenName: 'NEURALINK' }),
      p('usd', 'M5', { coingeckoId: 'jupusd', symbol: 'JupUSD' }),
      p('meme', 'M3', { coingeckoId: 'peanut-the-squirrel', tokenName: 'Peanut the Squirrel' }),
    ])
    expect(out.map((x) => x.pool)).toEqual(['meme'])
  })
})
