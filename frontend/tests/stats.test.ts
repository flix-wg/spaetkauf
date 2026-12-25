import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setStats, startStats, statsChoice, statsOffered } from '../src/stats.ts'

const scripts: Record<string, string>[] = []
const page = { reloads: 0 }
const store = new Map<string, string>()
let blocked = false
const storage = {
  getItem(key: string) {
    if (blocked) throw new Error('blocked')
    return store.get(key) ?? null
  },
  setItem(key: string, value: string) {
    if (blocked) throw new Error('blocked')
    store.set(key, value)
  },
}
Object.assign(globalThis, {
  localStorage: storage,
  window: { addEventListener: () => {} },
  location: { reload: () => page.reloads++ },
  document: {
    createElement: () => ({ setAttribute(this: Record<string, string>, name: string, value: string) { this[name] = value } }),
    head: { append: (script: Record<string, string>) => scripts.push(script) },
  },
})

test('nothing is offered without a token or without storage', () => {
  startStats('')
  assert.equal(statsOffered(), false)
  blocked = true
  startStats('abc')
  assert.equal(statsOffered(), false)
  blocked = false
})

test('the script loads only after a yes, and a later no reloads the page', () => {
  startStats('abc')
  assert.equal(statsOffered(), true)
  assert.equal(statsChoice(), null)
  setStats('no')
  assert.deepEqual([scripts.length, page.reloads], [0, 0])
  setStats('yes')
  setStats('yes')
  assert.equal(scripts.length, 1)
  assert.equal(scripts[0]['data-cf-beacon'], '{"token":"abc"}')
  setStats('no')
  assert.deepEqual([statsChoice(), page.reloads], ['no', 1])
})
