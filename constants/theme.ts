import { StyleSheet } from 'react-native'
import type { Status } from '@/lib/scan'

/**
 * Long-Tail Radar design tokens: a sonar-style dark UI.
 * Mint = normal / active, amber = caution, red = incident, blue = data accents only.
 */
export const colors = {
  bg: '#06090b',
  card: '#0e1417',
  cardRaised: '#141c20',
  cardBorder: '#1c2a2e',
  line: '#12241f',
  text: '#e8f1ee',
  textDim: '#8a9b97',
  textFaint: '#6f8681',
  accent: '#7ee0a8',
  accentInk: '#06090b',
  accentSoft: '#16231f',
  danger: '#ff6b6b',
  dangerSoft: '#2a1416',
  dangerBorder: '#5a2328',
  dangerText: '#ff9a9a',
  caution: '#f5b942',
  cautionSoft: '#2a2112',
  cautionBorder: '#57431c',
  cautionText: '#f5cf7a',
  blue: '#6cc4ff',
  blueSoft: '#1a2230',
  ok: '#7ee0a8',
  unknown: '#6f8681',
}

/** Font family names registered in the root layout (expo-google-fonts). */
export const fonts = {
  regular: 'SpaceGrotesk_400Regular',
  medium: 'SpaceGrotesk_500Medium',
  semibold: 'SpaceGrotesk_600SemiBold',
  bold: 'SpaceGrotesk_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
}

export const statusColor: Record<Status, string> = {
  danger: colors.danger,
  caution: colors.caution,
  ok: colors.ok,
  unknown: colors.unknown,
}

/** Background / border / text triple for a status-tinted surface. */
export const statusSurface: Record<Status, { bg: string; border: string; text: string }> = {
  danger: { bg: colors.dangerSoft, border: colors.dangerBorder, text: colors.dangerText },
  caution: { bg: colors.cautionSoft, border: colors.cautionBorder, text: colors.cautionText },
  ok: { bg: colors.card, border: colors.cardBorder, text: colors.textDim },
  unknown: { bg: colors.card, border: colors.cardBorder, text: colors.textFaint },
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 }
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 }

export const t = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { paddingHorizontal: space.xl },
  h1: { color: colors.text, fontSize: 24, fontFamily: fonts.semibold, letterSpacing: -0.5 },
  h2: { color: colors.text, fontSize: 15, fontFamily: fonts.semibold },
  body: { color: colors.text, fontSize: 14, lineHeight: 20, fontFamily: fonts.regular },
  dim: { color: colors.textDim, fontSize: 13, lineHeight: 18, fontFamily: fonts.regular },
  mono: { fontFamily: fonts.mono, color: colors.text, fontSize: 13, fontVariant: ['tabular-nums'] },
  monoBold: { fontFamily: fonts.monoBold, color: colors.text, fontSize: 13, fontVariant: ['tabular-nums'] },
  /** Small uppercase section label: "PRE-FLIGHT", "EVIDENCE". */
  label: { fontFamily: fonts.monoMedium, color: '#a9bab6', fontSize: 11, letterSpacing: 2 },
  /** Tiny uppercase eyebrow above a title: "LONG-TAIL RADAR". */
  eyebrow: { fontFamily: fonts.monoMedium, color: colors.accent, fontSize: 10, letterSpacing: 3 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center' },
  pill: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1 },
  button: { backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: colors.accentInk, fontSize: 15, fontFamily: fonts.bold },
  buttonGhost: {
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonGhostText: { color: colors.text, fontSize: 15, fontFamily: fonts.medium },
  input: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: radius.md,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: fonts.regular,
  },
})
