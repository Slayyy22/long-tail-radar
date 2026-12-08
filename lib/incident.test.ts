import { describe, expect, it } from 'vitest'
import type { GuardAlert, Watch } from '@/lib/guard-api'
import { buildIncident, watchLights } from '@/lib/incident'

const T = 1_800_000_000
const watch: Watch = {
  id: 'w1',
  mint: 'M',
  symbol: 'KELP',
  owner: null,
  pool: 'P',
  creatorWallet: 'CreatorWa11et1111111111111111111111111111',
  baselineLiquidityUsd: 60_000,
  startLiquidityUsd: 53_600,
  createdAt: T - 5400,
  lastCheck: T,
  active: true,
}
const alert = (kind: GuardAlert['kind'], data: Record<string, string | number>): GuardAlert => ({
  watch_id: 'w1',
  mint: 'M',
  kind,
  title: '',
  body: '',
  data,
  ts: T,
})

describe('incident replay', () => {
  it('replays a creator sale with its trades and the liquidity change', () => {
    const trades = [
      { ts: T - 120, kind: 'sell' as const, wallet: watch.creatorWallet!, usd: 2110, tx: 'a' },
      { ts: T - 30, kind: 'sell' as const, wallet: watch.creatorWallet!, usd: 1640, tx: 'b' },
      { ts: T - 20, kind: 'buy' as const, wallet: 'X', usd: 50, tx: 'c' },
    ]
    const i = buildIncident({
      watch,
      alert: alert('CREATOR_SOLD', { usd: 3750, tx: 'b' }),
      trades,
      liquidityNow: 41_800,
    })
    expect(i.headline).toBe('Creator wallet sold')
    expect(i.steps.map((s) => s.title)).toEqual([
      'Guard turned on for this token',
      'Checked every minute · no rule hit',
      'Creator Crea…1111 sells $3.8K',
      'Push alert sent to this phone',
    ])
    expect(i.steps[2].trades).toHaveLength(2)
    expect(Math.round(i.liquidity!.changePct)).toBe(-22)
    expect(i.tx).toBe('b')
  })

  it('describes a liquidity drop from the alert data alone', () => {
    const i = buildIncident({
      watch: null,
      alert: alert('LIQUIDITY_DROP', { from: 50_000, to: 25_000 }),
      trades: [],
      liquidityNow: null,
    })
    expect(i.sub).toBe('$50.0K → $25.0K')
    expect(i.liquidity).toMatchObject({ start: 50_000, now: 25_000, changePct: -50 })
  })

  it('lights a watch row from its recent alerts', () => {
    expect(watchLights(watch, [], T)).toEqual(['ok', 'ok', 'ok'])
    expect(watchLights(watch, [alert('CREATOR_SOLD', {}), alert('SELL_PRESSURE', {})], T)).toEqual([
      'danger',
      'ok',
      'caution',
    ])
    expect(watchLights({ ...watch, creatorWallet: null }, [], T)[0]).toBe('unknown')
  })
})
