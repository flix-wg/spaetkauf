import type { Leg, Pick } from '../../frontend/src/api'
import { berlinDate, berlinInstants, berlinLocal, weekdayBerlin, zonedToUtc } from '../../frontend/src/core/berlin.ts'
import { excludedOperator, LONG_DISTANCE_TYPES, parseTrain, stationKey } from '../../frontend/src/core/matching.ts'
import { WEEKDAYS } from '../../frontend/src/core/odds.ts'
import type { Leg as OddsLeg, Odds, Scope } from '../../frontend/src/core/odds'
import { httpOddsSource } from '../../frontend/src/core/oddsSource.ts'
import type { OddsSource } from '../../frontend/src/core/oddsSource'
import { fetchTrips, fillNames, resolve, rideInstead } from '../../frontend/src/core/picks.ts'
import { PICK_MIN_P20 } from '../../frontend/src/core/rules.ts'
import { mixedOdds, namesOneStation, newTimetable, tiedOdds, tripOdds, tripOnTimeOdds } from '../../frontend/src/core/similar.ts'
import { createTransitous } from '../../frontend/src/core/transitous.ts'
import type { Transitous } from '../../frontend/src/core/transitous'

export { createTransitous, excludedOperator, httpOddsSource }
export interface Connection { dep: string; arr: string; trains: string[]; changes?: number | null; duration?: number | null; date?: string | null; posted?: boolean; excluded?: boolean }
export interface OddsRequest { from?: string | null; to: string; to_eva?: string | null; date: string; connections: Connection[]; on_time?: boolean; on_time_scope?: Scope }
export interface Result extends Omit<Odds, 'basis' | 'no_odds'> { i: number; no_odds?: Odds['no_odds'] | 'station' | 'lookup'; kurt_tie?: boolean; basis: Odds['basis'] | 'last_train'; train: string | null; kurt: boolean; on_time?: number; on_time_runs?: number; on_time_n?: number; on_time_scope?: Scope;
  on_time_late?: [number, number | null] | null; on_time_late_runs?: number; on_time_late_scope?: Scope;
  on_time_route?: { from: string; to: string; trains: number }; on_time_route_fallback?: boolean }
export interface OddsResponse { to: string; date: string; kurt: number | null; link: string; results: Result[] }

