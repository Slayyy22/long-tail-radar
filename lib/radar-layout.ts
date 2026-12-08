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

/**
 * Pick which dots get a text label: biggest first. The label sits beside the dot on the side facing the
 * centre (as the scope draws it); a dot is skipped if that text box would cover another dot or label.
 */
export function pickLabels(blips: Blip[], max = 4, charW = 7, h = 14): Set<string> {
  type Box = { l: number; r: number; t: number; b: number }
  const boxOf = (b: Blip): Box => {
    const w = b.pool.symbol ? b.pool.symbol.length * charW + 6 : 30
    const edge = b.size / 2 + 5
    return b.x > 0
      ? { l: b.x - edge - w, r: b.x - edge, t: b.y - h / 2, b: b.y + h / 2 }
      : { l: b.x + edge, r: b.x + edge + w, t: b.y - h / 2, b: b.y + h / 2 }
  }
  const hitsDot = (box: Box, d: Blip) => {
    const cx = Math.max(box.l, Math.min(d.x, box.r))
    const cy = Math.max(box.t, Math.min(d.y, box.b))
    return Math.hypot(cx - d.x, cy - d.y) < d.size / 2 + 2
  }
  const overlap = (p: Box, q: Box) => p.l < q.r && q.l < p.r && p.t < q.b && q.t < p.b
  const chosen: Box[] = []
  const ids: string[] = []
  for (const b of [...blips].sort((x, y) => (y.pool.liquidityUsd ?? 0) - (x.pool.liquidityUsd ?? 0))) {
    if (ids.length >= max) break
    const box = boxOf(b)
    if (blips.some((d) => d !== b && hitsDot(box, d))) continue
    if (chosen.some((c) => overlap(c, box))) continue
    chosen.push(box)
    ids.push(b.pool.pool)
  }
  return new Set(ids)
}
