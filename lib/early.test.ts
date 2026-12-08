import { describe, expect, it } from 'vitest'
import { earlyBuyers } from '@/lib/early'

const T0 = 1_800_000_000
const tr = (dt: number, wallet: string, kind: 'buy' | 'sell', usd: number) => ({
  ts: T0 + dt,
  wallet,
  kind,
  usd,
  tx: `${wallet}${dt}`,
})

describe('early buyers', () => {
  it('finds first-minute buyers and what they did since', () => {
    const trades = [
      tr(2, 'A', 'buy', 100),
      tr(3, 'B', 'buy', 50),
      tr(5, 'C', 'buy', 80),
      tr(30, 'D', 'sell', 10), // first trade is a sell: not an early buyer
      tr(90, 'E', 'buy', 20), // after the window
      tr(120, 'A', 'sell', 95), // A exited
      tr(150, 'B', 'sell', 10), // B partly
    ]
    const e = earlyBuyers(trades, T0, 'C')
    expect(e).toMatchObject({
      available: true,
      wallets: 3,
      exited: 1,
      partly: 1,
      holding: 1,
      creatorAmong: true,
      boughtUsd: 230,
    })
  })

  it('says when recent trades no longer reach the launch', () => {
    const e = earlyBuyers([tr(4000, 'A', 'buy', 1)], T0, null)
    expect(e.available).toBe(false)
  })

  it('needs a pool start time', () => {
    expect(earlyBuyers([tr(1, 'A', 'buy', 1)], null, null).available).toBe(false)
  })

  it('judges sold-out by token amount, not dollars', () => {
    const t = (dt: number, kind: 'buy' | 'sell', usd: number, tokens: number) => ({
      ts: T0 + dt,
      wallet: 'A',
      kind,
      usd,
      tx: `t${dt}`,
      tokens,
    })
    // Bought 1,000 tokens for $100; the price went 10×; sold 100 tokens for $100.
    const e = earlyBuyers([t(2, 'buy', 100, 1000), t(300, 'sell', 100, 100)], T0, null)
    expect(e).toMatchObject({ available: true, exited: 0, partly: 1 })
  })
})
