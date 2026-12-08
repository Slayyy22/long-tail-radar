import { Shield, ShieldAlert } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { colors, fonts } from '@/constants/theme'

export type ShieldTone = 'ok' | 'caution' | 'danger'

/**
 * Shield colours. "ok" is mint because it means "watching is on" (an action state), never "these tokens
 * are safe": the icon has no check mark for that reason. Alerts in the last 24 h turn it amber or red.
 */
const SHIELD = {
  ok: { fg: colors.accent, bg: '#0f2a22', ring: 'rgba(126,224,168,', label: 'TOKENS WATCHED' },
  caution: { fg: colors.caution, bg: '#2a210c', ring: 'rgba(245,185,66,', label: 'WATCHED · CHECK ALERTS' },
  danger: { fg: colors.danger, bg: '#2c1214', ring: 'rgba(255,107,107,', label: 'WATCHED · ALERTS TODAY' },
} as const

/** One ring that grows out of the shield and fades, on a 2.4 s loop. */
function PulseRing({ size, delay, on, color }: { size: number; delay: number; on: boolean; color: string }) {
  const reduceMotion = useReducedMotion()
  const p = useSharedValue(0)
  useEffect(() => {
    if (reduceMotion || !on) return
    p.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.cubic) }), -1, false),
    )
  }, [p, delay, on, reduceMotion])
  const style = useAnimatedStyle(() => ({
    opacity: on ? 0.75 * (1 - p.value) : 0,
    transform: [{ scale: 1 + 0.85 * p.value }],
  }))
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor: color,
        },
        style,
      ]}
    />
  )
}

/** The Nightwatch centrepiece: a shield holding the number of watched tokens, pulsing while alerts are on. */
export function PulseShield({ count, on, tone = 'ok' }: { count: number; on: boolean; tone?: ShieldTone }) {
  const size = 230
  const core = 128
  const c = SHIELD[tone]
  const fg = on ? c.fg : colors.textFaint
  const Icon = tone === 'ok' ? Shield : ShieldAlert
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: c.ring + '0.18)',
        }}
      />
      <PulseRing size={core} delay={0} on={on} color={c.fg} />
      <PulseRing size={core} delay={800} on={on} color={c.fg} />
      <PulseRing size={core} delay={1600} on={on} color={c.fg} />
      <View
        style={{
          width: core,
          height: core,
          borderRadius: core / 2,
          backgroundColor: on ? c.bg : colors.card,
          borderWidth: 2,
          borderColor: on ? c.fg : colors.cardBorder,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: c.fg,
          shadowOpacity: on ? 0.8 : 0,
          shadowRadius: 28,
          elevation: on ? 12 : 0,
        }}
        accessible
        accessibilityLabel={`${count} tokens watched${on ? '' : ', push alerts off'}${tone === 'ok' ? '' : ', alerts in the last day'}`}
      >
        <Icon size={22} color={fg} strokeWidth={1.8} />
        <Text style={{ color: colors.text, fontFamily: fonts.monoBold, fontSize: 40, lineHeight: 46 }}>{count}</Text>
        <Text
          style={{
            color: fg,
            fontFamily: fonts.monoMedium,
            fontSize: 8,
            letterSpacing: 1.2,
            textAlign: 'center',
            paddingHorizontal: 8,
          }}
          numberOfLines={2}
        >
          {c.label}
        </Text>
      </View>
    </View>
  )
}

/** "Last check · 00:42 ago", ticking every second from the backend's last check time. */
export function LastCheckClock({ lastCheck }: { lastCheck: number }) {
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const s = Math.max(0, Math.floor(nowMs / 1000) - lastCheck)
  const label =
    s >= 3600
      ? `${Math.floor(s / 3600)}h ago`
      : `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} ago`
  const fresh = s < 150
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center' }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: fresh ? colors.accent : colors.caution }} />
      <Text style={{ color: colors.textDim, fontFamily: fonts.mono, fontSize: 12 }}>
        Last check · <Text style={{ color: colors.text }}>{label}</Text>
      </Text>
    </View>
  )
}
