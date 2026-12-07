import { useState } from 'react'
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { colors, t } from '@/constants/theme'
import { buildSwapTransaction, fromRaw, getQuote, SOL_MINT, toRaw, type Quote } from '@/lib/jupiter'

const AMOUNTS = ['0.01', '0.05', '0.1', '0.25']

type Step =
  | { kind: 'idle' }
  | { kind: 'quoting' }
  | { kind: 'quoted'; quote: Quote }
  | { kind: 'signing'; quote: Quote }
  | { kind: 'done'; signature: string; quote: Quote }
  | { kind: 'error'; message: string }

/** Buy a token with SOL through Jupiter; the connected wallet signs and sends. */
export function BuyCard({
  mint,
  symbol,
  decimals,
  onBought,
}: {
  mint: string
  symbol: string
  decimals: number | null
  onBought?: (signature: string) => void
}) {
  const { account, chain, connect, sendSerializedTransaction } = useSeekerWallet()
  const [amount, setAmount] = useState(AMOUNTS[1])
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const mainnet = chain === 'solana:mainnet'

  const quote = async (a: string) => {
    setAmount(a)
    setStep({ kind: 'quoting' })
    try {
      setStep({ kind: 'quoted', quote: await getQuote(SOL_MINT, mint, toRaw(a, 9)) })
    } catch (e) {
      setStep({ kind: 'error', message: (e as Error).message })
    }
  }

  const confirm = async (q: Quote) => {
    setStep({ kind: 'signing', quote: q })
    try {
      const acct = account ?? (await connect())
      // Quotes go stale within seconds; build from a fresh one at the same size.
      const fresh = await getQuote(SOL_MINT, mint, q.inAmount)
      const tx = await buildSwapTransaction(fresh, acct.address)
      const signature = await sendSerializedTransaction(tx)
      setStep({ kind: 'done', signature, quote: fresh })
      onBought?.(signature)
    } catch (e) {
      setStep({ kind: 'error', message: (e as Error).message })
    }
  }

  const out = (q: Quote) =>
    decimals != null ? `${fromRaw(q.outAmount, decimals)} ${symbol}` : `${q.outAmount.toString()} units`

  return (
    <View style={[t.card, { gap: 10 }]}>
      <Text style={t.h2}>Buy {symbol}</Text>
      {!mainnet ? (
        <Text style={t.dim}>Switch the network to mainnet on the Wallet tab to buy.</Text>
      ) : (
        <>
          <View style={[t.row, { gap: 8 }]}>
            {AMOUNTS.map((a) => (
              <Pressable
                key={a}
                onPress={() => quote(a)}
                style={[
                  t.pill,
                  {
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderColor: amount === a && step.kind !== 'idle' ? colors.accent : colors.cardBorder,
                  },
                ]}
                accessibilityRole="button"
              >
                <Text style={{ color: colors.text }}>{a} SOL</Text>
              </Pressable>
            ))}
          </View>

          {step.kind === 'idle' && <Text style={t.dim}>Pick an amount to get a quote from Jupiter.</Text>}
          {step.kind === 'quoting' && <ActivityIndicator color={colors.accent} />}
          {(step.kind === 'quoted' || step.kind === 'signing') && (
            <View style={{ gap: 6 }}>
              <Text style={t.body}>
                You get about <Text style={{ fontWeight: '700' }}>{out(step.quote)}</Text>
              </Text>
              <Text style={t.dim}>
                Minimum after {(300 / 100).toFixed(0)}% slippage:{' '}
                {decimals != null ? fromRaw(step.quote.minOutAmount, decimals) : step.quote.minOutAmount.toString()} ·
                price impact{' '}
                <Text
                  style={{
                    color:
                      step.quote.priceImpactPct > 3
                        ? colors.danger
                        : step.quote.priceImpactPct > 1
                          ? colors.caution
                          : colors.textDim,
                  }}
                >
                  {step.quote.priceImpactPct.toFixed(2)}%
                </Text>
                {step.quote.route.length ? ` · via ${step.quote.route.join(', ')}` : ''}
              </Text>
              <Pressable
                style={[t.button, step.kind === 'signing' && { opacity: 0.6 }]}
                disabled={step.kind === 'signing'}
                onPress={() => confirm(step.quote)}
                accessibilityRole="button"
              >
                {step.kind === 'signing' ? (
                  <ActivityIndicator color="#06140c" />
                ) : (
                  <Text style={t.buttonText}>{account ? 'Confirm in wallet' : 'Connect wallet & buy'}</Text>
                )}
              </Pressable>
            </View>
          )}
          {step.kind === 'done' && (
            <View style={{ gap: 6 }}>
              <Text style={[t.body, { color: colors.ok }]}>Sent: {out(step.quote)} on the way.</Text>
              <Pressable
                onPress={() => Linking.openURL(`https://solscan.io/tx/${step.signature}`)}
                accessibilityRole="link"
              >
                <Text style={[t.dim, { textDecorationLine: 'underline' }]}>View transaction on Solscan</Text>
              </Pressable>
            </View>
          )}
          {step.kind === 'error' && <Text style={{ color: colors.danger }}>{step.message}</Text>}
          <Text style={[t.dim, { fontSize: 11 }]}>
            Quotes and routing by Jupiter. Your wallet signs; Long-Tail Radar never holds your funds.
          </Text>
        </>
      )}
    </View>
  )
}
