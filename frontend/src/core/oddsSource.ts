export const GE_COLUMNS = ['ge5', 'ge10', 'ge15', 'ge20', 'ge30', 'ge45', 'ge60', 'ge90', 'ge120'] as const
export type Rates = Record<typeof GE_COLUMNS[number], number>
export type TrainRow = [string, string, string, number, number, number, number, number, number, number, number, number, number, number, number, string, string]
export interface TrainShard { type: string; number: string; rows: TrainRow[] }
// [weekday, n, n_cancel, ge5 … ge120] of the runs that stopped at the boarding station, counted at the later stop
export type RouteRow = [number, number, number, number, number, number, number, number, number, number, number, number]
export type RouteShard = Record<string, { trains: number; rows: RouteRow[] }>
// [planned departure minute, runs Monday to Sunday, 20+ min late runs Monday to Sunday], by stop key and type family
export type SimilarRow = number[]
export type SimilarShard = Record<string, Record<string, SimilarRow[]>>
export interface SimilarMeta { date_from: string; date_to: string; rate: number; type_rates: Record<string, number> }
// [planned departure minute, runs, then runs 5, 10, 15, 20, 30 and 45+ min late]; the type rates have the same buckets
export type SimilarMissShard = Record<string, Record<string, number[][]>>
export interface SimilarMissMeta { type_rates: Record<string, number[]> }
export interface OddsIndex {
  meta: Record<string, string>
  numbers: Record<string, string[]>
  type_rates: Record<string, Rates>
  stations: Record<string, { eva: string; name: string }>
  eva_names: Record<string, string>
}
export interface OddsSource {
  index(): Promise<OddsIndex>
  train(type: string, number: string): Promise<TrainShard | null>
  // Every later stop reached from one boarding station; null when the station has no file.
  route?(stationKey: string): Promise<RouteShard | null>
  similar?(stationKey: string): Promise<SimilarShard | null>
  similarMeta?(): Promise<SimilarMeta | null>
  similarMiss?(stationKey: string): Promise<SimilarMissShard | null>
  similarMissMeta?(): Promise<SimilarMissMeta | null>
}

// Only answers that will not change (404, or the Pages HTML fallback) stay memoized as missing;
// 5xx, network errors and timeouts are retried on the next call.
export function httpOddsSource(base: string, init: RequestInit = {}, timeoutMs = 10000): OddsSource {
  const memo = new Map<string, Promise<unknown>>()
  function read<T>(path: string, missing = false): Promise<T> {
    const cached = memo.get(path)
    if (cached) return cached as Promise<T>
    const timeout = AbortSignal.timeout(timeoutMs)
    const request = fetch(`${base}/odds/${path}`, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout }).then(async response => {
      if (missing && !response.ok) {
        if (response.status !== 404) memo.delete(path)
        return null as T
      }
      if (!response.ok) throw new Error(`Odds source returned ${response.status}`)
      try { return await response.json() as T }
      catch (error) { if (missing) return null as T; throw error }
    }).catch(error => { memo.delete(path); throw error })
    memo.set(path, request)
    return request
  }
  const stationFile = (key: string) => `${encodeURIComponent(key.replace(/ /g, '_'))}.json`
  return {
    // index.json is only for old installed extensions and lists no trains after the timetable change.
    index: () => read<OddsIndex>('index-v2.json'),
    train: (type, number) => read<TrainShard | null>(`trains/${encodeURIComponent(type)}-${encodeURIComponent(number)}.json`, true),
    route: key => read<RouteShard | null>(`routes/${stationFile(key)}`, true),
    similar: key => read<SimilarShard | null>(`similar-v1/from/${stationFile(key)}`, true),
    similarMeta: () => read<SimilarMeta | null>('similar-v1/meta.json', true),
    similarMiss: key => read<SimilarMissShard | null>(`similar-miss-v1/from/${stationFile(key)}`, true),
    similarMissMeta: () => read<SimilarMissMeta | null>('similar-miss-v1/meta.json', true),
  }
}
