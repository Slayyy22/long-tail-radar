import type { TagKind } from '@/components/ui'
import type { Signal, Status } from '@/lib/scan'

/**
 * The six Pre-Flight cells at the top of the token screen: a quick summary, not every check.
 * Missing data is shown as "—" in grey, never as green.
 */
export interface Cell {
  key: string
  label: string
  value: string
  status: Status
}

const NO_DATA = '—'

const pick = (signals: Signal[], key: string) => signals.find((s) => s.key === key)

const cell = (key: string, label: string, s: Signal | undefined, value?: (s: Signal) => string): Cell =>
  !s || s.status === 'unknown'
    ? { key, label, value: NO_DATA, status: 'unknown' }
    : { key, label, value: value ? value(s) : s.value, status: s.status }

const worse = (a: Status, b: Status): Status => {
  const rank: Record<Status, number> = { danger: 0, caution: 1, ok: 2, unknown: 3 }
  return rank[a] <= rank[b] ? a : b
}

export function preflightCells(signals: Signal[]): Cell[] {
  const mint = pick(signals, 'mint')
  const freeze = pick(signals, 'freeze')
  let authority: Cell
  if (!mint && !freeze) authority = { key: 'authority', label: 'Authority', value: NO_DATA, status: 'unknown' }
  else {
    const st = [mint?.status, freeze?.status].filter((x): x is Status => !!x)
    const known: Status[] = st.filter((x) => x !== 'unknown')
    if (!known.length) authority = { key: 'authority', label: 'Authority', value: NO_DATA, status: 'unknown' }
    else {
      const status = known.reduce(worse)
      const active = [mint?.status === 'danger' ? 'MINT' : '', freeze?.status === 'danger' ? 'FREEZE' : ''].filter(
        Boolean,
      )
      authority = {
        key: 'authority',
        label: 'Authority',
        value: active.length ? `${active.join('+')} ON` : known.length < st.length ? 'PARTIAL' : 'REVOKED',
        status: status === 'ok' && known.length < st.length ? 'caution' : status,
      }
    }
  }

  const honeypot = pick(signals, 'honeypot')
  if (honeypot?.status === 'danger')
    authority = { key: 'authority', label: 'Authority', value: 'HONEYPOT', status: 'danger' }

  return [
    authority,
    cell('holders', 'Top 10', pick(signals, 'top10')),
    cell('creator', 'Creator', pick(signals, 'creator')),
    cell('liquidity', 'Liquidity', pick(signals, 'liquidity')),
    cell('age', 'Pool age', pick(signals, 'age')),
    cell('gt', 'GT score', pick(signals, 'gt'), (s) => s.value.replace('/100', '')),
  ].sort((a, b) => {
    const rank: Record<Status, number> = { danger: 0, caution: 1, ok: 2, unknown: 3 }
    return rank[a.status] - rank[b.status]
  })
}

/** The tag on an evidence card says what the fact means: red flag, caution, clear, or no data. */
export function evidenceTag(s: Signal): TagKind {
  if (INFO_KEYS.includes(s.key) && s.status === 'unknown') return 'info'
  if (s.status === 'danger') return 'critical'
  if (s.status === 'caution') return 'caution'
  if (s.status === 'unknown') return 'unavailable'
  return 'clear'
}

const SELL_KEYS = ['honeypot', 'nonTransferable', 'paused', 'defaultFrozen', 'sellRoute', 'sells']
const INFO_KEYS = ['metadata', 'launchpad']

/** The strongest sign that selling may not work, for a banner above the Pre-Flight grid. */
export function sellWarning(signals: Signal[]): Signal | null {
  for (const k of SELL_KEYS) {
    const s = signals.find((x) => x.key === k && x.status === 'danger')
    if (s) return s
  }
  return null
}
