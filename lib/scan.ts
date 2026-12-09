// The scan: CoinGecko facts turned into a short list of signals, each with its number and source.
// Rules: describe what the data shows; never say buy, sell or wait; unknown stays unknown.

import type { RadarPool, TokenInfo, TokenMarket, TokenPool, Trade } from '@/lib/coingecko'
import type { HolderView } from '@/lib/holders'
import type { MintAccount } from '@/lib/mint-account'
import { EXIT_THRESHOLDS, ROUND_TRIP_SOL, type ExitCheck } from '@/lib/exit'
import type { EarlyResult } from '@/lib/early'
import { nameRole, type NameVerdict } from '@/lib/copycat'
import type { BotActivity } from '@/lib/bot-activity'
import { age, usd } from '@/lib/format'

export type Status = 'ok' | 'caution' | 'danger' | 'unknown'

export interface Signal {
  key: string
  label: string
  status: Status
  value: string
  detail: string
  source: string
  /**
   * Context, not a flag: facts that are true of almost every new token (young pool, low GT score, early
   * buyers taking profit…). Shown in the evidence list, never counted in "N flags" or used as the main finding.
   */
  context?: boolean
}

/** Signals that describe the token's stage rather than a specific risk. */
export const CONTEXT_KEYS = new Set(['age', 'gt', 'holderPnl', 'early', 'flow', 'fdvLp', 'launchpad', 'metadata'])

/** The signals that count as flags: one source for the badge, the counts row, the summary and the main finding. */
export const isFlag = (x: Signal) => !x.context && (x.status === 'danger' || x.status === 'caution')

export interface Scan {
  signals: Signal[]
  danger: number
  caution: number
  ok: number
  unknown: number
  headline: string
}

export const THRESHOLDS = {
  // % of supply in the 10 largest wallets; danger is capped at caution for pools older than 180 days with $1M+ liquidity.
  top10: { caution: 30, danger: 50, establishedAgeSec: 180 * 86400, establishedLiquidityUsd: 1_000_000 },
  creator: { caution: 3, danger: 10 }, // % of supply in the creator wallet
  liquidity: { danger: 10_000, caution: 50_000 }, // USD in the most liquid pool
  poolAge: { danger: 3600, caution: 86400 }, // seconds since the most liquid pool was created
  gtScore: { danger: 30, caution: 60 }, // CoinGecko's GT score, 0-100
  sellToBuy: 2, // recent USD sold vs bought
  sellsMinTrades: 15, // judge the sell share only with at least this many trades
  sellsShare: 0.1, // fewer than 10% of trades being sales is unusual
  washMinTrades: 50, // judge the trading pattern only with at least this many trades
  washWalletShare: 0.2, // fewer distinct wallets than 20% of trades
  washMatched: 0.03, // bought and sold within 3% of each other
  fdvToLiquidity: { caution: 30 }, // market value per dollar of pool liquidity
}

const SRC_INFO = 'CoinGecko token info'
const SRC_POOLS = 'CoinGecko pools'
const SRC_TRADES = 'CoinGecko trades'
const SRC_JUPITER = 'Jupiter quote'
const SRC_MINT = 'Solana mint account'
const SRC_MARKET = 'CoinGecko token data'
const SRC_HOLDERS = 'CoinGecko top holders'
const SRC_SEARCH = 'CoinGecko pool search'
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

