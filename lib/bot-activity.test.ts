import { describe, expect, it } from 'vitest'
import { botActivity } from '@/lib/bot-activity'
import type { Trade } from '@/lib/coingecko'

const T0 = 1_800_000_000
const tr = (i: number, wallet: string, kind: 'buy' | 'sell', usd: number): Trade => ({
  ts: T0 - i * 2,
  kind,
  wallet,
  usd,
  tx: `tx${i}`,
})

describe('bot activity', () => {
  it('returns nothing without trades', () => {
    expect(botActivity([], null)).toBeNull()
  })

  it('reads a few busy wallets trading the same size as a strong pattern', () => {
    const trades = Array.from({ length: 60 }, (_, i) => tr(i, `B${i % 3}`, i % 2 ? 'buy' : 'sell', 25))
    const a = botActivity(trades, 'B0')!
    expect(a.wallets).toBe(3)
    expect(a.top5Share).toBe(1)
    expect(a.repeatedSizeShare).toBe(1)
    expect(a.roundTripWallets).toBe(3)
    expect(a.status).toBe('danger')
    expect(a.top[0].isCreator || a.top.some((w) => w.isCreator)).toBe(true)
    expect(a.perMinute).toBeGreaterThan(20)
  })

  it('sees spread-out trading of varied sizes as no strong pattern', () => {
    const trades = Array.from({ length: 60 }, (_, i) => tr(i, `W${i}`, i % 3 ? 'buy' : 'sell', 10 + i * 1.37))
    const a = botActivity(trades, null)!
    expect(a.wallets).toBe(60)
    expect(a.status).toBe('ok')
    expect(a.top).toHaveLength(8)
  })

  it('does not judge a small sample', () => {
    const a = botActivity([tr(0, 'A', 'buy', 5), tr(1, 'A', 'sell', 5)], null)!
    expect(a.status).toBe('unknown')
  })

  it('names the biggest seller and its share of all selling', () => {
    const trades = [tr(0, 'A', 'sell', 460), tr(1, 'B', 'sell', 300), tr(2, 'C', 'sell', 240), tr(3, 'D', 'buy', 999)]
    const a = botActivity(trades, 'A')!
    expect(a.topSeller).toMatchObject({ wallet: 'A', isCreator: true })
    expect(a.topSeller!.share).toBeCloseTo(0.46)
    expect(botActivity([tr(0, 'X', 'buy', 5)], null)!.topSeller).toBeNull()
  })

  it('does not count strangers buying the same preset amount as a bot pattern', () => {
    const trades = Array.from({ length: 60 }, (_, i) => tr(i, `W${i}`, 'buy', 12.5))
    const a = botActivity(trades, null)!
    expect(a.repeatedSizeShare).toBe(0)
    expect(a.status).toBe('ok')
  })
})
