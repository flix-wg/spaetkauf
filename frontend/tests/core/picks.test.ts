import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createTransitous, BudgetSpent, SourceUnavailable, OutsideTimetable, stationsSearch } from '../../src/core/transitous.ts'
import { getPicks, BadRequest, NotFound, partners, rank, resolve, rideInstead } from '../../src/core/picks.ts'
import { excludedOperator } from '../../src/core/matching.ts'
import { computeClaim, timeline } from '../../src/core/claim.ts'

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    key: (n: number) => [...values.keys()][n] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  } as Storage
}

const root = new URL('../../public/data/odds/', import.meta.url)
const odds = {
  async index() { return JSON.parse(await readFile(new URL('index-v2.json', root), 'utf8')) },
  async train(type: string, number: string) {
    try { return JSON.parse(await readFile(new URL(`trains/${type}-${number}.json`, root), 'utf8')) }
    catch (e) { if (e.code === 'ENOENT') return null; throw e }
  },
}
const golden = JSON.parse(await readFile(new URL('./golden/picks.json', import.meta.url), 'utf8'))
for (const c of golden.claims) test(`claim ${JSON.stringify(c.args)}`, () => assert.deepEqual(computeClaim(...c.args), c.expected))
test('timeline preserves crossings and cancellations', () => assert.deepEqual(timeline(golden.timeline.args), golden.timeline.expected))
// The old server's notes and arrive-by groups are gone here, and so is its arrive-by pick: compare the trips themselves.
const trips = ({ note, picks, ...rest }) => ({ ...rest, picks: picks
  .map(({ p_miss, late_ok, group, is_kurts_pick, ...p }) => rest.mode ? p : { ...p, is_kurts_pick })
  .sort((a, b) => rest.mode ? (a.id < b.id ? -1 : 1) : 0) })
for (const c of golden.picks) test(`picks golden ${c.query.mode}`, async () => {
  const tr = createTransitous({ storage: null, cacheStorage: null, fetch: async () => Response.json(golden.plan) })
  const query = c.query.mode === 'arrive' ? { ...c.query, before: 0 } : c.query
  assert.deepEqual(trips(await getPicks({ tr, odds, now: new Date(golden.now) }, query)), trips(c.expected))
})

const trip = (id: string, p20: number | null, o: object = {}) =>
  ({ id, dep: id, arr: id, legs: [], ride_instead: null, already_posted: false, is_kurts_pick: false, odds: { p20, basis: 'similar' }, ...o }) as never
const picked = (...trips: never[]) => rank(trips).filter(p => p.is_kurts_pick).map(p => p.id).join()
const backup = { ride_instead: {} }

test('Kurt names a train whenever one has a number: the likeliest with a backup, else the likeliest', () => {
  assert.equal(picked(trip('a', 0.7), trip('b', 0.4, backup), trip('c', 0.5, backup)), 'c')
  assert.equal(picked(trip('a', 0.7), trip('b', 0.1, backup)), 'b')
  assert.equal(picked(trip('a', 0.2), trip('b', 0.7)), 'b')
  assert.equal(picked(trip('a', 0.9, { ...backup, already_posted: true }), trip('b', 0.1)), 'b')
  assert.equal(picked(trip('a', null, backup), trip('b', 0.9, { already_posted: true })), '')
  const [first] = rank([trip('a', 0.4, backup), trip('b', 0.4)])
  assert.deepEqual([first.is_kurts_pick, first.odds_tie], [true, true])
  assert.equal(rank([trip('a', 0.4, backup), trip('b', 0.3)])[0].odds_tie, undefined)
  assert.equal(picked(trip('b', 0.4), trip('a', 0.4)), 'a')
})

