import { describe, expect, it } from 'vitest'
import { withRecent, type RecentScan } from '@/lib/recent'

const r = (mint: string, ts: number): RecentScan => ({ mint, symbol: mint, danger: 0, caution: 0, ts })

describe('recent scans', () => {
  it('puts the latest scan on top without duplicates and keeps at most 15', () => {
    let list: RecentScan[] = []
    for (let i = 0; i < 20; i++) list = withRecent(list, r(`M${i}`, i))
    list = withRecent(list, r('M10', 99))
    expect(list).toHaveLength(15)
    expect(list[0]).toMatchObject({ mint: 'M10', ts: 99 })
    expect(list.filter((x) => x.mint === 'M10')).toHaveLength(1)
  })
})
