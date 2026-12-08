import { describe, expect, it } from 'vitest'
import { hasGenesisMember, nftMints, SGT_GROUP, tokenBalance } from '@/lib/seeker'

const acct = (mint: string, amount: string, decimals: number, uiAmount = Number(amount)) => ({
  account: { data: { parsed: { info: { mint, tokenAmount: { amount, decimals, uiAmount } } } } },
})

describe('seeker status', () => {
  it('picks NFT-like token accounts', () => {
    expect(nftMints({ value: [acct('A', '1', 0), acct('B', '5', 0), acct('C', '1', 6)] })).toEqual(['A'])
  })

  it('recognises a Seeker Genesis Token by its group', () => {
    const member = (group: string) => ({
      data: { parsed: { info: { extensions: [{ extension: 'tokenGroupMember', state: { group } }] } } },
    })
    expect(hasGenesisMember({ value: [member('Other'), member(SGT_GROUP)] })).toBe(true)
    expect(hasGenesisMember({ value: [member('Other'), null] })).toBe(false)
  })

  it('adds up a token balance', () => {
    expect(tokenBalance({ value: [acct('S', '1000000', 6, 1), acct('S', '2500000', 6, 2.5)] })).toBe(3.5)
    expect(tokenBalance({ value: [] })).toBe(0)
  })
})
