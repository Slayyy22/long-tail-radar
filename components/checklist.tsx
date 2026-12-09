import * as Haptics from 'expo-haptics'
import { ChevronDown } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated'
import { colors, fonts, radius, t } from '@/constants/theme'
import type { ChecklistRow, RowTone } from '@/lib/checklist'

/** Red and amber are flags; blue means "checked, nothing found" (never green: a clean check is not "safe"). */
const TONE: Record<RowTone, { fg: string; dot: string; label: string }> = {
  danger: { fg: colors.dangerText, dot: colors.danger, label: 'red flag' },
  caution: { fg: colors.cautionText, dot: colors.caution, label: 'caution' },
  ok: { fg: colors.text, dot: colors.blue, label: 'nothing found' },
  context: { fg: colors.textDim, dot: colors.textFaint, label: 'context' },
  unknown: { fg: colors.textFaint, dot: colors.cardBorder, label: 'no data' },
}

export function Checklist({ rows }: { rows: ChecklistRow[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const reduceMotion = useReducedMotion()
  return (
    <View style={{ borderRadius: radius.lg, backgroundColor: colors.card, overflow: 'hidden' }}>
      {rows.map((r, i) => {
        const tone = TONE[r.tone]
        const isOpen = open === r.key
        return (
          <View key={r.key} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: colors.cardBorder }}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {})
                setOpen(isOpen ? null : r.key)
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={`${r.question} ${r.answer}, ${tone.label}`}
              style={({ pressed }) => ({
                paddingHorizontal: 14,
                paddingVertical: 12,
                gap: 4,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <View style={[t.row, { gap: 10, minHeight: 24 }]}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tone.dot }} />
                <Text style={{ flex: 1, color: colors.text, fontFamily: fonts.semibold, fontSize: 15 }}>
                  {r.question}
                </Text>
                <Text
                  style={{
                    color: tone.fg,
                    fontFamily: fonts.monoBold,
                    fontSize: 13,
                    maxWidth: '50%',
                    textAlign: 'right',
                  }}
                  numberOfLines={1}
                >
                  {r.answer}
                </Text>
                <ChevronDown
                  size={14}
                  color={colors.textFaint}
                  strokeWidth={1.8}
                  style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}
                />
              </View>
              <Text
                style={{ marginLeft: 20, color: '#a9bab6', fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 }}
              >
                {r.why}
              </Text>
            </Pressable>
            {isOpen && r.signals.length ? (
              <Animated.View
                entering={reduceMotion ? undefined : FadeInDown.duration(180)}
                style={{ marginLeft: 34, marginRight: 14, marginBottom: 12, gap: 8 }}
              >
                {r.signals.map((s) => (
                  <View key={s.key} style={{ gap: 2 }}>
                    <Text style={[t.mono, { fontSize: 11, color: colors.text }]}>
                      {s.label} · {s.value}
                      {s.context ? <Text style={{ color: colors.textFaint }}> · context</Text> : null}
                    </Text>
                    <Text style={{ color: colors.textDim, fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 }}>
                      {s.detail}
                    </Text>
                    <Text style={[t.mono, { fontSize: 9, color: colors.textFaint }]}>
                      SOURCE · {s.source.toUpperCase()}
                    </Text>
                  </View>
                ))}
              </Animated.View>
            ) : null}
          </View>
        )
      })}
    </View>
  )
}
