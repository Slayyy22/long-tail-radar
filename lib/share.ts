import type { BotActivity } from '@/lib/bot-activity'
import type { ExitCheck } from '@/lib/exit'
import { price, usd } from '@/lib/format'
import type { Scan, Signal } from '@/lib/scan'

/**
 * A plain-text fact sheet to paste into Telegram or X: what the checks found, with sources and the time
 * of the check, so a shared scan never looks fresher than it is. Facts only, no advice.
 */
export function buildShareText({
  symbol,
  name,
  mint,
  priceUsd,
  liquidityUsd,
  scan,
  bots,
  exit,
  now,
}: {
  symbol: string
  name?: string | null
  mint: string
  priceUsd: number | null
  liquidityUsd: number | null
  scan: Scan
  bots: BotActivity | null
  exit: ExitCheck | null
  now: number
}): string {
  const line = (s: Signal) => `${s.label} ${s.value}`
  const pick = (st: Signal['status']) => scan.signals.filter((s) => s.status === st && s.key !== 'metadata')
  const red = pick('danger')
  const amber = pick('caution')
  const clear = pick('ok')
  const time = new Date(now * 1000).toISOString().slice(0, 16).replace('T', ' ')

  const out = [
    `${symbol}${name ? ` (${name})` : ''} · Long-Tail Radar scan`,
    `Mint: ${mint}`,
    `Price ${price(priceUsd)} · Liquidity ${usd(liquidityUsd)}`,
    '',
    red.length ? `🔴 Red flags: ${red.map(line).join(' · ')}` : '🔴 Red flags: none found',
    amber.length ? `🟠 Caution: ${amber.map(line).join(' · ')}` : '',
    clear.length ? `🟢 Clear: ${clear.map(line).join(' · ')}` : '',
  ]
  if (exit?.roundTripPct != null)
    out.push(`↔️ Round trip (0.1 SOL in and out): −${Math.max(0, -exit.roundTripPct).toFixed(1)}%`)
  if (bots && bots.status !== 'unknown')
    out.push(`🤖 Top 5 wallets made ${Math.round(bots.top5Share * 100)}% of the last ${bots.trades} trades`)
  out.push(
    '',
    `Checked ${time} UTC · Data by CoinGecko API, Solana RPC and Jupiter`,
    'Facts from on-chain data, not advice.',
  )
  return out.filter((l, i, a) => l !== '' || (i > 0 && a[i - 1] !== '')).join('\n')
}
