import { impactLevel } from '@/lib/exit'
import * as Haptics from 'expo-haptics'
import { ArrowRight, Check, ExternalLink } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { colors, fonts, radius, t } from '@/constants/theme'
import {
  buildSwapTransaction,
  DEFAULT_SLIPPAGE_BPS,
  fromRaw,
  getQuote,
  SOL_MINT,
  toRaw,
  type Quote,
} from '@/lib/jupiter'

const AMOUNTS = ['0.01', '0.05', '0.1', '0.25']

type Step =
  | { kind: 'idle' }
  | { kind: 'quoting' }
  | { kind: 'quoted'; quote: Quote }
  | { kind: 'signing'; quote: Quote }
  | { kind: 'done'; signature: string; quote: Quote }
  | { kind: 'error'; message: string }

/**
 * Buy a token with SOL through Jupiter. The flow: pick an amount → fresh quote (impact, route) →
 * the button opens the Seeker wallet, which does the real signing → result.
 * "+ Guard" is a separate, visible choice: if on, the token is registered with Guard after a successful buy.
 */
export function BuyCard({
  mint,
  symbol,
  decimals,
  guarded,
  onBought,
}: {
  mint: string
  symbol: string
  decimals: number | null
  guarded: boolean
  onBought?: (signature: string, armGuard: boolean) => void
}) {
  const { account, chain, connect, sendSerializedTransaction } = useSeekerWallet()
  const [amount, setAmount] = useState<string | null>(null)
  const [armGuard, setArmGuard] = useState(true)
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const mainnet = chain === 'solana:mainnet'

  const quote = async (a: string) => {
    Haptics.selectionAsync().catch(() => {})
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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      setStep({ kind: 'done', signature, quote: fresh })
      onBought?.(signature, armGuard && !guarded)
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {})
      setStep({ kind: 'error', message: (e as Error).message })
    }
  }

  const out = (q: Quote, raw = q.outAmount) =>
    decimals != null ? `${fromRaw(raw, decimals)} ${symbol}` : `${raw.toString()} units`

  const q = step.kind === 'quoted' || step.kind === 'signing' ? step.quote : null
  const impact = q?.priceImpactPct ?? 0

  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        padding: 16,
        gap: 12,
      }}
    >
      <View style={[t.row, { justifyContent: 'space-between' }]}>
        <Text style={t.label}>BUY {symbol.toUpperCase()}</Text>
        <Text style={[t.mono, { fontSize: 10, color: colors.textFaint }]}>via Jupiter</Text>
      </View>

      {!mainnet ? (
        <Text style={t.dim}>Switch the network to mainnet on the Wallet tab to buy.</Text>
      ) : step.kind === 'done' ? (
        <View style={{ gap: 10 }}>
          <View style={[t.row, { gap: 10 }]}>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Check size={18} color={colors.accent} strokeWidth={2.2} />
            </View>
            <Text style={[t.body, { flex: 1 }]}>Sent: about {out(step.quote)} on the way.</Text>
          </View>
          <Pressable
            onPress={() => Linking.openURL(`https://solscan.io/tx/${step.signature}`)}
            accessibilityRole="link"
            style={[t.row, { gap: 6 }]}
          >
            <ExternalLink size={13} color={colors.textDim} strokeWidth={1.8} />
            <Text style={[t.dim, { textDecorationLine: 'underline' }]}>View transaction on Solscan</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={[t.row, { gap: 6 }]}>
            {AMOUNTS.map((a) => {
              const on = amount === a
              return (
                <Pressable
                  key={a}
                  onPress={() => quote(a)}
                  disabled={step.kind === 'signing'}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${a} SOL`}
                  style={{
                    flex: 1,
                    height: 40,
                    borderRadius: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: on ? colors.accent : colors.cardBorder,
                    backgroundColor: on ? colors.accentSoft : 'transparent',
                  }}
                >
                  <Text
                    style={{
                      color: on ? colors.accent : '#cfd9d6',
                      fontFamily: on ? fonts.monoBold : fonts.mono,
                      fontSize: 12,
                    }}
                  >
                    {a}
                  </Text>
                </Pressable>
              )
            })}
          </View>

          {step.kind === 'idle' && (
            <Text style={[t.mono, { fontSize: 11, color: colors.textFaint }]}>Pick an amount in SOL for a quote.</Text>
          )}
          {step.kind === 'quoting' && <ActivityIndicator color={colors.accent} />}
          {step.kind === 'error' && (
            <Text style={{ color: colors.dangerText, fontFamily: fonts.regular, fontSize: 12 }}>{step.message}</Text>
          )}
          {q && (
            <View style={{ gap: 4 }}>
              <Text style={[t.monoBold, { fontSize: 15 }]}>≈ {out(q)}</Text>
              <Text style={[t.mono, { fontSize: 11, color: colors.textDim }]}>
                min {out(q, q.minOutAmount)} at {(DEFAULT_SLIPPAGE_BPS / 100).toFixed(0)}% slippage · impact{' '}
                <Text
                  style={{
                    color:
                      impactLevel(impact) === 'danger'
                        ? colors.danger
                        : impactLevel(impact) === 'caution'
                          ? colors.caution
                          : colors.textDim,
                  }}
                >
                  {impact.toFixed(2)}%
                </Text>
                {q.route.length ? ` · ${q.route.join(' → ')}` : ''}
              </Text>
            </View>
          )}

          {!guarded && (
            <Pressable
              onPress={() => setArmGuard((v) => !v)}
              accessibilityRole="switch"
              accessibilityState={{ checked: armGuard }}
              style={[t.row, { gap: 10, paddingVertical: 4 }]}
            >
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  borderWidth: 1.5,
                  borderColor: armGuard ? colors.accent : colors.textFaint,
                  backgroundColor: armGuard ? colors.accent : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {armGuard ? <Check size={14} color={colors.accentInk} strokeWidth={3} /> : null}
              </View>
              <Text style={[t.body, { fontSize: 13, flex: 1 }]}>
                Also add to Nightwatch after the buy (alerts if things go wrong)
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => q && confirm(q)}
            disabled={!q || step.kind === 'signing'}
            accessibilityRole="button"
            style={[
              t.row,
              {
                height: 54,
                borderRadius: radius.lg,
                backgroundColor: q ? colors.accent : colors.cardRaised,
                paddingHorizontal: 7,
                gap: 12,
                opacity: step.kind === 'signing' ? 0.7 : 1,
              },
            ]}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor: q ? colors.accentInk : colors.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {step.kind === 'signing' ? (
                <ActivityIndicator color={colors.accent} />
              ) : (
                <ArrowRight size={18} color={q ? colors.accent : colors.textFaint} strokeWidth={2} />
              )}
            </View>
            <Text
              style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15, color: q ? colors.accentInk : colors.textFaint }}
            >
              {step.kind === 'signing'
                ? 'Waiting for your wallet…'
                : account
                  ? 'Sign with Seeker'
                  : 'Connect Seeker & sign'}
            </Text>
          </Pressable>
        </>
      )}
      <Text style={[t.mono, { fontSize: 9, color: '#56706a', textAlign: 'center' }]}>
        Your wallet signs · Long-Tail Radar never holds funds
      </Text>
    </View>
  )
}