test('arrive by: 60 minutes to spare first, then 20, then no tip', () => {
  const spare = (spare_min: number, o = {}) => ({ spare_min, ...o })
  assert.equal(picked(trip('a', 0.7, spare(59, backup)), trip('b', 0.2, spare(60)), trip('c', 0.1, spare(90, backup))), 'c')
  assert.equal(picked(trip('a', 0.7, spare(19, backup)), trip('b', 0.2, spare(20)), trip('c', null, spare(90))), 'b')
  assert.equal(picked(trip('a', 0.7, spare(19, backup))), '')
  assert.equal(rank([trip('a', 0.4, spare(60)), trip('b', 0.4, spare(19))])[0].odds_tie, undefined)
})

test('trains that have left are neither listed nor a backup', async () => {
  const tr = createTransitous({ storage: null, cacheStorage: null, fetch: async () => Response.json(golden.plan) })
  for (const { query } of golden.picks) {
    const search = (now: string) => getPicks({ tr, odds, now: new Date(now) }, { ...query, before: 60 })
    const all = (await search(golden.now)).picks.toSorted((a, b) => a.dep < b.dep ? -1 : 1)
    const now = all[1].dep, left = (await search(now)).picks
    assert.deepEqual(left.map(p => p.id).sort(), all.filter(p => p.dep >= now).map(p => p.id).sort())
    assert.ok(left.every(p => !p.ride_instead || p.ride_instead.dep >= now))
  }
})

test('settings: direct trains only drops changes from trips and backups, an earlier backup works for arrive by too', async () => {
  const plan = structuredClone(golden.plan)
  const [leg] = plan.itineraries[4].legs
  const mid = { name: 'Erfurt Hbf' }
  plan.itineraries[4].legs = [
    { ...leg, tripId: 'a', routeShortName: 'ICE 1', to: mid, scheduledEndTime: '2026-11-14T07:00:00Z' },
    { ...leg, tripId: 'b', routeShortName: 'ICE 2', from: mid, scheduledStartTime: '2026-11-14T07:20:00Z' },
  ]
  const tr = createTransitous({ storage: null, cacheStorage: null, fetch: async () => Response.json(plan) })
  const search = (q: object) => getPicks({ tr, odds, now: new Date(golden.now) }, { ...golden.picks[0].query, before: 0, ...q })
  const [all, direct] = [await search({}), await search({ direct: true })]
  assert.ok(all.picks.some(p => p.changes) && all.picks.some(p => p.ride_instead?.changes))
  assert.ok(direct.picks.length && direct.picks.every(p => !p.changes && !p.ride_instead?.changes))
  assert.equal(direct.indirect, all.picks.length - direct.picks.length)
  const earlier = (res: typeof all) => res.picks.some(p => p.ride_instead && p.ride_instead.dep < p.dep)
  const arrive = golden.picks[1].query
  assert.deepEqual([earlier(await search({ ...arrive, before: 0 })), earlier(await search({ ...arrive, before: 60 }))], [false, true])
})
test('429 retries spend once, cache hits spend nothing and User-Agent is absent', async () => {
  let calls = 0
  const tr = createTransitous({ storage: null, cacheStorage: null, planCap: 1, fetch: async (_url, init) => {
    assert.equal(new Headers(init?.headers).has('User-Agent'), false)
    return ++calls === 1 ? new Response('', { status: 429 }) : Response.json({ itineraries: [] })
  } })
  assert.deepEqual(await tr.plan({ from: 'a', to: 'b' }), { itineraries: [] })
  await tr.plan({ from: 'a', to: 'b' })
  assert.equal(calls, 2)
  await assert.rejects(tr.plan({ from: 'c', to: 'b' }), BudgetSpent)
})
test('source failure rejects the search after one retry', async () => {
  let calls = 0
  const tr = createTransitous({ storage: null, cacheStorage: null, fetch: async () => { calls++; return new Response('', { status: 503 }) } })
  await assert.rejects(getPicks({ tr, odds, now: new Date(golden.now) }, golden.picks[0].query), SourceUnavailable)
  assert.equal(calls, 2)
})
test('61st plan is blocked and budget resets at Berlin midnight across clients', async () => {
  const storage = memoryStorage()
  let now = Date.parse('2027-03-27T22:59:00Z'), calls = 0
  const opts = { storage, cacheStorage: null, now: () => now, fetch: async () => { calls++; return Response.json({}) } }
  const tr = createTransitous(opts)
  for (let n = 0; n < 60; n++) await tr.plan({ from: String(n), to: 'b' })
  await assert.rejects(createTransitous(opts).plan({ from: '61', to: 'b' }), BudgetSpent)
  now += 60_000
  await createTransitous(opts).plan({ from: '61', to: 'b' })
  assert.equal(calls, 61)
  assert.equal(storage.getItem('kurt.plan-budget.2027-03-27'), null)
  assert.equal(storage.getItem('kurt.plan-budget.2027-03-28'), '1')
})
test('outside timetable reports the inclusive date range', async () => {
  const tr = createTransitous({ storage: null, cacheStorage: null, fetch: async () => Response.json({ error: 'query time 2027-01-01 is outside of loaded timetable window [2026-01-01 00:00, 2026-12-14 00:00[' }, { status: 400 }) })
  await assert.rejects(tr.plan({ from: 'a', to: 'b' }), e => e instanceof OutsideTimetable && e.message === 'Timetables only cover 2026-01-01 to 2026-12-13. Pick a date in that range')
})

