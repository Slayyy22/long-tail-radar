import { ShieldCheck } from 'lucide-react-native'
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

/** One ring that grows out of the shield and fades, on a 2.2 s loop. */
function PulseRing({ size, delay, on }: { size: number; delay: number; on: boolean }) {
  const reduceMotion = useReducedMotion()
  const p = useSharedValue(0)
  useEffect(() => {
    if (reduceMotion || !on) return
    p.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1, false),
    )
  }, [p, delay, on, reduceMotion])
  const style = useAnimatedStyle(() => ({
    opacity: on ? 0.45 * (1 - p.value) : 0,
    transform: [{ scale: 0.7 + 0.5 * p.value }],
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
          borderColor: colors.accent,
        },
        style,
      ]}
    />
  )
}

/** The Guard centrepiece: a shield holding the number of watched tokens, with pulse rings while Guard is on. */
export function PulseShield({ count, on }: { count: number; on: boolean }) {
  const size = 200
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1,
          borderColor: 'rgba(126,224,168,0.12)',
        }}
      />
      <View
        style={{
          position: 'absolute',
          width: size - 40,
          height: size - 40,
          borderRadius: size,
          borderWidth: 1,
          borderColor: 'rgba(126,224,168,0.22)',
        }}
      />
      <PulseRing size={size - 40} delay={0} on={on} />
      <PulseRing size={size - 40} delay={1100} on={on} />
      <View
        style={{
          width: 124,
          height: 124,
          borderRadius: 62,
          backgroundColor: on ? '#0f2a22' : colors.card,
          borderWidth: 1.5,
          borderColor: on ? colors.accent : colors.cardBorder,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: colors.accent,
          shadowOpacity: on ? 0.7 : 0,
          shadowRadius: 24,
          elevation: on ? 10 : 0,
        }}
        accessible
        accessibilityLabel={`${count} tokens watched${on ? '' : ', push alerts off'}`}
      >
        <ShieldCheck size={22} color={on ? colors.accent : colors.textFaint} strokeWidth={1.8} />
        <Text style={{ color: colors.text, fontFamily: fonts.monoBold, fontSize: 40, lineHeight: 46 }}>{count}</Text>
        <Text
          style={{
            color: on ? colors.accent : colors.textFaint,
            fontFamily: fonts.monoMedium,
            fontSize: 9,
            letterSpacing: 1.4,
          }}
        >
          TOKENS WATCHED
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
