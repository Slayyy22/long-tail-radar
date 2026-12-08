import { useEffect, useMemo } from 'react'
import { Pressable, Text, View } from 'react-native'
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  withDelay,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  type SharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg'
import { colors, fonts, statusColor } from '@/constants/theme'
import type { RadarPool } from '@/lib/coingecko'
import { type LabelBox, AGE_RINGS, layoutBlips, placeLabels, radiusFor, spreadBlips } from '@/lib/radar-layout'

const INNER = 18

/**
 * The sonar scope. The rotating sweep is decoration only: data refreshes on its own schedule,
 * the sweep never implies something new was found.
 */
export function RadarScope({
  pools,
  now,
  size,
  selected,
  onSelect,
  ignoreAge = false,
}: {
  ignoreAge?: boolean
  pools: RadarPool[]
  now: number
  size: number
  selected: string | null
  onSelect: (pool: RadarPool) => void
}) {
  const c = size / 2
  const outer = c - 12
  const blips = useMemo(
    () => spreadBlips(layoutBlips(pools, now, INNER + 8, outer, ignoreAge)),
    [pools, now, outer, ignoreAge],
  )

  const reduceMotion = useReducedMotion()
  // With motion, names flash only near the sweep, so only nearby angles compete for space;
  // without motion they all show at once.
  const labels = useMemo(
    () => placeLabels(blips, outer, { windowDeg: reduceMotion ? 360 : 100, selected }),
    [blips, outer, reduceMotion, selected],
  )
  const spin = useSharedValue(0)
  // Opening, 700 ms: the centre lights up (0–200), a ring sweeps outwards and fades (200–500),
  // the contacts fade in (500–700), then the sweep starts turning.
  const boot = useSharedValue(reduceMotion ? 1 : 0)
  useEffect(() => {
    if (reduceMotion) {
      boot.value = 1
      return
    }
    boot.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) })
    spin.value = withDelay(500, withRepeat(withTiming(360, { duration: 5000, easing: Easing.linear }), -1, false))
  }, [reduceMotion, spin, boot])
  const sweepStyle = useAnimatedStyle(() => ({
    opacity: interpolate(boot.value, [0.7, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ rotate: `${spin.value}deg` }],
  }))
  const coreStyle = useAnimatedStyle(() => ({
    opacity: interpolate(boot.value, [0, 0.29], [0.4, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(boot.value, [0, 0.29, 0.5], [0.6, 1.25, 1], Extrapolation.CLAMP) }],
  }))
  const waveStyle = useAnimatedStyle(() => {
    const k = interpolate(boot.value, [0.29, 0.71], [0, 1], Extrapolation.CLAMP)
    return {
      opacity: boot.value < 0.29 || boot.value >= 0.99 ? 0 : 0.5 * (1 - k),
      transform: [{ scale: 0.1 + 0.9 * k }],
    }
  })

  const wedge = (deg: number) => {
    const a = (-deg * Math.PI) / 180
    return `M${c},${c} L${c + outer},${c} A${outer},${outer} 0 0 0 ${c + outer * Math.cos(a)},${c + outer * Math.sin(a)} Z`
  }

  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`Radar with ${pools.length} pools`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={c} cy={c} r={outer} fill="#0a1311" stroke="#1c3a33" strokeWidth={1} />
        {AGE_RINGS.map((ring) => (
          <Circle
            key={ring.label}
            cx={c}
            cy={c}
            r={radiusFor(ring.ageSec, INNER + 8, outer)}
            fill="none"
            stroke="#173029"
            strokeWidth={1}
            strokeDasharray="3 4"
          />
        ))}
        <Line x1={c} y1={c - outer} x2={c} y2={c + outer} stroke={colors.line} strokeWidth={1} />
        <Line x1={c - outer} y1={c} x2={c + outer} y2={c} stroke={colors.line} strokeWidth={1} />
      </Svg>

      {reduceMotion ? null : (
        <Animated.View style={[{ position: 'absolute', width: size, height: size }, sweepStyle]} pointerEvents="none">
          <Svg width={size} height={size}>
            <Defs>
              <LinearGradient
                id="sweep"
                gradientUnits="userSpaceOnUse"
                x1={c + outer * 0.8}
                y1={c}
                x2={c + outer * 0.4}
                y2={c - outer * 0.7}
              >
                <Stop offset="0" stopColor={colors.accent} stopOpacity={0.32} />
                <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={wedge(65)} fill="url(#sweep)" />
            <Line x1={c} y1={c} x2={c + outer} y2={c} stroke={colors.accent} strokeOpacity={0.5} strokeWidth={1} />
          </Svg>
        </Animated.View>
      )}

      {AGE_RINGS.map((ring) => (
        <Text
          key={ring.label}
          style={{
            position: 'absolute',
            left: c + 5,
            top: c - radiusFor(ring.ageSec, INNER + 8, outer) + 2,
            color: colors.textFaint,
            fontFamily: fonts.mono,
            fontSize: 9,
          }}
        >
          {ring.label}
        </Text>
      ))}

      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: c - outer,
            top: c - outer,
            width: outer * 2,
            height: outer * 2,
            borderRadius: outer,
            borderWidth: 2,
            borderColor: colors.accent,
          },
          waveStyle,
        ]}
      />

      <Animated.View
        style={[
          {
            position: 'absolute',
            left: c - INNER / 2 - 4,
            top: c - INNER / 2 - 4,
            width: INNER + 8,
            height: INNER + 8,
            borderRadius: INNER,
            borderWidth: 1,
            borderColor: colors.accent,
            backgroundColor: colors.bg,
            alignItems: 'center',
            justifyContent: 'center',
          },
          coreStyle,
        ]}
      >
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
      </Animated.View>

      {blips.map((b) => {
        // No quick flag is not the same as safe: those dots are a cool blue, never green.
        const color = b.status === 'ok' ? colors.blue : statusColor[b.status]
        const isSel = selected === b.pool.pool
        const pad = Math.max(0, (44 - b.size) / 2)
        return (
          <Pressable
            key={b.pool.pool}
            onPress={() => onSelect(b.pool)}
            hitSlop={pad}
            accessibilityRole="button"
            accessibilityLabel={`${b.pool.symbol}, ${b.status === 'danger' ? 'red flag' : b.status === 'caution' ? 'caution' : 'no quick flags'}, preview`}
            style={{
              position: 'absolute',
              left: c + b.x - b.size / 2,
              top: c + b.y - b.size / 2,
            }}
          >
            <BlipDot
              size={b.size}
              color={color}
              selected={isSel}
              angleDeg={(Math.atan2(b.y, b.x) * 180) / Math.PI}
              spin={reduceMotion ? null : spin}
              boot={boot}
            />
          </Pressable>
        )
      })}

      {blips.map((b) => {
        const box = labels.get(b.pool.pool)
        if (!box) return null
        return (
          <BlipLabel
            key={`label-${b.pool.pool}`}
            text={b.pool.symbol}
            box={{ ...box, l: c + box.l, t: c + box.t }}
            selected={selected === b.pool.pool}
            angleDeg={(Math.atan2(b.y, b.x) * 180) / Math.PI}
            spin={reduceMotion ? null : spin}
            boot={boot}
          />
        )
      })}
    </View>
  )
}

