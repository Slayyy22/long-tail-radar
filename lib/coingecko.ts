// CoinGecko onchain data for Solana, read through our backend proxy (see constants/radar-config.ts).
// The parsers are plain functions so they can be tested without a network.

import { BACKEND_URL, NETWORK } from '@/constants/radar-config'
import { candidates, nameRole, nameVerdict, tickerKey, type NameRole, type NameVerdict } from '@/lib/copycat'

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
export const isMint = (s: string) => BASE58.test(s)

export class DataError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

/** Our backend (adds the API key server-side), or CoinGecko's keyless onchain API until it is set. */
const base = () => (BACKEND_URL ? `${BACKEND_URL}/onchain` : 'https://api.geckoterminal.com/api/v2')

async function get(path: string, query: Record<string, string> = {}, scoped = true): Promise<any> {
  const q = new URLSearchParams(query).toString()
  const res = await fetch(`${base()}${scoped ? `/networks/${NETWORK}` : ''}${path}${q ? '?' + q : ''}`)
  if (res.status === 429) throw new DataError(429, 'Rate limited, try again in a moment')
  if (res.status === 404) throw new DataError(404, 'Not found on CoinGecko')
  if (!res.ok) throw new DataError(res.status, `Data request failed (${res.status})`)
  return res.json()
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const ts = (iso: unknown): number | null => {
  const t = typeof iso === 'string' ? Date.parse(iso) : NaN
  return Number.isFinite(t) ? Math.floor(t / 1000) : null
}
const addressFromId = (id: unknown) => (typeof id === 'string' ? id.replace(/^solana_/, '') : '')

// ---------------------------------------------------------------- radar (pool lists)

export interface RadarPool {
  pool: string
  name: string
  dex: string
  mint: string
  symbol: string
  tokenName: string
  imageUrl: string | null
  priceUsd: number | null
  liquidityUsd: number | null
  marketCapUsd: number | null
  createdAt: number | null
  change1h: number | null
  change24h: number | null
  volume1h: number | null
  volume24h: number | null
  buys1h: number
  sells1h: number
  buyers1h: number
  sellers1h: number
  /** Exact CoinGecko GT Score, filled in only when a GT filter is on. */
  gtScore?: number | null
  /** CoinGecko coin id of the base token, when listed (e.g. "wormhole-bridged-hype"). */
  coingeckoId?: string | null
  /** How many other tokens on the screener use the same ticker (copycats share famous names). */
  sameName?: number
  /** Copycat check: this token is the likely original of its ticker, or a likely copy of another mint. */
  nameRole?: NameRole
  /** Why the original was picked (shown with the flag). */
  nameReason?: string | null
}

export function parseRadarPools(json: any): RadarPool[] {
  const tokens = new Map<string, any>()
  for (const inc of (json?.included ?? []) as any[]) if (inc?.type === 'token') tokens.set(inc.id, inc.attributes ?? {})
  const out: RadarPool[] = []
  for (const p of (json?.data ?? []) as any[]) {
    const a = p?.attributes ?? {}
    const baseId = p?.relationships?.base_token?.data?.id
    const t = tokens.get(baseId) ?? {}
    const mint = addressFromId(baseId)
    if (!isMint(mint) || !a.address) continue
    const tx = a.transactions?.h1 ?? {}
    out.push({
      pool: String(a.address),
      name: String(a.name ?? ''),
      dex: String(p?.relationships?.dex?.data?.id ?? ''),
      mint,
      symbol: String(t.symbol ?? String(a.name ?? '').split(' / ')[0] ?? ''),
      tokenName: String(t.name ?? ''),
      coingeckoId: typeof t.coingecko_coin_id === 'string' ? t.coingecko_coin_id : null,
      imageUrl: typeof t.image_url === 'string' && t.image_url.startsWith('https://') ? t.image_url : null,
      priceUsd: num(a.base_token_price_usd),
      liquidityUsd: num(a.reserve_in_usd),
      marketCapUsd: num(a.market_cap_usd) ?? num(a.fdv_usd),
      createdAt: ts(a.pool_created_at),
      change1h: num(a.price_change_percentage?.h1),
      change24h: num(a.price_change_percentage?.h24),
      volume1h: num(a.volume_usd?.h1),
      volume24h: num(a.volume_usd?.h24),
      buys1h: Number(tx.buys ?? 0),
      sells1h: Number(tx.sells ?? 0),
      buyers1h: Number(tx.buyers ?? 0),
      sellers1h: Number(tx.sellers ?? 0),
    })
  }
  return out
}

/** What the radar lists: one view at a time. */
export type RadarMode = 'trending' | 'launched' | 'hot' | 'traded'
/** Safety filters, any combination. All are CoinGecko screener conditions. */
export type RadarGuard = 'exit' | 'spread' | 'crowd' | 'twoway'

/** Screener settings behind each view and filter (also used for the on-screen description). */
export const RADAR_MODES: Record<RadarMode, { label: string; note: string; query: Record<string, string> }> = {
  trending: { label: 'Trending', note: 'trending 1h', query: { sort: 'h1_trending' } },
  launched: {
    label: 'Just launched',
    note: 'under 6h old, 50+ trades in the last hour, newest first',
    query: { sort: 'pool_created_at_desc', pool_created_hour_max: '6', tx_count_min: '50', tx_count_duration: '1h' },
  },
  hot: { label: 'Hot now', note: 'trending 5m', query: { sort: 'm5_trending' } },
  traded: { label: 'Most traded', note: 'by 24h volume', query: { sort: 'h24_volume_usd_desc' } },
}

export const RADAR_GUARDS: Record<RadarGuard, { label: string; note: string; query: Record<string, string> }> = {
  exit: { label: 'Easy exit', note: 'liquidity $50K+', query: { reserve_in_usd_min: '50000' } },
  spread: { label: 'Spread out', note: 'top 10 wallets ≤30%', query: { top_10_holders_percentage_max: '30' } },
  crowd: { label: 'Real crowd', note: '500+ holders', query: { holder_count_min: '500' } },
  twoway: {
    label: 'Two-way',
    note: '30+ sells in the last hour',
    query: { sells_min: '30', sells_duration: '1h' },
  },
}
export const ALL_GUARDS = Object.keys(RADAR_GUARDS) as RadarGuard[]

/**
 * The long-tail limits sent with every radar query, so the screener itself drops big caps and pools
 * without a usable reserve (a $0 reserve is usually missing data). Shown on screen as the radar's note.
 */
export const RADAR_LIMITS = { fdvMaxUsd: 50_000_000, reserveMinUsd: 5_000 }

/** Bridged, wrapped, stable and staked tokens: not long-tail, even when their FDV on Solana looks small. */
export const NOT_LONG_TAIL = new Set([
  'So11111111111111111111111111111111111111112', // wSOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', // PYUSD
  '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs', // WETH (Wormhole)
  '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh', // WBTC (Wormhole)
  'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij', // cbBTC
  'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So', // mSOL
  'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', // JitoSOL
  'bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1', // bSOL
  '27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4', // JLP
])

/**
 * Bridged, wrapped and staked versions of big coins, and tokenized stocks, recognised by their CoinGecko
 * coin id or token name (e.g. "wormhole-bridged-hype", "Micron Technology - Backpack Securities").
 * Their FDV on Solana is only the bridged slice, so the FDV cap alone lets them through.
 */
const NOT_LONG_TAIL_NAME = /bridged|wrapped|wormhole|staked|securities|xstock|prestock|tokenized/i
// Dollar stablecoins: "usd" in the CoinGecko id (jupusd, usd-coin…) or a ticker ending in USD.
const STABLE = (p: RadarPool) => /usd/i.test(p.coingeckoId ?? '') || /usd[ct]?$/i.test(p.symbol)
export const isNotLongTail = (p: RadarPool) =>
  NOT_LONG_TAIL.has(p.mint) ||
  NOT_LONG_TAIL_NAME.test(p.coingeckoId ?? '') ||
  NOT_LONG_TAIL_NAME.test(p.tokenName) ||
  STABLE(p)

/**
 * The screener lists pools, so a token traded on three DEXes appears three times. Keep one row per
 * token, its most liquid pool, in the order the screener ranked the token first; drop non-long-tail mints.
 */
/**
 * Count, for each pool, how many *other* tokens in the same screener result carry the same ticker.
 * Copycat launches reuse a trending name with a new mint; the count makes that visible.
 */
export function markSameName(pools: RadarPool[]): RadarPool[] {
  const mintsByName = new Map<string, Set<string>>()
  const key = (p: RadarPool) => p.symbol.trim().toLowerCase()
  for (const p of pools) {
    if (!key(p)) continue
    const set = mintsByName.get(key(p)) ?? new Set<string>()
    set.add(p.mint)
    mintsByName.set(key(p), set)
  }
  return pools.map((p) => ({ ...p, sameName: Math.max(0, (mintsByName.get(key(p))?.size ?? 1) - 1) }))
}

export function onePerToken(pools: RadarPool[]): RadarPool[] {
  const best = new Map<string, RadarPool>()
  const order: string[] = []
  for (const p of pools) {
    if (isNotLongTail(p)) continue
    const cur = best.get(p.mint)
    if (!cur) order.push(p.mint)
    if (!cur || (p.liquidityUsd ?? 0) > (cur.liquidityUsd ?? 0)) best.set(p.mint, p)
  }
  return order.map((m) => best.get(m)!)
}

/** The CoinGecko pool-screener (megafilter) query; the backend pins the network to Solana. */
export function radarQuery(mode: RadarMode, guards: RadarGuard[] = []): Record<string, string> {
  const q: Record<string, string> = {
    include: 'base_token',
    fdv_usd_max: String(RADAR_LIMITS.fdvMaxUsd),
    reserve_in_usd_min: String(RADAR_LIMITS.reserveMinUsd),
    ...RADAR_MODES[mode].query,
  }
  for (const g of guards) Object.assign(q, RADAR_GUARDS[g].query)
  return q
}

export async function fetchRadar(mode: RadarMode, guards: RadarGuard[] = []): Promise<RadarPool[]> {
  let pools: RadarPool[]
  try {
    // Two screener pages (40 pools), so about 20 tokens remain once duplicates are merged.
    const q = radarQuery(mode, guards)
    const pages = await Promise.all([
      get('/pools/megafilter', q, false),
      get('/pools/megafilter', { ...q, page: '2' }, false).catch(() => null),
    ])
    pools = pages.flatMap((p) => (p ? parseRadarPools(p) : []))
  } catch (e) {
    // Older backend or keyless mode without the screener: the plain trending / new lists still work.
    if (guards.length || (mode !== 'trending' && mode !== 'launched')) throw e
    pools =
      mode === 'launched'
        ? parseRadarPools(await get('/new_pools', { include: 'base_token' }))
        : parseRadarPools(await get('/trending_pools', { include: 'base_token', duration: '1h' }))
  }
  return onePerToken(await checkNames(markSameName(pools))).slice(0, 24)
}

/** Solana pools whose token matches a name or ticker (CoinGecko pool search). */
export async function searchPools(query: string): Promise<RadarPool[]> {
  return parseRadarPools(await get('/search/pools', { query, include: 'base_token' }, false))
}

/** All Solana tokens sharing this ticker, from CoinGecko's search plus any pools already in hand. */
export async function tickerVerdict(symbol: string, known: RadarPool[] = []): Promise<NameVerdict> {
  const found = await searchPools(symbol).catch(() => [] as RadarPool[])
  return nameVerdict(symbol, candidates(symbol, [...known, ...found]))
}

/** For tickers that appear more than once on the radar, look up the likely original and mark the copies. */
async function checkNames(pools: RadarPool[]): Promise<RadarPool[]> {
  const dup = [...new Set(pools.filter((p) => p.sameName).map((p) => tickerKey(p.symbol)))].slice(0, 6)
  if (!dup.length) return pools
  const verdicts = new Map<string, NameVerdict>()
  await Promise.all(
    dup.map(async (k) => {
      const sym = pools.find((p) => tickerKey(p.symbol) === k)!.symbol
      verdicts.set(k, await tickerVerdict(sym, pools))
    }),
  )
  return pools.map((p) => {
    const v = verdicts.get(tickerKey(p.symbol))
    return v ? { ...p, nameRole: nameRole(p.mint, v), nameReason: v.reason } : p
  })
}

// ---------------------------------------------------------------- token info (security, holders)

export interface TokenInfo {
  mint: string
  name: string
  symbol: string
  decimals: number | null
  imageUrl: string | null
  coingeckoId: string | null
  gtScore: number | null
  gtScoreDetails: Record<string, number>
  gtVerified: boolean
  holdersCount: number | null
  top10Pct: number | null
  mintAuthority: 'yes' | 'no' | 'unknown'
  freezeAuthority: 'yes' | 'no' | 'unknown'
  honeypot: 'yes' | 'no' | 'unknown'
  developer: string | null
  developerPct: number | null
  websites: string[]
  twitter: string | null
  telegram: string | null
}

const flag = (v: unknown): 'yes' | 'no' | 'unknown' =>
  v === 'yes' || v === true ? 'yes' : v === 'no' || v === false ? 'no' : 'unknown'

export function parseTokenInfo(json: any): TokenInfo {
  const a = json?.data?.attributes ?? {}
  const details: Record<string, number> = {}
  for (const [k, v] of Object.entries(a.gt_score_details ?? {})) {
    const n = num(v)
    if (n != null) details[k] = n
  }
  return {
    mint: String(a.address ?? ''),
    name: String(a.name ?? ''),
    symbol: String(a.symbol ?? ''),
    decimals: num(a.decimals),
    imageUrl: typeof a.image_url === 'string' && a.image_url.startsWith('https://') ? a.image_url : null,
    coingeckoId: a.coingecko_coin_id ?? null,
    gtScore: num(a.gt_score),
    gtScoreDetails: details,
    gtVerified: a.gt_verified === true,
    holdersCount: num(a.holders?.count),
    top10Pct: num(a.holders?.distribution_percentage?.top_10),
    mintAuthority: flag(a.mint_authority),
    freezeAuthority: flag(a.freeze_authority),
    honeypot: flag(a.is_honeypot),
    developer: typeof a.developer_address === 'string' && isMint(a.developer_address) ? a.developer_address : null,
    developerPct: num(a.developer_holding_percentage),
    websites: Array.isArray(a.websites) ? a.websites.filter((w: unknown) => typeof w === 'string').slice(0, 3) : [],
    twitter: typeof a.twitter_handle === 'string' && a.twitter_handle ? a.twitter_handle : null,
    telegram: typeof a.telegram_handle === 'string' && a.telegram_handle ? a.telegram_handle : null,
  }
}

export const fetchTokenInfo = async (mint: string) => parseTokenInfo(await get(`/tokens/${mint}/info`))

// ---------------------------------------------------------------- pools of a token

export interface TokenPool {
  pool: string
  name: string
  dex: string
  liquidityUsd: number | null
  priceUsd: number | null
  createdAt: number | null
  volume24h: number | null
  change24h: number | null
}

export function parseTokenPools(json: any): TokenPool[] {
  return ((json?.data ?? []) as any[])
    .map((p) => {
      const a = p?.attributes ?? {}
      return {
        pool: String(a.address ?? ''),
        name: String(a.name ?? ''),
        dex: String(p?.relationships?.dex?.data?.id ?? ''),
        liquidityUsd: num(a.reserve_in_usd),
        priceUsd: num(a.base_token_price_usd),
        createdAt: ts(a.pool_created_at),
        volume24h: num(a.volume_usd?.h24),
        change24h: num(a.price_change_percentage?.h24),
      }
    })
    .filter((p) => isMint(p.pool))
    .sort((x, y) => (y.liquidityUsd ?? 0) - (x.liquidityUsd ?? 0))
}

export const fetchTokenPools = async (mint: string) => parseTokenPools(await get(`/tokens/${mint}/pools`))

// ---------------------------------------------------------------- trades and candles

export interface Trade {
  ts: number
  kind: 'buy' | 'sell'
  wallet: string
  usd: number
  tx: string
  /** Amount of the watched token bought or sold (UI units); null if CoinGecko didn't say. */
  tokens?: number | null
}

export function parseTrades(json: any): Trade[] {
  const out: Trade[] = []
  for (const d of (json?.data ?? []) as any[]) {
    const a = d?.attributes
    if (!a?.tx_from_address || (a.kind !== 'buy' && a.kind !== 'sell') || a.is_anomalous === true) continue
    const t = ts(a.block_timestamp)
    const v = num(a.volume_in_usd)
    if (t == null || v == null) continue
    // With ?token=<mint>, a buy receives the token (to_*) and a sell gives it away (from_*).
    const tokens = num(a.kind === 'buy' ? a.to_token_amount : a.from_token_amount)
    out.push({ ts: t, kind: a.kind, wallet: String(a.tx_from_address), usd: v, tx: String(a.tx_hash ?? ''), tokens })
  }
  return out.sort((x, y) => y.ts - x.ts)
}

export const fetchTrades = async (pool: string, mint: string) =>
  parseTrades(await get(`/pools/${pool}/trades`, { token: mint }))

export interface Candle {
  t: number
  o: number
  h: number
  l: number
  c: number
  v: number
}

export function parseOhlcv(json: any): Candle[] {
  return ((json?.data?.attributes?.ohlcv_list ?? []) as any[])
    .map((r) => r.map(Number))
    .filter((r) => r.length === 6 && r.every(Number.isFinite))
    .map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }))
    .sort((x, y) => x.t - y.t)
}

