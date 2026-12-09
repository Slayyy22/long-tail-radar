import { Globe, MessageCircle, AtSign } from 'lucide-react-native'
import { Linking, Pressable, Text, View } from 'react-native'
import { colors, fonts, radius } from '@/constants/theme'
import type { TokenInfo } from '@/lib/coingecko'

const HANDLE = /^[A-Za-z0-9_]{1,64}$/

/** Website, X and Telegram links from CoinGecko token info. Only https links and plain handles are used. */
export function socialLinks(info: TokenInfo | null | undefined): { key: string; label: string; url: string }[] {
  if (!info) return []
  const out: { key: string; label: string; url: string }[] = []
  const site = info.websites.find((w) => w.startsWith('https://'))
  if (site) out.push({ key: 'web', label: site.replace(/^https:\/\/(www\.)?/, '').replace(/\/.*$/, ''), url: site })
  const tw = info.twitter?.replace(/^@/, '')
  if (tw && HANDLE.test(tw)) out.push({ key: 'x', label: `@${tw}`, url: `https://x.com/${tw}` })
  const tg = info.telegram
  if (tg) {
    if (tg.startsWith('https://t.me/')) out.push({ key: 'tg', label: 'Telegram', url: tg })
    else if (HANDLE.test(tg.replace(/^@/, '')))
      out.push({ key: 'tg', label: 'Telegram', url: `https://t.me/${tg.replace(/^@/, '')}` })
  }
  return out
}

const ICON = { web: Globe, x: AtSign, tg: MessageCircle } as const

export function SocialLinks({ info }: { info: TokenInfo | null | undefined }) {
  const links = socialLinks(info)
  if (!info) return null
  if (!links.length)
    return (
      <Text style={{ color: colors.textFaint, fontFamily: fonts.mono, fontSize: 11, marginTop: 8 }}>
        No website or socials listed on CoinGecko
      </Text>
    )
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
      {links.map((l) => {
        const Icon = ICON[l.key as keyof typeof ICON]
        return (
          <Pressable
            key={l.key}
            onPress={() => Linking.openURL(l.url).catch(() => {})}
            accessibilityRole="link"
            accessibilityLabel={`Open ${l.label}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              minHeight: 36,
              paddingHorizontal: 12,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              backgroundColor: colors.card,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Icon size={14} color={colors.textDim} strokeWidth={1.8} />
            <Text style={{ color: colors.text, fontFamily: fonts.medium, fontSize: 12 }} numberOfLines={1}>
              {l.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}
