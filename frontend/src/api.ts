import { getLang, tr, tx, type Lang } from './i18n-core.ts'
import { localize, text } from './coreText.ts'
import { lateNow } from './core/board.ts'
import { historyRoute, historyRuns, historyTrain, NotFound as HistoryNotFound } from './core/history.ts'
import { httpOddsSource } from './core/oddsSource.ts'
import { BadRequest, getPicks, NotFound as PicksNotFound } from './core/picks.ts'
import { warmOdds } from './core/similar.ts'
import { BudgetSpent, createTransitous, OutsideTimetable, SourceUnavailable, stationsSearch, type Transitous } from './core/transitous.ts'
import { deleteTrip, getTrip, saveTrip, StorageUnavailable, tripClaim, tripView, updateTrip, subscribeTrips, watchTrips } from './core/trips.ts'
// The static build computes the screen contracts in src/core.

export type Basis = 'history' | 'estimate' | 'similar' | 'none'
export type TripState = 'on_time' | 'unlocked' | 'cash25' | 'cash50' | 'cancelled'

export interface Station {
  id: string
  name: string
  lat: number
  lon: number
}
export interface Leg {
  train: string
  from: string
  to: string
  dep: string
  arr: string
  trip_id: string
  operator?: string // a known non-DB operator; absent says nothing about who runs the train
  via?: string[]
}
export interface Partner {
  train: string
  operator: string
}
export interface Odds {
  p20: number | null
  p60: number | null
  late: number | null
  n: number | null
  weekday: string
  basis: Basis
  similar?: { from: string; to: string; started: boolean; mixed: boolean } // see core/odds.ts
  change?: { at: string; minutes: number; p_miss: number }
  no_odds?: 'changes'
}
export interface RideInstead {
  dep: string
  arr: string
  changes: number
  trains: string[]
  delta_arr_min: number
  partners?: Partner[]
}
export interface Pick {
  id: string
  dep: string
  arr: string
  duration_min: number
  changes: number
  legs: Leg[]
  odds: Odds | null
  already_posted: boolean
  cancelled?: boolean
  is_kurts_pick: boolean
  odds_tie?: boolean // another train has the same similar-train odds as this pick
  ride_instead: RideInstead | null
  bahn_url: string
  spare_min?: number // mode=arrive only: minutes before the arrive-by time
}
// A Context.dev change that announces a strike (D11). dates null: the dates could not be read.
export interface Strike {
  title: string
  url: string
  source: string
  changed_at: string
  dates: string[] | null
  test: boolean
  covers_date: boolean
  try_date: string | null
  note: string
}
export type KurtCall = 'pick' | 'none' | 'strike' | 'strike_unclear'
export interface PicksResponse {
  from: string
  to: string
  date: string
  tz: string
  picks: Pick[]
  kurt_call: KurtCall
  strike: Strike | null
  hidden?: number // matching trips left out because of an excluded operator
  indirect?: number // ... and because of a change, in a search for direct trains only
  mode?: 'arrive'
  arrive_by?: string
}
// /api/history*: past runs from the DB arrival data. weekday 0 = Monday.
export interface HistorySummary {
  n: number
  late20: number
  late60: number
  late120: number
  cancelled: number
}
export interface HistoryRuns {
  train: string
  stop: string
  weekday: string | null
  runs: { date: string; planned: string; delay_min: number | null; cancelled: boolean | null }[]
  summary: HistorySummary
  source: string
}
export interface TrainStops {
  train: string
  weekday: string | null
  stops: { stop: string; key: string; n: number; late20: number; late20_share: number }[]
  source: string
}
export interface RouteTrains {
  from: string
  to: string
  weekday: string | null
  trains: {
    train: string
    n: number
    dep: string | null
    arr: string | null
    late20: number
    late20_share: number
    late60: number
    late60_share: number
    median_delay_min: number | null
  }[]
  source: string
}
export interface HistoryQuery {
  train: string
  stop: string
  weekday?: number
}
export interface SignalItem {
  kind: string
  reason: string
  source: string
  published: string | null
  url: string
}
export interface SignalsResponse {
  status: 'ok' | 'empty' | 'unavailable' | 'capped'
  checked_at: string
  items: SignalItem[]
  banners: Banner[]
  strike: Strike | null
  // The static build has no news search.
  blocked?: boolean
}
export interface Banner {
  source: string
  url: string
  changed_at: string
  title: string
  test: boolean
  is_strike: boolean
  dates: string[] | null
  covers_date: boolean
}
export interface Threshold {
  at: 20 | 60 | 120
  label: string
  amount_eur: number | null
  reached: boolean
}
export interface Alternative {
  dep: string
  arr: string
  changes: number
  trains: string[]
  catchable_min: number
  delta_vs_expected_min: number | null
  forfeits_compensation?: boolean
  compensation_eur?: number | null
}
export interface Trip {
  booking_delay_excluded?: boolean
  unsupported?: boolean // an excluded operator: no tracking, DB rules or claim help
  switching_before_departure_only?: boolean
  booked: Pick
  price_eur: number | null
  state: TripState
  delay_min: number | null
  peak_delay_min: number | null
  expected_arr: string | null
  updated_at: string | null
  stale: boolean
  thresholds: Threshold[]
  alternatives: Alternative[]
  is_replay: boolean
  replay_of: string | null
  finished: boolean
  final_delay_min: number | null
  switched: boolean
  stay?: { amount_at_60_eur: number | null; amount_at_120_eur: number | null }
  connection_at_risk?: boolean
  // History replays: the delay is the one measured at `at_stop`, not a destination forecast.
  delay_basis?: DelayBasis
  at_stop?: { name: string; planned_arr: string; actual_arr: string } | null
}
export type DelayBasis = 'at_stop' | 'destination_forecast'
export interface Recording {
  id: string
  source: 'history' | 'live'
  delay_basis: DelayBasis
  train: string
  from: string
  to: string
  date: string
  frames: number
  finished: boolean
  max_delay_min: number
  outcome: TripState
  crosses_20: boolean
  crosses_60: boolean
}
export interface Claim {
  unsupported?: boolean
  switched: boolean
  provisional: boolean
  is_replay: boolean
  replay_of: string | null
  due: boolean
  pct: number
  amount_eur: number | null
  reason: string
  fields: { label: string; value: string }[]
  where: string
  evidence: {
    scheduled_arr: string
    observed_arr: string | null
    delay_min: number
    source: string
    observations: { at: string; delay_min: number | null; cancelled: boolean }[]
  } | null
}
export interface LateTrain {
  train: string
  station: string
  sched: string
  expected: string
  delay_min: number
  headsign: string
}
export interface LateNow {
  checked_at: string | null
  stale: boolean
  checked: number
  late: LateTrain[]
}
// data/backtest.json, the fields the UI reads. Rates are fractions.
export interface Backtest {
  train_period: { from: string; to: string }
  test_period: { from: string; to: string }
  threshold_min: number
  runs: number
  coverage: number
  base_rate: number
  brier: number
  brier_constant_base_rate: number
  brier_skill: number
  buckets: { bucket: string; predicted_mean: number; observed_rate: number; n: number }[]
  method: string
  shrinkage_m: number
  note: string
  source: string
  built_at: string
}
export interface TripRef {
  id: string
}
export interface Created {
  trip_id: string
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export class Blocked extends ApiError {
  constructor() {
    super(501, tr('needsAServer'))
  }
}

const env: Partial<ImportMetaEnv> = import.meta.env ?? {}
export const MOCK = import.meta.env?.VITE_MOCK === '1'

let live: Transitous | undefined
const transitous = () => (live ??= createTransitous())
const odds = httpOddsSource('/data')

// Core errors become the status codes the screens already handle.
function fail(error: unknown, fallback: string): never {
  if (error instanceof ApiError) throw error
  if (error instanceof BudgetSpent) throw new ApiError(429, tr('kurtHasUsedUpTodaySRoute'))
  if (error instanceof SourceUnavailable) throw new ApiError(503, tr('theLiveTrainSourceIsNotAnswering'))
  if (error instanceof StorageUnavailable) throw new ApiError(507, tr('tripsCannotBeSavedOnThisDevice'))
  const message = error instanceof Error ? text(error.message) : ''
  if (error instanceof PicksNotFound && error.message.startsWith('Unknown station')) throw new ApiError(404, tx('unknownStationHint', message))
  if (error instanceof PicksNotFound || error instanceof HistoryNotFound) throw new ApiError(404, `${message}.`)
  if (error instanceof BadRequest || error instanceof OutsideTimetable || error instanceof RangeError) throw new ApiError(400, `${message}.`)
  throw new ApiError(503, fallback)
}
function run<T>(mock: [string, string, unknown?], real: () => T | Promise<T>, fallback = tr('somethingWentWrong')): Promise<T> {
  if (import.meta.env?.VITE_MOCK === '1') return import('./mocks/index.ts').then(m => m.mockCall<T>(...mock))
  return (async () => real())().catch(error => fail(error, fallback))
}
function saved(r: TripRef) {
  const trip = getTrip(r.id)
  if (!trip) throw new ApiError(404, tr('thisTripIsNotSavedOnThis413'))
  return trip
}

const qs = (o: Record<string, string | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export interface LegalInfo {
  name: string
  address: string[]
  email: string
  hosting: string
  cdn: string
  adapter: boolean
  stats?: boolean
}

export const api = {
  legal: () => run<LegalInfo>(['GET', '/api/legal'], () => ({
    name: env.VITE_OPERATOR_NAME ?? '',
    address: (env.VITE_OPERATOR_ADDRESS ?? '').split(';').map((line) => line.trim()).filter(Boolean),
    email: env.VITE_OPERATOR_EMAIL ?? '',
    hosting: 'Cloudflare Pages',
    cdn: 'cloudflare',
    adapter: false,
    stats: !!env.VITE_ANALYTICS_TOKEN,
  })),
  stations: (q: string) => run<Station[]>(['GET', `/api/stations${qs({ q })}`], 
      () => stationsSearch(transitous(), q, async () => Object.values((await odds.index()).stations).map(station => station.name))),
  warm: (from: string) => { if (!MOCK) warmOdds(odds, from).catch(() => undefined) },
  picks: (p: { from: string; to: string; date: string; time: string; mode?: 'arrive'; before?: string; direct?: string }) =>
    run<PicksResponse>(['GET', `/api/picks${qs(p)}`], async () => localize(await getPicks({ tr: transitous(), odds }, {
      from: p.from, to: p.to, date: p.date, time: p.time || undefined, mode: p.mode, before: p.before ? Number(p.before) : undefined, direct: !!p.direct,
    })), `${text('Odds table unavailable')}.`),
  history: (h: HistoryQuery) =>
    run<HistoryRuns>(['GET', `/api/history${qs({ train: h.train, stop: h.stop, weekday: h.weekday?.toString() })}`],
      async () => localize(await historyRuns(h.train, h.stop, h.weekday)), `${text('Run history unavailable')}.`),
  historyTrain: (train: string, weekday?: number) =>
    run<TrainStops>(['GET', `/api/history/train${qs({ train, weekday: weekday?.toString() })}`],
      async () => localize(await historyTrain(train, weekday)), `${text('Run history unavailable')}.`),
  historyRoute: (from: string, to: string, weekday?: number) =>
    run<RouteTrains>(['GET', `/api/history/route${qs({ from, to, weekday: weekday?.toString() })}`],
      async () => localize(await historyRoute(from, to, weekday)), `${text('Run history unavailable')}.`),
  signals: (p: { from: string; to: string; date: string }) => run<SignalsResponse>(['GET', `/api/signals${qs(p)}`], () => ({
    status: 'unavailable', checked_at: new Date().toISOString(), items: [], banners: [], strike: null, blocked: true,
  })),
  createTrip: (pick: Pick, price_eur?: number) =>
    run<Created>(['POST', '/api/trips', { pick, price_eur, lang: getLang() }], async () => ({ trip_id: (await saveTrip(pick, price_eur)).id })),
  trip: (r: TripRef) => run<Trip>(['GET', `/api/trips/${encodeURIComponent(r.id)}`], () => localize(tripView(saved(r)))),
  patchTrip: (r: TripRef, body: { price_eur?: number; switched?: boolean; push?: unknown; lang?: Lang }) =>
    run<void>(['PATCH', `/api/trips/${encodeURIComponent(r.id)}`, body], () => {
      if ('push' in body) throw new Blocked()
      saved(r)
      updateTrip(r.id, { price_eur: body.price_eur, switched: body.switched })
    }),
  deleteTrip: (r: TripRef) => run<void>(['DELETE', `/api/trips/${encodeURIComponent(r.id)}`], () => deleteTrip(r.id)),
  claim: (r: TripRef) => run<Claim>(['GET', `/api/trips/${encodeURIComponent(r.id)}/claim`], () => localize(tripClaim(saved(r)))),
  // The app owns polling; screens only subscribe to saved updates.
  watchTrips: () => (MOCK ? () => undefined : watchTrips({ tr: transitous() })),
  subscribeTrips,
  lateNow: () => run<LateNow>(['GET', '/api/late-now'], () => lateNow(transitous())),
  // Dates of the odds data now live; null when it can't be read.
  dataRange: () =>
    MOCK ? Promise.resolve(null) : odds.similarMeta!().then(m => {
      const ok = (d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
      return m && ok(m.date_from) && ok(m.date_to) ? { from: m.date_from, to: m.date_to } : null
    }, () => null),
  backtest: () => run<Backtest>(['GET', '/api/backtest'], async () => {
    const res = await fetch('/data/backtest.json')
    if (!res.ok) throw new Error(`backtest.json: HTTP ${res.status}`)
    return localize((await res.json()) as Backtest)
  }, `${text('No backtest available')}.`),
}
