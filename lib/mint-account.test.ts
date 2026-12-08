import { describe, expect, it } from 'vitest'
import { parseMintAccount } from '@/lib/mint-account'
import { token2022 } from '@/lib/scan'

const acct = (program: string, info: any) => ({
  result: { value: { data: { program, parsed: { type: 'mint', info } } } },
})

describe('mint account', () => {
  it('reads a classic SPL mint', () => {
    const m = parseMintAccount(acct('spl-token', { mintAuthority: null, freezeAuthority: null, decimals: 6 }))!
    expect(m).toMatchObject({
      program: 'spl-token',
      mintAuthority: false,
      freezeAuthority: false,
      permanentDelegate: null,
    })
    expect(token2022(m)).toEqual([expect.objectContaining({ key: 'extensions', status: 'ok', value: 'None' })])
  })

  it('reads Token-2022 traps', () => {
    const m = parseMintAccount(
      acct('spl-token-2022', {
        mintAuthority: null,
        freezeAuthority: 'F',
        extensions: [
          { extension: 'permanentDelegate', state: { delegate: 'D' } },
          {
            extension: 'transferFeeConfig',
            state: {
              newerTransferFee: { transferFeeBasisPoints: 1500 },
              olderTransferFee: { transferFeeBasisPoints: 0 },
            },
          },
          { extension: 'transferHook', state: { programId: null } },
          { extension: 'tokenMetadata', state: { updateAuthority: 'U' } },
        ],
      }),
    )!
    expect(m).toMatchObject({ permanentDelegate: 'D', transferFeeBps: 1500, transferHook: null, metadataMutable: true })
    const keys = Object.fromEntries(token2022(m).map((s) => [s.key, s.status]))
    expect(keys).toMatchObject({ delegate: 'danger', transferFee: 'danger', metadata: 'unknown' })
    expect(keys.transferHook).toBeUndefined()
    expect(keys.extensions).toBeUndefined()
  })

  it('ignores anything that is not a mint', () => {
    expect(parseMintAccount({ result: { value: null } })).toBeNull()
    expect(
      parseMintAccount(
        acct('spl-token', {}).result ? { result: { value: { data: { parsed: { type: 'account' } } } } } : {},
      ),
    ).toBeNull()
  })

  it('flags a fee or hook that can still be switched on', () => {
    const m = parseMintAccount(
      acct('spl-token-2022', {
        mintAuthority: null,
        freezeAuthority: null,
        extensions: [
          {
            extension: 'transferFeeConfig',
            state: { transferFeeConfigAuthority: 'A', newerTransferFee: { transferFeeBasisPoints: 0 } },
          },
          { extension: 'transferHook', state: { authority: 'B', programId: null } },
        ],
      }),
    )!
    const keys = Object.fromEntries(token2022(m).map((s) => [s.key, s.status]))
    expect(keys).toMatchObject({ feeAuthority: 'caution', hookAuthority: 'caution' })
    expect(keys.extensions).toBeUndefined()
  })
})