test('storage write failure still enforces budget and caches in memory', async () => {
  const storage = { getItem: () => '0', setItem: () => { throw new Error('quota') } } as Storage
  let calls = 0
  const tr = createTransitous({ storage, cacheStorage: null, planCap: 1, fetch: async () => { calls++; return Response.json({}) } })
  await tr.plan({ from: 'a', to: 'b' })
  await assert.rejects(tr.plan({ from: 'c', to: 'b' }), BudgetSpent)
  assert.equal(calls, 1)
})

test('persisted cache survives a new client and expires at Python TTLs', async () => {
  const storage = memoryStorage()
  let now = Date.parse('2027-01-01T12:00:00Z'), calls = 0
  const opts = { storage, cacheStorage: memoryStorage(), now: () => now, fetch: async (_url, init) => {
    assert.ok(init?.signal instanceof AbortSignal)
    calls++; return Response.json({ value: calls })
  } }
  for (const [method, args, seconds] of [['plan', [{ from: 'a', to: 'b' }], 600], ['trip', ['id'], 60], ['stoptimes', ['stop'], 120], ['geocode', ['Hamburg'], 86400]] as const) {
    const first = await createTransitous(opts)[method](...args)
    assert.deepEqual(await createTransitous(opts)[method](...args), first)
    now += seconds * 1000
    assert.notDeepEqual(await createTransitous(opts)[method](...args), first)
  }
  assert.equal(calls, 8)
})

test('invalid search times reject before contacting the source; station search filters rail stops', async () => {
  let calls = 0
  const tr = createTransitous({ storage: null, cacheStorage: null, fetch: async () => {
    calls++
    return Response.json([
      { type: 'STOP', id: 'rail', name: 'Hamburg', lat: 1, lon: 2, modes: ['REGIONAL_RAIL'] },
      { type: 'STOP', id: 'bus', modes: ['BUS'] }, { type: 'PLACE', modes: ['LONG_DISTANCE'] },
    ])
  } })
  for (const [query, message] of [
    [{ date: '2020-01-01' }, 'Date is in the past'],
    [{ time: '25:00' }, 'time must be HH:MM'],
    [{ mode: 'arrive', time: '' }, 'time (latest arrival, HH:MM) is required with mode=arrive'],
  ]) {
    await assert.rejects(getPicks({ tr, odds, now: new Date(golden.now) }, { ...golden.picks[0].query, ...query }), e => e instanceof BadRequest && e.message === message)
  }
  assert.deepEqual(await stationsSearch(tr, ' H '), [])
  assert.equal(calls, 0)
  assert.deepEqual(await stationsSearch(tr, ' Hamburg '), [{ id: 'rail', name: 'Hamburg', lat: 1, lon: 2 }])
})

