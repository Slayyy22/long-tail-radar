// Swaps through Jupiter (https://dev.jup.ag/docs/swap-api). The app gets a quote, Jupiter builds the
// transaction, and the user's wallet signs and sends it. The app never holds keys or funds.

import { toUint8Array } from 'js-base64'
import { BACKEND_URL } from '@/constants/radar-config'

// Through our Worker, which adds the Jupiter API key; the keyless lite-api is the fallback for an older backend.
const JUP = `${BACKEND_URL}/jup`
const LITE = 'https://lite-api.jup.ag/swap/v1'

async function jup(path: string, init?: RequestInit): Promise<Response> {
  try {
    const res = await fetch(`${JUP}${path}`, init)
    if (res.status !== 404) return res
    // An older Worker without the /jup route answers its generic "not found".
    const j = await res
      .clone()
      .json()
      .catch(() => null)
    if (j?.error !== 'not found') return res
  } catch {
    // backend unreachable: try Jupiter directly
  }
  return fetch(`${LITE}${path}`, init)
}

export const SOL_MINT = 'So11111111111111111111111111111111111111112'
export const DEFAULT_SLIPPAGE_BPS = 300

export interface Quote {
  inputMint: string
  outputMint: string
  inAmount: bigint
  outAmount: bigint
  minOutAmount: bigint
  priceImpactPct: number
  route: string[]
  usdValue: number | null
  raw: unknown
}

export function parseQuote(j: any): Quote {
  if (!j?.outAmount || !j?.inAmount) throw new Error(j?.error ?? 'No route found for this token')
  const route: string[] = []
  for (const r of (j.routePlan ?? []) as any[]) {
    const label = r?.swapInfo?.label
    if (typeof label === 'string' && !route.includes(label)) route.push(label)
  }
  return {
    inputMint: String(j.inputMint),
    outputMint: String(j.outputMint),
    inAmount: BigInt(j.inAmount),
    outAmount: BigInt(j.outAmount),
    minOutAmount: BigInt(j.otherAmountThreshold ?? j.outAmount),
    priceImpactPct: Number(j.priceImpactPct ?? 0) * 100,
    route,
    usdValue: j.swapUsdValue != null && Number.isFinite(Number(j.swapUsdValue)) ? Number(j.swapUsdValue) : null,
    raw: j,
  }
}

export async function getQuote(
  inputMint: string,
  outputMint: string,
  amount: bigint,
  slippageBps = DEFAULT_SLIPPAGE_BPS,
): Promise<Quote> {
  const q = new URLSearchParams({ inputMint, outputMint, amount: amount.toString(), slippageBps: String(slippageBps) })
  const res = await jup(`/quote?${q}`)
  const j = await res.json().catch(() => null)
  if (!res.ok) throw new Error(j?.error ?? `Quote failed (${res.status})`)
  return parseQuote(j)
}

/** The swap transaction Jupiter built for this quote, as wire bytes ready for the wallet to sign. */
export async function buildSwapTransaction(quote: Quote, userPublicKey: string): Promise<Uint8Array> {
  const res = await jup('/swap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      quoteResponse: quote.raw,
      userPublicKey,
      dynamicComputeUnitLimit: true,
      dynamicSlippage: false,
      prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 1_000_000, priorityLevel: 'high' } },
    }),
  })
  const j = await res.json().catch(() => null)
  if (!res.ok || typeof j?.swapTransaction !== 'string')
    throw new Error(j?.error ?? `Could not build the swap (${res.status})`)
  return toUint8Array(j.swapTransaction)
}

/** Raw integer amount from a decimal string, without floating-point rounding. */
export function toRaw(amount: string, decimals: number): bigint {
  const [whole, frac = ''] = amount.trim().split('.')
  if (!/^\d+$/.test(whole || '0') || !/^\d*$/.test(frac)) throw new Error('Invalid amount')
  return (
    BigInt(whole || '0') * 10n ** BigInt(decimals) + BigInt((frac + '0'.repeat(decimals)).slice(0, decimals) || '0')
  )
}

/** Decimal string from a raw integer amount, trimmed to `maxFraction` digits. */
export function fromRaw(raw: bigint, decimals: number, maxFraction = 4): string {
  const base = 10n ** BigInt(decimals)
  const whole = raw / base
  let frac = (raw % base).toString().padStart(decimals, '0').slice(0, maxFraction).replace(/0+$/, '')
  if (whole === 0n && !frac && raw > 0n) {
    // Tiny amounts: show up to two significant digits instead of rounding to zero.
    const full = (raw % base).toString().padStart(decimals, '0')
    frac = full.slice(0, full.search(/[1-9]/) + 2).replace(/0+$/, '')
  }
  return whole.toLocaleString('en-US') + (frac ? '.' + frac : '')
}
