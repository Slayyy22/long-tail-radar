import { describe, expect, it } from 'vitest'
import { radarQuery } from '@/lib/coingecko'

describe('radar screener query', () => {
  it('defaults to 1-hour trending', () => {
    expect(radarQuery([])).toEqual({ sort: 'h1_trending', include: 'base_token' })
  })

  it('combines filters into one CoinGecko screener query', () => {
    expect(radarQuery(['new', 'gt75', 'social'])).toEqual({
      sort: 'h1_trending',
      include: 'base_token',
      checks: 'good_gt_score,has_social',
      pool_created_hour_max: '24',
    })
  })

  it('uses the 75+ screener check as the base for 90+', () => {
    expect(radarQuery(['gt90']).checks).toBe('good_gt_score')
  })
})