export const fetchCandles = async (
  pool: string,
  mint: string,
  unit: 'minute' | 'hour' = 'minute',
  aggregate = 5,
  limit = 96,
) =>
  parseOhlcv(
    await get(`/pools/${pool}/ohlcv/${unit}`, {
      aggregate: String(aggregate),
      limit: String(limit),
      token: mint,
      currency: 'usd',
    }),
  )

// ---------------------------------------------------------------- top holders (Analyst plan)

export interface TopHolder {
  rank: number
  address: string
  label: string | null
  pct: number
  /** Tokens held (CoinGecko `amount`), when reported. */
  amount?: number | null
  /** Solscan page for the wallet (only https://solscan.io links are kept). */
  explorerUrl?: string | null
  /** USD value of the position now. */
  valueUsd?: number | null
  /** Paper profit in USD and in percent of what was paid (computed from the USD fields). */
  unrealizedUsd?: number | null
  unrealizedPct?: number | null
  /** Profit already taken by selling, in USD, and the average price paid. */
  realizedUsd?: number | null
  avgBuyUsd?: number | null
  buys?: number | null
  sells?: number | null
}

/** Percent paper profit from value and unrealized PnL in USD: profit / (value − profit). */
export function pnlPct(valueUsd: number | null, unrealizedUsd: number | null): number | null {
  if (valueUsd == null || unrealizedUsd == null) return null
  const cost = valueUsd - unrealizedUsd
  return cost > 0 ? (unrealizedUsd / cost) * 100 : null
}

