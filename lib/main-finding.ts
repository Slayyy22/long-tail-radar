import type { Scan, Signal, Status } from '@/lib/scan'

/**
 * The single most important fact of a scan, for the big panel above the token tabs:
 * a number, what it is in plain words, and (where it is a share) a bar to the real value.
 * Picks the worst finding; with none, says how many checks came back clear. Never advice.
 */

export interface MainFinding {
  status: Status
  /** The big number or word, e.g. "61%", "−18.4%", "46m". */
  big: string
  /** The sentence the number belongs to, e.g. "of supply is held by the top 10 wallets." */
  text: string
  detail: string
  source: string
  /** 0–100 when the value is a share worth drawing as a bar; null otherwise. */
  bar: number | null
}

const pctOf = (v: string) => {
  const m = v.match(/-?−?(\d+(?:\.\d+)?)%/)
  return m ? Math.min(100, Number(m[1])) : null
}

type Phrase = (s: Signal) => { big: string; text: string; bar: number | null }

// How each finding reads as a headline. Ordered by how much it matters to someone holding the token.
const PHRASES: [string, Phrase][] = [
  [
    'honeypot',
    () => ({ big: 'Trap', text: 'flag: this token was marked as one you can buy but may not sell.', bar: null }),
  ],
  ['nonTransferable', () => ({ big: 'Locked', text: 'this token cannot be transferred or sold.', bar: null })],
  ['paused', () => ({ big: 'Paused', text: 'all transfers of this token are switched off right now.', bar: null })],
  ['defaultFrozen', () => ({ big: 'Frozen', text: 'new holders start with their tokens locked.', bar: null })],
  ['sellRoute', () => ({ big: 'No exit', text: 'Jupiter found no way to swap this token back to SOL.', bar: null })],
  [
    'delegate',
    () => ({ big: 'Delegate', text: 'one account can move or burn tokens in any wallet, yours included.', bar: null }),
  ],
  [
    'transferFee',
    (s) => ({ big: s.value, text: 'fee is taken on every buy, sell and transfer.', bar: pctOf(s.value) }),
  ],
  ['sells', (s) => ({ big: s.value, text: 'recent trades were sales: hardly anyone is selling.', bar: null })],
  ['mint', () => ({ big: 'Mintable', text: 'someone can still print more of this token.', bar: null })],
  ['freeze', () => ({ big: 'Freezable', text: 'someone can freeze holders’ tokens.', bar: null })],
  ['creatorSold', (s) => ({ big: s.value, text: 'sold by the creator wallet in recent trades.', bar: null })],
  ['top10', (s) => ({ big: s.value, text: 'of supply is held by the top 10 wallets.', bar: pctOf(s.value) })],
  ['roundTrip', (s) => ({ big: s.value, text: 'lost on an instant buy and sell of 0.1 SOL.', bar: pctOf(s.value) })],
  ['creator', (s) => ({ big: s.value, text: 'of supply is still held by the creator.', bar: pctOf(s.value) })],
  ['liquidity', (s) => ({ big: s.value, text: 'is all the money in the trading pool.', bar: null })],
  ['age', (s) => ({ big: s.value, text: 'is how long this pool has been trading.', bar: null })],
  ['early', (s) => ({ big: s.value.split(' sold')[0], text: 'first-minute buyers have already sold out.', bar: null })],
  [
    'holderPnl',
    (s) => ({
      big: s.value.replace(' up 100%+', ''),
      text: 'of the biggest holders are up more than 100%.',
      bar: null,
    }),
  ],
  [
    'wash',
    (s) => ({
      big: s.value.split(' · ')[0],
      text: `made the last ${s.value.split(' · ')[1] ?? 'trades'}, in a pattern bots leave.`,
      bar: null,
    }),
  ],
  ['fdvLp', (s) => ({ big: s.value, text: 'market value per dollar of pool liquidity.', bar: null })],
  ['transferHook', () => ({ big: 'Hook', text: 'a custom program runs on every transfer.', bar: null })],
  ['feeAuthority', () => ({ big: 'Fee', text: 'can be switched on later by an authority.', bar: null })],
  ['hookAuthority', () => ({ big: 'Hook', text: 'can be added later by an authority.', bar: null })],
  ['pausable', () => ({ big: 'Pausable', text: 'an authority can switch transfers off.', bar: null })],
  ['flow', (s) => ({ big: s.value.split(' · ')[1] ?? s.value, text: 'flowed out in recent trades.', bar: null })],
  [
    'gt',
    (s) => ({
      big: s.value.replace('/100', ''),
      text: 'is the CoinGecko GT score (out of 100).',
      bar: Number(s.value.replace('/100', '')) || null,
    }),
  ],
  ['copycat', () => ({ big: 'Same name', text: 'as other tokens: check you have the right address.', bar: null })],
]

export function mainFinding(scan: Scan): MainFinding | null {
  if (!scan.signals.length) return null
  for (const level of ['danger', 'caution'] as Status[]) {
    for (const [key, phrase] of PHRASES) {
      const s = scan.signals.find((x) => x.key === key && x.status === level && !x.context)
      if (s) return { status: level, ...phrase(s), detail: s.detail, source: s.source }
    }
  }
  const clear = scan.signals.filter((x) => x.status === 'ok').length
  return {
    status: 'unknown',
    big: String(clear),
    text: `of ${scan.signals.length} checks came back clear. Nothing stood out.`,
    detail: 'No check raised a warning. That is not a guarantee: new tokens can still lose value quickly.',
    source: 'All checks on this screen',
    bar: null,
  }
}