const TRANSIT_WAIT = 4000
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/
const DAY = /^\d{4}-\d{2}-\d{2}$/
const quotePlus = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`).replace(/%20/g, '+')
const optional = <T>(work: Promise<T>) => work.catch(() => null)

function valid(body: OddsRequest): boolean {
  const text = (value: unknown, max: number) => typeof value === 'string' && value.length <= max
  return text(body.to, 80) && body.to.length > 0 && (body.from == null || text(body.from, 80)) &&
    (body.to_eva == null || /^\d{6,9}$/.test(body.to_eva)) && (body.on_time == null || typeof body.on_time === 'boolean') &&
    (body.on_time_scope == null || ['weekday', 'all', 'route'].includes(body.on_time_scope)) && text(body.date, 10) && DAY.test(body.date) &&
    Array.isArray(body.connections) && body.connections.length <= 30 && body.connections.every(c =>
      (c.changes == null || Number.isInteger(c.changes)) && (c.duration == null || (Number.isInteger(c.duration) && c.duration >= 0 && c.duration < 6000)) && (c.excluded == null || typeof c.excluded === 'boolean') &&
      CLOCK.test(c.dep) && CLOCK.test(c.arr) && (c.date == null || DAY.test(c.date)) &&
      Array.isArray(c.trains) && c.trains.length <= 12 && c.trains.every(t => text(t, 20)))
}

// Transitous trips for the page's route, keyed by local departure and last train, so a change counts
// as in the app. Empty without a start station, or when Transitous fails or takes over TRANSIT_WAIT.
async function routeLegs(tr: Transitous, body: OddsRequest): Promise<Map<string, Leg[][]>> {
  const out = new Map<string, Leg[][]>()
  if (!body.from || !body.connections.length) return out
  const first = body.connections.reduce((a, c) => {
    const ka = a.date || body.date, kc = c.date || body.date
    return kc < ka || (kc === ka && c.dep < a.dep) ? c : a
  })
  const day = first.date || body.date
  const look = async () => {
    const [[src, srcName], [dst, dstName]] = await Promise.all([resolve(tr, body.from!), resolve(tr, body.to)])
    const [found] = await fetchTrips(tr, src, dst, zonedToUtc(day, first.dep), day)
    for (const p of found) {
      fillNames(p.legs, srcName || body.from!, dstName || body.to)
      const last = parseTrain(p.legs.at(-1)!.train)
      const key = `${berlinLocal(p.dep).slice(11, 16)} ${last?.join(' ')}`
      if (last) out.set(key, [...(out.get(key) ?? []), p.legs])
    }
    return out
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<Map<string, Leg[][]>>(done => { timer = setTimeout(() => done(new Map()), TRANSIT_WAIT) })
  // Any failure keeps the last train's odds.
  try { return await Promise.race([look().catch(() => new Map<string, Leg[][]>()), late]) }
  finally { clearTimeout(timer) }
}

// Every instant showing a Berlin clock time on that day: two in the repeated autumn hour, and in the skipped spring
// hour the one Python's fold=0 gives.
const instants = (day: string, hhmm: string) => {
  const found = berlinInstants(day, hhmm)
  return found.length ? found : [+zonedToUtc(day, hhmm)]
}

// Departure and arrival instants from the card's clock times. Clock times alone can't show a trip of 24 hours or more,
// nor which repeated autumn hour is meant, so the pair whose gap is nearest the duration wins (the earliest without one).
function times(day: string, { dep, arr, duration }: Connection): [string, string] {
  let best: [number, number, number] | undefined
  for (const start of instants(day, dep)) {
    const end = start + (duration ?? 0) * 60_000
    const days = new Set([-12, 0, 12, 24, 36].map(h => berlinDate(new Date(end + h * 3_600_000).toISOString())))
    for (const t of [...days].flatMap(d => instants(d, arr))) {
      const miss = Math.abs(t - end)
      if (t > start && (!best || miss < best[2])) best = [start, t, miss]
    }
  }
  return [new Date(best![0]).toISOString(), new Date(best![1]).toISOString()]
}

const sameTrip = (leg: OddsLeg, found?: Leg[]) =>
  found?.length === 1 && Date.parse(found[0].dep) === Date.parse(leg.dep) && Date.parse(found[0].arr) === Date.parse(leg.arr)

// The same two trains, leaving and arriving when the card says.
const sameChange = (leg: OddsLeg, names: string[], found: Leg[]) =>
  found.length === 2 && found.every((l, i) => parseTrain(l.train)?.join(' ') === names[i]) &&
  Date.parse(found[0].dep) === Date.parse(leg.dep) && Date.parse(found[1].arr) === Date.parse(leg.arr)

// A direct train's real stations: those of the same trip on Transitous (same times), else the page's search
// names, if they clearly mean one station each. Null when they don't.
async function directLeg(odds: OddsSource, body: OddsRequest, leg: OddsLeg, found?: Leg[]): Promise<OddsLeg | null> {
  if (found && sameTrip(leg, found)) return { ...leg, from: found[0].from, to: found[0].to }
  const index = await odds.index()
  const to = body.to_eva && index.eva_names[body.to_eva.padStart(8, '0')] // bahn.de leaves out the leading zero
  return body.from && namesOneStation(body.from, index.stations) && (to || namesOneStation(body.to, index.stations)) ? { ...leg, from: body.from, to: to || body.to } : null
}

export async function extensionOdds(body: OddsRequest, deps: { odds: OddsSource; tr: Transitous }): Promise<OddsResponse> {
  if (!valid(body)) throw new Error('Invalid odds request')
  const { odds, tr } = deps
  const excluded = body.connections.map(c => c.excluded || c.trains.some(train => excludedOperator(train)))
  const byRoute = await routeLegs(tr, { ...body, connections: body.connections.filter((_, i) => !excluded[i]) })
  let stop = body.to
  if (body.to_eva) stop = (await optional(odds.index()))?.eva_names[body.to_eva] || stop
  const page: Pick[] = []
  const results = await Promise.all(body.connections.map(async (connection, i): Promise<Result> => {
    const day = connection.date || body.date
    const [dep, arr] = times(day, connection)
    const result: Result = { i, p20: null, p60: null, n: null, late: null, weekday: WEEKDAYS[weekdayBerlin(arr)], basis: 'none', train: null, kurt: false }
    if (excluded[i]) return result
    const trains = connection.trains.map(t => parseTrain(t.replace(/(?<=[A-Za-z])(?=\d)/g, ' ')))
    const names = trains.map((t, j) => t ? t.join(' ') : connection.trains[j])
    page[i] = ({ id: String(i), dep, arr, changes: names.length - 1, cancelled: !!connection.posted,
      legs: names.map(n => ({ trip_id: `${day}:${n}`, train: n, from: '', to: '' })) } as unknown as Pick)
    const last = trains.at(-1)
    if (last && LONG_DISTANCE_TYPES.includes(last[0])) {
      const train = last.join(' ')
      // Only a direct train boards at the page's start; a change's boarding stop comes from Transitous.
      let counted: OddsLeg[] = [{ train, to: stop, dep, arr, ...(trains.length === 1 && body.from ? { from: body.from } : {}) }]
      const trips = byRoute.get(`${connection.dep} ${train}`)
      const byTrain = trips?.[0]
      if (newTimetable(arr)) {
        // The page may show a change whose train the parser doesn't know.
        const changes = Math.max(trains.length - 1, connection.changes ?? 0)
        if (!changes && connection.changes == null && !sameTrip(counted[0], byTrain)) return result
        let legs: OddsLeg[] | undefined = counted
        if (!changes) {
          const leg = await optional(directLeg(odds, body, counted[0], byTrain))
          legs = leg ? [leg] : undefined
        } else if (changes === 1 && trains.length === 2 && trains.every(t => t && LONG_DISTANCE_TYPES.includes(t[0]))) {
          const same = (trips ?? []).filter(found => sameChange(counted[0], names, found))
          if (!same.length) return Object.assign(result, { no_odds: 'lookup' })
          // The two trains can meet at several stations, and the card doesn't say where to change.
          legs = new Set(same.map(found => stationKey(found[0].to))).size === 1 ? same[0] : undefined
        }
        if (!legs) return Object.assign(result, { no_odds: 'station' })
        const similar = await tripOdds(odds, legs, new Date(), changes)
        return Object.assign(result, similar, similar.p20 === null ? {} : { train })
      }
      const history = await optional(tripOdds(odds, counted))
      if (history) Object.assign(result, history)
      if (result.p20 !== null) Object.assign(result, { train, basis: trains.length === 1 ? 'history' : 'last_train' })
      const legs = byTrain
      if (result.p20 !== null && legs && legs.length > 1) {
        const both = await optional(tripOdds(odds, legs))
        if (both && both.p20 !== null) {
          Object.assign(result, both, { train }) // basis "estimate", the same number as the app
          counted = legs
        } else if (legs.at(-1)!.from) {
          counted = [{ ...counted[0], from: legs.at(-1)!.from }] // e.g. a regional feeder: the route still has its boarding stop
        }
      }
      // Only on request, so the default response stays the app's.
      if (body.on_time && result.p20 !== null) {
        const onTime = await optional(tripOnTimeOdds(odds, counted, body.on_time_scope ?? 'all'))
        if (onTime) Object.assign(result, { on_time: onTime.p, on_time_runs: onTime.runs, on_time_n: onTime.n, on_time_scope: onTime.scope,
          on_time_late: onTime.late, on_time_late_runs: onTime.lateRuns, on_time_late_scope: onTime.lateScope,
          ...(onTime.route ? { on_time_route: onTime.route } : {}), ...(onTime.routeFallback ? { on_time_route_fallback: true } : {}) })
      }
    }
    return result
  }))
  // Same rule as the app: a pick needs another train on this page to switch to.
  const eligible = results.filter(r => !body.connections[r.i].posted && r.p20 !== null && r.p20 >= PICK_MIN_P20 && rideInstead(page[r.i], page.filter((_, i) => !excluded[i])))
  const kurt = eligible.length && !mixedOdds(results) ? eligible.reduce((best, r) => r.p20! > best.p20! ? r : best).i : null
  if (kurt !== null) {
    results[kurt].kurt = true
    if (tiedOdds(results[kurt], results.filter(r => !body.connections[r.i].posted))) results[kurt].kurt_tie = true
  }
  const selected = body.connections[kurt ?? 0]
  const params: [string, string][] = [['tn', body.to], ['date', selected?.date || body.date], ['time', selected?.dep ?? '00:00']]
  if (body.from) params.push(['from', body.from], ['to', body.to], ['fn', body.from])
  const link = (body.from ? '/picks?' : '/?') + params.map(([k, v]) => `${k}=${quotePlus(v)}`).join('&')
  return { to: body.to, date: body.date, kurt, link, results }
}
