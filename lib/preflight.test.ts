import { describe, expect, it } from 'vitest'
import { evidenceTag, preflightCells, sellWarning } from '@/lib/preflight'
import type { Signal } from '@/lib/scan'

const sig = (key: string, status: Signal['status'], value = 'v', source = 'CoinGecko token info'): Signal => ({
  key,
  label: key,
  status,
  value,
  detail: '',
  source,
})

describe('preflight cells', () => {
  it('always returns six cells, missing data as grey dashes', () => {
    const cells = preflightCells([])
    expect(cells).toHaveLength(6)
    expect(cells.every((c) => c.value === '—' && c.status === 'unknown')).toBe(true)
  })

  it('puts every control in one cell, worst first', () => {
    const on = preflightCells([sig('mint', 'danger', 'Active'), sig('freeze', 'ok', 'Revoked')])
    expect(on.find((c) => c.key === 'authority')).toMatchObject({ label: 'Controls', value: 'MINT', status: 'danger' })
    const off = preflightCells([sig('mint', 'ok'), sig('freeze', 'ok')])
    expect(off.find((c) => c.key === 'authority')).toMatchObject({ value: 'NONE', status: 'ok' })
    const half = preflightCells([sig('mint', 'ok'), sig('freeze', 'unknown')])
    expect(half.find((c) => c.key === 'authority')).toMatchObject({ value: 'PARTIAL', status: 'caution' })
  })

  it('never shows "none" when a Token-2022 control is set', () => {
    const cells = preflightCells([
      sig('mint', 'ok'),
      sig('freeze', 'ok'),
      sig('pausable', 'caution', 'Yes'),
      sig('delegate', 'danger', 'Set'),
      sig('transferFee', 'caution', '5%'),
    ])
    expect(cells.find((c) => c.key === 'authority')).toMatchObject({ value: 'DELEGATE+FEE 5% +1', status: 'danger' })
  })

  it('never shows unknown as green and puts the worst first', () => {
    const cells = preflightCells([
      sig('top10', 'unknown', 'Unknown'),
      sig('liquidity', 'danger', '$2K'),
      sig('gt', 'ok', '72/100'),
    ])
    expect(cells[0]).toMatchObject({ key: 'liquidity', status: 'danger' })
    expect(cells.find((c) => c.key === 'holders')).toMatchObject({ value: '—', status: 'unknown' })
    expect(cells.find((c) => c.key === 'gt')?.value).toBe('72')
  })

  it('tags facts by what they mean', () => {
    expect(evidenceTag(sig('top10', 'danger'))).toBe('critical')
    expect(evidenceTag(sig('flow', 'caution'))).toBe('caution')
    expect(evidenceTag(sig('top10', 'ok'))).toBe('clear')
    expect(evidenceTag(sig('top10', 'unknown'))).toBe('unavailable')
  })

  it('raises a sell warning; a honeypot flag is a selling problem, not a control', () => {
    expect(sellWarning([sig('top10', 'danger')])).toBeNull()
    expect(sellWarning([sig('sells', 'danger', '0 of 20'), sig('honeypot', 'ok')])?.key).toBe('sells')
    expect(sellWarning([sig('honeypot', 'danger', 'Flagged')])?.key).toBe('honeypot')
  })

  it('lists context cells after real flags and clear cells', () => {
    const cells = preflightCells([
      { ...sig('age', 'caution', '2h'), context: true },
      sig('top10', 'caution', '35%'),
      sig('liquidity', 'ok', '$59K'),
    ])
    expect(cells.map((c) => c.key).slice(0, 3)).toEqual(['holders', 'liquidity', 'age'])
  })
})