export function parseTopHolders(json: any): TopHolder[] {
  const list = (json?.data?.attributes?.holders ?? []) as any[]
  const out: TopHolder[] = []
  for (const h of list) {
    const pct = num(h?.percentage)
    if (typeof h?.address !== 'string' || pct == null) continue
    const valueUsd = num(h.value)
    const unrealizedUsd = num(h.unrealized_pnl_usd)
    out.push({
      rank: num(h.rank) ?? out.length + 1,
      address: h.address,
      label: typeof h.label === 'string' && h.label ? h.label : null,
      pct,
      amount: num(h.amount),
      explorerUrl:
        typeof h.explorer_url === 'string' && h.explorer_url.startsWith('https://solscan.io/') ? h.explorer_url : null,
      valueUsd,
      unrealizedUsd,
      unrealizedPct: pnlPct(valueUsd, unrealizedUsd),
      realizedUsd: num(h.realized_pnl_usd),
      avgBuyUsd: num(h.average_buy_price_usd),
      buys: num(h.total_buy_count),
      sells: num(h.total_sell_count),
    })
  }
  return out.sort((a, b) => a.rank - b.rank)
}

export const fetchTopHolders = async (mint: string) =>
  parseTopHolders(await get(`/tokens/${mint}/top_holders`, { holders: '40', include_pnl_details: 'true' }))

