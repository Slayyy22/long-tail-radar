export function usd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  const a = Math.abs(v)
  const s =
    a >= 1e9
      ? (a / 1e9).toFixed(1) + 'B'
      : a >= 1e6
        ? (a / 1e6).toFixed(1) + 'M'
        : a >= 1e3
          ? (a / 1e3).toFixed(1) + 'K'
          : a >= 1
            ? a.toFixed(0)
            : a.toPrecision(2)
  return (v < 0 ? '-$' : '$') + s
}

export function price(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  if (v >= 1) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 })
  if (v === 0) return '$0'
  // Small prices: keep 3 significant digits.
  return '$' + v.toPrecision(3)
}

export function pct(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return (v > 0 ? '+' : '') + v.toFixed(digits) + '%'
}

/** "3m", "5h", "12d" from a duration in seconds. */
export function age(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '—'
  if (seconds < 3600) return Math.max(1, Math.round(seconds / 60)) + 'm'
  if (seconds < 86400 * 2) return Math.round(seconds / 3600) + 'h'
  return Math.round(seconds / 86400) + 'd'
}

export const shortAddress = (a: string) => (a.length > 10 ? a.slice(0, 4) + '…' + a.slice(-4) : a)
