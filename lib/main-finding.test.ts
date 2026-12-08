import { describe, expect, it } from 'vitest'
import { mainFinding } from '@/lib/main-finding'
import type { Scan, Signal } from '@/lib/scan'

const sig = (key: string, status: Signal['status'], value: string): Signal => ({
  key,
  label: key,
  status,
  value,
  detail: `d-${key}`,
  source: `s-${key}`,
})
const scan = (signals: Signal[]): Scan => ({ signals, danger: 0, caution: 0, ok: 0, unknown: 0, headline: '' })

describe('main finding', () => {
  it('leads with the worst finding and draws shares as a bar', () => {
    const f = mainFinding(
      scan([sig('creator', 'caution', '7.2%'), sig('top10', 'danger', '61.0%'), sig('age', 'danger', '46m')]),
    )!
    expect(f).toMatchObject({ status: 'danger', big: '61.0%', bar: 61, source: 's-top10' })
    expect(f.text).toContain('top 10 wallets')
  })

  it('puts sell-blocking facts first', () => {
    const f = mainFinding(scan([sig('top10', 'danger', '90%'), sig('honeypot', 'danger', 'Flagged')]))!
    expect(f.big).toBe('Trap')
  })

  it('falls back to cautions, then to a clear count', () => {
    expect(mainFinding(scan([sig('creator', 'caution', '7.2%'), sig('mint', 'ok', 'Revoked')]))!.big).toBe('7.2%')
    const clear = mainFinding(
      scan([sig('mint', 'ok', 'Revoked'), sig('freeze', 'ok', 'Revoked'), sig('gt', 'unknown', '—')]),
    )!
    expect(clear).toMatchObject({ status: 'unknown', big: '2', bar: null })
    expect(mainFinding(scan([]))).toBeNull()
  })
})
