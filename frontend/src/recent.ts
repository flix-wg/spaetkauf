// The last different searches, kept only on this device. Names only: station ids change with the timetable.
export interface Route { from: string; to: string }

const KEY = 'spaetkauf.recent' // index.html reads it too
const MAX = 4

const isName = (value: unknown) => typeof value === 'string' && value !== ''

export function recentRoutes(): Route[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((r) => isName(r?.from) && isName(r?.to)).slice(0, MAX) : []
  } catch {
    return []
  }
}

export function addRecent(from: string, to: string) {
  const others = recentRoutes().filter((r) => r.from !== from || r.to !== to)
  try {
    localStorage.setItem(KEY, JSON.stringify([{ from, to }, ...others].slice(0, MAX)))
  } catch {
    /* private mode or full: the examples stay */
  }
}

export function clearRecent() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* nothing was stored */
  }
}
