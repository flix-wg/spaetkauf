import { useSyncExternalStore } from 'react'

// Switches that shape the results, kept in this browser.
const ON = { direct: ['spaetkauf.direct', '1'], before: ['spaetkauf.rideBefore', '60'], details: ['spaetkauf.details', '1'] } as const
export type Setting = keyof typeof ON

const listeners = new Set<() => void>()
const unsaved = new Map<Setting, boolean>() // storage is blocked: valid until the page closes

function read(name: Setting) {
  const [key, on] = ON[name]
  try {
    return unsaved.get(name) ?? localStorage.getItem(key) === on
  } catch {
    return false
  }
}

export function setSetting(name: Setting, value: boolean) {
  const [key, on] = ON[name]
  try {
    localStorage.setItem(key, value ? on : '0')
    unsaved.delete(name)
  } catch {
    unsaved.set(name, value)
  }
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useSetting = (name: Setting) => useSyncExternalStore(subscribe, () => read(name))