test('long-distance stations come first, and a known name helps when a search finds none', async () => {
  const stop = (name: string, ...modes: string[]) => ({ type: 'STOP', id: name, name, lat: 1, lon: 2, modes })
  const answers: Record<string, unknown[]> = {
    Münster: [stop('Munster', 'REGIONAL_RAIL'), stop('Münster (Westf) Hbf', 'HIGHSPEED_RAIL')],
    Halle: [stop('Halle', 'REGIONAL_RAIL')],
    'Halle (Saale) Hbf': [stop('Halle (Saale) Hbf', 'LONG_DISTANCE'), stop('Naumburg (Saale) Hbf', 'LONG_DISTANCE')],
    'Halle (Westf)': [stop('Halle (Westf)', 'REGIONAL_RAIL')],
  }
  const tr = createTransitous({ storage: null, cacheStorage: null, fetch: async url => Response.json(answers[new URL(String(url)).searchParams.get('text')!]) })
  const names = async (q: string) => (await stationsSearch(tr, q, async () => ['Halle (Saale) Hbf', 'Halle (Westf)', 'Hamm (Westf) Hbf'])).map(s => s.name)
  assert.deepEqual(await names('Münster'), ['Münster (Westf) Hbf', 'Munster'])
  assert.deepEqual(await names('Halle'), ['Halle (Saale) Hbf', 'Halle'])
})

test('quota cleanup retries only response keys and keeps the persistent budget', async () => {
  const storage = memoryStorage(), cacheStorage = memoryStorage()
  const now = Date.parse('2027-03-27T12:00:00Z')
  storage.setItem('kurt.plan-budget.2027-03-26', '60')
  storage.setItem('kurt.trips.v1', 'saved trips')
  cacheStorage.setItem('kurt.trips.v1', 'untouched')
  cacheStorage.setItem('kurt.http.expired', JSON.stringify({ expires_at: now - 1 }))
  cacheStorage.setItem('kurt.http.fresh', JSON.stringify({ expires_at: now + 1000 }))
  let writes = 0
  cacheStorage.setItem = () => {
    writes++
    assert.equal(cacheStorage.getItem('kurt.http.expired'), null)
    if (writes === 2) assert.equal(cacheStorage.getItem('kurt.http.fresh'), null)
    throw new DOMException('full', 'QuotaExceededError')
  }
  const opts = { storage, cacheStorage, now: () => now, planCap: 1, fetch: async () => Response.json({ ok: true }) }
  const tr = createTransitous(opts)
  assert.deepEqual(await tr.plan({ from: 'a', to: 'b' }), { ok: true })
  assert.deepEqual(await tr.plan({ from: 'a', to: 'b' }), { ok: true })
  assert.equal(writes, 2)
  assert.equal(storage.getItem('kurt.plan-budget.2027-03-26'), null)
  assert.equal(storage.getItem('kurt.plan-budget.2027-03-27'), '1')
  assert.equal(storage.getItem('kurt.trips.v1'), 'saved trips')
  assert.equal(cacheStorage.getItem('kurt.trips.v1'), 'untouched')
  assert.equal(storage.length, 2)
  await assert.rejects(createTransitous(opts).plan({ from: 'new', to: 'b' }), BudgetSpent)
})

test('plan timestamps truncate milliseconds and accept HH:MM:SS; unknown stations are typed', async () => {
  const times: string[] = []
  const tr = createTransitous({ storage: null, cacheStorage: null, fetch: async url => {
    const query = new URL(String(url))
    if (query.pathname.endsWith('/geocode')) return Response.json([])
    times.push(query.searchParams.get('time')!)
    return Response.json({ itineraries: [] })
  } })
  const query = { from: 'de_ham', to: 'de_muc', date: '2027-03-28' }
  const now = new Date('2027-03-28T00:00:12.345Z')
  await getPicks({ tr, odds, now }, query)
  await getPicks({ tr, odds, now }, { ...query, time: '03:15:42' })
  assert.deepEqual(times, ['2027-03-28T00:00:12Z', '2027-03-28T01:15:42Z'])
  await assert.rejects(resolve(tr, 'Nowhere'), e => e instanceof NotFound && e.message === 'Unknown station: Nowhere')
})

