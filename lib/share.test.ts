import { describe, expect, it } from 'vitest'
import type { Scan, Signal } from '@/lib/scan'
import { buildShareText } from '@/lib/share'

const sig = (key: string, label: string, status: Signal['status'], value: string): Signal => ({
  key,
  label,
  status,
  value,
  detail: '',
  source: '',
})
const scan = (signals: Signal[]): Scan => ({ signals, danger: 0, caution: 0, ok: 0, unknown: 0, headline: '' })

describe('share text', () => {
  it('lists findings by severity with the time and sources', () => {
    const text = buildShareText({
      symbol: 'ANTS',
      name: 'Antseed',
      mint: 'pcqU6Dx9',
      priceUsd: 0.0000953,
      liquidityUsd: 154_400,
      scan: scan([
        sig('age', 'Pool age', 'danger', '46m'),
        sig('creator', 'Creator wallet', 'caution', '7.2%'),
        sig('mint', 'Mint authority', 'ok', 'Revoked'),
        sig('metadata', 'Metadata', 'unknown', 'Changeable'),
      ]),
      bots: { status: 'danger', top5Share: 0.72, trades: 300 } as any,
      exit: { roundTripPct: -7.24 } as any,
      now: Date.parse('2026-12-08T17:42:00Z') / 1000,
    })
    expect(text).toContain('ANTS (Antseed) · Long-Tail Radar scan')
    expect(text).toContain('Red flags: Pool age 46m')
    expect(text).toContain('Caution: Creator wallet 7.2%')
    expect(text).toContain('Clear: Mint authority Revoked')
    expect(text).toContain('Round trip (0.1 SOL in and out): −7.2%')
    expect(text).toContain('Top 5 wallets made 72% of the last 300 trades')
    expect(text).toContain('Checked 2026-12-08 17:42 UTC')
    expect(text).toContain('Data by CoinGecko API')
    expect(text).not.toContain('Metadata')
    expect(text).not.toMatch(/\n\n\n/)
  })

  it('says so when nothing is red', () => {
    const text = buildShareText({
      symbol: 'X',
      mint: 'M',
      priceUsd: 1,
      liquidityUsd: 1,
      scan: scan([]),
      bots: null,
      exit: null,
      now: 0,
    })
    expect(text).toContain('Red flags: none found')
  })
})
