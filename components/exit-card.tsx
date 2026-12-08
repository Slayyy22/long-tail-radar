import { Text, View } from 'react-native'
import { colors, fonts, statusColor, t } from '@/constants/theme'
import { EXIT_THRESHOLDS, ROUND_TRIP_SOL, type ExitCheck } from '@/lib/exit'
import type { Status } from '@/lib/scan'

const impactStatus = (p: number | null): Status =>
  p == null ? 'unknown' : p >= 10 ? 'danger' : p >= 3 ? 'caution' : 'ok'

/** What getting out would cost right now, from live Jupiter quotes. */
export function ExitCard({ e, loading }: { e: ExitCheck | null; loading: boolean }) {
  const rt = e?.roundTripPct ?? null
  const st: Status =
    rt == null ? 'unknown' : rt <= EXIT_THRESHOLDS.danger ? 'danger' : rt <= EXIT_THRESHOLDS.caution ? 'caution' : 'ok'
  return (
    <View style={[t.card, { gap: 12 }]}>
      <View style={[t.row, { justifyContent: 'space-between', alignItems: 'flex-end' }]}>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={[t.mono, { fontSize: 10, color: colors.textFaint }]}>
            ROUND TRIP · {ROUND_TRIP_SOL} SOL IN AND OUT
          </Text>
          <Text style={[t.dim, { fontSize: 12 }]}>Buy, then sell straight back</Text>
        </View>
        <Text
          style={[
            t.monoBold,
            { fontSize: 26, color: st === 'unknown' ? colors.textFaint : st === 'ok' ? colors.text : statusColor[st] },
          ]}
        >
          {loading && !e ? '…' : rt == null ? '—' : `−${Math.max(0, -rt).toFixed(1)}%`}
        </Text>
      </View>
      <View style={{ height: 1, backgroundColor: colors.cardBorder }} />
      {(e?.sells ?? [5, 25, 100].map((usd) => ({ usd, ok: false, solOut: null, impactPct: null }))).map((s) => {
        const is = impactStatus(s.impactPct)
        return (
          <View key={s.usd} style={[t.row, { gap: 10 }]}>
            <Text style={[t.mono, { fontSize: 12, width: 70, color: '#a9bab6' }]}>Sell ${s.usd}</Text>
            <Text style={[t.mono, { fontSize: 12, flex: 1 }]}>
              {s.ok ? `→ ${s.solOut!.toFixed(4)} SOL` : loading ? '…' : 'no quote'}
            </Text>
            <Text
              style={{
                fontFamily: fonts.monoBold,
                fontSize: 12,
                color: is === 'unknown' ? colors.textFaint : is === 'ok' ? colors.accent : statusColor[is],
              }}
            >
              {s.impactPct != null ? `impact ${s.impactPct.toFixed(1)}%` : ''}
            </Text>
          </View>
        )
      })}
      <Text style={[t.mono, { fontSize: 9, color: '#56706a' }]}>
        SOURCE · Jupiter quotes now · a quote is not a guarantee the sale goes through
      </Text>
    </View>
  )
}
