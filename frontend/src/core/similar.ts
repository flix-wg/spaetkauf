import { berlinDate, berlinLocal, weekdayBerlin } from './berlin.ts'
import { parseTrain, sameWords, STATION_ALIASES, stationKey, stationTokens, typeFamily } from './matching.ts'
import { connectionOdds, missOdds, onTimeOdds, round4, shrink, WEEKDAYS } from './odds.ts'
import type { Leg, Odds, OnTime, Scope } from './odds'
import type { OddsIndex, OddsSource, SimilarRow } from './oddsSource'
import { MIN_RUNS, NEAR_MIN, SHRINK_M } from './rules.ts'
import timetable from './timetable.json' with { type: 'json' }

// Train numbers change with the timetable: trips arriving on or after this Berlin date never use number odds.
export const CUTOFF = timetable.cutoff

export const newTimetable = (arr: string) => berlinDate(arr) >= CUTOFF
// Trips with changes get no odds in the new timetable for now.
const supported = (changes: number) => changes === 0

// Share of 20+ min late runs leaving within 2 hours, any weekday, then pulled toward the trip's weekday.
export function similarRate(rows: SimilarRow[], depMinute: number, weekday: number, typeRate: number): { p: number; n: number } | null {
  let n = 0, late = 0, dayN = 0, dayLate = 0
  for (const row of rows) {
    const gap = Math.abs(row[0] - depMinute)
    if (Math.min(gap, 1440 - gap) > NEAR_MIN) continue
    for (let day = 0; day < 7; day++) { n += row[1 + day]; late += row[8 + day] }
    dayN += row[1 + weekday]
    dayLate += row[8 + weekday]
  }
  if (n < MIN_RUNS) return null
  return { p: round4(shrink(dayLate, dayN, shrink(late, n, typeRate, SHRINK_M), SHRINK_M)), n }
}

const HBF = /(?<!\p{L})(?:hbf|hauptbahnhof)(?!\p{L})/iu
const keysOf = (name: string) => [stationKey(name), STATION_ALIASES[stationKey(name)]].filter(Boolean)
type Stations = OddsIndex['stations']
// "Baden" has the key of Baden-Baden but means another station.
const otherStation = (name: string, stations: Stations) =>
  Object.hasOwn(stations, stationKey(name)) && !sameWords(name, stations[stationKey(name)].name)

async function similarOdds(src: OddsSource, leg: Leg, none: Odds, now: Date): Promise<Odds> {
  const type = parseTrain(leg.train)?.[0]
  if (!type || !leg.from || !src.similar || !src.similarMeta) return none
  const { stations } = await src.index()
  // "Berlin" has the same key as Berlin Hbf but can mean another station there.
  const bareCity = (name: string) => !HBF.test(name) && keysOf(name).some(key => HBF.test(stations[key]?.name ?? '')) && !namesOneStation(name, stations)
  if ([leg.from, leg.to].some(name => otherStation(name, stations) || bareCity(name))) return none
  const [meta, shards] = await Promise.all([src.similarMeta(), Promise.all(keysOf(leg.from).map(key => src.similar!(key)))])
  const stops = shards.find(Boolean)
  const stop = keysOf(leg.to).find(key => stops?.[key])
  const rows = stop && stops?.[stop][[...typeFamily(type)].sort()[0]]
  if (!meta || !rows) return none
  const time = berlinLocal(leg.dep)
  const found = similarRate(rows, Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16)), weekdayBerlin(leg.arr), meta.type_rates[type] ?? meta.rate)
  return found ? { ...none, p20: found.p, n: found.n, basis: 'similar', similar: {
    from: meta.date_from, to: meta.date_to, started: berlinDate(now.toISOString()) >= CUTOFF,
    mixed: meta.date_from < CUTOFF && meta.date_to >= CUTOFF,
  } } : none
}

// The only entry points for a trip's odds; nothing else may call the number-based functions in odds.ts.
export async function tripOdds(src: OddsSource, legs: Leg[], now = new Date(), changes = legs.length - 1): Promise<Odds> {
  const { arr } = legs[legs.length - 1]
  if (!newTimetable(arr)) return connectionOdds(src, legs)
  const none: Odds = { p20: null, p60: null, late: null, n: null, weekday: WEEKDAYS[weekdayBerlin(arr)], basis: 'none' }
  if (!supported(changes)) return { ...none, no_odds: 'changes' }
  return similarOdds(src, legs[0], none, now).catch(() => none)
}
export async function tripMissOdds(src: OddsSource, legs: Leg[], spareMin: number): Promise<number | null> {
  return newTimetable(legs[legs.length - 1].arr) ? null : missOdds(src, legs, spareMin)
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
