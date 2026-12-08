import { rpc } from '@/lib/rpc'

/** How much of one token a wallet holds, summed over its token accounts. */
export interface TokenBalance {
  raw: bigint
  ui: number
  decimals: number
}

export function parseTokenBalance(result: any): TokenBalance | null {
  let raw = 0n
  let ui = 0
  let decimals: number | null = null
  for (const a of (result?.value ?? []) as any[]) {
    const amt = a?.account?.data?.parsed?.info?.tokenAmount
    if (!amt?.amount) continue
    raw += BigInt(amt.amount)
    ui += Number(amt.uiAmount) || 0
    decimals = Number(amt.decimals)
  }
  return raw > 0n && decimals != null ? { raw, ui, decimals } : null
}

export async function fetchTokenBalance(owner: string, mint: string): Promise<TokenBalance | null> {
  return parseTokenBalance(await rpc('getTokenAccountsByOwner', [owner, { mint }, { encoding: 'jsonParsed' }]))
}

/** A share of a raw balance, e.g. 25 / 50 / 100 percent. */
export const portion = (raw: bigint, pct: number) => (raw * BigInt(Math.round(pct * 100))) / 10000n