/** Token-2022 extensions that can trap holders, one signal each; a single all-clear when there are none. */
export function token2022(m: MintAccount): Signal[] {
  const out: Signal[] = []
  const add = (key: string, label: string, status: Status, value: string, detail: string) =>
    out.push({ key, label, status, value, detail, source: SRC_MINT })
  if (m.permanentDelegate)
    add(
      'delegate',
      'Permanent delegate',
      'danger',
      'Set',
      'One account can move or burn tokens from any wallet without the holder signing.',
    )
  if (m.transferFeeBps > 0) {
    const p = m.transferFeeBps / 100
    add(
      'transferFee',
      'Transfer fee',
      p >= 10 ? 'danger' : 'caution',
      `${p}%`,
      `Every transfer of this token pays a ${p}% fee, buys and sells included.`,
    )
  } else if (m.feeAuthority)
    add(
      'feeAuthority',
      'Transfer fee',
      'caution',
      'Can be turned on',
      'The fee is 0% now, but an authority can raise it later.',
    )
  if (m.transferHook)
    add(
      'transferHook',
      'Transfer hook',
      'caution',
      'Active',
      'A custom program runs on every transfer and could block or change it.',
    )
  else if (m.hookAuthority)
    add(
      'hookAuthority',
      'Transfer hook',
      'caution',
      'Can be set',
      'No hook runs now, but an authority can add one that runs on every transfer.',
    )
  if (m.paused)
    add('paused', 'Transfers paused', 'danger', 'Paused', 'All transfers of this token are paused right now.')
  else if (m.pausable)
    add('pausable', 'Pausable', 'caution', 'Yes', 'An authority can pause all transfers of this token.')
  if (m.nonTransferable)
    add(
      'nonTransferable',
      'Non-transferable',
      'danger',
      'Yes',
      'This token cannot be transferred, so it cannot be sold.',
    )
  if (m.defaultFrozen)
    add(
      'defaultFrozen',
      'New accounts frozen',
      'danger',
      'Yes',
      'New token accounts start frozen; holders need the authority to unfreeze them.',
    )
  if (m.metadataMutable)
    add(
      'metadata',
      'Metadata',
      'unknown',
      'Changeable',
      'Name, symbol and logo can still be changed by the update authority. Information only.',
    )
  if (!out.some((s) => s.status === 'danger' || s.status === 'caution'))
    add(
      'extensions',
      'Token extensions',
      'ok',
      m.program === 'spl-token' ? 'None' : 'None risky',
      m.program === 'spl-token'
        ? 'Classic SPL token: no Token-2022 extensions such as delegates, fees or hooks.'
        : 'Token-2022 token: no permanent delegate, fee, hook or pause, and none can be switched on.',
    )
  return out
}

export interface ScanInput {
  info: TokenInfo | null
  pools: TokenPool[]
  trades: Trade[]
  now: number
  /** Whether Jupiter found a route from this token back to SOL; null while unknown. */
  sellRoute?: 'found' | 'none' | null
  /** Top holders with pool / curve accounts taken out; null while unknown. */
  holders?: HolderView | null
  /** The mint account read from Solana (authorities, Token-2022 extensions); null while unknown. */
  mintAccount?: MintAccount | null
  /** Exit check from Jupiter quotes (round trip, sell sizes); null while unknown. */
  exit?: ExitCheck | null
  /** Token market data (FDV, total reserve, launchpad progress); null while unknown. */
  market?: TokenMarket | null
  /** First-minute buyers of the main pool and what they did since; null while unknown. */
  early?: EarlyResult | null
  /** Other Solana tokens with the same ticker and which one is the likely original; null while unknown. */
  name?: { mint: string; verdict: NameVerdict } | null
  /** Bot-activity metrics from the same trades (Trading tab); merged into the one "trading pattern" check. */
  bots?: BotActivity | null
}

