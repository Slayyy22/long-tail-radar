import { Check, CircleHelp } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { SectionLabel } from '@/components/ui'
import { colors, fonts, statusColor, statusSurface, t } from '@/constants/theme'
import type { Summary } from '@/lib/summary'

/** The Summary tab: what the checks mean, in plain words, for someone new to crypto. */
export function SummaryPanel({ s }: { s: Summary }) {
  const red = s.concerns.filter((c) => c.status === 'danger').length
  const amber = s.concerns.length - red
  return (
    <View>
      <View style={[t.card, { marginTop: 16, gap: 12 }]}>
        <Text style={[t.h1, { fontSize: 20, lineHeight: 26 }]}>{s.headline}</Text>
        <View style={[t.row, { gap: 6, flexWrap: 'wrap' }]}>
          <Count n={red} label="serious" color={colors.danger} bg={colors.dangerSoft} />
          <Count n={amber} label="to watch" color={colors.caution} bg={colors.cautionSoft} />
          <Count n={s.goodSigns.length} label="good" color={colors.accent} bg={colors.accentSoft} />
        </View>
      </View>

      {s.concerns.length ? (
        <>
          <SectionLabel>WORTH A CLOSER LOOK</SectionLabel>
          <View style={{ gap: 8 }}>
            {s.concerns.map((c) => {
              const surf = statusSurface[c.status]
              return (
                <View
                  key={c.key}
                  style={[t.card, { flexDirection: 'row', gap: 12, borderWidth: 1, borderColor: surf.border }]}
                >
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      marginTop: 6,
                      backgroundColor: statusColor[c.status],
                    }}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[t.h2, { fontSize: 16 }]}>{c.title}</Text>
                    <Text style={[t.body, { color: '#c3d0cd', lineHeight: 21 }]}>{c.text}</Text>
                  </View>
                </View>
              )
            })}
          </View>
        </>
      ) : null}

      {s.goodSigns.length ? (
        <>
          <SectionLabel>GOOD SIGNS</SectionLabel>
          <View style={[t.card, { gap: 10 }]}>
            {s.goodSigns.map((g) => (
              <View key={g} style={[t.row, { gap: 10 }]}>
                <Check size={16} color={colors.accent} strokeWidth={2.4} />
                <Text style={[t.body, { flex: 1 }]}>{g}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      {s.unknowns.length ? (
        <>
          <SectionLabel>WE COULDN’T CHECK</SectionLabel>
          <View style={[t.card, { gap: 10 }]}>
            {s.unknowns.map((u) => (
              <View key={u} style={[t.row, { gap: 10 }]}>
                <CircleHelp size={16} color={colors.textFaint} strokeWidth={1.8} />
                <Text style={[t.dim, { flex: 1 }]}>{u}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <Text style={[t.dim, { fontSize: 12, marginTop: 14, lineHeight: 17 }]}>{s.footer}</Text>
      <Text style={[t.mono, { fontSize: 10, color: colors.textFaint, marginTop: 6 }]}>
        Details and sources: Pre-flight and Bot activity tabs.
      </Text>
    </View>
  )
}

function Count({ n, label, color, bg }: { n: number; label: string; color: string; bg: string }) {
  return (
    <View style={[t.row, { gap: 6, backgroundColor: bg, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5 }]}>
      <Text style={{ color, fontFamily: fonts.monoBold, fontSize: 13 }}>{n}</Text>
      <Text style={{ color, fontFamily: fonts.medium, fontSize: 12 }}>{label}</Text>
    </View>
  )
}