test('excluded operators are hidden and counted once; partner trains stay, with their operator', async () => {
  for (const train of ['FLX10', 'FLX 1238', 'FlixTrain 1238', 'FLIXTRAIN', 'WESTbahn 960', 'WB 960', 'ES 453', 'EST 9423', 'EUR 9423']) assert.ok(excludedOperator(train), train)
  for (const train of ['ICE 599', 'EC 8', 'RE 1', 'ESx 1', 'WBA 2', '', null]) assert.ok(!excludedOperator(train), String(train))

  const template = golden.plan.itineraries[0].legs[0]
  const trip = (id: string, dep: string, arr: string, ...legs: [train: string, agency?: string][]) => {
    const [start, end] = [dep, arr].map(t => `${golden.picks[0].query.date}T${t}:00Z`)
    return { startTime: start, legs: legs.map(([train, agencyName], i) => ({ ...template, tripId: `${id}-${i}`, routeShortName: train, agencyName,
      scheduledStartTime: start, scheduledEndTime: end, cancelled: false, realTime: false, to: { name: template.to.name, scheduledArrival: end } })) }
  }
  const flix = trip('flix', '06:10', '10:00', ['1238', 'FlixTrain-de'])
  Object.assign(flix.legs[0], { agencyName: undefined, displayName: 'FlixTrain 1238' })
  const early = trip('early', '02:00', '04:00', ['FLX10']) // before both searches
  const itineraries = [
    early, flix, trip('booked', '06:00', '11:00', ['ICE 599', 'DB Fernverkehr AG']),
    flix, trip('mixed', '06:20', '10:10', ['ICE 703', 'DB Fernverkehr AG'], ['960', 'WESTbahn']),
    trip('partner', '06:30', '10:30', ['ICE 105', 'NS International'], ['EC 8']), trip('zssk', '06:40', '10:40', ['RJX 63', 'Železničná spoločnosť Slovensko, a.s.']),
  ]
  for (const c of golden.picks) {
    const asked: (string | null)[] = []
    const tr = createTransitous({ storage: null, cacheStorage: null, fetch: async url => {
      const { searchParams } = new URL(String(url))
      asked.push(searchParams.get('numItineraries'), searchParams.get('detailedLegs'))
      return Response.json({ ...golden.plan, itineraries })
    } })
    const res = await getPicks({ tr, odds, now: new Date(golden.now) }, c.query)
    assert.deepEqual(asked, ['15', 'false'], c.query.mode)
    assert.equal(res.hidden, 2, c.query.mode)
    assert.deepEqual(res.picks.map(p => p.legs[0].train).sort(), ['ICE 105', 'ICE 599', 'RJX 63'], c.query.mode)
    const find = (train: string) => res.picks.find(p => p.legs[0].train === train)!
    assert.deepEqual(partners(find('ICE 599').legs), [])
    assert.deepEqual(partners(find('RJX 63').legs), [{ train: 'RJX 63', operator: 'Železničná spoločnosť Slovensko, a.s.' }])
    if (c.query.mode === 'arrive') continue
    const backup = find('ICE 599').ride_instead
    assert.deepEqual(backup?.trains, ['ICE 105', 'EC 8'])
    assert.deepEqual(backup?.partners, [{ train: 'ICE 105', operator: 'NS International' }])
    const booked = find('ICE 599'), saved = { ...booked, id: 'saved', legs: [{ ...booked.legs[0], train: 'FLX 1238', trip_id: 'saved' }] }
    assert.equal(rideInstead(saved, res.picks), null)
    assert.equal(rideInstead(booked, [saved]), null)
  }
})
