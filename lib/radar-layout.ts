import type { RadarPool } from '@/lib/coingecko'
import { quickFlags, type Status } from '@/lib/scan'

/**
 * Places pools on the sonar scope.
 * Distance from the centre = pool age (log scale, youngest closest),
 * dot size = liquidity (log scale), colour = worst quick flag.
 * The angle carries no meaning: it is a stable hash of the pool address so a dot keeps its place between refreshes.
 */

const MAX_AGE_MIN = 90 * 24 * 60 // 90 days or older sits on the outer edge

export interface Blip {
  pool: RadarPool
  x: number // offset from the centre, px
  y: number
  size: number // diameter, px
  status: Status
}

/** 0 (brand new) … 1 (90 days or older, or unknown age). */
export function ageFraction(ageSec: number | null): number {
  if (ageSec == null || !Number.isFinite(ageSec)) return 1
  const min = Math.max(0, ageSec / 60)
  return Math.min(1, Math.log10(1 + min) / Math.log10(1 + MAX_AGE_MIN))
}

/** Dot diameter from liquidity: $1K or less → min, $1M or more → max. */
export function blipSize(liquidityUsd: number | null, min = 6, max = 24): number {
  if (liquidityUsd == null || liquidityUsd <= 0) return min
  const f = Math.min(1, Math.max(0, (Math.log10(liquidityUsd) - 3) / 3))
  return Math.round(min + f * (max - min))
}

/** Stable angle in radians from a string (FNV-1a). */
export function hashAngle(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return ((h >>> 0) / 0xffffffff) * Math.PI * 2
}

export function worstStatus(statuses: Status[]): Status {
  if (statuses.includes('danger')) return 'danger'
  if (statuses.includes('caution')) return 'caution'
  // Missing data (e.g. no liquidity reading) is grey, not the blue of "no quick flags".
  if (statuses.includes('unknown')) return 'unknown'
  return 'ok'
}

/** Radius on the scope for an age, given the inner (centre marker) and outer radius. */
export const radiusFor = (ageSec: number | null, inner: number, outer: number) =>
  inner + ageFraction(ageSec) * (outer - inner)

export function layoutBlips(pools: RadarPool[], now: number, inner: number, outer: number, ignoreAge = false): Blip[] {
  return pools.map((pool) => {
    const r = radiusFor(pool.createdAt != null ? now - pool.createdAt : null, inner, outer)
    const a = hashAngle(pool.pool)
    return {
      pool,
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      size: blipSize(pool.liquidityUsd),
      status: worstStatus(quickFlags(pool, now, ignoreAge).map((f) => f.status)),
    }
  })
}

/** Age rings drawn on the scope, with their labels. */
export const AGE_RINGS: { label: string; ageSec: number }[] = [
  { label: '1H', ageSec: 3600 },
  { label: '24H', ageSec: 24 * 3600 },
  { label: '7D', ageSec: 7 * 86400 },
]

/**
 * Nudge overlapping dots apart along their ring (the radius is the pool's age, so it stays put).
 * A few passes are enough for 20 dots; positions stay stable because the input order is stable.
 */
export function spreadBlips(blips: Blip[], gap = 3, passes = 6): Blip[] {
  const out = blips.map((b) => ({ ...b, r: Math.hypot(b.x, b.y), a: Math.atan2(b.y, b.x) }))
  for (let k = 0; k < passes; k++) {
    let moved = false
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const p = out[i]
        const q = out[j]
        const need = (p.size + q.size) / 2 + gap
        const d = Math.hypot(p.r * Math.cos(p.a) - q.r * Math.cos(q.a), p.r * Math.sin(p.a) - q.r * Math.sin(q.a))
        if (d >= need) continue
        // Push both dots apart by angle, enough to cover the missing distance at their radius.
        const push = (need - d) / 2
        const dir = Math.sign(Math.sin(q.a - p.a)) || 1
        p.a -= (dir * push) / Math.max(p.r, 1)
        q.a += (dir * push) / Math.max(q.r, 1)
        moved = true
      }
    if (!moved) break
  }
  return out.map(({ r, a, ...b }) => ({ ...b, x: Math.cos(a) * r, y: Math.sin(a) * r }))
}

export interface LabelBox {
  l: number
  t: number
  w: number
  h: number
}

/**
 * Where each dot's name goes, in scope coordinates (centre = 0,0). Names only show while the sweep
 * passes, so two names conflict only if their dots are within `windowDeg` of each other by angle.
 * Biggest pools are placed first; each name tries the side facing the centre, the outer side, above
 * and below, and takes the first spot that covers no other dot, overlaps no conflicting name and stays
 * inside the scope (`half`). A dot with no free spot shows no name (tapping it still does). The
 * selected dot always gets one.
 */
export function placeLabels(
  blips: Blip[],
  half: number,
  { windowDeg = 100, selected = null as string | null, charW = 6.2, h = 14 } = {},
): Map<string, LabelBox> {
  const ang = (b: Blip) => (Math.atan2(b.y, b.x) * 180) / Math.PI
  const near = (x: Blip, y: Blip) => {
    const d = Math.abs(ang(x) - ang(y)) % 360
    return Math.min(d, 360 - d) < windowDeg
  }
  const hitsDot = (q: LabelBox, d: Blip) => {
    const cx = Math.max(q.l, Math.min(d.x, q.l + q.w))
    const cy = Math.max(q.t, Math.min(d.y, q.t + q.h))
    return Math.hypot(cx - d.x, cy - d.y) < d.size / 2 + 2
  }
  const overlap = (p: LabelBox, q: LabelBox) =>
    p.l < q.l + q.w + 3 && q.l < p.l + p.w + 3 && p.t < q.t + q.h + 1 && q.t < p.t + p.h + 1
  const placed: { b: Blip; box: LabelBox }[] = []
  const out = new Map<string, LabelBox>()
  const order = [...blips].sort(
    (x, y) =>
      Number(y.pool.pool === selected) - Number(x.pool.pool === selected) ||
      (y.pool.liquidityUsd ?? 0) - (x.pool.liquidityUsd ?? 0),
  )
  for (const b of order) {
    if (!b.pool.symbol) continue
    const w = b.pool.symbol.length * charW + 10
    const r = b.size / 2 + 4
    const left: LabelBox = { l: b.x - r - w, t: b.y - h / 2, w, h }
    const right: LabelBox = { l: b.x + r, t: b.y - h / 2, w, h }
    const above: LabelBox = { l: b.x - w / 2, t: b.y - r - h, w, h }
    const below: LabelBox = { l: b.x - w / 2, t: b.y + r, w, h }
    const tries = b.x > 0 ? [left, right, above, below] : [right, left, above, below]
    const ok = (q: LabelBox) =>
      q.l >= -half &&
      q.l + q.w <= half &&
      q.t >= -half &&
      q.t + q.h <= half &&
      !blips.some((d) => d !== b && hitsDot(q, d)) &&
      !placed.some((p) => near(p.b, b) && overlap(p.box, q))
    const box = tries.find(ok) ?? (b.pool.pool === selected ? tries[0] : undefined)
    if (!box) continue
    placed.push({ b, box })
    out.set(b.pool.pool, box)
  }
  return out
}
