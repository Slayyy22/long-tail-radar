import { isMint } from '@/lib/coingecko'

/**
 * Finds a Solana address in pasted or shared text: a bare mint, or a link that contains one.
 * Splits on anything that is not base58, so a longer string (a transaction signature) is never cut
 * down to a fake 44-character "address". A DexScreener link holds a pool address; the token screen
 * resolves that to its token.
 */
export function extractMint(text: string): string | null {
  return text.split(/[^1-9A-HJ-NP-Za-km-z]+/).find((t) => t.length >= 32 && t.length <= 44 && isMint(t)) ?? null
}
