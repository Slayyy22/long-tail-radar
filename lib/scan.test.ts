import { describe, expect, it } from 'vitest'
import { buildScan, quickFlags } from '@/lib/scan'
import { parseRadarPools, parseTokenInfo, parseTokenPools, parseTrades, type TokenInfo } from '@/lib/coingecko'

const NOW = Date.parse('2026-12-07T12:00:00Z') / 1000
const DEV = 'Hdfk1EqAkf8scWx1u8viZMB3Ec1R2LEtUg7PgfLETkM9'

const info = (over: Partial<TokenInfo> = {}): TokenInfo => ({
  mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  name: 'Bonk',
  symbol: 'BONK',
  decimals: 5,
  imageUrl: null,
  coingeckoId: 'bonk',
  gtScore: 59.3,
  gtScoreDetails: { pool: 62.9, holders: 75 },
  gtVerified: false,
  holdersCount: 1015211,
  top10Pct: 40.8,
  mintAuthority: 'no',
  freezeAuthority: 'no',
  honeypot: 'unknown',
  developer: null,
  developerPct: null,
  websites: [],
  twitter: null,
  telegram: null,
  ...over,
})
const pool = {
  pool: '8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF',
  name: 'X / SOL',
  dex: 'raydium',
  liquidityUsd: 900_000,
  priceUsd: 1,
  createdAt: NOW - 86400 * 30,
  volume24h: 1e6,
  change24h: 2,
}

describe('buildScan', () => {
  it('reports a clean token with its numbers and sources', () => {
    const s = buildScan({ info: info({ top10Pct: 20, gtScore: 75 }), pools: [pool], trades: [], now: NOW })
    expect(s.danger).toBe(0)
    expect(s.headline).toBe('No red flags in the checks below')
    expect(s.signals.find((x) => x.key === 'top10')).toMatchObject({
      status: 'ok',
      value: '20.0%',
      source: 'CoinGecko token info',
    })
    expect(s.signals.find((x) => x.key === 'liquidity')).toMatchObject({ status: 'ok', value: '$900.0K' })
  })

  it('flags active authorities, concentration and thin liquidity; a young pool and low score are context', () => {
    const s = buildScan({
      info: info({ mintAuthority: 'yes', freezeAuthority: 'yes', top10Pct: 72, gtScore: 12 }),
      pools: [{ ...pool, liquidityUsd: 4000, createdAt: NOW - 600 }],
      trades: [],
      now: NOW,
    })
    expect(s.danger).toBe(4)
    expect(s.caution).toBe(0)
    expect(s.headline).toBe('4 red flags')
    expect(s.signals.slice(0, 4).every((x) => x.status === 'danger')).toBe(true)
    expect(s.signals.find((x) => x.key === 'age')).toMatchObject({ status: 'caution', context: true })
    expect(s.signals.find((x) => x.key === 'gt')).toMatchObject({ status: 'caution', context: true })
  })

  it('reports creator holdings and creator selling from trades', () => {
    const trades = [
      { ts: NOW - 30, kind: 'sell' as const, wallet: DEV, usd: 1800, tx: 'a' },
      { ts: NOW - 300, kind: 'buy' as const, wallet: 'X', usd: 200, tx: 'b' },
    ]
    const s = buildScan({ info: info({ developer: DEV, developerPct: 12 }), pools: [pool], trades, now: NOW })
    expect(s.signals.find((x) => x.key === 'creator')).toMatchObject({ status: 'danger', value: '12.0%' })
    expect(s.signals.find((x) => x.key === 'creatorSold')).toMatchObject({ status: 'danger', value: '$1.8K' })
    expect(s.signals.find((x) => x.key === 'flow')?.status).toBe('caution')
  })

  it('keeps unknowns unknown when data is missing', () => {
    const s = buildScan({ info: null, pools: [], trades: [], now: NOW })
    expect(s.danger + s.caution).toBe(0)
    expect(s.unknown).toBeGreaterThanOrEqual(3)
    expect(s.signals.at(-1)?.status).toBe('unknown')
  })

  it('never tells the user what to do', () => {
    const s = buildScan({
      info: info({ mintAuthority: 'yes', developer: DEV, developerPct: 40 }),
      pools: [{ ...pool, liquidityUsd: 100 }],
      trades: [],
      now: NOW,
    })
    for (const x of s.signals)
      expect(`${x.value} ${x.detail}`).not.toMatch(/\b(buy now|sell now|you should|avoid this|safe to buy)\b/i)
  })
})

