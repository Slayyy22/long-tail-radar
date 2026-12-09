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
import { fetchRadar, RADAR_LIMITS, type RadarFilter, type RadarPool } from '@/lib/coingecko'
import { age, pct, price, usd } from '@/lib/format'
import { worstStatus } from '@/lib/radar-layout'
import { quickFlags } from '@/lib/scan'
import { extractMint } from '@/lib/scan-input'

const FILTERS: { key: RadarFilter; label: string; note: string }[] = [
  { key: 'new', label: 'New', note: 'under 24h old' },
  { key: 'gt75', label: 'GT 75+', note: 'GT Score 75+' },
  { key: 'gt90', label: 'GT 90+', note: 'GT Score 90+' },
  { key: 'social', label: 'Socials', note: 'website or socials listed' },
]

/** Toggle a filter; the two GT levels exclude each other. */
const toggle = (cur: RadarFilter[], f: RadarFilter): RadarFilter[] => {
  if (cur.includes(f)) return cur.filter((x) => x !== f)
  const other = f === 'gt75' ? 'gt90' : f === 'gt90' ? 'gt75' : null
  return [...cur.filter((x) => x !== other), f]
}

const openToken = (p: RadarPool) => router.push({ pathname: '/token/[mint]', params: { mint: p.mint, pool: p.pool } })

export default function RadarScreen() {
  const { width } = useWindowDimensions()
  const [filters, setFilters] = useState<RadarFilter[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const q = useQuery({
    queryKey: ['radar', [...filters].sort().join(',')],
    queryFn: () => fetchRadar(filters),
    refetchInterval: 60_000,
  })
  const now = Math.floor(q.dataUpdatedAt / 1000)
  const pools = q.data ?? []
  const active = FILTERS.filter((f) => filters.includes(f.key))
  const newOnly = filters.includes('new')
  const gtOn = filters.includes('gt75') || filters.includes('gt90')
  // Exactly what was asked of CoinGecko, so the list is never a mystery.
  const note = [
    'CoinGecko screener · trending 1h',
    `FDV under ${usd(RADAR_LIMITS.fdvMaxUsd)}`,
    `liquidity ${usd(RADAR_LIMITS.reserveMinUsd)}+`,
    ...active.map((f) => f.note),
    'one dot per token',
  ].join(' · ')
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

      <View style={[t.row, { gap: 6, paddingTop: 14 }]}>
        {FILTERS.map((f) => {
          const on = filters.includes(f.key)
          return (
            <Pressable
              key={f.key}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {})
                setFilters((cur) => toggle(cur, f.key))
                setSelected(null)
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={{
                flex: 1,
                height: 36,
                borderRadius: radius.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: on ? colors.accent : 'transparent',
                borderWidth: on ? 0 : 1,
                borderColor: colors.cardBorder,
              }}
            >
              <Text
                style={{
                  color: on ? colors.accentInk : '#cfd9d6',
                  fontFamily: on ? fonts.semibold : fonts.regular,
                  fontSize: 13,
                }}
              >
                {f.label}
              </Text>
            </Pressable>
          )
        })}
      </View>

      {note ? <Text style={[t.mono, { fontSize: 10, color: colors.textFaint, marginTop: 8 }]}>{note}</Text> : null}
      {gtOn && !newOnly ? (
        <Text style={[t.mono, { fontSize: 10, color: colors.textDim, marginTop: 6, lineHeight: 15 }]}>
          GT Score rewards age, liquidity and verification, so this mostly lists established small caps. Add New to see
          young tokens that already score well.
        </Text>
      ) : null}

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
                : filters.includes('gt90')
                  ? 'None of the trending pools scores 90+ on CoinGecko right now. Try GT 75+.'
                  : 'Nothing on the radar right now.'}
            </Text>
          )
        }
      />
    </SafeAreaView>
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
