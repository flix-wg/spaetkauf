import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { httpOddsSource, type OddsSource, type SimilarRow } from '../../src/core/oddsSource.ts'
import { STATION_ALIASES, stationKey } from '../../src/core/matching.ts'
import { bahnUrl, rank } from '../../src/core/picks.ts'
import { missRate, mixedOdds, namesOneStation, similarRate, tripMissOdds, tripOdds, tripOnTimeOdds } from '../../src/core/similar.ts'

const row = (minute: number, n: number[], late: number[]): SimilarRow => [minute, ...n, ...late]
const monday = (minute: number, n: number, late: number) => row(minute, [n, 0, 0, 0, 0, 0, 0], [late, 0, 0, 0, 0, 0, 0])

test('GW120: both shrinkage steps, the 2-hour window over midnight and at least 10 runs', () => {
  const rows = [row(600, [20, 80, 0, 0, 0, 0, 0], [8, 22, 0, 0, 0, 0, 0])]
  assert.deepEqual(similarRate(rows, 600, 0, 0.25), { p: 0.3167, n: 100 })
  assert.deepEqual(similarRate(rows, 720, 2, 0.25), { p: 0.2833, n: 100 }) // no runs on that weekday
  assert.equal(similarRate(rows, 721, 0, 0.25), null)
  assert.equal(similarRate([monday(1430, 10, 5)], 20, 0, 0.25)?.n, 10)
  assert.equal(similarRate([monday(1430, 9, 5)], 20, 0, 0.25), null)
})

test('missRate: shrunk to the type rate, linear between buckets, no weekday', () => {
  const rates = [0.5, 0.4, 0.3, 0.2, 0.1, 0.05]
  const rows = [[600, 100, 60, 40, 20, 10, 5, 2]]
  // 14 min leave 12 to spare: ge10 = (40 + 20) / 150 = 0.4, ge15 = (20 + 15) / 150 = 0.2333…, two fifths of the way.
  const near = (minutes: number, p: number) => assert.ok(Math.abs(missRate(rows, 600, minutes, rates)!.p - p) < 1e-12, `${minutes} min`)
  near(14, 1 / 3)
  near(12, 0.4)
  near(6, 85 / 150)
  near(60, 4.5 / 150)
  assert.equal(missRate([[600, 9, 9, 9, 9, 9, 9, 9]], 600, 14, rates), null)
  assert.equal(missRate([[1430, 6, 0, 0, 0, 0, 0, 0], [20, 4, 0, 0, 0, 0, 0, 0]], 1430, 14, rates)?.n, 10)
  assert.equal(missRate(rows, 721, 14, rates), null)
})

// 2026-12-12 is a Saturday. Every run of every weekday leaves Ulm at 23:00, half of them late.
const week = (n: number) => Array(7).fill(n)
function source(files = true): OddsSource & { numberReads: number } {
  const src = {
    numberReads: 0,
    async index() {
      return { stations: { berlin: { name: 'Berlin Hauptbahnhof' }, 'berlin suedkreuz': { name: 'Berlin Südkreuz' }, ulm: { name: 'Ulm Hbf' } }, numbers: { 1: ['ICE'] }, type_rates: { ICE: Object.fromEntries(['ge5', 'ge10', 'ge15', 'ge20', 'ge30', 'ge45', 'ge60', 'ge90', 'ge120'].map(c => [c, 0.2])) } } as never
    },
    async train() {
      src.numberReads++
      return { type: 'ICE', number: '1', rows: Array.from({ length: 7 }, (_, day) => ['berlin', '', '', day, 20, 0, ...Array(9).fill(5), '', '']) } as never
    },
    async similar(key: string) { return files && key === 'ulm' ? { berlin: { IC: [row(1380, week(10), week(5))] } } : null },
    async similarMeta() { return files ? { date_from: '2025-11-01', date_to: '2026-10-31', rate: 0.5, type_rates: { ICE: 0.1, IC: 0.9 } } : null },
  }
  return src
}
const leg = (arr: string, train = 'ICE 1', dep = '2026-12-12T22:00:00Z') => ({ train, from: 'Ulm Hbf', to: 'Berlin Hbf', dep, arr })
const before = leg('2026-12-12T22:59:00Z'), after = leg('2026-12-12T23:00:00Z')

