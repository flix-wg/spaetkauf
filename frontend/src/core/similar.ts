import { berlinDate, berlinLocal, weekdayBerlin } from './berlin.ts'
import { LONG_DISTANCE_TYPES, parseTrain, sameWords, STATION_ALIASES, stationKey, stationTokens, typeFamily } from './matching.ts'
import { BUCKETS, connectionOdds, onTimeOdds, round4, shrink, WEEKDAYS } from './odds.ts'
import type { Leg, Odds, OnTime, Scope } from './odds'
import type { OddsIndex, OddsSource, SimilarRow, SimilarShard } from './oddsSource'
import { CHANGE_MARGIN_MIN, CHANGE_MAX, CHANGE_MIN, MIN_RUNS, NEAR_MIN, SHRINK_M } from './rules.ts'
import timetable from './timetable.json' with { type: 'json' }

// Train numbers change with the timetable: trips arriving on or after this Berlin date never use number odds.
export const CUTOFF = timetable.cutoff

export const newTimetable = (arr: string) => berlinDate(arr) >= CUTOFF
const near = (row: number[], depMinute: number) => {
  const gap = Math.abs(row[0] - depMinute)
  return Math.min(gap, 1440 - gap) <= NEAR_MIN
}

// Share of 20+ min late runs leaving within 2 hours, any weekday, then pulled toward the trip's weekday.
export function similarRate(rows: SimilarRow[], depMinute: number, weekday: number, typeRate: number): { p: number; n: number } | null {
  let n = 0, late = 0, dayN = 0, dayLate = 0
  for (const row of rows) {
    if (!near(row, depMinute)) continue
    for (let day = 0; day < 7; day++) { n += row[1 + day]; late += row[8 + day] }
    dayN += row[1 + weekday]
    dayLate += row[8 + weekday]
  }
  if (n < MIN_RUNS) return null
  return { p: round4(shrink(dayLate, dayN, shrink(late, n, typeRate, SHRINK_M), SHRINK_M)), n }
}

// Chance that the first train is too late for a change of that many minutes: any weekday, linear between the buckets.
export function missRate(rows: number[][], depMinute: number, minutes: number, typeRates: number[]): { p: number; n: number } | null {
  const close = rows.filter(row => near(row, depMinute))
  const sum = (i: number) => close.reduce((total, row) => total + row[i], 0)
  const n = sum(1)
  if (n < MIN_RUNS) return null
  const p = typeRates.map((rate, i) => shrink(sum(i + 2), n, rate, SHRINK_M))
  const spare = minutes - CHANGE_MARGIN_MIN
  const above = BUCKETS.findIndex(bucket => bucket > spare)
  if (above === 0) return { p: p[0], n }
  if (above === -1 || above >= p.length) return { p: p[p.length - 1], n }
  const from = BUCKETS[above - 1]
  return { p: p[above - 1] + (p[above] - p[above - 1]) * (spare - from) / (BUCKETS[above] - from), n }
}

const HBF = /(?<!\p{L})(?:hbf|hauptbahnhof)(?!\p{L})/iu
const keysOf = (name: string) => [stationKey(name), STATION_ALIASES[stationKey(name)]].filter(Boolean)
type Stations = OddsIndex['stations']
// "Baden" has the key of Baden-Baden but means another station.
const otherStation = (name: string, stations: Stations) =>
  Object.hasOwn(stations, stationKey(name)) && !sameWords(name, stations[stationKey(name)].name)

// The leg's type, departure minute and rows of similar trains; null when a station isn't clear or has no data.
async function similarRows(src: OddsSource, leg: Leg, read: (key: string) => Promise<SimilarShard | null>) {
  const type = parseTrain(leg.train)?.[0]
  if (!type || !leg.from) return null
  const { stations } = await src.index()
  // "Berlin" has the same key as Berlin Hbf but can mean another station there.
  const bareCity = (name: string) => !HBF.test(name) && keysOf(name).some(key => HBF.test(stations[key]?.name ?? '')) && !namesOneStation(name, stations)
  if ([leg.from, leg.to].some(name => otherStation(name, stations) || bareCity(name))) return null
  const stops = (await Promise.all(keysOf(leg.from).map(read))).find(Boolean)
  const stop = keysOf(leg.to).find(key => stops?.[key])
  const rows = stop && stops?.[stop][[...typeFamily(type)].sort()[0]]
  const time = berlinLocal(leg.dep)
  return rows ? { type, rows, minute: Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16)) } : null
}

