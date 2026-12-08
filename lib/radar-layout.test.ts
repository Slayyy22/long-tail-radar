import { describe, expect, it } from 'vitest'
import type { RadarPool } from '@/lib/coingecko'
import {
  ageFraction,
  blipSize,
  hashAngle,
  layoutBlips,
  placeLabels,
  radiusFor,
  spreadBlips,
  worstStatus,
} from '@/lib/radar-layout'

const pool = (over: Partial<RadarPool> = {}): RadarPool => ({
  pool: 'PoolAddr1111111111111111111111111111111111',
  name: 'X / SOL',
  dex: 'raydium',
  mint: 'Mint111111111111111111111111111111111111111',
  symbol: 'X',
  tokenName: 'X',
  imageUrl: null,
  priceUsd: 1,
  liquidityUsd: 100_000,
  marketCapUsd: null,
  createdAt: 1_000_000 - 3 * 86400,
  change1h: 0,
  change24h: 0,
  volume1h: 0,
  volume24h: 0,
  buys1h: 10,
  sells1h: 10,
  buyers1h: 10,
  sellers1h: 10,
  ...over,
})

describe('radar layout', () => {
  it('puts younger pools closer to the centre', () => {
    expect(ageFraction(0)).toBe(0)
    expect(ageFraction(60)).toBeLessThan(ageFraction(3600))
    expect(ageFraction(3600)).toBeLessThan(ageFraction(86400))
    expect(ageFraction(30 * 86400)).toBeLessThan(1)
    expect(ageFraction(120 * 86400)).toBe(1)
    expect(ageFraction(null)).toBe(1)
  })

  it('maps age onto the ring between inner and outer radius', () => {
    expect(radiusFor(0, 20, 150)).toBe(20)
    expect(radiusFor(null, 20, 150)).toBe(150)
  })

  it('sizes dots by liquidity within bounds', () => {
    expect(blipSize(null)).toBe(6)
    expect(blipSize(500)).toBe(6)
    expect(blipSize(1_000)).toBe(6)
    expect(blipSize(1_000_000)).toBe(24)
    expect(blipSize(5_000_000)).toBe(24)
    expect(blipSize(30_000)).toBeGreaterThan(6)
  })

  it('keeps a pool at the same angle every time', () => {
    expect(hashAngle('abc')).toBe(hashAngle('abc'))
    expect(hashAngle('abc')).not.toBe(hashAngle('abd'))
    const a = hashAngle('PoolAddr')
    expect(a).toBeGreaterThanOrEqual(0)
    expect(a).toBeLessThan(Math.PI * 2 + 1e-9)
  })

  it('colours a dot by its worst flag', () => {
    expect(worstStatus([])).toBe('ok')
    expect(worstStatus(['caution', 'ok'])).toBe('caution')
    expect(worstStatus(['caution', 'danger'])).toBe('danger')
    const now = 1_000_000
    const [thin] = layoutBlips([pool({ liquidityUsd: 2_000 })], now, 20, 150)
    expect(thin.status).toBe('danger')
    const [fine] = layoutBlips([pool()], now, 20, 150)
    expect(fine.status).toBe('ok')
    expect(Math.hypot(fine.x, fine.y)).toBeCloseTo(radiusFor(3 * 86400, 20, 150))
  })
})

describe('spreading and labels', () => {
  const now = 1_700_000_000
  const mk = (id: string, x: number, y: number, liq = 10_000) => ({
    pool: { pool: id, symbol: 'ABC', liquidityUsd: liq } as any,
    x,
    y,
    size: 20,
    status: 'ok' as const,
  })
  it('pushes overlapping dots apart and keeps their distance from the centre', () => {
    const [a, b] = spreadBlips([mk('a', 100, 0), mk('b', 100, 4)])
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(22)
    expect(Math.hypot(a.x, a.y)).toBeCloseTo(100, 0)
    expect(Math.hypot(b.x, b.y)).toBeCloseTo(Math.hypot(100, 4), 0)
    void now
  })
  it('places names where they cover no dot and skips dots with no room', () => {
    const boxes = placeLabels([mk('big', -100, 0, 1e6), mk('blocker', -70, 0, 1e3), mk('free', 0, 100, 1e5)], 160)
    // 'big' cannot face the centre (blocker in the way), so it goes to the outer side.
    expect(boxes.get('big')!.l).toBeLessThan(-100)
    expect(boxes.has('free')).toBe(true)
  })
  it('never overlaps two names that can show at the same time', () => {
    const many = Array.from({ length: 12 }, (_, i) => mk(`p${i}`, 60 + (i % 3) * 4, -20 + i * 3, 1e4 + i))
    const boxes = [...placeLabels(many, 160).values()]
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const p = boxes[i]
        const q = boxes[j]
        const hit = p.l < q.l + q.w && q.l < p.l + p.w && p.t < q.t + q.h && q.t < p.t + p.h
        expect(hit).toBe(false)
      }
  })
})
