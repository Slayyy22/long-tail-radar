import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { Shield, ShieldCheck } from 'lucide-react-native'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { colors, fonts, t } from '@/constants/theme'
import { listWatches, startWatch, stopWatch } from '@/lib/guard-api'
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
    onSuccess: () => {
      start.reset() // otherwise a finished "start" keeps the card reading "Guarding"
      qc.invalidateQueries({ queryKey: ['watches'] })
    },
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

/** Compact "Guard this token" row: a push when the creator sells, liquidity drops or selling turns heavy. */
export function GuardCard({ guard, symbol }: { guard: Guard; symbol: string }) {
  const { guarded } = guard
  const Icon = guarded ? ShieldCheck : Shield
  return (
    <View style={[t.card, { gap: 8, borderWidth: 1, borderColor: guarded ? '#1f3a33' : colors.cardBorder }]}>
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
          <Text style={t.h2}>{guarded ? `${symbol} is on Nightwatch` : 'Add to Nightwatch'}</Text>
          <Text style={[t.dim, { fontSize: 11 }]}>
            Push if the creator sells, liquidity falls 40% or selling runs 3:1
          </Text>
        </View>
        <Pressable
          onPress={guarded ? guard.stop : guard.start}
          disabled={guarded ? !guard.canStop || guard.stopping : guard.starting}
          accessibilityRole="button"
          style={{
            height: 36,
            paddingHorizontal: 14,
            borderRadius: 10,
            justifyContent: 'center',
            backgroundColor: guarded ? 'transparent' : colors.accent,
            borderWidth: guarded ? 1 : 0,
            borderColor: colors.cardBorder,
          }}
        >
          {guard.starting || guard.stopping ? (
            <ActivityIndicator size="small" color={guarded ? colors.text : colors.accentInk} />
          ) : (
            <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: guarded ? colors.text : colors.accentInk }}>
              {guarded ? 'Stop' : 'Add'}
            </Text>
          )}
        </Pressable>
      </View>
      {guard.error ? (
        <Text style={{ color: colors.dangerText, fontFamily: fonts.regular, fontSize: 12 }}>{guard.error.message}</Text>
      ) : null}
    </View>
  )
}
