import { impactLevel } from '@/lib/exit'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { ArrowRight, Check, ExternalLink } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { colors, fonts, radius, t } from '@/constants/theme'
import { buildSwapTransaction, getQuote, SOL_MINT, type Quote } from '@/lib/jupiter'
import { fetchTokenBalance, portion } from '@/lib/position'

const SHARES = [25, 50, 100]

type Step =
  | { kind: 'idle' }
  | { kind: 'quoting' }
  | { kind: 'quoted'; quote: Quote }
  | { kind: 'signing'; quote: Quote }
  | { kind: 'done'; signature: string; sol: number }
  | { kind: 'error'; message: string }

/**
 * Your balance of this token and a quote to swap some or all of it back to SOL. Shown only when the
 * connected wallet holds the token. Neutral by design: it shows what you would get, you decide.
 */
export function SellCard({ mint, symbol }: { mint: string; symbol: string }) {
  const qc = useQueryClient()
  const { account, chain, sendSerializedTransaction } = useSeekerWallet()
  const owner = account ? String(account.address) : null
  const balance = useQuery({
    queryKey: ['balance', owner, mint],
    queryFn: () => fetchTokenBalance(owner!, mint),
    enabled: !!owner && chain === 'solana:mainnet',
    staleTime: 15_000,
  })
  const [share, setShare] = useState<number | null>(null)
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const b = balance.data
  // After selling everything the balance is gone, but the result (and its Solscan link) must stay on screen.
  if (!b && step.kind !== 'done') return null

  const quote = async (pct: number) => {
    Haptics.selectionAsync().catch(() => {})
    setShare(pct)
    setStep({ kind: 'quoting' })
    try {
      setStep({ kind: 'quoted', quote: await getQuote(mint, SOL_MINT, portion(b!.raw, pct)) })
    } catch (e) {
      setStep({ kind: 'error', message: (e as Error).message })
    }
  }

  const confirm = async (q: Quote) => {
    setStep({ kind: 'signing', quote: q })
    try {
      // Quotes go stale within seconds; build from a fresh one of the same size.
      const fresh = await getQuote(mint, SOL_MINT, q.inAmount)
      const signature = await sendSerializedTransaction(await buildSwapTransaction(fresh, owner!))
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      setStep({ kind: 'done', signature, sol: Number(fresh.outAmount) / 1e9 })
      qc.invalidateQueries({ queryKey: ['balance', owner, mint] })
    } catch (e) {
      setStep({ kind: 'error', message: (e as Error).message })
    }
  }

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
        <Text style={t.label}>YOUR {symbol.toUpperCase()}</Text>
        <Text style={[t.mono, { fontSize: 11, color: colors.textDim }]}>
          {b ? `${b.ui.toLocaleString('en-US', { maximumFractionDigits: b.ui < 1 ? 6 : 2 })} ${symbol}` : `0 ${symbol}`}
        </Text>
      </View>

      {step.kind === 'done' ? (
        <View style={{ gap: 8 }}>
          <View style={[t.row, { gap: 10 }]}>
            <Check size={18} color={colors.accent} strokeWidth={2.2} />
            <Text style={t.body}>Swapped for about {step.sol.toFixed(4)} SOL.</Text>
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
            {SHARES.map((p) => {
              const on = share === p
              return (
                <Pressable
                  key={p}
                  onPress={() => quote(p)}
                  disabled={step.kind === 'signing'}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={{
                    flex: 1,
                    height: 40,
                    borderRadius: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: on ? colors.text : colors.cardBorder,
                    backgroundColor: on ? colors.cardRaised : 'transparent',
                  }}
                >
                  <Text
                    style={{
                      color: on ? colors.text : '#cfd9d6',
                      fontFamily: on ? fonts.monoBold : fonts.mono,
                      fontSize: 12,
                    }}
                  >
                    {p}%
                  </Text>
                </Pressable>
              )
            })}
          </View>
          {step.kind === 'idle' && (
            <Text style={[t.mono, { fontSize: 11, color: colors.textFaint }]}>
              Pick a share for a quote back to SOL.
            </Text>
          )}
          {step.kind === 'quoting' && <ActivityIndicator color={colors.accent} />}
          {step.kind === 'error' && <Text style={{ color: colors.dangerText, fontSize: 12 }}>{step.message}</Text>}
          {q && (
            <View style={{ gap: 4 }}>
              <Text style={[t.monoBold, { fontSize: 15 }]}>≈ {(Number(q.outAmount) / 1e9).toFixed(4)} SOL</Text>
              <Text style={[t.mono, { fontSize: 11, color: colors.textDim }]}>
                min {(Number(q.minOutAmount) / 1e9).toFixed(4)} SOL · impact{' '}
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
          <Pressable
            onPress={() => q && confirm(q)}
            disabled={!q || step.kind === 'signing'}
            accessibilityRole="button"
            style={[
              t.row,
              {
                height: 50,
                borderRadius: radius.lg,
                backgroundColor: q ? colors.text : colors.cardRaised,
                paddingHorizontal: 7,
                gap: 12,
                opacity: step.kind === 'signing' ? 0.7 : 1,
              },
            ]}
          >
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: q ? colors.bg : colors.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {step.kind === 'signing' ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <ArrowRight size={16} color={q ? colors.text : colors.textFaint} strokeWidth={2} />
              )}
            </View>
            <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 14, color: q ? colors.bg : colors.textFaint }}>
              {step.kind === 'signing' ? 'Waiting for your wallet…' : 'Swap to SOL · sign with Seeker'}
            </Text>
          </Pressable>
        </>
      )}
      <Text style={[t.mono, { fontSize: 9, color: '#56706a', textAlign: 'center' }]}>
        Quote by Jupiter · your wallet signs · your decision
      </Text>
    </View>
  )
}