describe('parsers', () => {
  it('reads token info fields CoinGecko returns', () => {
    const t = parseTokenInfo({
      data: {
        attributes: {
          address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
          symbol: 'Bonk',
          gt_score: 59.34,
          gt_score_details: { pool: 62.857, holders: 75 },
          holders: { count: 1015211, distribution_percentage: { top_10: '40.7724' } },
          mint_authority: 'no',
          freeze_authority: 'no',
          is_honeypot: 'unknown',
          developer_address: DEV,
          developer_holding_percentage: '1.2',
        },
      },
    })
    expect(t).toMatchObject({
      top10Pct: 40.7724,
      holdersCount: 1015211,
      mintAuthority: 'no',
      honeypot: 'unknown',
      developer: DEV,
      developerPct: 1.2,
    })
  })

  it('reads radar pools with their base token', () => {
    const p = parseRadarPools({
      data: [
        {
          attributes: {
            address: 'GjvW8JQSpKG5ogjyD3zozfaeJSShTajS5ZFrexT8L12k',
            name: 'AVA / SOL',
            reserve_in_usd: '911509.7',
            pool_created_at: '2024-11-13T19:03:45Z',
            price_change_percentage: { h1: '-55.0' },
            transactions: { h1: { buys: 10, sells: 5, buyers: 4, sellers: 9 } },
          },
          relationships: {
            base_token: { data: { id: 'solana_DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump' } },
            dex: { data: { id: 'raydium' } },
          },
        },
      ],
      included: [
        {
          id: 'solana_DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump',
          type: 'token',
          attributes: { symbol: 'AVA', name: 'Ava AI', image_url: 'https://x/y.png' },
        },
      ],
    })
    expect(p[0]).toMatchObject({
      symbol: 'AVA',
      mint: 'DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump',
      liquidityUsd: 911509.7,
      dex: 'raydium',
      sellers1h: 9,
    })
    expect(quickFlags(p[0], NOW).map((f) => f.label)).toEqual(['more sellers', '-55% in 1h'])
  })

  it('sorts pools by liquidity and trades newest first', () => {
    const pools = parseTokenPools({
      data: [
        { attributes: { address: '8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF', reserve_in_usd: '10' } },
        { attributes: { address: 'GjvW8JQSpKG5ogjyD3zozfaeJSShTajS5ZFrexT8L12k', reserve_in_usd: '500' } },
      ],
    })
    expect(pools[0].liquidityUsd).toBe(500)
    const trades = parseTrades({
      data: [
        {
          attributes: {
            block_timestamp: '2026-12-07T10:00:00Z',
            kind: 'buy',
            tx_from_address: 'A',
            volume_in_usd: '1',
          },
        },
        {
          attributes: {
            block_timestamp: '2026-12-07T11:00:00Z',
            kind: 'sell',
            tx_from_address: 'B',
            volume_in_usd: '2',
          },
        },
      ],
    })
    expect(trades.map((t) => t.wallet)).toEqual(['B', 'A'])
  })
})