// ---------------------------------------------------------------- token market data (single and batch)

export interface TokenMarket {
  mint: string
  symbol: string
  name: string
  priceUsd: number | null
  fdvUsd: number | null
  marketCapUsd: number | null
  reserveUsd: number | null
  /** Pump.fun-style launchpad: bonding-curve progress and whether it graduated to a DEX pool. */
  launchpad: { progressPct: number | null; completed: boolean } | null
}

const toMarket = (d: any): TokenMarket | null => {
  const a = d?.attributes ?? {}
  if (typeof a.address !== 'string') return null
  const lp = a.launchpad_details
  return {
    mint: a.address,
    symbol: String(a.symbol ?? ''),
    name: String(a.name ?? ''),
    priceUsd: num(a.price_usd),
    fdvUsd: num(a.fdv_usd),
    marketCapUsd: num(a.market_cap_usd),
    reserveUsd: num(a.total_reserve_in_usd),
    launchpad:
      lp && typeof lp === 'object'
        ? { progressPct: num(lp.graduation_percentage), completed: lp.completed === true }
        : null,
  }
}

export function parseTokenMarkets(json: any): TokenMarket[] {
  const list = Array.isArray(json?.data) ? json.data : json?.data ? [json.data] : []
  return list.map(toMarket).filter((m: TokenMarket | null): m is TokenMarket => !!m)
}

export const fetchTokenMarket = async (mint: string) => parseTokenMarkets(await get(`/tokens/${mint}`))[0] ?? null

/** Up to 30 tokens per call (the backend's limit). */
export async function fetchTokenMarkets(mints: string[]): Promise<TokenMarket[]> {
  const out: TokenMarket[] = []
  for (let i = 0; i < mints.length; i += 30)
    out.push(...parseTokenMarkets(await get(`/tokens/multi/${mints.slice(i, i + 30).join(',')}`)))
  return out
}

/** The base token of a pool (a DexScreener / GeckoTerminal link holds a pool address, not a mint). */
export function parsePoolBaseMint(json: any): string | null {
  const id = json?.data?.relationships?.base_token?.data?.id
  const mint = addressFromId(id)
  return mint && isMint(mint) ? mint : null
}

export const fetchPoolBaseMint = async (pool: string) =>
  parsePoolBaseMint(await get(`/pools/${pool}`, { include: 'base_token' }))
