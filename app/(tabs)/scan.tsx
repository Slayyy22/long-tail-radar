import Clipboard from '@react-native-clipboard/clipboard'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { colors, t } from '@/constants/theme'
import { extractMint } from '@/lib/scan-input'

export default function ScanScreen() {
  // Text shared to the app without a token address in it lands here; a new share resets the form.
  const { shared } = useLocalSearchParams<{ shared?: string }>()
  return <ScanForm key={shared ?? ''} shared={shared} />
}

function ScanForm({ shared }: { shared?: string }) {
  const [text, setText] = useState(shared ?? '')
  const [error, setError] = useState(shared ? 'No Solana token address found in what you shared.' : '')

  const go = (raw: string) => {
    const mint = extractMint(raw.trim())
    if (!mint) {
      setError('No Solana token address found in that text.')
      return
    }
    setError('')
    router.push({ pathname: '/token/[mint]', params: { mint } })
  }

  return (
    <SafeAreaView style={t.screen} edges={['top']}>
      <View style={[t.pad, { gap: 12, paddingTop: 8 }]}>
        <Text style={t.h1}>Scan a token</Text>
        <Text style={t.dim}>
          Paste a token address, or a link that contains one (pump.fun, DexScreener, Birdeye, Solscan…).
        </Text>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Token address or link"
          placeholderTextColor={colors.textDim}
          autoCapitalize="none"
          autoCorrect={false}
          style={t.input}
          onSubmitEditing={() => go(text)}
          returnKeyType="search"
        />
        <View style={[t.row, { gap: 10 }]}>
          <Pressable
            style={[
              t.button,
              { flex: 1, backgroundColor: colors.card, borderColor: colors.cardBorder, borderWidth: 1 },
            ]}
            onPress={async () => {
              const clip = await Clipboard.getString()
              setText(clip)
              go(clip)
            }}
            accessibilityRole="button"
          >
            <Text style={[t.buttonText, { color: colors.text }]}>Paste & scan</Text>
          </Pressable>
          <Pressable style={[t.button, { flex: 1 }]} onPress={() => go(text)} accessibilityRole="button">
            <Text style={t.buttonText}>Scan</Text>
          </Pressable>
        </View>
        {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      </View>
    </SafeAreaView>
  )
}