test('the Berlin arrival day decides: numbers on 12 December, similar trains on 13 December', async () => {
  const now = new Date('2026-12-12T12:00:00Z')
  assert.equal((await tripOdds(source(), [before], now)).basis, 'history')
  const src = source()
  const odds = await tripOdds(src, [after], now)
  assert.deepEqual([odds.basis, odds.n, odds.p60, odds.late, odds.weekday], ['similar', 70, null, null, 'Sunday'])
  assert.deepEqual(odds.similar, { from: '2025-11-01', to: '2026-10-31', started: false, mixed: false })
  assert.equal((await tripOdds(src, [after], new Date('2026-12-12T23:00:00Z'))).similar?.started, true)
  // The family shares its runs, each type keeps its own rate, and the number doesn't matter.
  assert.deepEqual((await tripOdds(src, [{ ...after, train: 'ICE 987' }], now)), odds)
  const ic = await tripOdds(src, [{ ...after, train: 'IC 1' }], now)
  assert.equal(ic.n, odds.n)
  assert.ok(ic.p20! > odds.p20!)
  assert.equal((await tripOdds(src, [{ ...after, from: 'Berlin Hbf', to: 'Ulm Hbf' }], now)).p20, null)
  assert.equal((await tripOdds(src, [{ ...after, to: 'Berlin' }], now)).p20, null) // could be Südkreuz
  assert.deepEqual(await tripOdds(src, [{ ...after, from: 'Ulm' }], now), odds) // Ulm has one station
  const frankfurt: OddsSource = { ...src, index: async () => ({ stations: { 'frankfurt main': { name: 'Frankfurt (Main) Hbf' }, 'flughafen frankfurt main': { name: '' } } }) as never,
    similar: async key => key === 'frankfurt main' ? src.similar!('ulm') : null }
  assert.equal((await tripOdds(frankfurt, [{ ...after, from: 'Frankfurt Hbf' }], now)).basis, 'similar')
  assert.equal((await tripOdds(frankfurt, [{ ...after, from: 'Frankfurt' }], now)).basis, 'none')
  // "Baden" (near Zürich) has the key of Baden-Baden.
  const baden: OddsSource = { ...src, index: async () => ({ stations: { baden: { name: 'Baden-Baden', eva: '8000774' }, berlin: { name: 'Berlin Hbf', eva: '8011160' } } }) as never,
    similar: async key => key === 'baden' ? src.similar!('ulm') : null }
  assert.equal((await tripOdds(baden, [{ ...after, from: 'Baden-Baden' }], now)).basis, 'similar')
  assert.equal((await tripOdds(baden, [{ ...after, from: 'Baden' }], now)).basis, 'none')
  // Nor does its bahn.de link carry Baden-Baden's station ID.
  assert.ok((await bahnUrl('Baden-Baden', 'Berlin Hbf', after.dep, baden)).includes('8000774'))
  assert.ok(!(await bahnUrl('Baden', 'Berlin Hbf', after.dep, baden)).includes('8000774'))
  assert.equal(src.numberReads, 0)
})

// Fulda 22:20 → Ulm 22:46, then the 23:00 to Berlin: 14 min for the change.
const feeder = { train: 'ICE 7', from: 'Fulda', to: 'Ulm Hbf', dep: '2026-12-12T21:20:00Z', arr: '2026-12-12T21:46:00Z' }
const changeSource = () => ({ ...source(),
  async similarMiss(key: string) { return key === 'fulda' ? { ulm: { IC: [[1340, 40, 30, 16, 8, 4, 2, 0]] } } : null },
  async similarMissMeta() { return { type_rates: { ICE: [0.5, 0.4, 0.3, 0.2, 0.1, 0.05] } } },
})

test('one change: the first train misses it, or the second is late', async () => {
  const src = changeSource()
  const odds = await tripOdds(src, [feeder, after])
  const second = (await tripOdds(src, [after])).p20!
  // ge10 = (16 + 20) / 90 = 0.4, ge15 = (8 + 15) / 90 = 0.2556, two fifths of the way: 0.3422
  assert.deepEqual([odds.basis, odds.n, odds.no_odds, odds.weekday], ['similar', 40, undefined, 'Sunday'])
  assert.deepEqual(odds.change, { at: 'Ulm Hbf', minutes: 14, p_miss: 0.3422 })
  assert.ok(Math.abs(odds.p20! - (1 - (1 - 0.342222) * (1 - second))) < 0.0001)
  // The same station under another name counts, another station doesn't.
  assert.equal((await tripOdds(src, [{ ...feeder, to: 'Ulm Hbf (tief)' }, after])).p20, odds.p20)
  const reason = async (...legs: Parameters<typeof tripOdds>[1]) => { const o = await tripOdds(src, legs); return [o.p20, o.no_odds] }
  assert.deepEqual(await reason({ ...feeder, to: 'Ulm-Donautal' }, after), [null, 'changes'])
  assert.deepEqual(await reason({ ...feeder, arr: '2026-12-12T21:51:00Z' }, after), [null, 'changes']) // 9 min
  for (const [arr, minutes] of [['2026-12-12T21:50:00Z', 10], ['2026-12-12T21:00:00Z', 60]] as const) assert.equal((await tripOdds(src, [{ ...feeder, arr }, after])).change?.minutes, minutes)
  assert.deepEqual(await reason({ ...feeder, arr: '2026-12-12T20:59:00Z' }, after), [null, 'changes']) // 61 min
  assert.deepEqual(await reason({ ...feeder, train: 'RE 7' }, after), [null, 'changes'])
  assert.deepEqual(await reason(feeder, feeder, after), [null, 'changes'])
  // An IC has its own rates: ge10 = (16 + 5) / 90, ge15 = (8 + 5) / 90.
  const rates = { ...src, async similarMissMeta() { return { type_rates: { ICE: [0.5, 0.4, 0.3, 0.2, 0.1, 0.05], IC: Array(6).fill(0.1) } } } }
  assert.equal((await tripOdds(rates, [{ ...feeder, train: 'IC 7' }, after])).change?.p_miss, 0.1978)
  assert.equal((await tripOdds({ ...src, similarMiss: async () => { throw new Error('down') } }, [feeder, after])).p20, null)
  // No miss data: no number, never the train's own history.
  assert.deepEqual([(await tripOdds(source(), [feeder, after])).p20, (await tripOdds({ ...src, similarMiss: async () => null }, [feeder, after])).p20], [null, null])
  assert.equal(src.numberReads, 0)
})