/**
 * A dot's name. It appears as the sweep reaches the dot and fades out as the sweep moves on, so the
 * scope stays clean; the selected dot keeps its name. Without motion the names simply stay on.
 */
function BlipLabel({
  text,
  box,
  selected,
  angleDeg,
  spin,
  boot,
}: {
  text: string
  box: LabelBox
  selected: boolean
  angleDeg: number
  spin: SharedValue<number> | null
  boot: SharedValue<number>
}) {
  const style = useAnimatedStyle(() => {
    const appear = interpolate(boot.value, [0.71, 1], [0, 1], Extrapolation.CLAMP)
    if (selected || !spin) return { opacity: appear }
    const since = (((spin.value - angleDeg) % 360) + 360) % 360
    // Full for the first 30° after the sweep passes, gone by 90°: few names on screen at once.
    const v = since < 30 ? 1 : since < 90 ? 1 - (since - 30) / 60 : 0
    return { opacity: v * appear }
  })
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: box.l,
          top: box.t,
          width: box.w,
          height: box.h,
          borderRadius: 4,
          backgroundColor: 'rgba(6,9,11,0.82)',
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Text
        style={{
          color: selected ? colors.text : '#d6e0dd',
          fontFamily: selected ? fonts.monoBold : fonts.mono,
          fontSize: 10,
        }}
        numberOfLines={1}
      >
        {text}
      </Text>
    </Animated.View>
  )
}

/**
 * One contact on the scope. It flares when the sweep passes over it and fades as the sweep moves on,
 * like a sonar ping. Decoration only: the data underneath refreshes on its own schedule.
 */
function BlipDot({
  size,
  color,
  selected,
  angleDeg,
  spin,
  boot,
}: {
  size: number
  color: string
  selected: boolean
  angleDeg: number
  spin: SharedValue<number> | null
  boot: SharedValue<number>
}) {
  const style = useAnimatedStyle(() => {
    const appear = interpolate(boot.value, [0.71, 1], [0, 1], Extrapolation.CLAMP)
    if (!spin) return { opacity: appear, transform: [{ scale: 1 }] }
    // Degrees since the sweep's leading edge passed this dot (0…360).
    const since = (((spin.value - angleDeg) % 360) + 360) % 360
    const glow = since < 140 ? 1 - since / 140 : 0
    return {
      opacity: (selected ? 1 : 0.7 + 0.3 * glow) * appear,
      transform: [{ scale: (0.6 + 0.4 * appear) * (1 + 0.15 * glow * glow) }],
    }
  })
  // A contact: a translucent halo with a ring and a bright core, crisp on the dark scope
  // instead of a flat disc that turns muddy when dimmed.
  const core = Math.max(4, Math.round(size * 0.42))
  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color + '33',
          borderWidth: selected ? 2 : 1.5,
          borderColor: selected ? colors.text : color,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: color,
          shadowOpacity: 0.9,
          shadowRadius: 8,
          elevation: selected ? 6 : 0,
        },
        style,
      ]}
    >
      <View style={{ width: core, height: core, borderRadius: core / 2, backgroundColor: color }} />
    </Animated.View>
  )
}
