/**
 * Recently scanned tokens, newest first, so a pasted address is never lost. Kept on the phone with
 * AsyncStorage when that native module is in the build, otherwise only for this session.
 */
export interface RecentScan {
  mint: string
  symbol: string
  /** Worst result when the scan finished: how many red and amber findings. */
  danger: number
  caution: number
  ts: number
}

const KEY = 'ltr.recentScans.v1'
const MAX = 15
let memory: RecentScan[] = []

type Storage = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> }
function storage(): Storage | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-async-storage/async-storage').default ?? null
  } catch {
    return null
  }
}

export async function loadRecent(): Promise<RecentScan[]> {
  try {
    const raw = await storage()?.getItem(KEY)
    if (raw) memory = (JSON.parse(raw) as RecentScan[]).filter((r) => r && typeof r.mint === 'string')
  } catch {
    // keep the in-memory list
  }
  return memory
}

/** Adds or refreshes a scan at the top of the list. */
export function withRecent(list: RecentScan[], scan: RecentScan): RecentScan[] {
  return [scan, ...list.filter((r) => r.mint !== scan.mint)].slice(0, MAX)
}

export async function addRecent(scan: Omit<RecentScan, 'ts'>): Promise<RecentScan[]> {
  memory = withRecent(await loadRecent(), { ...scan, ts: Math.floor(Date.now() / 1000) })
  try {
    await storage()?.setItem(KEY, JSON.stringify(memory))
  } catch {
    // session-only
  }
  return memory
}

export async function clearRecent(): Promise<RecentScan[]> {
  memory = []
  try {
    await storage()?.setItem(KEY, '[]')
  } catch {
    // session-only
  }
  return memory
}
