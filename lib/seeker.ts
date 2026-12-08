import { RPC_URL } from '@/lib/mint-account'

/**
 * Seeker status for a wallet, read from Solana mainnet.
 * Seeker Genesis Token: a Token-2022 NFT whose mint is a member of the SGT group (Solana Mobile docs).
 * SKR: the Solana Mobile ecosystem token (SPL), wallet balance only (staked SKR is not counted).
 */

export const SGT_GROUP = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te'
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

export interface SeekerStatus {
  genesis: boolean
  skr: number
}

async function rpc(method: string, params: unknown[]): Promise<any> {
  const res = await fetch(RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  if (!res.ok) throw new Error(`RPC ${res.status}`)
  const j = await res.json()
  if (j.error) throw new Error(j.error.message ?? 'RPC error')
  return j.result
}

/** Mints of NFT-like token accounts (amount 1, 0 decimals) from a getTokenAccountsByOwner result. */
export function nftMints(result: any): string[] {
  const out: string[] = []
  for (const a of (result?.value ?? []) as any[]) {
    const info = a?.account?.data?.parsed?.info
    const amt = info?.tokenAmount
    if (info?.mint && amt?.decimals === 0 && amt?.amount === '1') out.push(info.mint)
  }
  return out
}

/** True if any mint in a getMultipleAccounts result is a member of the SGT group. */
export function hasGenesisMember(result: any): boolean {
  return ((result?.value ?? []) as any[]).some((v) =>
    ((v?.data?.parsed?.info?.extensions ?? []) as any[]).some(
      (e) => e?.extension === 'tokenGroupMember' && e?.state?.group === SGT_GROUP,
    ),
  )
}

/** Sum of uiAmount over token accounts from a getTokenAccountsByOwner result. */
export function tokenBalance(result: any): number {
  return ((result?.value ?? []) as any[]).reduce(
    (x, a) => x + (Number(a?.account?.data?.parsed?.info?.tokenAmount?.uiAmount) || 0),
    0,
  )
}

export async function fetchSeekerStatus(owner: string): Promise<SeekerStatus> {
  const [t22, skr] = await Promise.all([
    rpc('getTokenAccountsByOwner', [owner, { programId: TOKEN_2022 }, { encoding: 'jsonParsed' }]),
    rpc('getTokenAccountsByOwner', [owner, { mint: SKR_MINT }, { encoding: 'jsonParsed' }]),
  ])
  const mints = nftMints(t22).slice(0, 100)
  const genesis = mints.length
    ? hasGenesisMember(await rpc('getMultipleAccounts', [mints, { encoding: 'jsonParsed' }]))
    : false
  return { genesis, skr: tokenBalance(skr) }
}
