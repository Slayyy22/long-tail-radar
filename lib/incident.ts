import type { Trade } from '@/lib/coingecko'
import { usd } from '@/lib/format'
import type { GuardAlert, Watch } from '@/lib/guard-api'
import type { Status } from '@/lib/scan'

/** What Guard saw, step by step, for one alert. Facts only. */

export interface ReplayStep {
  ts: number | null
  status: Status
  title: string
  trades?: Trade[]
}

export interface Incident {
  headline: string
  sub: string
  /** Heavy selling is a caution (amber); creator sales and pulled liquidity are red. */
  tone: 'danger' | 'caution'
  steps: ReplayStep[]
  liquidity: { start: number; now: number; changePct: number } | null
  tx: string | null
}

export const LIQUIDITY_ALERT_DROP = 0.4
const WINDOW_S = 600
const byTime = (list: Trade[]) => [...list].sort((a, b) => a.ts - b.ts)

const KIND_TITLE: Record<GuardAlert['kind'], string> = {
  CREATOR_SOLD: 'Creator wallet sold',
  LIQUIDITY_DROP: 'Liquidity dropped',
  SELL_PRESSURE: 'Heavy selling',
}

export function buildIncident({
  watch,
  alert,
  trades,
  liquidityNow,
}: {
  watch: Watch | null
  alert: GuardAlert
  trades: Trade[]
  liquidityNow: number | null
}): Incident {
  const steps: ReplayStep[] = []
  if (watch) {
    steps.push({ ts: watch.createdAt, status: 'ok', title: 'Added to Nightwatch' })
    if (alert.ts - watch.createdAt > 120)
      steps.push({ ts: null, status: 'unknown', title: 'Checked every minute · no rule hit' })
  }

  let sub = ''
  const near = trades.filter((t) => t.ts <= alert.ts && t.ts >= alert.ts - WINDOW_S)
  if (alert.kind === 'CREATOR_SOLD') {
    const sold = near.filter((t) => t.kind === 'sell' && !!watch?.creatorWallet && t.wallet === watch.creatorWallet)
    const total = Number(alert.data.usd ?? sold.reduce((x, t) => x + t.usd, 0))
    sub = `${usd(total)} out${sold.length ? ` · ${sold.length} sell${sold.length > 1 ? 's' : ''}` : ''}`
    steps.push({
      ts: sold[sold.length - 1]?.ts ?? alert.ts,
      status: 'danger',
      title: `Creator ${watch?.creatorWallet ? short(watch.creatorWallet) + ' ' : ''}sells ${usd(total)}`,
      trades: byTime(sold.slice(0, 5)),
    })
  } else if (alert.kind === 'SELL_PRESSURE') {
    // The five biggest sells of the window, shown in the order they happened.
    const sells = near.filter((t) => t.kind === 'sell').sort((a, b) => b.usd - a.usd)
    sub = `${usd(Number(alert.data.sellUsd ?? 0))} sold vs ${usd(Number(alert.data.buyUsd ?? 0))} bought in 10 min`
    steps.push({
      ts: alert.ts,
      status: 'caution',
      title: 'Selling outweighed buying 3 to 1',
      trades: byTime(sells.slice(0, 5)),
    })
  } else {
    const from = Number(alert.data.from ?? watch?.baselineLiquidityUsd ?? 0)
    const to = Number(alert.data.to ?? 0)
    const pct = alert.data.dropPct != null ? ` · depth −${alert.data.dropPct}%` : ''
    sub = `${usd(from)} → ${usd(to)}${pct}`
    steps.push({
      ts: alert.ts,
      status: 'danger',
      title: `Liquidity pulled from the pool: ${usd(from)} → ${usd(to)}${pct ? `, depth down ${alert.data.dropPct}% beyond price moves` : ''}`,
    })
  }
  steps.push({ ts: alert.ts, status: 'caution', title: 'Push alert sent to this phone' })

  // A liquidity alert carries its own "from"; otherwise compare with the level when Guard was turned on.
  const start =
    alert.kind === 'LIQUIDITY_DROP' && alert.data.from != null
      ? Number(alert.data.from)
      : (watch?.startLiquidityUsd ?? watch?.baselineLiquidityUsd ?? null)
  const now = liquidityNow ?? (alert.kind === 'LIQUIDITY_DROP' ? Number(alert.data.to) : null)
  const liquidity = start && now != null && start > 0 ? { start, now, changePct: ((now - start) / start) * 100 } : null

  return {
    headline: KIND_TITLE[alert.kind],
    tone: alert.kind === 'SELL_PRESSURE' ? 'caution' : 'danger',
    sub,
    steps,
    liquidity,
    tx: typeof alert.data.tx === 'string' ? alert.data.tx : null,
  }
}

/** The three lights on a Guard watch row: creator · liquidity · flow, from its alerts in the last 24 hours. */
export function watchLights(watch: Watch, alerts: GuardAlert[], now: number): Status[] {
  const recent = alerts.filter((a) => a.watch_id === watch.id && now - a.ts < 86400)
  const hit = (k: GuardAlert['kind']) => recent.some((a) => a.kind === k)
  return [
    hit('CREATOR_SOLD') ? 'danger' : watch.creatorWallet ? 'ok' : 'unknown',
    hit('LIQUIDITY_DROP') ? 'danger' : watch.baselineLiquidityUsd != null ? 'ok' : 'unknown',
    hit('SELL_PRESSURE') ? 'caution' : 'ok',
  ]
}

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`