test('new-timetable trips never fall back to numbers: missing files, changes, missed changes, on-time odds', async () => {
  const src = source(false)
  assert.equal((await tripOdds(src, [after])).basis, 'none')
  const failing = { ...source(), similar: async () => { throw new Error('offline') } }
  assert.equal((await tripOdds(failing, [after])).basis, 'none')
  const change = await tripOdds(src, [{ ...before, to: 'Fulda' }, after])
  assert.deepEqual([change.basis, change.p20, change.no_odds], ['none', null, 'changes'])
  assert.equal(await tripMissOdds(src, [after], 3), null)
  for (const scope of ['all', 'weekday', 'route'] as const) assert.equal(await tripOnTimeOdds(src, [after], scope), null)
  assert.equal(src.numberReads, 0)
})

test('a list with both kinds of odds is ordered by departure without a pick; exact ties are marked', () => {
  const pick = (dep: string, p20: number, basis: string) => ({ id: dep, dep, arr: dep, legs: [], ride_instead: {}, odds: { p20, basis }, is_kurts_pick: false }) as never
  const mixed = rank([pick('2', 0.9, 'similar'), pick('1', 0.4, 'history')])
  assert.ok(mixedOdds(mixed.map(p => p.odds)))
  assert.deepEqual(mixed.map(p => [p.dep, p.is_kurts_pick]), [['1', false], ['2', false]])
  const [tied] = rank([pick('1', 0.4, 'similar'), pick('2', 0.4, 'similar')])
  assert.deepEqual([tied.is_kurts_pick, tied.odds_tie], [true, true])
  assert.equal(rank([pick('1', 0.4, 'similar'), pick('2', 0.3, 'similar')])[0].odds_tie, undefined)
  assert.equal(rank([pick('1', 0.29, 'similar')])[0].is_kurts_pick, false)
})

test('only names that mean one station count', async () => {
  const { stations } = JSON.parse(await readFile(new URL('../../public/data/odds/index-v2.json', import.meta.url), 'utf8'))
  for (const name of ['Berlin Hbf', 'Berlin Südkreuz', 'Frankfurt(Main)Hbf', 'Frankfurt Hbf', 'Göttingen', 'Hamburg-Altona']) assert.ok(namesOneStation(name, stations), name)
  // Transitous's names and the station each one means.
  for (const [name, want] of [['Freiburg Hauptbahnhof', 'Freiburg (Breisgau) Hbf'], ['Münster Hauptbahnhof', 'Münster (Westf) Hbf'], ['S Südkreuz Bhf (Berlin)', 'Berlin Südkreuz'], ['Pasing', 'München-Pasing']]) assert.equal(stations[STATION_ALIASES[stationKey(name)]]?.name, want)
  for (const key of Object.values(STATION_ALIASES)) assert.ok(stations[key], key)
  for (const name of ['Berlin', 'Hamburg', 'Frankfurt', 'Freiburg', 'Münster', 'Frankfurt(Main)', 'Köln', 'Atlantis', '', 'Baden']) assert.ok(!namesOneStation(name, stations), name)
})

test('similar files come from the versioned path', async () => {
  const original = globalThis.fetch
  const urls: string[] = []
  globalThis.fetch = async url => { urls.push(String(url)); return String(url).endsWith('index-v2.json') ? Response.json({ stations: {} }) : new Response('', { status: 404 }) }
  try {
    const src = httpOddsSource('/data')
    assert.equal((await tripOdds(src, [{ ...after, from: 'Frankfurt Hbf' }])).p20, null)
    assert.deepEqual(urls.sort(), ['/data/odds/index-v2.json', '/data/odds/similar-v1/from/frankfurt.json', '/data/odds/similar-v1/from/frankfurt_main.json', '/data/odds/similar-v1/meta.json'])
    urls.length = 0
    assert.equal((await tripOdds(src, [feeder, after])).p20, null)
    assert.deepEqual(urls.sort(), ['/data/odds/similar-miss-v1/from/fulda.json', '/data/odds/similar-miss-v1/meta.json', '/data/odds/similar-v1/from/ulm.json'])
  } finally { globalThis.fetch = original }
})
