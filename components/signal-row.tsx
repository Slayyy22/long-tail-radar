import { Text, View } from 'react-native'
import type { Signal, Status } from '@/lib/scan'
import { colors, statusColor, t } from '@/constants/theme'

const ICON: Record<Status, string> = { danger: '✕', caution: '!', ok: '✓', unknown: '?' }

export function StatusDot({ status, size = 22 }: { status: Status; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: statusColor[status] + '22',
        borderColor: statusColor[status],
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: statusColor[status], fontSize: size * 0.55, fontWeight: '700' }}>{ICON[status]}</Text>
    </View>
  )
}

export function SignalRow({ s }: { s: Signal }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 12,
        paddingVertical: 10,
        borderTopColor: colors.cardBorder,
        borderTopWidth: 1,
      }}
    >
      <StatusDot status={s.status} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={[t.row, { justifyContent: 'space-between', gap: 8 }]}>
          <Text style={t.h2}>{s.label}</Text>
          <Text style={[t.body, { fontWeight: '600' }]}>{s.value}</Text>
        </View>
        <Text style={t.dim}>{s.detail}</Text>
        <Text style={[t.dim, { fontSize: 11 }]}>Source: {s.source}</Text>
      </View>
    </View>
  )
}

export function FlagPill({ label, status }: { label: string; status: Status }) {
  return (
    <View style={[t.pill, { borderColor: statusColor[status] }]}>
      <Text style={{ color: statusColor[status], fontSize: 11 }}>{label}</Text>
    </View>
  )
}
