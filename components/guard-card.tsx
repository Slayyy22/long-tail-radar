import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { colors, t } from '@/constants/theme'
import { GUARD_RULES, listWatches, startWatch, stopWatch } from '@/lib/guard-api'
import { getPushToken, getPushTokenIfAllowed } from '@/lib/push'

/** "Guard this token": after you buy, get a push when the creator sells, liquidity drops or selling turns heavy. */
export function GuardCard({ mint, symbol }: { mint: string; symbol: string }) {
  const qc = useQueryClient()
  const { account } = useSeekerWallet()
  const token = useQuery({ queryKey: ['pushToken'], queryFn: getPushTokenIfAllowed, retry: false, staleTime: Infinity })
  const watches = useQuery({
    queryKey: ['watches', token.data],
    queryFn: () => listWatches(token.data!),
    enabled: !!token.data,
  })
  const current = watches.data?.watches.find((w) => w.mint === mint)

  const start = useMutation({
    mutationFn: async () => {
      const pushToken = token.data ?? (await getPushToken())
      qc.setQueryData(['pushToken'], pushToken)
      return startWatch(pushToken, mint, symbol, account?.address)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['watches'] }),
  })
  const stop = useMutation({
    mutationFn: () => stopWatch(current!.id, token.data!),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['watches'] }),
  })

  const guarded = !!current || start.isSuccess
  const error = (start.error ?? stop.error) as Error | null

  return (
    <View style={[t.card, { gap: 10, borderColor: guarded ? colors.accent : colors.cardBorder }]}>
      <Text style={t.h2}>{guarded ? `Guarding ${symbol}` : 'Guard after you buy'}</Text>
      <Text style={t.dim}>
        {guarded
          ? 'You will get a push notification when:'
          : 'Get a push notification, even with the app closed, when:'}
      </Text>
      {GUARD_RULES.map((r) => (
        <Text key={r.kind} style={t.body}>
          • {r.text}
        </Text>
      ))}
      {guarded ? (
        <Pressable
          onPress={() => current && stop.mutate()}
          disabled={!current || stop.isPending}
          style={[t.button, { backgroundColor: colors.card, borderColor: colors.cardBorder, borderWidth: 1 }]}
          accessibilityRole="button"
        >
          <Text style={[t.buttonText, { color: colors.text }]}>{stop.isPending ? 'Stopping…' : 'Stop guarding'}</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={() => start.mutate()}
          disabled={start.isPending}
          style={t.button}
          accessibilityRole="button"
        >
          {start.isPending ? <ActivityIndicator color="#06140c" /> : <Text style={t.buttonText}>Guard this token</Text>}
        </Pressable>
      )}
      {error ? <Text style={{ color: colors.danger }}>{error.message}</Text> : null}
      <Text style={[t.dim, { fontSize: 11 }]}>
        Checked every minute on CoinGecko pools and trades. Alerts describe what happened; they are not advice.
      </Text>
    </View>
  )
}