export function buildScan({
  info,
  pools,
  trades,
  now,
  sellRoute = null,
  holders = null,
  mintAccount = null,
  exit = null,
  market = null,
  early = null,
  name = null,
  bots = null,
}: ScanInput): Scan {
  const s: Signal[] = []
  const add = (x: Signal) => s.push(x)

  // Authorities and honeypot.
  const auth = (
    key: string,
    label: string,
    v: TokenInfo['mintAuthority'] | undefined,
    active: string,
    revoked: string,
  ) =>
    add({
      key,
      label,
      source: SRC_INFO,
      status: v === 'yes' ? 'danger' : v === 'no' ? 'ok' : 'unknown',
      value: v === 'yes' ? 'Active' : v === 'no' ? 'Revoked' : 'Unknown',
      detail: v === 'yes' ? active : v === 'no' ? revoked : 'Not reported for this token.',
    })
  // The mint account is the ground truth; CoinGecko's flags fill in while it loads.
  const onchain = (v: boolean | undefined) => (v === undefined ? undefined : v ? 'yes' : 'no')
  auth(
    'mint',
    'Mint authority',
    (onchain(mintAccount?.mintAuthority) as TokenInfo['mintAuthority'] | undefined) ?? info?.mintAuthority,
    'Someone can still create new tokens, diluting holders.',
    'No one can create new tokens.',
  )
  auth(
    'freeze',
    'Freeze authority',
    (onchain(mintAccount?.freezeAuthority) as TokenInfo['freezeAuthority'] | undefined) ?? info?.freezeAuthority,
    'Someone can freeze token accounts, so holders could be unable to sell.',
    'No one can freeze token accounts.',
  )
  add({
    key: 'honeypot',
    label: 'Honeypot check',
    source: SRC_INFO,
    status: info?.honeypot === 'yes' ? 'danger' : info?.honeypot === 'no' ? 'ok' : 'unknown',
    value: info?.honeypot === 'yes' ? 'Flagged' : info?.honeypot === 'no' ? 'Not flagged' : 'Unknown',
    detail:
      info?.honeypot === 'yes'
        ? 'Flagged as a honeypot: selling may be blocked.'
        : info?.honeypot === 'no'
          ? "CoinGecko's honeypot check did not flag it. The check can miss new tokens."
          : 'No honeypot check reported for this token.',
  })
  if (mintAccount) token2022(mintAccount).forEach(add)

  sellRoute = sellRoute ?? exit?.route ?? null
  if (exit?.roundTripPct != null) {
    const p = exit.roundTripPct
    const lost = Math.max(0, -p)
    add({
      key: 'roundTrip',
      label: 'Round trip',
      source: SRC_JUPITER,
      status: p <= EXIT_THRESHOLDS.danger ? 'danger' : p <= EXIT_THRESHOLDS.caution ? 'caution' : 'ok',
      value: `−${lost.toFixed(1)}%`,
      detail: `Buying with ${ROUND_TRIP_SOL} SOL and selling straight back returns ${exit.roundTripSolBack?.toFixed(4)} SOL: ${lost.toFixed(1)}% lost to price impact and fees, before the price moves.`,
    })
  }

  if (sellRoute)
    add({
      key: 'sellRoute',
      label: 'Route back to SOL',
      source: SRC_JUPITER,
      status: sellRoute === 'none' ? 'danger' : 'ok',
      value: sellRoute === 'none' ? 'None found' : 'Found',
      detail:
        sellRoute === 'none'
          ? 'Jupiter found no way to swap this token back to SOL.'
          : 'Jupiter can quote a swap back to SOL. A quote does not prove a sale will go through.',
    })

  // Holder concentration.
  const reported = info?.top10Pct ?? null
  const top10 = holders ? holders.realTop10Pct : reported
  // Old, deep markets (RAY, JUP…) usually keep treasury, vesting and exchange wallets at the top. That
  // concentration is still worth knowing, but it is not the rug-pull pattern of a new token: cap it at caution.
  const main = pools[0]
  const established =
    main?.createdAt != null &&
    now - main.createdAt >= THRESHOLDS.top10.establishedAgeSec &&
    (main.liquidityUsd ?? 0) >= THRESHOLDS.top10.establishedLiquidityUsd
  const top10Status: Status =
    top10 == null
      ? 'unknown'
      : top10 >= THRESHOLDS.top10.danger
        ? established
          ? 'caution'
          : 'danger'
        : top10 >= THRESHOLDS.top10.caution
          ? 'caution'
          : 'ok'
  add({
    key: 'top10',
    label: holders ? 'Top 10 real wallets' : 'Top 10 wallets',
    source: SRC_INFO,
    status: top10Status,
    value: top10 == null ? 'Unknown' : `${top10.toFixed(1)}%`,
    detail:
      top10 == null
        ? 'Holder distribution not available.'
        : `The 10 largest wallets hold ${top10.toFixed(1)}% of supply${info?.holdersCount ? `, across ${info.holdersCount.toLocaleString('en-US')} holders` : ''}.` +
          (holders && holders.excluded.length
            ? ` Left out: ${holders.excluded.length} pool or curve account${holders.excluded.length > 1 ? 's' : ''} holding ${holders.excludedPct.toFixed(1)}%${reported != null ? ` (top 10 with them: ${reported.toFixed(1)}%)` : ''}.`
            : '') +
          (established && top10 >= THRESHOLDS.top10.danger
            ? ' This pool is over 6 months old with deep liquidity: large holders here are often treasury, team vesting or exchange wallets. Worth checking who they are.'
            : ''),
  })

  // How much the biggest real holders are up: large paper profits are tokens that can be sold into the market.
  if (holders?.pnl) {
    const p = holders.pnl
    add({
      key: 'holderPnl',
      label: 'Top holders in profit',
      source: SRC_HOLDERS,
      status: p.upBig >= Math.ceil(p.known / 2) ? 'caution' : 'ok',
      value: `${p.upBig} of ${p.known} up 100%+`,
      detail:
        `${p.upBig} of the ${p.known} biggest wallets are up more than 100% on paper, holding ${p.upBigSupplyPct.toFixed(1)}% of supply; ${p.inLoss} are at a loss.` +
        (p.haveSold ? ` ${p.haveSold} have sold some already.` : ''),
    })
  }

  // Creator wallet.
  if (info?.developer) {
    const pctDev = info.developerPct
    add({
      key: 'creator',
      label: 'Creator wallet',
      source: SRC_INFO,
      status:
        pctDev == null
          ? 'unknown'
          : pctDev >= THRESHOLDS.creator.danger
            ? 'danger'
            : pctDev >= THRESHOLDS.creator.caution
              ? 'caution'
              : 'ok',
      value: pctDev == null ? 'Unknown' : `${pctDev.toFixed(1)}%`,
      detail:
        pctDev == null
          ? 'The creator wallet is known, its balance is not.'
          : `The wallet that created the token holds ${pctDev.toFixed(1)}% of supply.`,
    })
  }

  // Liquidity and pool age (most liquid pool).
  const top = pools[0]
  // A $0 reserve on a pool that trades is missing data on CoinGecko's side: treat it as unknown.
  const liq = top?.liquidityUsd ? top.liquidityUsd : null
  const others = pools.slice(1).reduce((x, p) => x + (p.liquidityUsd ?? 0), 0)
  add({
    key: 'liquidity',
    label: 'Liquidity',
    source: SRC_POOLS,
    status:
      liq == null
        ? 'unknown'
        : liq < THRESHOLDS.liquidity.danger
          ? 'danger'
          : liq < THRESHOLDS.liquidity.caution
            ? 'caution'
            : 'ok',
    value: liq == null && top ? 'No data' : usd(liq),
    detail:
      liq == null
        ? top
          ? 'CoinGecko reports $0 for this pool, which usually means its reserve is not measured yet, not that it is empty.'
          : 'No pool found.'
        : `${usd(liq)} in the most liquid pool${top?.dex ? ` (${top.dex})` : ''}${others > 0 ? `; ${usd(others)} more across ${pools.length - 1} other pool${pools.length > 2 ? 's' : ''}` : ''}.${liq < THRESHOLDS.liquidity.caution ? ' Thin liquidity makes exits expensive.' : ''}`,
  })
  // Value resting on the pools: market cap (FDV if no market cap) against all liquidity. Large, established
  // tokens can run high ratios too, so this is never more than a caution.
  const totalLiq = market?.reserveUsd ?? (liq != null ? liq + others : null)
  const valuation = market?.marketCapUsd ?? market?.fdvUsd ?? null
  if (valuation != null && totalLiq != null && totalLiq > 0) {
    const r = valuation / totalLiq
    const what = market?.marketCapUsd != null ? 'Market cap' : 'Fully diluted value'
    add({
      key: 'fdvLp',
      label: 'Value to liquidity',
      source: SRC_MARKET,
      status: r >= THRESHOLDS.fdvToLiquidity.caution ? 'caution' : 'ok',
      value: `${r >= 10 ? Math.round(r) : r.toFixed(1)}×`,
      detail: `${what} ${usd(valuation)} against ${usd(totalLiq)} in pools. The higher this is, the more a sale moves the price.`,
    })
  }
  if (market?.launchpad) {
    const lp = market.launchpad
    add({
      key: 'launchpad',
      label: 'Launchpad',
      source: SRC_MARKET,
      status: lp.completed ? 'ok' : 'unknown',
      value: lp.completed
        ? 'Graduated'
        : lp.progressPct != null
          ? `${Math.round(lp.progressPct)}% to graduation`
          : 'On curve',
      detail: lp.completed
        ? 'It left its launchpad bonding curve and now trades in an open DEX pool.'
        : 'Still trading on its launchpad bonding curve; the price follows the curve until it graduates to a DEX pool.',
    })
  }

  const created = top?.createdAt ?? null
  if (created != null) {
    const a = now - created
    add({
      key: 'age',
      label: 'Pool age',
      source: SRC_POOLS,
      // A young pool is a stage, not a verdict: amber at most.
      status: a < THRESHOLDS.poolAge.caution ? 'caution' : 'ok',
      value: age(a),
      detail: `The most liquid pool was created ${age(a)} ago.`,
    })
  }

  // CoinGecko's own score.
  if (info?.gtScore != null) {
    const g = info.gtScore
    const parts = Object.entries(info.gtScoreDetails)
      .map(([k, v]) => `${k} ${Math.round(v)}`)
      .join(', ')
    add({
      key: 'gt',
      label: 'GT score',
      source: SRC_INFO,
      // New tokens nearly always score low (the score rewards age and listings): amber at most.
      status: g < THRESHOLDS.gtScore.caution ? 'caution' : 'ok',
      value: `${Math.round(g)}/100`,
      detail: `CoinGecko's GeckoTerminal score${parts ? ` (${parts})` : ''}.`,
    })
  }

  // Recent flow.
  if (trades.length) {
    const buy = trades.filter((t) => t.kind === 'buy').reduce((x, t) => x + t.usd, 0)
    const sell = trades.filter((t) => t.kind === 'sell').reduce((x, t) => x + t.usd, 0)
    const span = Math.max(60, trades[0].ts - trades[trades.length - 1].ts)
    const window = age(span)
    const sells = trades.filter((t) => t.kind === 'sell').length
    if (trades.length >= THRESHOLDS.sellsMinTrades && sells / trades.length < THRESHOLDS.sellsShare) {
      add({
        key: 'sells',
        label: 'Sells in recent trades',
        source: SRC_TRADES,
        status: sells === 0 ? 'danger' : 'caution',
        value: `${sells} of ${trades.length}`,
        detail:
          sells === 0
            ? `None of the last ${trades.length} trades (${window}) was a sale. Tokens that block selling show this pattern.`
            : `Only ${sells} of the last ${trades.length} trades (${window}) were sales.`,
      })
    }
    // Who is trading, one verdict: many trades from few wallets, bought ≈ sold over a burst, the 5 busiest
    // wallets making most trades, or the same trade size repeating. Bot volume looks like this.
    const wallets = new Set(trades.map((t) => t.wallet).filter(Boolean)).size
    const enough = trades.length >= THRESHOLDS.washMinTrades && wallets > 0
    const share = enough ? wallets / trades.length : 1
    const fewWallets = enough && share < THRESHOLDS.washWalletShare
    const matched = enough && buy > 0 && sell > 0 && Math.abs(buy - sell) / Math.max(buy, sell) < THRESHOLDS.washMatched
    const botLevel = bots && (bots.status === 'danger' || bots.status === 'caution') ? bots.status : null
    if (fewWallets || matched || botLevel) {
      const status: Status = (fewWallets && matched) || botLevel === 'danger' ? 'danger' : 'caution'
      add({
        key: 'wash',
        label: 'Trading pattern',
        source: SRC_TRADES,
        status,
        value: `${wallets} wallets · ${trades.length} trades`,
        detail: [
          fewWallets
            ? `${trades.length} trades in ${window} came from only ${wallets} wallets.`
            : `${trades.length} trades in ${window} from ${wallets} wallets.`,
          matched ? `Bought (${usd(buy)}) and sold (${usd(sell)}) are nearly equal.` : '',
          bots && botLevel
            ? `The 5 busiest wallets made ${Math.round(bots.top5Share * 100)}% of the trades; in ${Math.round(bots.repeatedSizeShare * 100)}% a wallet repeats the same dollar size.`
            : '',
          'Bot-driven volume looks like this; real demand may be smaller than the volume suggests.',
        ]
          .filter(Boolean)
          .join(' '),
      })
    }
    add({
      key: 'flow',
      label: 'Recent flow',
      source: SRC_TRADES,
      status: sell > THRESHOLDS.sellToBuy * buy && sell > 500 ? 'caution' : 'ok',
      value: `${usd(buy)} in · ${usd(sell)} out`,
      detail: `Last ${trades.length} trades over ${window}: ${usd(buy)} bought, ${usd(sell)} sold.`,
    })
    if (info?.developer) {
      const sold = trades.filter((t) => t.kind === 'sell' && t.wallet === info.developer).reduce((x, t) => x + t.usd, 0)
      if (sold > 0)
        add({
          key: 'creatorSold',
          label: 'Creator selling',
          status: 'danger',
          value: usd(sold),
          detail: `The creator wallet sold ${usd(sold)} in the last ${window}.`,
          source: SRC_TRADES,
        })
    }
  }

  if (early?.available && early.wallets >= 3) {
    const out = early.exited / early.wallets
    add({
      key: 'early',
      label: 'Early buyers',
      source: SRC_TRADES,
      status: early.wallets >= 5 && out >= 0.5 ? 'caution' : 'ok',
      value: `${early.exited} of ${early.wallets} sold out`,
      detail: `${early.wallets} wallets bought in the first ${early.windowSec / 60} minute of this pool (${usd(early.boughtUsd)}). Since then ${early.exited} sold out, ${early.partly} sold some and ${early.holding} have not sold.${early.creatorAmong ? ' The creator wallet is one of them.' : ''}`,
    })
  }

  // Copycat check: same ticker as other Solana tokens.
  const role = name ? nameRole(name.mint, name.verdict) : null
  if (name && role && role !== 'unique') {
    const v = name.verdict
    const others = v.tokens.length - 1
    const orig = v.original
    add({
      key: 'copycat',
      label: 'Same name',
      source: SRC_SEARCH,
      // A checked fact (CoinGecko listing), never a guess: amber at most. With no listed namesake it is context.
      status: role === 'original' ? 'ok' : 'caution',
      context: role === 'unclear',
      value:
        role === 'copy'
          ? 'Not the listed one'
          : role === 'original'
            ? 'Listed one'
            : `${others} other${others > 1 ? 's' : ''}`,
      detail:
        role === 'copy'
          ? `${others} other Solana token${others > 1 ? 's' : ''} use the ticker ${v.symbol}. The one listed on CoinGecko is ${short(orig!.mint)}; this is a different token.`
          : role === 'original'
            ? `This is the ${v.symbol} listed on CoinGecko. ${others} other token${others > 1 ? 's' : ''} use the same ticker.`
            : `${others} other Solana token${others > 1 ? 's' : ''} use the ticker ${v.symbol}, and none of them is listed on CoinGecko. Make sure you have the right address before buying.`,
    })
  }

  for (const x of s) if (CONTEXT_KEYS.has(x.key)) x.context = true
  const count = (st: Status) => s.filter((x) => x.status === st).length
  const danger = s.filter((x) => isFlag(x) && x.status === 'danger').length,
    caution = s.filter((x) => isFlag(x) && x.status === 'caution').length
  const headline =
    danger + caution === 0
      ? 'No red flags in the checks below'
      : [
          danger ? `${danger} red flag${danger > 1 ? 's' : ''}` : '',
          caution ? `${caution} caution${caution > 1 ? 's' : ''}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
  // Worst first, unknowns last.
  const order: Record<Status, number> = { danger: 0, caution: 1, ok: 2, unknown: 3 }
  s.sort((x, y) => order[x.status] - order[y.status])
  return { signals: s, danger, caution, ok: count('ok'), unknown: count('unknown'), headline }
}

/**
 * Quick flags for a radar row, from the pool list alone (no extra requests).
 * `ignoreAge`: on the New filter every pool is young by choice, so the age flags are left out and the
 * colour shows the other risks instead.
 */
export function quickFlags(p: RadarPool, now: number, ignoreAge = false): { label: string; status: Status }[] {
  const out: { label: string; status: Status }[] = []
  // CoinGecko reports $0 for some busy new pools: that is missing data, not an empty pool.
  if (p.liquidityUsd === 0) out.push({ label: 'no liquidity data', status: 'unknown' })
  else if (p.liquidityUsd != null && p.liquidityUsd < 100) out.push({ label: 'liquidity gone', status: 'danger' })
  else if (p.liquidityUsd != null && p.liquidityUsd < THRESHOLDS.liquidity.danger)
    out.push({ label: 'thin liquidity', status: 'danger' })
  else if (p.liquidityUsd != null && p.liquidityUsd < THRESHOLDS.liquidity.caution)
    out.push({ label: 'low liquidity', status: 'caution' })
  if (p.sellers1h > 0 && p.buyers1h > 0 && p.sellers1h > 2 * p.buyers1h)
    out.push({ label: 'more sellers', status: 'caution' })
  if (p.buyers1h >= 100 && p.sellers1h * 10 < p.buyers1h) out.push({ label: 'almost no sellers', status: 'caution' })
  if (p.nameRole === 'copy') out.push({ label: 'not the CoinGecko-listed one', status: 'caution' })
  else if (p.nameRole === 'original') {
    // the likely original of a copied ticker: no flag
  } else if (p.sameName)
    out.push({
      label: `same name as ${p.sameName} other token${p.sameName > 1 ? 's' : ''}`,
      status: 'caution',
    })
  // Lots of volume from few traders on a small pool: the same wallets trading back and forth.
  if (p.volume1h != null && p.liquidityUsd && p.volume1h > 10 * p.liquidityUsd && p.buyers1h + p.sellers1h < 50)
    out.push({ label: 'volume looks inflated', status: 'caution' })
  if (p.change1h != null && p.change1h <= -30) out.push({ label: `${p.change1h.toFixed(0)}% in 1h`, status: 'caution' })
  // Age last: on the New filter every pool is young, so it should not hide the more specific flags.
  if (ignoreAge) {
    // age left out on purpose
  } else if (p.createdAt != null && now - p.createdAt < THRESHOLDS.poolAge.danger)
    out.push({ label: 'under 1h old', status: 'caution' })
  else if (p.createdAt != null && now - p.createdAt < THRESHOLDS.poolAge.caution)
    out.push({ label: 'new pool', status: 'caution' })
  // Red before amber; within a colour, the order above (most specific first).
  return out.sort((x, y) => (x.status === 'danger' ? 0 : 1) - (y.status === 'danger' ? 0 : 1))
}
