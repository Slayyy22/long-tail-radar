/**
 * The mint account read straight from Solana: authorities and Token-2022 extensions.
 * Extensions can trap holders even when mint and freeze authority are revoked:
 * a permanent delegate can move or burn anyone's tokens, a transfer fee taxes every transfer,
 * a transfer hook runs custom code on each transfer, a pausable mint can stop all transfers.
 */

export const RPC_URL = process.env.EXPO_PUBLIC_RPC_URL || 'https://api.mainnet-beta.solana.com'

export interface MintAccount {
  program: 'spl-token' | 'spl-token-2022'
  mintAuthority: boolean
  freezeAuthority: boolean
  permanentDelegate: string | null
  /** Highest configured transfer fee in basis points (0 = none). */
  transferFeeBps: number
  transferHook: string | null
  /** Someone can still change the transfer fee / set a transfer hook later. */
  feeAuthority?: boolean
  hookAuthority?: boolean
  pausable: boolean
  paused: boolean
  nonTransferable: boolean
  defaultFrozen: boolean
  /** Token-2022 on-mint metadata: true if someone can still change name/symbol/logo; null if not on the mint. */
  metadataMutable: boolean | null
}

const ext = (exts: any[], name: string) => exts.find((e) => e?.extension === name)?.state

export function parseMintAccount(json: any): MintAccount | null {
  const v = json?.result?.value
  const parsed = v?.data?.parsed
  if (!parsed || parsed.type !== 'mint') return null
  const info = parsed.info ?? {}
  const program = v.data.program === 'spl-token-2022' ? 'spl-token-2022' : 'spl-token'
  const exts: any[] = Array.isArray(info.extensions) ? info.extensions : []
  const fee = ext(exts, 'transferFeeConfig')
  const bps = Math.max(
    Number(fee?.newerTransferFee?.transferFeeBasisPoints ?? 0) || 0,
    Number(fee?.olderTransferFee?.transferFeeBasisPoints ?? 0) || 0,
  )
  const pause = ext(exts, 'pausableConfig')
  const meta = ext(exts, 'tokenMetadata')
  return {
    program,
    mintAuthority: !!info.mintAuthority,
    freezeAuthority: !!info.freezeAuthority,
    permanentDelegate: ext(exts, 'permanentDelegate')?.delegate ?? null,
    transferFeeBps: bps,
    transferHook: ext(exts, 'transferHook')?.programId ?? null,
    feeAuthority: !!fee?.transferFeeConfigAuthority,
    hookAuthority: !!ext(exts, 'transferHook')?.authority,
    pausable: !!pause,
    paused: pause?.paused === true,
    nonTransferable: exts.some((e) => e?.extension === 'nonTransferable'),
    defaultFrozen: ext(exts, 'defaultAccountState')?.accountState === 'frozen',
    metadataMutable: meta ? !!meta.updateAuthority : null,
  }
}

export async function fetchMintAccount(mint: string): Promise<MintAccount | null> {
  const res = await fetch(RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getAccountInfo',
      params: [mint, { encoding: 'jsonParsed' }],
    }),
  })
  if (!res.ok) throw new Error(`RPC ${res.status}`)
  return parseMintAccount(await res.json())
}
