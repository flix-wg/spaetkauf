import { useSyncExternalStore } from 'react'

// Cloudflare Web Analytics, loaded only after a yes. Without a build-time token there is no question and no setting.
const KEY = 'spaetkauf.stats'
const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js'
export type StatsChoice = 'yes' | 'no'

const listeners = new Set<() => void>()
let token = ''
let loaded = false
let unsaved = false // the answer could not be stored: count as no until the page closes

export function statsChoice(): StatsChoice | null {
  if (unsaved) return 'no'
  try {
    const value = localStorage.getItem(KEY)
    return value === 'yes' || value === 'no' ? value : null
  } catch {
    return 'no'
  }
}

function apply() {
  if (statsChoice() === 'yes') load()
  else if (loaded) {
    // Only a reload stops the script, and it would send its last numbers while the page closes.
    navigator.sendBeacon = () => true
    location.reload()
  }
  for (const listener of listeners) listener()
}

function load() {
  if (loaded) return
  loaded = true
  const script = document.createElement('script')
  script.defer = true
  script.src = BEACON
  script.setAttribute('data-cf-beacon', JSON.stringify({ token }))
  document.head.append(script)
}

export function startStats(siteToken = import.meta.env?.VITE_ANALYTICS_TOKEN) {
  try {
    localStorage.getItem(KEY)
  } catch {
    return
  }
  token = siteToken?.trim() ?? ''
  if (!token) return
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) apply()
  })
  // A page restored by the back button missed any change made in between.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) apply()
  })
  apply()
}

export function setStats(value: StatsChoice) {
  try {
    localStorage.setItem(KEY, value)
  } catch {
    unsaved = true
  }
  apply()
}

// The start page written at build time carries the question too.
export const statsOffered = () => token !== '' || (typeof document === 'undefined' && !!import.meta.env?.VITE_ANALYTICS_TOKEN?.trim())

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useStatsChoice = () => useSyncExternalStore(subscribe, statsChoice, () => null)
