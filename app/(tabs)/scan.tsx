import Clipboard from '@react-native-clipboard/clipboard'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { ClipboardPaste, ScanLine } from 'lucide-react-native'
import { useState } from 'react'
import { FlatList, Pressable, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { ScreenHeader, SectionLabel, TAB_BAR_SPACE } from '@/components/ui'
import { colors, fonts, radius, t } from '@/constants/theme'
import { age, shortAddress } from '@/lib/format'
import { clearRecent, loadRecent, type RecentScan } from '@/lib/recent'
import { extractMint } from '@/lib/scan-input'
import { TokenAvatar } from '@/components/token-avatar'

export default function ScanScreen() {
  // Text shared to the app without a token address in it lands here; a new share resets the form.
  const { shared } = useLocalSearchParams<{ shared?: string }>()
  return <ScanForm key={shared ?? ''} shared={shared} />
}

const open = (mint: string) => router.push({ pathname: '/token/[mint]', params: { mint } })

function ScanForm({ shared }: { shared?: string }) {
  const qc = useQueryClient()
  const [text, setText] = useState(shared ?? '')
  const [error, setError] = useState(shared ? 'No Solana token address found in what you shared.' : '')
  const recent = useQuery({ queryKey: ['recentScans'], queryFn: loadRecent, staleTime: Infinity })
  const list = recent.data ?? []
  const nowSec = Math.floor(recent.dataUpdatedAt / 1000)

  const go = (raw: string) => {
    const mint = extractMint(raw.trim())
    if (!mint) {
      setError('No Solana token address found in that text.')
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {})
      return
    }
    setError('')
    setText('')
    open(mint)
  }

  const header = (
    <View>
      <ScreenHeader eyebrow="SCAN · BEFORE YOU BUY" title="Check any token" />
      <Text style={[t.dim, { marginTop: 4 }]}>
        Paste a token address or a link that contains one: pump.fun, DexScreener, Birdeye, Jupiter, Solscan…
      </Text>

      <View
        style={[
          t.row,
          {
            marginTop: 16,
            gap: 10,
            minHeight: 56,
            paddingLeft: 14,
            paddingRight: 6,
            borderRadius: 16,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: error ? colors.dangerBorder : colors.cardBorder,
          },
        ]}
      >
        <ScanLine size={20} color={colors.textFaint} strokeWidth={1.6} />
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v)
            if (error) setError('')
          }}
          placeholder="Token address or link"
          placeholderTextColor={colors.textFaint}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => go(text)}
          accessibilityLabel="Token address or link"
          style={{ flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 14, paddingVertical: 0 }}
        />
      </View>
      {error ? <Text style={{ color: colors.dangerText, marginTop: 8, fontSize: 13 }}>{error}</Text> : null}

      <View style={[t.row, { gap: 10, marginTop: 12 }]}>
        <Pressable
          onPress={async () => {
            const clip = await Clipboard.getString()
            setText(clip)
            go(clip)
          }}
          accessibilityRole="button"
          style={[t.button, t.row, { flex: 1, justifyContent: 'center', gap: 8 }]}
        >
          <ClipboardPaste size={18} color={colors.accentInk} strokeWidth={2} />
          <Text style={t.buttonText}>Paste & scan</Text>
        </Pressable>
        <Pressable
          onPress={() => go(text)}
          disabled={!text.trim()}
          accessibilityRole="button"
          style={[t.buttonGhost, { flex: 1, opacity: text.trim() ? 1 : 0.5 }]}
        >
          <Text style={t.buttonGhostText}>Scan</Text>
        </Pressable>
      </View>

      <Text style={[t.mono, { fontSize: 10, color: colors.textFaint, marginTop: 10, lineHeight: 15 }]}>
        Tip: share a link to Long-Tail Radar from any app and it opens the scan directly.
      </Text>

      <SectionLabel
        right={
          list.length ? (
            <Pressable
              onPress={() => clearRecent().then((l) => qc.setQueryData(['recentScans'], [...l]))}
              accessibilityRole="button"
              hitSlop={10}
            >
              <Text style={[t.mono, { fontSize: 11, color: colors.textDim }]}>clear</Text>
            </Pressable>
          ) : undefined
        }
      >
        RECENT SCANS
      </SectionLabel>
    </View>
  )

  return (
    <SafeAreaView style={t.screen} edges={['top']}>
      <FlatList
        data={list}
        keyExtractor={(r) => r.mint}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: TAB_BAR_SPACE }}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={t.dim}>Tokens you scan show up here, so you can come back to them.</Text>}
        renderItem={({ item }) => <RecentRow r={item} nowSec={nowSec} />}
        ListFooterComponent={<Attribution />}
      />
    </SafeAreaView>
  )
}

function RecentRow({ r, nowSec }: { r: RecentScan; nowSec: number }) {
  const status = r.danger ? 'danger' : r.caution ? 'caution' : 'ok'
  const bar = status === 'danger' ? colors.danger : status === 'caution' ? colors.caution : colors.blue
  const summary = r.danger
    ? `${r.danger} serious${r.caution ? ` · ${r.caution} to watch` : ''}`
    : r.caution
      ? `${r.caution} to watch`
      : 'no flags at scan time'
  return (
    <Pressable
      onPress={() => open(r.mint)}
      accessibilityRole="button"
      accessibilityLabel={`${r.symbol}, ${summary}, scan again`}
      style={({ pressed }) => [
        t.row,
        {
          gap: 12,
          minHeight: 56,
          paddingHorizontal: 12,
          borderRadius: radius.lg,
          backgroundColor: colors.card,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <View style={{ width: 4, height: 32, borderRadius: 4, backgroundColor: bar }} />
      <TokenAvatar mint={r.mint} symbol={r.symbol} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={t.h2} numberOfLines={1}>
          {r.symbol} <Text style={[t.mono, { fontSize: 11, color: colors.textFaint }]}>{shortAddress(r.mint)}</Text>
        </Text>
        <Text
          style={[
            t.mono,
            {
              fontSize: 11,
              color:
                status === 'danger' ? colors.dangerText : status === 'caution' ? colors.cautionText : colors.textDim,
            },
          ]}
        >
          {summary}
        </Text>
      </View>
      <Text style={[t.mono, { fontSize: 11, color: colors.textFaint }]}>{age(Math.max(60, nowSec - r.ts))} ago ›</Text>
    </Pressable>
  )
}
