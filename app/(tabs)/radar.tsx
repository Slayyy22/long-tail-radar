import Clipboard from '@react-native-clipboard/clipboard'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { ArrowRight, ClipboardPaste, ScanLine } from 'lucide-react-native'
import { useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { RadarScope } from '@/components/radar-scope'
import { LiveBadge, ScreenHeader, SectionLabel, TAB_BAR_SPACE } from '@/components/ui'
import { colors, fonts, radius, statusColor, t } from '@/constants/theme'
import {
  ALL_GUARDS,
  fetchRadar,
  RADAR_GUARDS,
  RADAR_LIMITS,
  RADAR_MODES,
  type RadarGuard,
  type RadarMode,
  type RadarPool,
} from '@/lib/coingecko'
import { age, pct, price, usd } from '@/lib/format'
import { worstStatus } from '@/lib/radar-layout'
import { quickFlags } from '@/lib/scan'
import { extractMint } from '@/lib/scan-input'

const openToken = (p: RadarPool) => router.push({ pathname: '/token/[mint]', params: { mint: p.mint, pool: p.pool } })

export default function RadarScreen() {
  const { width } = useWindowDimensions()
  const [mode, setMode] = useState<RadarMode>('trending')
  const [guards, setGuards] = useState<RadarGuard[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const q = useQuery({
    queryKey: ['radar', mode, [...guards].sort().join(',')],
    queryFn: () => fetchRadar(mode, guards),
    refetchInterval: 60_000,
  })
  const now = Math.floor(q.dataUpdatedAt / 1000)
  const pools = q.data ?? []
  // Every pool in "Just launched" is young by choice: colour the dots by the other risks.
  const newOnly = mode === 'launched'
  const beginner = ALL_GUARDS.every((g) => guards.includes(g))
  const exitOn = guards.includes('exit')
  // Exactly what was asked of CoinGecko, so the list is never a mystery.
  const note = [
    'CoinGecko screener',
    RADAR_MODES[mode].note,
    `FDV under ${usd(RADAR_LIMITS.fdvMaxUsd)}`,
    ...(exitOn ? [] : [`liquidity ${usd(RADAR_LIMITS.reserveMinUsd)}+`]),
    ...guards.map((g) => RADAR_GUARDS[g].note),
    'one dot per token',
  ].join(' · ')
  const pick = (fn: () => void) => {
    Haptics.selectionAsync().catch(() => {})
    fn()
    setSelected(null)
  }
  const sel = pools.find((p) => p.pool === selected) ?? null
  const scopeSize = Math.min(width - 40, 340)

  const header = (
    <View>
      <ScreenHeader eyebrow="LONG-TAIL RADAR" title="Small caps, live" right={<LiveBadge text="LIVE · 60s" />} />
      <View style={{ alignItems: 'center', paddingTop: 10 }}>
        {q.isLoading ? (
          <View style={{ height: scopeSize, justifyContent: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : (
          <RadarScope
            pools={pools}
            now={now}
            ignoreAge={newOnly}
            size={scopeSize}
            selected={selected}
            onSelect={(p) => {
              Haptics.selectionAsync().catch(() => {})
              setSelected(p.pool === selected ? null : p.pool)
            }}
          />
        )}
        <Text style={[t.mono, { fontSize: 10, color: colors.textFaint, marginTop: 8, textAlign: 'center' }]}>
          closer = younger · bigger = more liquidity · red/amber = flags, blue = no quick flags
        </Text>
      </View>

      {sel ? <Preview p={sel} now={now} ignoreAge={newOnly} /> : null}

      <SectionLabel>SHOW</SectionLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(Object.keys(RADAR_MODES) as RadarMode[]).map((m) => (
          <Chip
            key={m}
            label={RADAR_MODES[m].label}
            on={mode === m}
            role="radio"
            onPress={() => pick(() => setMode(m))}
          />
        ))}
      </View>

      <SectionLabel right="tap any">SAFETY FILTERS</SectionLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Chip
          label="Beginner mode"
          on={beginner}
          strong
          role="checkbox"
          onPress={() => pick(() => setGuards(beginner ? [] : ALL_GUARDS))}
        />
        {ALL_GUARDS.map((g) => (
          <Chip
            key={g}
            label={RADAR_GUARDS[g].label}
            on={guards.includes(g)}
            role="checkbox"
            onPress={() => pick(() => setGuards((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g])))}
          />
        ))}
      </View>
      <Text style={[t.mono, { fontSize: 10, color: colors.textDim, marginTop: 8, lineHeight: 15 }]}>
        {guards.length
          ? guards.map((g) => `${RADAR_GUARDS[g].label}: ${GUARD_WHY[g]}`).join('\n')
          : 'Safety filters hide tokens that are easy traps: hard to sell, held by a few wallets, or buy-only.'}
      </Text>
      <Text style={[t.mono, { fontSize: 10, color: colors.textFaint, marginTop: 8 }]}>{note}</Text>

      <ScanBar />
      <SectionLabel right={`${pools.length} pools`}>POOLS</SectionLabel>
    </View>
  )

  return (
    <SafeAreaView style={t.screen} edges={['top']}>
      <FlatList
        data={pools}
        keyExtractor={(p) => p.pool}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: TAB_BAR_SPACE }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={q.isRefetching}
            onRefresh={() => {
              q.refetch()
            }}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={header}
        renderItem={({ item }) => <PoolRow p={item} now={now} ignoreAge={newOnly} />}
        ListFooterComponent={<Attribution />}
        ListEmptyComponent={
          q.isLoading ? undefined : (
            <Text style={t.dim}>
              {q.error
                ? `Could not load the radar: ${(q.error as Error).message}`
                : guards.length
                  ? 'No token passes these filters right now. Turn one off or switch view.'
                  : 'Nothing on the radar right now.'}
            </Text>
          )
        }
      />
    </SafeAreaView>
  )
}

const GUARD_WHY: Record<RadarGuard, string> = {
  exit: '$50K+ in the pool, so selling does not crash the price.',
  spread: 'the 10 biggest wallets hold 30% or less, so a few cannot dump on you.',
  crowd: '500+ holders, not just the creator and a few bots.',
  twoway: '30+ sells in the last hour, so people can actually sell (no buy-only trap).',
}

function Chip({
  label,
  on,
  onPress,
  role,
  strong = false,
}: {
  label: string
  on: boolean
  onPress: () => void
  role: 'radio' | 'checkbox'
  strong?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={{ checked: on }}
      style={{
        minHeight: 44,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? colors.accent : strong ? colors.accentSoft : 'transparent',
        borderWidth: on ? 0 : 1,
        borderColor: strong ? colors.accent : colors.cardBorder,
      }}
    >
      <Text
        style={{
          color: on ? colors.accentInk : strong ? colors.accent : '#cfd9d6',
          fontFamily: on || strong ? fonts.semibold : fonts.regular,
          fontSize: 13,
        }}
      >
        {label}
      </Text>
    </Pressable>
  )
}

/** Paste box: an address or a link that contains one opens the token screen. */
function ScanBar() {
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  const go = (raw: string) => {
    const mint = extractMint(raw.trim())
    if (!mint) {
      setError('No Solana token address found in that text.')
      return
    }
    setError('')
    setText('')
    router.push({ pathname: '/token/[mint]', params: { mint } })
  }

  return (
    <View style={{ paddingTop: 12, gap: 6 }}>
      <View
        style={[
          t.row,
          {
            gap: 10,
            height: 50,
            paddingLeft: 14,
            paddingRight: 6,
            borderRadius: 14,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: error ? colors.dangerBorder : colors.cardBorder,
          },
        ]}
      >
        <ScanLine size={18} color={colors.textFaint} strokeWidth={1.6} />
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v)
            if (error) setError('')
          }}
          placeholder="Paste mint, pump.fun or DexScreener link"
          placeholderTextColor={colors.textFaint}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => go(text)}
          accessibilityLabel="Token address or link"
          style={{ flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 13, paddingVertical: 0 }}
        />
        {text ? (
          <Pressable
            onPress={() => go(text)}
            accessibilityRole="button"
            style={{
              height: 38,
              paddingHorizontal: 14,
              borderRadius: 10,
              backgroundColor: colors.accentSoft,
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: colors.accent, fontFamily: fonts.monoBold, fontSize: 12 }}>SCAN</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={async () => {
              const clip = await Clipboard.getString()
              setText(clip)
              go(clip)
            }}
            accessibilityRole="button"
            accessibilityLabel="Paste from clipboard and scan"
            style={[
              t.row,
              { gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.accentSoft },
            ]}
          >
            <ClipboardPaste size={15} color={colors.accent} strokeWidth={1.8} />
            <Text style={{ color: colors.accent, fontFamily: fonts.monoBold, fontSize: 12 }}>PASTE</Text>
          </Pressable>
        )}
      </View>
      {error ? (
        <Text style={{ color: colors.dangerText, fontFamily: fonts.regular, fontSize: 12 }}>{error}</Text>
      ) : null}
    </View>
  )
}

