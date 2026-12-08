import { describe, expect, it } from 'vitest'
import { price, usd } from '@/lib/format'

describe('format', () => {
  it('writes tiny prices with subscript zeros', () => {
    expect(price(0.0000953)).toBe('$0.0₄953')
    expect(price(1e-9)).toBe('$0.0₈100')
    expect(price(0.00482)).toBe('$0.00482')
    expect(price(2.5)).toBe('$2.5')
  })

  it('keeps USD amounts tidy', () => {
    expect(usd(0)).toBe('$0')
    expect(usd(0.0006)).toBe('<$1')
    expect(usd(999.6)).toBe('$1.0K')
    expect(usd(154_400)).toBe('$154.4K')
  })
})
