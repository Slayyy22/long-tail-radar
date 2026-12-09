import { BOT_THRESHOLDS, type BotActivity } from '@/lib/bot-activity'
import type { Scan, Signal, Status } from '@/lib/scan'

/**
 * The Summary tab: the scan retold in plain words for someone new to crypto.
 * Each point says what the fact means for a holder, with its number. Never buy / sell / avoid.
 */

export interface SummaryPoint {
  key: string
  status: Status
  title: string
  text: string
}

export interface Summary {
  headline: string
  concerns: SummaryPoint[]
  goodSigns: string[]
  unknowns: string[]
  footer: string
}

type Explain = (s: Signal) => { title: string; text: string }

// What each finding means, in everyday words. Keyed by signal key; the value string carries the number.
const CONCERN: Record<string, Explain> = {
  honeypot: () => ({
    title: 'Flagged as a trap',
    text: 'A safety check marked this token as one you can buy but may not be able to sell.',
  }),
  nonTransferable: () => ({ title: 'Cannot be moved', text: 'This token cannot be sent or sold at all.' }),
  paused: () => ({ title: 'Trading is switched off', text: 'All transfers are paused right now, so nobody can sell.' }),
  defaultFrozen: () => ({
    title: 'Starts locked',
    text: 'New holders start with their tokens locked and need permission to move them.',
  }),
  sellRoute: () => ({
    title: 'No way back to SOL',
    text: 'We could not find any way to swap this token back to SOL.',
  }),
  roundTrip: (s) => ({
    title: `Getting in and out costs ${s.value.replace('−', '')}`,
    text: `If you bought and sold right away, you would lose ${s.value.replace('−', '')} to price impact and fees, even if the price did not move.`,
  }),
  sells: (s) => ({
    title: 'Hardly anyone is selling',
    text: `Only ${s.value} recent trades were sales. Tokens that block selling look exactly like this.`,
  }),
  delegate: () => ({
    title: 'Someone can take tokens from you',
    text: 'One account has the power to move or destroy tokens in any wallet, yours included, without asking.',
  }),
  transferFee: (s) => ({
    title: `Hidden ${s.value} fee`,
    text: `Every buy, sell or transfer quietly costs an extra ${s.value}.`,
  }),
  transferHook: () => ({
    title: 'Extra rules on every transfer',
    text: 'A custom program runs whenever the token moves. It could block or change transfers.',
  }),
  pausable: () => ({ title: 'Trading can be switched off', text: 'Someone can pause all transfers at any time.' }),
  mint: () => ({
    title: 'More can be printed',
    text: 'Someone can still create new tokens. More supply makes every existing token worth less.',
  }),
  freeze: () => ({
    title: 'Wallets can be frozen',
    text: 'Someone can lock holders’ tokens so they cannot sell.',
  }),
  creatorSold: (s) => ({
    title: 'The creator is selling',
    text: `The wallet that made this token sold ${s.value} in recent trades.`,
  }),
  top10: (s) => ({
    title: 'A few wallets own most of it',
    text: `The 10 biggest holders own ${s.value} of all tokens. If some of them sell, the price can drop fast.`,
  }),
  creator: (s) => ({
    title: 'The creator still holds a lot',
    text: `The person who made this token still owns ${s.value}. Selling that much would push the price down.`,
  }),
  liquidity: (s) => ({
    title: 'Little money behind the price',
    text: `Only ${s.value} sits in the trading pool. Even a small sale can move the price a lot, so getting out can cost more than expected.`,
  }),
  age: (s) => ({
    title: 'Brand new',
    text: `Trading started ${s.value} ago. New tokens swing hard, and many lose most of their value in the first days.`,
  }),
  copycat: (s) => ({
    title: 'Probably a copy of another token',
    text: `Another token with the same name is older or listed on CoinGecko. Copies borrow a famous name to catch buyers who do not check the address. ${s.detail}`,
  }),
  wash: () => ({
    title: 'Busy, but from few wallets',
    text: 'A handful of wallets make most of the trades. The activity may look much bigger than real interest.',
  }),
  early: (s) => {
    const [out, , total] = s.value.split(' ')
    return {
      title: 'The first buyers are cashing out',
      text: `${out} of the ${total} wallets that bought in the very first minute have already sold everything. Early buyers selling to later buyers is a common pattern on new tokens.`,
    }
  },
  feeAuthority: () => ({
    title: 'A fee could be added',
    text: 'There is no transfer fee today, but someone can switch one on later.',
  }),
  hookAuthority: () => ({
    title: 'Transfer rules could be added',
    text: 'Someone can still attach a program that runs on every transfer, which could block or change sales.',
  }),
  holderPnl: (s) => ({
    title: 'Big holders are sitting on big gains',
    text: `${s.value.replace(' up 100%+', '')} of the biggest holders have more than doubled their money on paper. That is a lot of tokens that could be sold for profit.`,
  }),
  fdvLp: (s) => ({
    title: 'The price rests on little money',
    text: `The token is valued at ${s.value} the money sitting in its trading pools, so even modest selling can move the price a lot.`,
  }),
  flow: () => ({
    title: 'More money leaving than arriving',
    text: 'In recent trades, people sold clearly more than they bought.',
  }),
  gt: (s) => ({
    title: 'Low CoinGecko score',
    text: `CoinGecko rates this token ${s.value} on its own quality score.`,
  }),
}