/** Card under the scope for the tapped dot. */
function Preview({ p, now, ignoreAge }: { p: RadarPool; now: number; ignoreAge: boolean }) {
  const flags = quickFlags(p, now, ignoreAge)
  const up = (p.change1h ?? 0) >= 0
  return (
    <Pressable
      onPress={() => openToken(p)}
      accessibilityRole="button"
      accessibilityLabel={`Open ${p.symbol}`}
      style={({ pressed }) => [
        t.card,
        { marginTop: 12, gap: 8, borderWidth: 1, borderColor: '#1f3a33', opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <View style={[t.row, { justifyContent: 'space-between', gap: 8 }]}>
        <Text style={[t.h2, { fontSize: 17, flexShrink: 1 }]} numberOfLines={1}>
          {p.symbol} <Text style={[t.dim, { fontSize: 12 }]}>{p.tokenName}</Text>
        </Text>
        <Text style={[t.monoBold, { fontSize: 14, color: up ? colors.ok : colors.danger }]}>{pct(p.change1h)}</Text>
      </View>
      <Text style={[t.mono, { fontSize: 11, color: colors.textDim }]}>
        {p.gtScore != null ? `GT ${Math.round(p.gtScore)} · ` : ''}
        {price(p.priceUsd)} · LP {usd(p.liquidityUsd)} · {age(p.createdAt != null ? now - p.createdAt : null)} ·{' '}
        {p.buyers1h}/{p.sellers1h} buyers/sellers
      </Text>
      <View style={[t.row, { justifyContent: 'space-between', gap: 8 }]}>
        <Text
          style={[t.mono, { fontSize: 11, color: flags.length ? colors.cautionText : colors.textFaint, flexShrink: 1 }]}
        >
          {flags.length ? flags.map((f) => f.label).join(' · ') : 'no quick flags'}
        </Text>
        <View style={[t.row, { gap: 4 }]}>
          <Text style={{ color: colors.accent, fontFamily: fonts.semibold, fontSize: 13 }}>Full scan</Text>
          <ArrowRight size={14} color={colors.accent} strokeWidth={2} />
        </View>
      </View>
    </Pressable>
  )
}

function PoolRow({ p, now, ignoreAge }: { p: RadarPool; now: number; ignoreAge: boolean }) {
  const flags = quickFlags(p, now, ignoreAge)
  const status = worstStatus(flags.map((f) => f.status))
  const up = (p.change1h ?? 0) >= 0
  return (
    <Pressable
      onPress={() => openToken(p)}
      accessibilityRole="button"
      accessibilityLabel={`${p.symbol}, scan`}
      style={({ pressed }) => [
        t.row,
        {
          gap: 12,
          paddingVertical: 10,
          paddingHorizontal: 12,
          borderRadius: 14,
          backgroundColor: colors.card,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <View
        style={{
          width: 4,
          height: 34,
          borderRadius: 4,
          backgroundColor: status === 'ok' ? colors.blue : statusColor[status],
        }}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[t.h2]} numberOfLines={1}>
          {p.symbol}{' '}
          <Text style={[t.mono, { fontSize: 11, color: colors.textFaint }]}>
            · {age(p.createdAt != null ? now - p.createdAt : null)}
          </Text>
        </Text>
        <Text
          style={[t.mono, { fontSize: 11, color: status === 'ok' ? colors.textDim : statusColor[status] }]}
          numberOfLines={1}
        >
          {p.gtScore != null ? `GT ${Math.round(p.gtScore)} · ` : ''}
          {flags.length ? flags[0].label + ' · ' : ''}LP {usd(p.liquidityUsd)}
        </Text>
        <Text style={[t.mono, { fontSize: 10, color: colors.textFaint }]} numberOfLines={1}>
          last hour: {p.buyers1h} buyers · {p.sellers1h} sellers
        </Text>
      </View>
      <Text style={[t.monoBold, { fontSize: 14, color: up ? colors.ok : colors.danger }]}>{pct(p.change1h)}</Text>
    </Pressable>
  )
}