describe('sell-side checks', () => {
  const trade = (i: number, kind: 'buy' | 'sell') => ({
    ts: NOW - i * 30,
    kind,
    wallet: `W${i}`,
    usd: 50,
    tx: `tx${i}`,
  })
  const get = (s: ReturnType<typeof buildScan>, key: string) => s.signals.find((x) => x.key === key)

  it('flags a run of buys with no sales', () => {
    const trades = Array.from({ length: 20 }, (_, i) => trade(i, 'buy'))
    const s = buildScan({ info: info(), pools: [pool], trades, now: NOW })
    expect(get(s, 'sells')).toMatchObject({ status: 'danger', value: '0 of 20' })
  })

  it('notes very few sales, and stays quiet when sales are normal or the sample is small', () => {
    const few = Array.from({ length: 20 }, (_, i) => trade(i, i === 0 ? 'sell' : 'buy'))
    expect(get(buildScan({ info: info(), pools: [pool], trades: few, now: NOW }), 'sells')?.status).toBe('caution')
    const normal = Array.from({ length: 20 }, (_, i) => trade(i, i % 3 ? 'buy' : 'sell'))
    expect(get(buildScan({ info: info(), pools: [pool], trades: normal, now: NOW }), 'sells')).toBeUndefined()
    const small = Array.from({ length: 5 }, (_, i) => trade(i, 'buy'))
    expect(get(buildScan({ info: info(), pools: [pool], trades: small, now: NOW }), 'sells')).toBeUndefined()
  })

  it('always reports the honeypot check and the route back to SOL when known', () => {
    expect(get(buildScan({ info: info(), pools: [pool], trades: [], now: NOW }), 'honeypot')?.status).toBe('unknown')
    expect(
      get(buildScan({ info: info({ honeypot: 'no' }), pools: [pool], trades: [], now: NOW }), 'honeypot')?.status,
    ).toBe('ok')
    const none = buildScan({ info: info(), pools: [pool], trades: [], now: NOW, sellRoute: 'none' })
    expect(get(none, 'sellRoute')).toMatchObject({ status: 'danger', value: 'None found' })
    expect(get(buildScan({ info: info(), pools: [pool], trades: [], now: NOW }), 'sellRoute')).toBeUndefined()
  })

  it('describes bot-like volume: many trades from few wallets with matched buy and sell', () => {
    const bots = Array.from({ length: 100 }, (_, i) => ({ ...trade(i, i % 2 ? 'buy' : 'sell'), wallet: `B${i % 5}` }))
    expect(get(buildScan({ info: info(), pools: [pool], trades: bots, now: NOW }), 'wash')).toMatchObject({
      status: 'danger',
      value: '5 wallets · 100 trades',
    })
    const crowd = Array.from({ length: 100 }, (_, i) => ({ ...trade(i, i % 3 ? 'buy' : 'sell'), usd: 10 + i }))
    expect(get(buildScan({ info: info(), pools: [pool], trades: crowd, now: NOW }), 'wash')).toBeUndefined()
  })

  it('judges concentration on real wallets when pool accounts are known', () => {
    const s = buildScan({
      info: info({ top10Pct: 96 }),
      pools: [pool],
      trades: [],
      now: NOW,
      holders: {
        realTop10Pct: 22,
        real: [],
        excluded: [{ rank: 1, address: 'P', label: null, pct: 74 }],
        excludedPct: 74,
        pnl: null,
      },
    })
    expect(get(s, 'top10')).toMatchObject({ label: 'Top 10 real wallets', value: '22.0%', status: 'ok' })
    expect(get(s, 'top10')?.detail).toContain('top 10 with them: 96.0%')
  })

  it('prefers the on-chain mint account for authorities', () => {
    const m = {
      program: 'spl-token' as const,
      mintAuthority: true,
      freezeAuthority: false,
      permanentDelegate: null,
      transferFeeBps: 0,
      transferHook: null,
      pausable: false,
      paused: false,
      nonTransferable: false,
      defaultFrozen: false,
      metadataMutable: null,
    }
    const s = buildScan({ info: info({ mintAuthority: 'no' }), pools: [pool], trades: [], now: NOW, mintAccount: m })
    expect(get(s, 'mint')?.status).toBe('danger')
    expect(get(s, 'extensions')?.status).toBe('ok')
  })

  it('caps top-10 concentration at caution for old, deep pools only', () => {
    const old = { ...pool, liquidityUsd: 5_000_000, createdAt: NOW - 86400 * 222 }
    const top = (pools: (typeof pool)[]) =>
      buildScan({ info: info({ top10Pct: 82.6 }), pools, trades: [], now: NOW }).signals.find((x) => x.key === 'top10')
    expect(top([old])?.status).toBe('caution')
    expect(top([old])?.detail).toMatch(/treasury/)
    expect(top([pool])?.status).toBe('danger')
  })

  it('leaves age out of the quick flags on the New filter', () => {
    const young = {
      ...pool,
      createdAt: NOW - 1800,
      liquidityUsd: 200_000,
      buyers1h: 50,
      sellers1h: 40,
      change1h: 5,
    } as any
    expect(quickFlags(young, NOW).map((f) => f.label)).toEqual(['under 1h old'])
    expect(quickFlags(young, NOW, true)).toEqual([])
  })

  it('reads a $0 reserve as missing data and flags inflated volume', () => {
    const p = { ...pool, createdAt: NOW - 86400 * 3, change1h: 1 } as any
    expect(quickFlags({ ...p, liquidityUsd: 0, buyers1h: 300, sellers1h: 200 }, NOW)[0]).toEqual({
      label: 'no liquidity data',
      status: 'unknown',
    })
    const inflated = quickFlags({ ...p, liquidityUsd: 150_000, volume1h: 5_900_000, buyers1h: 22, sellers1h: 21 }, NOW)
    expect(inflated.map((f) => f.label)).toContain('volume looks inflated')
  })

  it('says when a token is not the one listed on CoinGecko under its name', () => {
    const tok = (mint: string, createdAt: number, coingeckoId: string | null = null) => ({
      mint,
      symbol: 'RUMORS',
      coingeckoId,
      createdAt,
      liquidityUsd: 1,
    })
    const verdict = {
      symbol: 'RUMORS',
      tokens: [tok('ORIGxxxxxxxx1111', NOW - 9e5, 'rumors'), tok('COPYxxxxxxxx2222', NOW - 3600)],
      original: tok('ORIGxxxxxxxx1111', NOW - 9e5, 'rumors'),
      reason: 'listed on CoinGecko',
    }
    const s = buildScan({
      info: info(),
      pools: [pool],
      trades: [],
      now: NOW,
      name: { mint: 'COPYxxxxxxxx2222', verdict },
    })
    expect(s.signals.find((x) => x.key === 'copycat')).toMatchObject({ status: 'caution', value: 'Not the listed one' })
    const o = buildScan({
      info: info(),
      pools: [pool],
      trades: [],
      now: NOW,
      name: { mint: 'ORIGxxxxxxxx1111', verdict },
    })
    expect(o.signals.find((x) => x.key === 'copycat')).toMatchObject({ status: 'ok', value: 'Listed one' })
  })
})
