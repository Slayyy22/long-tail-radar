import { isMint } from '@/lib/coingecko'

/** Finds a Solana address in pasted or shared text: a bare mint, or a link that contains one. */
export function extractMint(text: string): string | null {
  const m = text.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g)
  return m?.find(isMint) ?? null
}
