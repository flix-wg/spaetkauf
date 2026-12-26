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

const s = (name: string, id = name) => ({ id, name, lat: 1, lon: 2 })
const names = () => recentRoutes().map((r) => `${r.from.name}-${r.to.name}`)

test('keeps the last four different routes, newest first, with id and name only', () => {
  for (const to of ['B', 'C', 'D', 'E', 'F']) addRecent(s('A'), s(to))
  addRecent(s('A'), s('D', 'new-id'))
  assert.deepEqual(names(), ['A-D', 'A-F', 'A-E', 'A-C'])
  assert.deepEqual(recentRoutes()[0], { from: { id: 'A', name: 'A' }, to: { id: 'new-id', name: 'D' } })
  addRecent(s('D'), s('A'))
  assert.equal(names()[0], 'D-A')
  clearRecent()
  assert.deepEqual(names(), [])
})

test('broken or blocked storage counts as empty', () => {
  for (const broken of ['{', 'null', '{"a":1}', '[null,1,{"from":{"id":1,"name":"A"},"to":{}}]']) {
    store.set('spaetkauf.recent', broken)
    assert.deepEqual(names(), [])
  }
  addRecent(s('A'), s('B'))
  assert.deepEqual(names(), ['A-B'])
  blocked = true
  assert.deepEqual(names(), [])
  assert.doesNotThrow(() => (addRecent(s('A'), s('C')), clearRecent()))
})
