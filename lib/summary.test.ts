import { describe, expect, it } from 'vitest'
import type { Scan, Signal } from '@/lib/scan'
import { buildSummary } from '@/lib/summary'

const sig = (key: string, status: Signal['status'], value = 'v'): Signal => ({
  key,
  label: key,
  status,
  value,
  detail: '',
  source: 's',
})
const scan = (signals: Signal[]): Scan => ({ signals, danger: 0, caution: 0, ok: 0, unknown: 0, headline: '' })

describe('plain-language summary', () => {
  it('explains concerns in everyday words with their numbers, worst first', () => {
    const s = buildSummary(
      scan([sig('sells', 'danger', '0 of 40'), sig('creator', 'caution', '7.2%'), sig('top10', 'danger', '61.0%')]),
    )
    expect(s.concerns.map((c) => c.key)).toEqual(['sells', 'top10', 'creator'])
    expect(s.concerns[1].text).toContain('61.0%')
    expect(s.headline).toBe('2 serious warnings and 1 thing to watch.')
  })

  it('leaves context (young pool, low score) out of the warnings', () => {
    const s = buildSummary(scan([{ ...sig('age', 'caution', '46m'), context: true }, sig('top10', 'caution', '35%')]))
    expect(s.concerns.map((c) => c.key)).toEqual(['top10'])
  })

  it('collects good signs and unknowns as short phrases', () => {
    const s = buildSummary(
      scan([sig('mint', 'ok'), sig('liquidity', 'ok', '$154.4K'), sig('honeypot', 'unknown'), sig('top10', 'unknown')]),
    )
    expect(s.goodSigns).toEqual(['No one can print more', '$154.4K in the trading pool'])
    expect(s.unknowns).toHaveLength(2)
    expect(s.headline).toBe('Nothing stood out in our checks.')
  })

  it('explains the trading pattern and never gives advice', () => {
    const s = buildSummary(scan([sig('mint', 'ok'), sig('wash', 'danger', '4 wallets · 300 trades')]))
    expect(s.concerns[0]).toMatchObject({ key: 'wash', status: 'danger' })
    const all = [s.headline, s.footer, ...s.concerns.map((c) => c.title + c.text), ...s.goodSigns]
      .join(' ')
      .toLowerCase()
    expect(all).not.toMatch(/\b(buy now|sell now|avoid|don't buy|safe to buy)\b/)
  })
})
