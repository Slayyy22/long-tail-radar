import { controlsCell } from '@/lib/preflight'
import type { Signal, Status } from '@/lib/scan'

/**
 * The token screen's default view: eight plain questions a beginner asks before buying, each answered
 * from the scan's signals. Every signal still exists in the full evidence list behind "Details".
 *
 * A row's colour comes only from real flags. Context (a young pool, a low score, early profit-taking)
 * is shown in neutral grey: it describes the token's stage, it is not a warning.
 */
export type RowTone = Status | 'context'

export interface ChecklistRow {
  key: string
  question: string
  tone: RowTone
  /** Short answer on the right, e.g. "Yes · −1.9% round trip". */
  answer: string
  /** One plain sentence under the question. */
  why: string
  /** The checks behind the answer, for the expanded view. */
  signals: Signal[]
}

const RANK: Record<Status, number> = { danger: 0, caution: 1, ok: 2, unknown: 3 }

function tone(signals: Signal[]): RowTone {
  const flags = signals.filter((s) => !s.context && s.status !== 'unknown')
  if (flags.length) return flags.reduce((w, s) => (RANK[s.status] < RANK[w] ? s.status : w), 'ok' as Status)
  if (signals.some((s) => s.context)) return 'context'
  return 'unknown'
}

/** The most serious real flag in a group, if any. */
const worstFlag = (signals: Signal[]) =>
  signals
    .filter((s) => !s.context && (s.status === 'danger' || s.status === 'caution'))
    .sort((a, b) => RANK[a.status] - RANK[b.status])[0]

export function buildChecklist(all: Signal[]): ChecklistRow[] {
  const get = (...keys: string[]) => keys.map((k) => all.find((s) => s.key === k)).filter((x): x is Signal => !!x)
  const one = (k: string) => all.find((s) => s.key === k)
  const rows: ChecklistRow[] = []

  // 1. Can you sell?
  {
    const sig = get('honeypot', 'nonTransferable', 'paused', 'defaultFrozen', 'sellRoute', 'sells', 'roundTrip')
    const w = worstFlag(sig)
    const rt = one('roundTrip')
    rows.push({
      key: 'sell',
      question: 'Can you sell?',
      tone: tone(sig),
      answer: w
        ? w.status === 'danger'
          ? 'Maybe not'
          : 'Costly'
        : rt
          ? `Yes · ${rt.value} round trip`
          : one('sellRoute')?.status === 'ok'
            ? 'Yes, route found'
            : 'Not checked',
      why: w
        ? w.detail
        : rt
          ? 'Jupiter can swap it back to SOL. The round trip is what a quick buy and sell would cost you.'
          : 'Whether a sale back to SOL works, from Jupiter quotes.',
      signals: sig,
    })
  }

  // 2. Special controls?
  {
    const keys = [
      'mint',
      'freeze',
      'delegate',
      'transferFee',
      'feeAuthority',
      'transferHook',
      'hookAuthority',
      'pausable',
    ]
    const sig = get(...keys)
    const cell = controlsCell(all)
    rows.push({
      key: 'controls',
      question: 'Special controls?',
      tone: cell.status === 'unknown' ? 'unknown' : cell.status,
      answer: cell.value === 'NONE' ? 'None' : cell.value === '—' ? 'No data' : cell.value,
      why:
        cell.value === 'NONE'
          ? 'Nobody can print more, freeze wallets, take tokens or charge fees.'
          : cell.status === 'unknown'
            ? 'Could not read the token’s settings on Solana.'
            : (worstFlag(sig)?.detail ?? 'Some settings could not be read.'),
      signals: sig,
    })
  }

  // 3. Who owns it?
  {
    const sig = get('top10', 'creator', 'holderPnl')
    const top = one('top10')
    const creator = one('creator')
    const w = worstFlag(sig)
    rows.push({
      key: 'owners',
      question: 'Who owns it?',
      tone: tone(sig),
      answer: top && top.status !== 'unknown' ? `Top 10 hold ${top.value}` : 'No data',
      why: w
        ? w.detail
        : [
            top && top.status !== 'unknown' ? 'Ownership is spread out.' : '',
            creator && creator.status !== 'unknown' ? `The creator holds ${creator.value}.` : '',
          ]
            .filter(Boolean)
            .join(' ') || 'Holder data is not available yet.',
      signals: sig,
    })
  }

  // 4. Money in the pool
  {
    const sig = get('liquidity', 'fdvLp', 'launchpad')
    const liq = one('liquidity')
    const w = worstFlag(sig)
    rows.push({
      key: 'pool',
      question: 'Money in the pool',
      tone: tone(sig),
      answer: liq?.value ?? 'No data',
      why: w
        ? w.detail
        : liq?.status === 'ok'
          ? 'Enough to buy and sell small amounts without moving the price much.'
          : (liq?.detail ?? 'No pool found.'),
      signals: sig,
    })
  }

  // 5. Is the activity real?
  {
    const sig = get('wash', 'flow')
    const wash = one('wash')
    rows.push({
      key: 'activity',
      question: 'Is the activity real?',
      tone: wash ? wash.status : sig.length ? 'ok' : 'unknown',
      answer: wash ? 'Bot-like' : sig.length ? 'Looks organic' : 'No trades yet',
      why: wash
        ? wash.detail
        : sig.length
          ? 'Recent trades come from many different wallets, not a few repeating ones.'
          : 'No recent trades to judge.',
      signals: sig,
    })
  }

  // 6. Is the creator selling?
  {
    const sig = get('creatorSold', 'early')
    const sold = one('creatorSold')
    const creator = one('creator')
    rows.push({
      key: 'creatorSells',
      question: 'Is the creator selling?',
      tone: sold ? sold.status : creator && creator.status !== 'unknown' ? 'ok' : 'unknown',
      answer: sold
        ? `Sold ${sold.value}`
        : creator && creator.status !== 'unknown'
          ? 'No sales seen'
          : 'Creator unknown',
      why: sold
        ? sold.detail
        : creator && creator.status !== 'unknown'
          ? 'The creator wallet made no sales in the recent trades.'
          : 'CoinGecko does not name a creator wallet for this token.',
      signals: sig,
    })
  }

  // 7. Is this the real one?
  {
    const c = one('copycat')
    rows.push({
      key: 'real',
      question: 'Is this the real one?',
      tone: !c ? 'ok' : c.context ? 'context' : c.status,
      answer: !c
        ? 'Unique name'
        : c.value === 'Listed one'
          ? 'Yes, CoinGecko-listed'
          : c.value === 'Not the listed one'
            ? 'Not the listed one'
            : `${c.value} share the name`,
      why: c ? c.detail : 'No other Solana token uses this name.',
      signals: c ? [c] : [],
    })
  }

  // 8. Age / stage: context only, never a warning colour.
  {
    const sig = get('age', 'gt', 'launchpad')
    const age = one('age')
    const gt = one('gt')
    rows.push({
      key: 'stage',
      question: 'Age and stage',
      tone: sig.length ? 'context' : 'unknown',
      answer:
        [age ? `${age.value} old` : '', gt ? `GT ${gt.value.replace('/100', '')}` : ''].filter(Boolean).join(' · ') ||
        'No data',
      why: 'New tokens are riskier by nature: prices swing hard in the first hours and days.',
      signals: sig,
    })
  }

  return rows
}