// Loads the files that every search from this station needs, before the trains are known.
export async function warmOdds(src: OddsSource, from: string) {
  const [index] = await Promise.all([src.index(), src.similarMeta?.(), src.similarMissMeta?.()])
  await Promise.all(keysOf(from).filter(key => Object.hasOwn(index.stations, key)).flatMap(key => [src.similar?.(key), src.similarMiss?.(key)]))
}

async function similarOdds(src: OddsSource, leg: Leg, none: Odds, now: Date): Promise<Odds> {
  if (!src.similar || !src.similarMeta) return none
  const [meta, found] = await Promise.all([src.similarMeta(), similarRows(src, leg, key => src.similar!(key))])
  const late = meta && found && similarRate(found.rows, found.minute, weekdayBerlin(leg.arr), meta.type_rates[found.type] ?? meta.rate)
  return late ? { ...none, p20: late.p, n: late.n, basis: 'similar', similar: {
    from: meta.date_from, to: meta.date_to, started: berlinDate(now.toISOString()) >= CUTOFF,
    mixed: meta.date_from < CUTOFF && meta.date_to >= CUTOFF,
  } } : none
}

const changeMinutes = ([first, second]: Leg[]) => (Date.parse(second.dep) - Date.parse(first.arr)) / 60_000
const oneChange = (legs: Leg[]) => legs.length === 2 && changeMinutes(legs) >= CHANGE_MIN && changeMinutes(legs) <= CHANGE_MAX &&
  keysOf(legs[0].to).some(key => keysOf(legs[1].from ?? '').includes(key)) &&
  legs.every(leg => LONG_DISTANCE_TYPES.includes(parseTrain(leg.train)?.[0] ?? ''))

// Late at the end: the first train misses the change, or the second one is late.
async function changeOdds(src: OddsSource, legs: Leg[], none: Odds, now: Date): Promise<Odds> {
  if (!src.similarMiss || !src.similarMissMeta) return none
  const [second, meta, found] = await Promise.all([similarOdds(src, legs[1], none, now), src.similarMissMeta(), similarRows(src, legs[0], key => src.similarMiss!(key))])
  const rates = found && meta?.type_rates[found.type], minutes = changeMinutes(legs)
  const miss = rates && missRate(found.rows, found.minute, minutes, rates)
  if (!miss || second.p20 === null) return none
  return { ...second, p20: round4(1 - (1 - miss.p) * (1 - second.p20)), n: Math.min(miss.n, second.n!),
    change: { at: legs[0].to, minutes, p_miss: round4(miss.p) } }
}

// The only entry points for a trip's odds; nothing else may call the number-based functions in odds.ts.
export async function tripOdds(src: OddsSource, legs: Leg[], now = new Date(), changes = legs.length - 1): Promise<Odds> {
  const { arr } = legs[legs.length - 1]
  if (!newTimetable(arr)) return connectionOdds(src, legs)
  const none: Odds = { p20: null, p60: null, late: null, n: null, weekday: WEEKDAYS[weekdayBerlin(arr)], basis: 'none' }
  if (changes === 0) return similarOdds(src, legs[0], none, now).catch(() => none)
  if (changes === 1 && oneChange(legs)) return changeOdds(src, legs, none, now).catch(() => none)
  return { ...none, no_odds: 'changes' }
}
export async function tripOnTimeOdds(src: OddsSource, legs: Leg[], scope?: Scope): Promise<OnTime | null> {
  return newTimetable(legs[legs.length - 1].arr) ? null : onTimeOdds(src, legs, scope)
}

type Rated = { p20: number | null; basis: string } | null
// Number odds and similar-train odds can't be compared.
export const mixedOdds = (odds: Rated[]) =>
  odds.some(o => o?.basis === 'similar') && odds.some(o => o && o.p20 !== null && o.basis !== 'similar')
export const tiedOdds = (best: Rated, others: Rated[]) =>
  best?.basis === 'similar' && others.some(o => o !== best && o?.basis === 'similar' && o.p20 === best.p20)

// Whether a name typed into a search means exactly one station: "Berlin Hbf" does, "Berlin" doesn't.
export function namesOneStation(name: string, stations: Stations): boolean {
  const key = stationKey(name), tokens = stationTokens(name), stationKeys = Object.keys(stations)
  if (otherStation(name, stations) || !keysOf(name).some(k => stationKeys.includes(k))) return false
  return HBF.test(name) ||
    !stationKeys.some(other => other !== key && tokens.every(token => other.split(' ').includes(token)))
}
