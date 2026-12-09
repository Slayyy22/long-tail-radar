// Guard: the backend watches tokens you bought and pushes an alert when the creator wallet sells,
// liquidity drops sharply or selling turns heavy. These calls register and manage those watches.

import { BACKEND_URL } from '@/constants/radar-config'

export interface Watch {
  id: string
  mint: string
  symbol: string
  owner: string | null
  pool: string | null
  creatorWallet: string | null
  baselineLiquidityUsd: number | null
  /** Pool liquidity (USD) when Guard was turned on; older backends don't send it. */
  startLiquidityUsd?: number | null
  createdAt: number
  lastCheck: number | null
  active: boolean
}

export interface GuardAlert {
  watch_id: string
  mint: string
  kind: 'CREATOR_SOLD' | 'LIQUIDITY_DROP' | 'SELL_PRESSURE'
  title: string
  body: string
  data: Record<string, string | number>
  ts: number
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  if (!BACKEND_URL) throw new Error('Guard needs the backend: set EXPO_PUBLIC_BACKEND_URL')
  const res = await fetch(BACKEND_URL + path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((j as any)?.error ?? `Guard request failed (${res.status})`)
  return j as T
}

export const startWatch = (pushToken: string, mint: string, symbol?: string, owner?: string | null) =>
  call<{ watch: Watch }>('/guard/watch', {
    method: 'POST',
    body: JSON.stringify({ pushToken, mint, symbol, owner: owner ?? undefined }),
  }).then((r) => r.watch)

export const listWatches = (pushToken: string) =>
  call<{ watches: Watch[]; alerts: GuardAlert[] }>(`/guard/watches?pushToken=${encodeURIComponent(pushToken)}`)

export const stopWatch = (id: string, pushToken: string) =>
  call<{ ok: boolean }>(`/guard/watch/${id}?pushToken=${encodeURIComponent(pushToken)}`, { method: 'DELETE' })

export const sendTestAlert = (pushToken: string) =>
  call<{ ok: boolean; error?: string }>('/guard/test', { method: 'POST', body: JSON.stringify({ pushToken }) })

/** What each alert means, shown in the app next to the rules. */
export const GUARD_RULES = [
  { kind: 'CREATOR_SOLD', text: 'The wallet that created the token sells $100 or more (one push per 10 minutes)' },
  { kind: 'LIQUIDITY_DROP', text: 'Pool liquidity falls 40% or more' },
  { kind: 'SELL_PRESSURE', text: 'Selling outweighs buying 3 to 1 within 10 minutes' },
] as const
