import { describe, expect, it } from 'vitest'
import { buildChecklist } from '@/lib/checklist'
import type { Signal } from '@/lib/scan'

const sig = (key: string, status: Signal['status'], value = 'v', context = false): Signal => ({
  key,
  label: key,
  status,
  value,
  detail: `${key} detail`,
  source: 's',
  context,
})

describe('beginner checklist', () => {
  it('always asks the same eight questions in the same order', () => {
    const rows = buildChecklist([])
    expect(rows.map((r) => r.key)).toEqual([
      'sell',
      'controls',
      'owners',
      'pool',
      'activity',
      'creatorSells',
      'real',
      'stage',
    ])
  })

  it('answers a clean token plainly', () => {
    const rows = buildChecklist([
      sig('sellRoute', 'ok'),
      sig('roundTrip', 'ok', '−1.9%'),
      sig('mint', 'ok'),
      sig('freeze', 'ok'),
      sig('top10', 'ok', '21.1%'),
      sig('creator', 'ok', '0.0%'),
      sig('liquidity', 'ok', '$59.0K'),
      sig('flow', 'ok', '$1K in · $1K out', true),
      sig('age', 'caution', '2h', true),
      sig('gt', 'ok', '77/100', true),
    ])
    const by = Object.fromEntries(rows.map((r) => [r.key, r]))
    expect(by.sell).toMatchObject({ tone: 'ok', answer: 'Yes · −1.9% round trip' })
    expect(by.controls).toMatchObject({ tone: 'ok', answer: 'None' })
    expect(by.owners).toMatchObject({ tone: 'ok', answer: 'Top 10 hold 21.1%' })
    expect(by.activity).toMatchObject({ tone: 'ok', answer: 'Looks organic' })
    expect(by.creatorSells).toMatchObject({ tone: 'ok', answer: 'No sales seen' })
    expect(by.real).toMatchObject({ tone: 'ok', answer: 'Unique name' })
    // A young pool is context: neutral, never amber.
    expect(by.stage).toMatchObject({ tone: 'context', answer: '2h old · GT 77' })
  })

  it('surfaces the worst problem in each row', () => {
    const rows = buildChecklist([
      sig('honeypot', 'danger', 'Flagged'),
      sig('roundTrip', 'caution', '−8.0%'),
      sig('delegate', 'danger', 'Set'),
      sig('creatorSold', 'danger', '$1.8K'),
      sig('wash', 'caution', '4 wallets · 300 trades'),
    ])
    const by = Object.fromEntries(rows.map((r) => [r.key, r]))
    expect(by.sell).toMatchObject({ tone: 'danger', answer: 'Maybe not', why: 'honeypot detail' })
    expect(by.controls).toMatchObject({ tone: 'danger', answer: 'DELEGATE' })
    expect(by.creatorSells).toMatchObject({ tone: 'danger', answer: 'Sold $1.8K' })
    expect(by.activity).toMatchObject({ tone: 'caution', answer: 'Bot-like' })
  })
})
