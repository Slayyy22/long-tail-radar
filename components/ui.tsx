import type { ReactNode } from 'react'
import { Pressable, Text, View, type ViewStyle } from 'react-native'
import type { Status } from '@/lib/scan'
import { colors, fonts, radius, statusColor, statusSurface, t } from '@/constants/theme'

/** Space to leave under scrolling content so the floating tab bar never covers it. */
export const TAB_BAR_SPACE = 110

/** Eyebrow + title, with an optional element on the right (a badge, a button). */
export function ScreenHeader({ eyebrow, title, right }: { eyebrow: string; title: string; right?: ReactNode }) {
  return (
    <View style={[t.row, { justifyContent: 'space-between', paddingTop: 22, paddingBottom: 6, gap: 12 }]}>
      <View style={{ gap: 2, flexShrink: 1 }}>
        <Text style={t.eyebrow}>{eyebrow}</Text>
        <Text style={t.h1} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {right}
    </View>
  )
}

export function SectionLabel({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={[t.row, { justifyContent: 'space-between', paddingTop: 20, paddingBottom: 8 }]}>
      <Text style={t.label}>{children}</Text>
      {typeof right === 'string' ? (
        <Text style={[t.mono, { fontSize: 10, color: colors.textFaint }]}>{right}</Text>
      ) : (
        (right ?? null)
      )}
    </View>
  )
}

/** Pulsing-dot pill: "LIVE · 60s". */
export function LiveBadge({ text }: { text: string }) {
  return (
    <View
      style={[
        t.row,
        {
          gap: 8,
          paddingVertical: 7,
          paddingHorizontal: 11,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: colors.cardBorder,
        },
      ]}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent }} />
      <Text style={[t.mono, { fontSize: 11, color: '#a9bab6' }]}>{text}</Text>
    </View>
  )
}

export type TagKind = 'clear' | 'observed' | 'unavailable' | 'critical' | 'caution' | 'info'

const TAG: Record<TagKind, { bg: string; fg: string; label: string }> = {
  clear: { bg: colors.accentSoft, fg: colors.accent, label: 'CLEAR' },
  observed: { bg: colors.blueSoft, fg: colors.blue, label: 'OBSERVED' },
  unavailable: { bg: colors.cardRaised, fg: colors.textFaint, label: 'NO DATA' },
  info: { bg: colors.blueSoft, fg: colors.blue, label: 'INFO' },
  critical: { bg: colors.dangerSoft, fg: colors.dangerText, label: 'RED FLAG' },
  caution: { bg: colors.cautionSoft, fg: colors.cautionText, label: 'CAUTION' },
}

export function Tag({ kind, label }: { kind: TagKind; label?: string }) {
  const s = TAG[kind]
  return (
    <View style={{ backgroundColor: s.bg, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>
      <Text style={{ color: s.fg, fontFamily: fonts.monoBold, fontSize: 9, letterSpacing: 0.5 }}>
        {label ?? s.label}
      </Text>
    </View>
  )
}

/** One Pre-Flight cell: small label on top, the value below, tinted by status. */
export function RiskCell({
  label,
  value,
  status,
  style,
  onPress,
  selected,
}: {
  label: string
  value: string
  status: Status
  style?: ViewStyle
  onPress?: () => void
  selected?: boolean
}) {
  const s = statusSurface[status]
  const valueColor = status === 'ok' ? colors.accent : status === 'unknown' ? colors.textFaint : statusColor[status]
  const long = value.length > 6
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${label}: ${value}${onPress ? ', explain' : ''}`}
      style={[
        {
          flex: 1,
          height: 56,
          borderRadius: 14,
          backgroundColor: s.bg,
          borderColor: selected ? colors.text : s.border,
          borderWidth: 1,
          paddingVertical: 9,
          paddingHorizontal: 11,
          justifyContent: 'space-between',
        },
        style,
      ]}
    >
      <Text style={{ color: s.text, fontFamily: fonts.monoMedium, fontSize: 10 }} numberOfLines={1}>
        {label.toUpperCase()}
      </Text>
      <Text
        style={{ color: valueColor, fontFamily: fonts.monoBold, fontSize: long ? 13 : 15 }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </Pressable>
  )
}

/** A fact with its explanation and source: the building block of the token "case file". */
export function EvidenceCard({
  title,
  detail,
  source,
  tag,
  accent,
}: {
  title: string
  detail?: string
  source?: string
  tag: TagKind
  accent?: Status
}) {
  return (
    <View
      style={[
        t.card,
        { gap: 6, paddingVertical: 12 },
        accent === 'danger' && { borderColor: colors.dangerBorder, borderWidth: 1 },
        accent === 'caution' && { borderColor: colors.cautionBorder, borderWidth: 1 },
      ]}
    >
      <View style={[t.row, { justifyContent: 'space-between', gap: 10 }]}>
        <Text style={[t.h2, { flexShrink: 1 }]}>{title}</Text>
        <Tag kind={tag} />
      </View>
      {detail ? <Text style={[t.dim, { fontSize: 12, lineHeight: 17, color: '#a9bab6' }]}>{detail}</Text> : null}
      {source ? <Text style={[t.mono, { fontSize: 9, color: '#56706a' }]}>SOURCE · {source}</Text> : null}
    </View>
  )
}

/** Three small status lights in a row (creator · LP · flow on the Guard list). */
export function StatusLights({ statuses }: { statuses: Status[] }) {
  return (
    <View style={[t.row, { gap: 5 }]}>
      {statuses.map((s, i) => (
        <View
          key={i}
          style={{
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: s === 'unknown' ? colors.cardBorder : statusColor[s],
          }}
        />
      ))}
    </View>
  )
}
