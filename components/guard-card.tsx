import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { Shield, ShieldCheck } from 'lucide-react-native'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { colors, fonts, t } from '@/constants/theme'
import { GUARD_RULES, listWatches, startWatch, stopWatch } from '@/lib/guard-api'
import { getPushToken, getPushTokenIfAllowed } from '@/lib/push'

/** Guard state for one token, shared by the Guard card and the buy flow's "+ Guard" switch. */
export function useGuard(mint: string, symbol: string) {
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
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      qc.invalidateQueries({ queryKey: ['watches'] })
    },
  })
  const stop = useMutation({
    mutationFn: () => stopWatch(current!.id, token.data!),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['watches'] }),
  })

  return {
    guarded: !!current || start.isSuccess,
    canStop: !!current,
    start: () => start.mutate(),
    stop: () => current && stop.mutate(),
    starting: start.isPending,
    stopping: stop.isPending,
    error: (start.error ?? stop.error) as Error | null,
  }
}

export type Guard = ReturnType<typeof useGuard>

/** "Guard this token": a push when the creator sells, liquidity drops or selling turns heavy. */
export function GuardCard({ guard, symbol }: { guard: Guard; symbol: string }) {
  const { guarded } = guard
  const Icon = guarded ? ShieldCheck : Shield
  return (
    <View style={[t.card, { gap: 10, borderWidth: 1, borderColor: guarded ? '#1f3a33' : colors.cardBorder }]}>
      <View style={[t.row, { gap: 12 }]}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: guarded ? colors.accentSoft : colors.cardRaised,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={20} color={guarded ? colors.accent : colors.textDim} strokeWidth={1.7} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={t.h2}>{guarded ? `Guarding ${symbol}` : 'Guard after you buy'}</Text>
          <Text style={[t.dim, { fontSize: 12 }]}>Push alert, even with the app closed, when:</Text>
        </View>
      </View>
      <View style={{ gap: 4 }}>
        {GUARD_RULES.map((r) => (
          <Text key={r.kind} style={[t.mono, { fontSize: 11, color: '#a9bab6' }]}>
            · {r.text}
          </Text>
        ))}
      </View>
      {guarded ? (
        <Pressable
          onPress={guard.stop}
          disabled={!guard.canStop || guard.stopping}
          style={[t.buttonGhost, { paddingVertical: 12 }]}
          accessibilityRole="button"
        >
          <Text style={t.buttonGhostText}>{guard.stopping ? 'Stopping…' : 'Stop guarding'}</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={guard.start}
          disabled={guard.starting}
          style={[t.button, { paddingVertical: 12 }]}
          accessibilityRole="button"
        >
          {guard.starting ? (
            <ActivityIndicator color={colors.accentInk} />
          ) : (
            <Text style={t.buttonText}>Guard this token</Text>
          )}
        </Pressable>
      )}
      {guard.error ? (
        <Text style={{ color: colors.dangerText, fontFamily: fonts.regular, fontSize: 12 }}>{guard.error.message}</Text>
      ) : null}
      <Text style={[t.mono, { fontSize: 9, color: '#56706a' }]}>
        Checked every minute on CoinGecko pools and trades · alerts describe, never advise
      </Text>
    </View>
  )
}
