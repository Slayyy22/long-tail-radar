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

  it('flags active authorities, concentration, thin and new liquidity, worst first', () => {
    const s = buildScan({
      info: info({ mintAuthority: 'yes', freezeAuthority: 'yes', top10Pct: 72, gtScore: 12 }),
      pools: [{ ...pool, liquidityUsd: 4000, createdAt: NOW - 600 }],
      trades: [],
      now: NOW,
    })
    expect(s.danger).toBe(6)
    expect(s.headline).toBe('6 red flags')
    expect(s.signals.slice(0, 6).every((x) => x.status === 'danger')).toBe(true)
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
