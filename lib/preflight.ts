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
  /** A stage fact (young pool, score): coloured, but listed after the real flags. */
  context?: boolean
}

const NO_DATA = '—'

const pick = (signals: Signal[], key: string) => signals.find((s) => s.key === key)

const cell = (key: string, label: string, s: Signal | undefined, value?: (s: Signal) => string): Cell =>
  !s || s.status === 'unknown'
    ? { key, label, value: NO_DATA, status: 'unknown' }
    : { key, label, value: value ? value(s) : s.value, status: s.status, context: s.context }

const worse = (a: Status, b: Status): Status => {
  const rank: Record<Status, number> = { danger: 0, caution: 1, ok: 2, unknown: 3 }
  return rank[a] <= rank[b] ? a : b
}

/**
 * Everything a token's creator (or another authority) can still do to holders, in one cell: print more,
 * freeze wallets, take tokens, charge or switch on fees, run transfer code, pause or lock transfers.
 * Short names for the cell, worst first; the full wording stays in the evidence list.
 */
const CONTROL_LABEL: Record<string, (s: Signal) => string> = {
  nonTransferable: () => 'LOCKED',
  defaultFrozen: () => 'FROZEN',
  paused: () => 'PAUSED',
  delegate: () => 'DELEGATE',
  transferFee: (s) => `FEE ${s.value}`,
  mint: () => 'MINT',
  freeze: () => 'FREEZE',
  transferHook: () => 'HOOK',
  pausable: () => 'PAUSABLE',
  feeAuthority: () => 'FEE SWITCH',
  hookAuthority: () => 'HOOK SWITCH',
}

export function controlsCell(signals: Signal[]): Cell {
  const NONE: Cell = { key: 'authority', label: 'Controls', value: NO_DATA, status: 'unknown' }
  const mint = pick(signals, 'mint')
  const freeze = pick(signals, 'freeze')
  const base = [mint, freeze].filter((x): x is Signal => !!x)
  const known = base.filter((x) => x.status !== 'unknown')
  const active = Object.keys(CONTROL_LABEL)
    .map((k) => pick(signals, k))
    .filter((x): x is Signal => !!x && (x.status === 'danger' || x.status === 'caution'))
    .sort((a, b) => (a.status === 'danger' ? 0 : 1) - (b.status === 'danger' ? 0 : 1))
  if (active.length) {
    const names = active.map((x) => CONTROL_LABEL[x.key](x))
    return {
      key: 'authority',
      label: 'Controls',
      value: names.length > 2 ? `${names.slice(0, 2).join('+')} +${names.length - 2}` : names.join('+'),
      status: active.some((x) => x.status === 'danger') ? 'danger' : 'caution',
    }
  }
  if (!known.length) return NONE
  // Mint and freeze both revoked and no other control found: nobody can interfere.
  if (known.length === 2) return { key: 'authority', label: 'Controls', value: 'NONE', status: 'ok' }
  return { key: 'authority', label: 'Controls', value: 'PARTIAL', status: 'caution' }
}

/** Real flags first (red, amber), then clear, then context, then no data. */
const cellRank = (c: Cell) =>
  c.status === 'unknown' ? 4 : c.context ? 3 : ({ danger: 0, caution: 1, ok: 2 } as Record<string, number>)[c.status]

export function preflightCells(signals: Signal[]): Cell[] {
  const authority = controlsCell(signals)
  return [
    authority,
    cell('holders', 'Top 10', pick(signals, 'top10')),
    cell('creator', 'Creator', pick(signals, 'creator')),
    cell('liquidity', 'Liquidity', pick(signals, 'liquidity')),
    cell('age', 'Pool age', pick(signals, 'age')),
    cell('gt', 'GT score', pick(signals, 'gt'), (s) => s.value.replace('/100', '')),
  ].sort((a, b) => cellRank(a) - cellRank(b))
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
