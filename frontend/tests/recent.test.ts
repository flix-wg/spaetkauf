import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addRecent, clearRecent, recentRoutes } from '../src/recent.ts'

const store = new Map<string, string>()
let blocked = false
const guard = () => {
  if (blocked) throw new Error('blocked')
}
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => (guard(), store.get(key) ?? null),
    setItem: (key: string, value: string) => (guard(), store.set(key, value)),
    removeItem: (key: string) => (guard(), store.delete(key)),
  },
})

const names = () => recentRoutes().map((r) => `${r.from}-${r.to}`)

test('keeps the last four different routes, newest first', () => {
  for (const to of ['B', 'C', 'D', 'E', 'F', 'D']) addRecent('A', to)
  assert.deepEqual(names(), ['A-D', 'A-F', 'A-E', 'A-C'])
  addRecent('D', 'A')
  assert.equal(names()[0], 'D-A')
  clearRecent()
  assert.deepEqual(names(), [])
})

test('broken or blocked storage counts as empty', () => {
  for (const broken of ['{', 'null', '{"a":1}', '[null,1,{"from":{"name":"A"},"to":"B"},{"from":"A","to":""}]']) {
    store.set('spaetkauf.recent', broken)
    assert.deepEqual(names(), [])
  }
  addRecent('A', 'B')
  assert.deepEqual(names(), ['A-B'])
  blocked = true
  assert.deepEqual(names(), [])
  assert.doesNotThrow(() => (addRecent('A', 'C'), clearRecent()))
})
