import { tx, tr, useT } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { api, ApiError, type Pick, type PicksResponse } from '../api'
import { BookSheet } from '../components/BookSheet'
import { Kurt } from '../components/Kurt'
import { KurtsPick, noNumber, TrainRow } from '../components/PickCard'
import { disruptions, StrikeLine } from '../components/Signals'
import { Empty, ErrorState, Loading } from '../components/States'
import { dayLabel, hhmm, shortStation } from '../format'
import { useAsync } from '../hooks'
import { onPick } from '../onroute'
import { useSetting } from '../settings'
import { useSheet } from '../sheets'

const SHOWN = 5

function noTip({ picks, strike }: PicksResponse, by: string) {
  if (strike?.covers_date) return tr('noStrikeRuns')
  const known = picks.filter((p) => p.odds?.p20 != null)
  if (known.some((p) => !p.already_posted)) return tx('noneInTime', by)
  if (known.length) return tr('allLate')
  const reasons = new Set(picks.map(noNumber))
  return reasons.size === 1 ? [...reasons][0] : tr('noNumbers')
}

export function Picks() {
  useT()
  const [sp] = useSearchParams()
  const { search } = useLocation()
  const { open } = useSheet()
  const from = sp.get('from') ?? ''
  const to = sp.get('to') ?? ''
  const date = sp.get('date') ?? ''
  const time = sp.get('time') ?? ''
  const arrive = sp.get('mode') === 'arrive'
  const [booking, setBooking] = useState<Pick | null>(null)
  const [allFor, setAllFor] = useState('')
  const direct = useSetting('direct')
  const before = useSetting('before')

  // Signals search by city name; ids would make a useless news query.
  const fn = sp.get('fn') || from
  const tn = sp.get('tn') || to
  const [picks, retry] = useAsync(
    () => (api.warm(fn), api.picks({ from, to, date, time, mode: arrive ? 'arrive' : undefined, before: before ? '60' : undefined, direct: direct ? '1' : undefined })),
    [from, to, date, time, arrive, before, direct],
  )
  const [signals] = useAsync(() => api.signals({ from: fn, to: tn, date }), [fn, tn, date])

  const route = search.replace(/[?&]sheet=\w+/, '')
  useEffect(() => {
    try {
      sessionStorage.setItem('spaetkauf.lastSearch', `/picks${route}`)
    } catch {
      /* ignore */
    }
  }, [route])

  if (!from || !to) return <Navigate to="/" replace />

  const res = picks.status === 'ok' ? picks.data : null
  const pick = res?.picks.find((p) => p.is_kurts_pick)
  const others = res?.picks.filter((p) => p !== pick).toSorted((a, b) => Number(a.already_posted) - Number(b.already_posted)) ?? []
  const span = res?.picks.length ? '' : 'lg:col-span-full lg:empty:hidden'
  const all = allFor === route || others.length <= SHOWN
  const by = res?.arrive_by ? hhmm(res.arrive_by, res.tz) : time
  const strike = res?.strike
  const day = date ? dayLabel(`${date}T12:00:00Z`) : ''
  const title = tx('fromTo', shortStation(fn), shortStation(tn))
  const when = arrive ? tx('dayBy', day, time) : day
  const back = `/?${new URLSearchParams({ fn: sp.get('fn') ?? '', tn: sp.get('tn') ?? '', date, time, ...(arrive ? { mode: 'arrive' } : {}) })}`

  return (
    <>
      {/* Phone: one column. Desktop: Kurt's tip on the left, the other trains on the right. */}
      <div className="flex flex-col gap-3.5 px-4 pb-8 pt-1.5 lg:grid lg:grid-cols-[minmax(0,calc(460*var(--s)))_minmax(0,1fr)] lg:items-start lg:gap-x-[calc(56*var(--s))] lg:gap-y-5 lg:on-axis lg:pb-12 lg:pt-7">
        <Link to={back} className="flex min-h-[44px] items-center justify-between gap-3 no-underline lg:col-span-full lg:justify-start lg:gap-5">
          <h1 className="min-w-0 font-semibold leading-snug lg:font-display lg:fs-30 lg:font-bold lg:leading-[1.2]">{title}, <span className="whitespace-nowrap">{when}</span></h1>
          <span className="shrink-0 text-[14px] text-muted underline underline-offset-[3px] lg:fs-16">{tr('change')}</span>
        </Link>
        <div className={`contents lg:flex lg:flex-col lg:gap-3.5 ${span}`}>
          {strike && (strike.covers_date || !strike.dates) && <StrikeLine s={strike} />}
          {res && pick && <KurtsPick key={pick.id} pick={pick} tz={res.tz} by={by} news={onPick(disruptions(signals.status === 'ok' ? signals.data : null), pick)} onBook={setBooking} />}
          {res && !pick && res.picks.length > 0 && (
            <section className="relative rounded-[22px] bg-surface p-4 lg:p-6">
              <Kurt width={54} className="absolute right-4 top-3.5 lg:right-6 lg:top-5" />
              <h2 className="pr-[70px] font-display text-[22px] font-bold leading-[1.15] lg:fs-26">{tr('noTipHere')}</h2>
              <p className="mt-1.5 pr-[70px] text-[14px] leading-snug lg:fs-16">{noTip(res, by)}</p>
            </section>
          )}
        </div>
        <div className={`flex flex-col ${span}`}>
          {picks.status === 'loading' && <Loading label={tr('kurtIsLookingUpLateTrains')} />}
          {picks.status === 'error' &&
            (picks.error instanceof ApiError && picks.error.status === 429 ? (
              <Empty
                title={tr('kurtIsOutOfSearchesToday')}
                action={<Link to="/trips" className="btn-primary">{tr('myTrips')}</Link>}
              >{tr('todaySSearchesAreUsedUpSaved')} </Empty>
            ) : (
              <ErrorState error={picks.error} retry={retry} />
            ))}
          {res && res.picks.length === 0 && (
            res.indirect ? (
              <Empty title={tr('noDirectTrains')} action={<button type="button" onClick={() => open('settings')} className="btn-ghost">{tr('settings')}</button>}>{tx('changesHidden', res.indirect)}</Empty>
            ) : (
              <Empty title={tr('noLongDistanceTrainsFound')} action={<Link to={back} className="btn-ghost">{tr('changeSearch')}</Link>}>{res.hidden ? tx('hiddenTrips', res.hidden) : undefined}</Empty>
            )
          )}
          {res && others.length > 0 && (
            <section aria-labelledby="others">
              <h2 id="others" className="font-display text-[18px] font-bold lg:flex lg:min-h-[44px] lg:items-center lg:fs-20">{tr(pick ? 'otherTrains' : 'trains')}</h2>
              <p className="text-[13px] text-muted lg:fs-14">{tr('chanceOfLate')}</p>
              <ul>{(all ? others : others.slice(0, SHOWN)).map((p) => <TrainRow key={p.id} pick={p} tip={pick} tz={res.tz} onBook={setBooking} />)}</ul>
              {!all && <button type="button" onClick={() => setAllFor(route)} className="min-h-[48px] text-[15px] font-semibold underline underline-offset-[3px] lg:fs-15">{tr('showAll')}</button>}
              {all && !!res.hidden && <p className="pt-3 text-[13px] text-muted lg:fs-14">{tx('hiddenTrips', res.hidden)}</p>}
              {!!res.indirect && <p className="pt-3 text-[13px] text-muted lg:fs-14">{tx('changesHidden', res.indirect)}</p>}
            </section>
          )}
        </div>
      </div>
      {booking && res && <BookSheet pick={booking} tz={res.tz} onClose={() => setBooking(null)} />}
    </>
  )
}
