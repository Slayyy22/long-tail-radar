import { useEffect } from 'react'
import { Text, View } from 'react-native'
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { colors, fonts, statusSurface, t } from '@/constants/theme'
import type { MainFinding } from '@/lib/main-finding'

function seg(v: number, a: number, b: number) {
  'worklet'
  return interpolate(v, [a / 1100, b / 1100], [0, 1], Extrapolation.CLAMP)
}

const TONE = {
  danger: { fg: colors.danger, label: 'MAIN FINDING' },
  caution: { fg: colors.caution, label: 'MAIN FINDING' },
  ok: { fg: colors.blue, label: 'SCAN RESULT' },
  unknown: { fg: colors.blue, label: 'SCAN RESULT' },
} as const

/**
 * The most important fact, big. It unfolds in 1.1 s: the number rises in (0–250 ms), the bar fills to
 * the real value (250–650), the explanation fades in (650–900), then the source (900–1100).
 */
export function MainFindingPanel({ f }: { f: MainFinding }) {
  const tone = TONE[f.status]
  const surf =
    f.status === 'danger' || f.status === 'caution'
      ? statusSurface[f.status]
      : { bg: colors.blueSoft, border: '#24405a', text: colors.blue }
  const reduceMotion = useReducedMotion()
  const p = useSharedValue(reduceMotion ? 1 : 0)
  useEffect(() => {
    p.value = reduceMotion ? 1 : withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) })
  }, [p, reduceMotion])

  // Each style reads p.value itself: Reanimated subscribes a style only to shared values in its own
  // closure, so a helper that reads p would leave the panel frozen at its first frame.
  const bigStyle = useAnimatedStyle(() => {
    const v = seg(p.value, 0, 250)
    return { opacity: v, transform: [{ translateY: 10 * (1 - v) }] }
  })
  const bar = f.bar ?? 0
  const barStyle = useAnimatedStyle(() => ({ width: `${bar * seg(p.value, 250, 650)}%` }))
  const textStyle = useAnimatedStyle(() => ({ opacity: seg(p.value, 650, 900) }))
  const srcStyle = useAnimatedStyle(() => ({ opacity: seg(p.value, 900, 1100) }))

  return (
    <View
      accessible
      accessibilityLabel={`${tone.label}: ${f.big} ${f.text}`}
      style={{
        marginTop: 16,
        padding: 16,
        borderRadius: 20,
        backgroundColor: surf.bg,
        borderWidth: 1,
        borderColor: surf.border,
        gap: 10,
      }}
    >
      <View
        style={{
          alignSelf: 'flex-start',
          borderRadius: 6,
          paddingHorizontal: 8,
          paddingVertical: 3,
          backgroundColor: 'rgba(0,0,0,0.25)',
        }}
      >
        <Text style={{ color: tone.fg, fontFamily: fonts.monoBold, fontSize: 10, letterSpacing: 1.4 }}>
          {tone.label}
        </Text>
      </View>
      <View style={[t.row, { gap: 12, alignItems: 'center' }]}>
        <Animated.Text
          style={[
            { color: tone.fg, fontFamily: fonts.monoBold, fontSize: f.big.length > 7 ? 30 : 44, letterSpacing: -1.5 },
            bigStyle,
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {f.big}
        </Animated.Text>
        <Animated.Text
          style={[{ flex: 1, color: colors.text, fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21 }, textStyle]}
        >
          {f.text}
        </Animated.Text>
      </View>
      {f.bar != null ? (
        <View style={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
          <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: tone.fg }, barStyle]} />
        </View>
      ) : null}
      <Animated.Text style={[{ color: '#c3d0cd', fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 }, textStyle]}>
        {f.detail}
      </Animated.Text>
      <Animated.Text style={[{ color: colors.textFaint, fontFamily: fonts.mono, fontSize: 10 }, srcStyle]}>
        SOURCE · {f.source.toUpperCase()}
      </Animated.Text>
    </View>
  )
}