// Short phrases for checks that came back fine.
const GOOD: Record<string, (s: Signal) => string> = {
  mint: () => 'No one can print more',
  freeze: () => 'Wallets can’t be frozen',
  honeypot: () => 'Not flagged as a trap',
  sellRoute: () => 'Can be swapped back to SOL',
  roundTrip: (s) => `Getting in and out costs only ${s.value.replace('−', '')}`,
  extensions: () => 'No hidden fees or special controls',
  liquidity: (s) => `${s.value} in the trading pool`,
  age: (s) => `Trading for ${s.value}`,
  top10: () => 'Ownership is spread out',
  creator: () => 'The creator holds little',
  flow: () => 'Buying and selling look balanced',
  fdvLp: () => 'Plenty of pool money for its valuation',
  holderPnl: () => 'Few big holders are sitting on large gains',
  launchpad: () => 'Graduated from its launchpad to an open pool',
  gt: (s) => `CoinGecko score ${s.value}`,
}

const UNKNOWN: Record<string, string> = {
  mint: 'whether more tokens can be printed',
  freeze: 'whether wallets can be frozen',
  honeypot: 'a trap check (not reported for this token)',
  top10: 'how ownership is spread',
  creator: 'how much the creator holds',
  liquidity: 'how much money is in the pool',
}

const order: Record<Status, number> = { danger: 0, caution: 1, ok: 2, unknown: 3 }

export function buildSummary(scan: Scan, bots: BotActivity | null): Summary {
  const concerns: SummaryPoint[] = []
  const goodSigns: string[] = []
  const unknowns: string[] = []

  for (const s of scan.signals) {
    if (s.status === 'danger' || s.status === 'caution') {
      const ex = CONCERN[s.key]
      if (ex) concerns.push({ key: s.key, status: s.status, ...ex(s) })
    } else if (s.status === 'ok') {
      const g = GOOD[s.key]
      if (g) goodSigns.push(g(s))
    } else if (UNKNOWN[s.key]) unknowns.push(UNKNOWN[s.key])
  }

  // Bot activity adds one plain point when the pattern is strong and the scan did not already say it.
  if (bots && (bots.status === 'danger' || bots.status === 'caution') && !concerns.some((c) => c.key === 'wash')) {
    concerns.push({
      key: 'bots',
      status: bots.status,
      title: 'Busy, but from few wallets',
      text:
        bots.top5Share >= BOT_THRESHOLDS.top5Share.caution
          ? `Just 5 wallets made ${Math.round(bots.top5Share * 100)}% of the last ${bots.trades} trades. The activity may look much bigger than real interest.`
          : `${Math.round(bots.repeatedSizeShare * 100)}% of the last ${bots.trades} trades repeat the exact same dollar size, which is how automated trading usually looks.`,
    })
  }
  concerns.sort((a, b) => order[a.status] - order[b.status])

  const red = concerns.filter((c) => c.status === 'danger').length
  const amber = concerns.length - red
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const headline =
    concerns.length === 0
      ? goodSigns.length
        ? 'Nothing stood out in our checks.'
        : 'Not enough data to say much yet.'
      : [
          red ? plural(red, 'serious warning', 'serious warnings') : '',
          amber ? plural(amber, 'thing to watch', 'things to watch') : '',
        ]
          .filter(Boolean)
          .join(' and ') + (goodSigns.length ? `, ${plural(goodSigns.length, 'good sign', 'good signs')}.` : '.')

  return {
    headline: headline.charAt(0).toUpperCase() + headline.slice(1),
    concerns,
    goodSigns,
    unknowns,
    footer:
      'These are facts from on-chain data, not advice. Even a token with no warnings can lose value quickly; only use money you can afford to lose.',
  }
}
