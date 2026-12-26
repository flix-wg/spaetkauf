// The last different searches, kept only on this device.
import type { Station } from './api'

export type Stop = Pick<Station, 'id' | 'name'>
export interface Route { from: Stop; to: Stop }

const KEY = 'spaetkauf.recent' // index.html reads it too
const MAX = 4

const stop = (s?: Stop): Stop | null =>
  s && typeof s.id === 'string' && s.id && typeof s.name === 'string' && s.name ? { id: s.id, name: s.name } : null

export function recentRoutes(): Route[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.flatMap((r) => {
      const from = stop(r?.from)
      const to = stop(r?.to)
      return from && to ? [{ from, to }] : []
    }).slice(0, MAX)
  } catch {
    return []
  }
}

export function addRecent(from: Stop, to: Stop) {
  // Compared by name: the same station can come with another id after a timetable update.
  const others = recentRoutes().filter((r) => r.from.name !== from.name || r.to.name !== to.name)
  const pick = ({ id, name }: Stop) => ({ id, name })
  try {
    localStorage.setItem(KEY, JSON.stringify([{ from: pick(from), to: pick(to) }, ...others].slice(0, MAX)))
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
