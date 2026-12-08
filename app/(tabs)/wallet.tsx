import Clipboard from '@react-native-clipboard/clipboard'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { Bell, Check, ChevronRight, Copy, Globe, PenLine, Star, Wallet } from 'lucide-react-native'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { ScreenHeader, TAB_BAR_SPACE } from '@/components/ui'
import { colors, fonts, radius, t } from '@/constants/theme'
import { useNetwork } from '@/features/network/use-network'
import { shortAddress } from '@/lib/format'
import { getPushToken, getPushTokenIfAllowed } from '@/lib/push'
import { fetchSeekerStatus } from '@/lib/seeker'

export default function WalletScreen() {
  const qc = useQueryClient()
  const { account, chain, client, connect, disconnect, signMessages } = useSeekerWallet()
  const { networks, selectedNetwork, setSelectedNetwork } = useNetwork()
  const address = account?.address
  const mainnet = chain === 'solana:mainnet'

  const balance = useQuery({
    queryKey: ['get-balance', chain, address],
    queryFn: () => client.rpc.getBalance(address!).send(),
    enabled: !!address,
  })
  const seeker = useQuery({
    queryKey: ['seeker-status', address],
    queryFn: () => fetchSeekerStatus(address!),
    enabled: !!address && mainnet,
    staleTime: 300_000,
  })
  const push = useQuery({ queryKey: ['pushToken'], queryFn: getPushTokenIfAllowed, retry: false, staleTime: Infinity })
  const enablePush = useMutation({ mutationFn: getPushToken, onSuccess: (tk) => qc.setQueryData(['pushToken'], tk) })
  const doConnect = useMutation({ mutationFn: connect })
  const sign = useMutation({
    mutationFn: () => signMessages(new TextEncoder().encode(`Long-Tail Radar test signature for ${address}`)),
    onSuccess: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  })

  const sol = balance.data ? Number(balance.data.value) / 1e9 : null

  return (
    <SafeAreaView style={t.screen} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: TAB_BAR_SPACE, gap: 8 }}>
        <ScreenHeader eyebrow="WALLET" title="Your Seeker" />

        <View
          style={{
            marginTop: 12,
            minHeight: 200,
            borderRadius: 24,
            padding: 20,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: '#1f3a33',
            overflow: 'hidden',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          {[220, 140, 60].map((d, i) => (
            <View
              key={d}
              style={{
                position: 'absolute',
                right: 40 - d / 2,
                top: 40 - d / 2,
                width: d,
                height: d,
                borderRadius: d / 2,
                borderWidth: 1,
                borderColor: `rgba(126,224,168,${0.18 + i * 0.15})`,
              }}
            />
          ))}
          <View style={[t.row, { gap: 8 }]}>
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: account ? colors.accent : colors.textFaint,
              }}
            />
            <Text style={[t.mono, { fontSize: 11, color: '#a9bab6' }]}>
              {account ? 'CONNECTED · SEEKER CONNECT' : 'NOT CONNECTED'}
            </Text>
          </View>

          {account ? (
            <>
              <View style={{ gap: 4 }}>
                <Text style={[t.monoBold, { fontSize: 32, letterSpacing: -1 }]}>
                  {sol == null ? '…' : sol.toFixed(sol >= 100 ? 1 : 3)}
                  <Text style={{ fontFamily: fonts.mono, fontSize: 15, color: colors.textDim }}> SOL</Text>
                </Text>
                <Pressable
                  onPress={() => {
                    Clipboard.setString(String(address))
                    Haptics.selectionAsync().catch(() => {})
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Copy wallet address"
                  style={[t.row, { gap: 6, alignSelf: 'flex-start' }]}
                >
                  <Text style={[t.mono, { fontSize: 13, color: '#a9bab6' }]}>{shortAddress(String(address))}</Text>
                  <Copy size={13} color={colors.textFaint} strokeWidth={1.8} />
                </Pressable>
              </View>
              <View style={[t.row, { gap: 8, flexWrap: 'wrap' }]}>
                {seeker.isLoading ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : seeker.data?.genesis ? (
                  <View
                    style={[
                      t.row,
                      {
                        gap: 6,
                        backgroundColor: colors.accentSoft,
                        borderRadius: 99,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                      },
                    ]}
                  >
                    <Star size={14} color={colors.accent} strokeWidth={2} />
                    <Text style={{ color: colors.accent, fontFamily: fonts.semibold, fontSize: 12 }}>
                      Seeker Genesis
                    </Text>
                  </View>
                ) : mainnet && seeker.data ? (
                  <View
                    style={{
                      borderRadius: 99,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                    }}
                  >
                    <Text style={{ color: colors.textFaint, fontFamily: fonts.regular, fontSize: 12 }}>
                      No Genesis Token in this wallet
                    </Text>
                  </View>
                ) : null}
                {seeker.data ? (
                  <View
                    style={{
                      borderRadius: 99,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderWidth: 1,
                      borderColor: '#2a3a3e',
                    }}
                  >
                    <Text style={[t.mono, { fontSize: 12, color: '#cfd9d6' }]}>
                      SKR {seeker.data.skr.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </Text>
                  </View>
                ) : null}
              </View>
            </>
          ) : (
            <View style={{ gap: 12 }}>
              <Text style={[t.body, { color: '#c3d0cd' }]}>
                Connect your Seeker wallet to buy from the token screen. Long-Tail Radar never holds your funds.
              </Text>
              <Pressable
                onPress={() => doConnect.mutate()}
                disabled={doConnect.isPending}
                accessibilityRole="button"
                style={[t.button, t.row, { justifyContent: 'center', gap: 8 }]}
              >
                <Wallet size={18} color={colors.accentInk} strokeWidth={2} />
                <Text style={t.buttonText}>{doConnect.isPending ? 'Opening wallet…' : 'Connect Seeker'}</Text>
              </Pressable>
              {doConnect.error ? (
                <Text style={{ color: colors.dangerText, fontSize: 12 }}>{(doConnect.error as Error).message}</Text>
              ) : null}
            </View>
          )}
        </View>

        {account ? (
          <Row
            icon={<PenLine size={20} color={colors.accent} strokeWidth={1.6} />}
            iconBg={colors.accentSoft}
            title="Sign a test message"
            sub={
              sign.isSuccess
                ? 'Signed by your wallet ✓'
                : sign.error
                  ? (sign.error as Error).message
                  : 'Proves the wallet flow works; no funds move'
            }
            subColor={sign.isSuccess ? colors.accent : sign.error ? colors.dangerText : undefined}
            right={
              sign.isPending ? (
                <ActivityIndicator color={colors.accent} />
              ) : sign.isSuccess ? (
                <Check size={18} color={colors.accent} strokeWidth={2.2} />
              ) : (
                <ChevronRight size={18} color={colors.textDim} strokeWidth={1.8} />
              )
            }
            onPress={() => sign.mutate()}
          />
        ) : null}

        <View style={[t.card, { gap: 12, paddingVertical: 14 }]}>
          <View style={[t.row, { gap: 14 }]}>
            <IconBox bg={colors.blueSoft}>
              <Globe size={20} color={colors.blue} strokeWidth={1.6} />
            </IconBox>
            <View style={{ flex: 1 }}>
              <Text style={t.h2}>Network</Text>
              <Text style={[t.mono, { fontSize: 12, color: colors.textDim }]}>{selectedNetwork.label}</Text>
            </View>
          </View>
          <View style={[t.row, { gap: 6, flexWrap: 'wrap', display: networks.length > 1 ? 'flex' : 'none' }]}>
            {networks.map((n) => {
              const on = n.id === selectedNetwork.id
              return (
                <Pressable
                  key={n.id}
                  onPress={() => setSelectedNetwork(n)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={{
                    paddingHorizontal: 12,
                    height: 32,
                    justifyContent: 'center',
                    borderRadius: radius.pill,
                    backgroundColor: on ? colors.blueSoft : 'transparent',
                    borderWidth: 1,
                    borderColor: on ? colors.blue : colors.cardBorder,
                  }}
                >
                  <Text style={{ color: on ? colors.blue : colors.textDim, fontFamily: fonts.medium, fontSize: 12 }}>
                    {n.label.replace(/^Solana /i, '')}
                  </Text>
                </Pressable>
              )
            })}
          </View>
          {!mainnet ? (
            <Text style={[t.mono, { fontSize: 10, color: colors.cautionText }]}>
              Buying and Seeker checks work on mainnet only.
            </Text>
          ) : null}
        </View>

        <Row
          icon={<Bell size={20} color={colors.caution} strokeWidth={1.6} />}
          iconBg={colors.cautionSoft}
          title="Push alerts"
          sub={
            push.data
              ? 'On · used by Nightwatch'
              : enablePush.error
                ? (enablePush.error as Error).message
                : 'Off · tap to turn on'
          }
          subColor={enablePush.error ? colors.dangerText : undefined}
          right={
            <View
              style={{
                width: 44,
                height: 26,
                borderRadius: 13,
                backgroundColor: push.data ? colors.accent : colors.cardBorder,
                justifyContent: 'center',
                paddingHorizontal: 3,
                alignItems: push.data ? 'flex-end' : 'flex-start',
              }}
            >
              <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.bg }} />
            </View>
          }
          onPress={push.data ? undefined : () => enablePush.mutate()}
        />

        {account ? (
          <Pressable
            onPress={() => disconnect()}
            accessibilityRole="button"
            style={{
              marginTop: 8,
              height: 46,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: '#3a1a1d',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: colors.dangerText, fontFamily: fonts.medium, fontSize: 14 }}>Disconnect</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

function IconBox({ bg, children }: { bg: string; children: React.ReactNode }) {
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </View>
  )
}

function Row({
  icon,
  iconBg,
  title,
  sub,
  subColor,
  right,
  onPress,
}: {
  icon: React.ReactNode
  iconBg: string
  title: string
  sub: string
  subColor?: string
  right?: React.ReactNode
  onPress?: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [t.card, t.row, { gap: 14, opacity: pressed ? 0.8 : 1 }]}
    >
      <IconBox bg={iconBg}>{icon}</IconBox>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={t.h2}>{title}</Text>
        <Text style={[t.dim, { fontSize: 12, color: subColor ?? colors.textDim }]}>{sub}</Text>
      </View>
      {right}
    </Pressable>
  )
}
