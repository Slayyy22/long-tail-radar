import { StyleSheet } from 'react-native'
import type { Status } from '@/lib/scan'

export const colors = {
  bg: '#0b0d10',
  card: '#14171c',
  cardBorder: '#232830',
  text: '#eef1f4',
  textDim: '#8b95a1',
  accent: '#7ee0a8',
  danger: '#ff6b6b',
  caution: '#f5b942',
  ok: '#7ee0a8',
  unknown: '#6b7480',
}

export const statusColor: Record<Status, string> = {
  danger: colors.danger,
  caution: colors.caution,
  ok: colors.ok,
  unknown: colors.unknown,
}

export const t = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { paddingHorizontal: 16 },
  h1: { color: colors.text, fontSize: 24, fontWeight: '700' },
  h2: { color: colors.text, fontSize: 16, fontWeight: '600' },
  body: { color: colors.text, fontSize: 14, lineHeight: 20 },
  dim: { color: colors.textDim, fontSize: 13, lineHeight: 18 },
  mono: { fontFamily: 'monospace', color: colors.text, fontSize: 13 },
  card: { backgroundColor: colors.card, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: 14, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center' },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1 },
  button: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#06140c', fontSize: 16, fontWeight: '700' },
  input: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
})
