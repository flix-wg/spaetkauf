import { tx, tr, useT } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { api, ApiError, type HistoryQuery, type Pick } from '../api'
import { AddonCard } from '../components/Addon'
import { ArriveKurtsPick, ArrivePick } from '../components/ArriveCard'
import { HistorySheet } from '../components/HistorySheet'
import { BookSheet } from '../components/BookSheet'
import { IconChevron } from '../components/Icons'
import { Kurt } from '../components/Kurt'
import { CompactPick, KurtsPick, StrikeCall } from '../components/PickCard'
import { ScreenHeader } from '../components/Shell'
import { disruptions, SignalsArea, StrikeLine } from '../components/Signals'
import { PICK_MIN_P20 } from '../core/rules'
import { mixedOdds, newTimetable } from '../core/similar'
import { onPick } from '../onroute'
import { Empty, ErrorState, Loading } from '../components/States'
import { dayLabel, hhmm, shortStation } from '../format'
import { useAsync } from '../hooks'
import { useSheet } from '../sheets'


const BEFORE_KEY = 'spaetkauf.rideBefore'

function useEarlier() {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(BEFORE_KEY) === '60'
    } catch {
      return false
    }
  })
  const set = (v: boolean) => {
    setOn(v)
    try {
      localStorage.setItem(BEFORE_KEY, v ? '60' : '0')
    } catch {
      /* ignore */
    }
  }
  return [on, set] as const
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
  const [hist, setHist] = useState<HistoryQuery | null>(null)
  const [earlier, setEarlier] = useEarlier()

  const [picks, retry] = useAsync(
    () => api.picks({ from, to, date, time, mode: arrive ? 'arrive' : undefined, before: !arrive && earlier ? '60' : undefined }),
    [from, to, date, time, arrive, earlier],
  )
  // Signals search by city name; ids would make a useless news query.
  const fn = sp.get('fn') || from
  const tn = sp.get('tn') || to
  const [signals] = useAsync(() => api.signals({ from: fn, to: tn, date }), [fn, tn, date])

  useEffect(() => {
    try {
      sessionStorage.setItem('spaetkauf.lastSearch', `/picks${search.replace(/[?&]sheet=\w+/, '')}`)
    } catch {
      /* ignore */
    }
  }, [search])

  if (!from || !to) return <Navigate to="/" replace />

  const sig = signals.status === 'ok' ? signals.data : null
  const news = disruptions(sig)
  const res = picks.status === 'ok' ? picks.data : null
  const strike = res?.strike ?? null
  const call = res?.kurt_call
  const strikeDay = call === 'strike'
  const hasKurts = !!res && res.picks.some((p) => p.is_kurts_pick)
  // Depart mode also needs a train to switch to.
  const lateNoSwitch = !!res && res.picks.some((p) => !p.already_posted && !p.ride_instead && (p.odds?.p20 ?? 0) >= PICK_MIN_P20)
  const mixed = !!res && mixedOdds(res.picks.map((p) => p.odds))
  const similar = !!res && res.picks.some((p) => p.odds?.basis === 'similar')
  const allNew = !!res && res.picks.every((p) => newTimetable(p.arr))
  const tryQ = new URLSearchParams(sp)
  tryQ.delete('sheet')
  if (strike?.try_date) tryQ.set('date', strike.try_date)
  const tryHref = strike?.try_date ? `/picks?${tryQ}` : null
  const back = `/?${new URLSearchParams({ fn: sp.get('fn') ?? '', tn: sp.get('tn') ?? '', date, time, ...(arrive ? { mode: 'arrive' } : {}) })}`
  const by = res?.arrive_by ? hhmm(res.arrive_by, res.tz) : time
  const late = res?.picks.filter((p) => p.group === 'late_ok' && !p.is_kurts_pick) ?? []
  const onTime = res?.picks.filter((p) => p.group === 'on_time' && !p.is_kurts_pick) ?? []

  return (
    <>
      <ScreenHeader title={tr('kurtSPicks')} />
      {/* Phone: one column. Desktop: route and Kurt's pick on the left, all trains on the right. */}
      <div className="flex flex-col gap-3 px-4 pb-8 lg:grid lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:items-start lg:gap-x-10 lg:px-10 lg:pb-12 2xl:grid-cols-[minmax(0,520px)_minmax(0,1fr)]">
        <div className="contents lg:flex lg:flex-col lg:gap-4">
          <Link
            to={back}
            className="flex min-h-[48px] items-center justify-between rounded-xl bg-surface px-3.5 text-[15px] font-semibold no-underline lg:min-h-[60px] lg:px-5 lg:text-[19px]"
          >
            <span className="min-w-0 py-2 leading-snug">
              {shortStation(sp.get('fn'))} → {shortStation(sp.get('tn'))}{' '}
              <span className="whitespace-nowrap">· {date ? dayLabel(`${date}T12:00:00Z`) : ''}</span>
              {arrive && <span className="whitespace-nowrap"> {tr('by')} {time}</span>}
            </span>
            <span className="shrink-0 pl-2 text-[13px] font-normal text-muted lg:text-[15px]">{tr('change')}</span>
          </Link>
          {picks.status === 'ok' && strikeDay && strike && (
            <StrikeCall s={strike} day={date ? dayLabel(`${date}T12:00:00Z`) : tr('thisDay')} tryHref={tryHref} />
          )}
          {picks.status === 'ok' && picks.data.picks.length > 0 && (
            <>
              {picks.data.picks.map((p) =>
                !p.is_kurts_pick ? null : arrive ? (
                  <ArriveKurtsPick key={p.id} pick={p} tz={picks.data.tz} by={by} strike={call === 'strike_unclear' ? strike : null} news={onPick(news, p)} onBook={setBooking} onHistory={setHist} />
                ) : (
                  <KurtsPick key={p.id} pick={p} tz={picks.data.tz} strike={call === 'strike_unclear' ? strike : null} news={onPick(news, p)} onBook={setBooking} onHistory={setHist} />
                ),
              )}
              {strike && !strikeDay && call !== 'strike_unclear' && <StrikeLine s={strike} tone="plain" />}
              {!hasKurts && !strikeDay && (
                <section className="flex items-start gap-3 rounded-[22px] bg-surface p-4 lg:gap-4 lg:p-6" aria-label={tr('noPick')}>
                  <Kurt width={56} className="mt-0.5 shrink-0" />
                  <span className="flex flex-col gap-1">
                    <span className="font-display text-[18px] font-bold leading-tight lg:text-[24px]">{tr('noPickHere')}</span>
                    <span className="text-[13px] leading-snug text-muted lg:text-[16px]">
                      {mixed
                        ? tr('noPickMixed')
                        : allNew && arrive
                        ? tr('noPickArriveNew')
                        : allNew && !similar
                        ? tr('noPickNoOdds')
                        : similar
                        ? tr('noPickSimilar')
                        : arrive
                        ? tx('noArrivalPick', by)
                        : lateNoSwitch
                          ? tr('theLikelyLateOnesHaveNoQuicker')
                          : tr('noneIsLateOftenEnoughTryAnother')}
                    </span>
                  </span>
                </section>
              )}
              {picks.data.picks.some((p) => p.odds?.no_odds) && (
                <p className="px-1 text-[13px] leading-snug lg:text-[15px]">{tr('noOddsChanges')}</p>
              )}
              <p className="px-1 text-[12px] leading-snug text-muted lg:text-[14px]">{tr('aDelayAlreadyPostedWhenYouBuy')}{' '}
                <button type="button" onClick={() => open('backtest')} className="-my-3 inline-flex min-h-[44px] items-center font-semibold text-accent-text underline">{tr('howGoodIsKurt')} </button>
              </p>
              {!arrive && (
                <label className="flex min-h-[44px] items-center gap-2 px-1 text-[13px] lg:text-[15px]">
                  <input type="checkbox" checked={earlier} onChange={(e) => setEarlier(e.target.checked)} className="size-4 accent-[#FD4F00]" />{tr('rideInsteadAlsoUpTo1H')} </label>
              )}
              <AddonCard />
            </>
          )}
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-3">
          {picks.status === 'loading' && <Loading label={tr('kurtIsLookingUpLateTrains')} />}
          {picks.status === 'error' &&
            (picks.error instanceof ApiError && picks.error.status === 429 ? (
              <Empty
                title={tr('kurtIsOutOfSearchesToday')}
                action={
                  <div className="flex flex-col gap-2">
                    <Link to="/late" className="btn-primary">{tr('seeWhatSLateNow')}</Link>
                    <Link to="/trips" className="btn-ghost">{tr('myTrips')}</Link>
                  </div>
                }
              >{tr('todaySSearchesAreUsedUpSaved')} </Empty>
            ) : (
              <ErrorState error={picks.error} retry={retry} />
            ))}
          {picks.status === 'ok' && picks.data.picks.length === 0 && (
            <Empty
              title={tr(picks.data.hidden ? 'noTripsToShow' : 'noLongDistanceTrainsFound')}
              action={<Link to={back} className="btn-ghost">{tr('tryAnotherDateOrStation')}</Link>}
            >{picks.data.hidden ? tx('hiddenTrips', picks.data.hidden) : tr('noIceIcOrEcAtThis')} </Empty>
          )}
          {picks.status === 'ok' && picks.data.picks.length > 0 && arrive && (
            <>
              {(
                [
                  [tr('lateStillWorks'), tx('arriveEvenLate', by), late],
                  [tr('onlyOnTime'), tx('arriveOnlyOnTime', by), onTime],
                ] as const
              ).map(([title, sub, list]) =>
                list.length === 0 ? null : (
                  <section key={title} className="flex flex-col gap-3" aria-label={title}>
                    <h2 className="mt-1 flex flex-col font-display text-[18px] font-bold lg:mt-0 lg:text-[26px]">
                      {title}
                      <span className="font-sans text-[13px] font-normal text-muted lg:text-[15px]">{sub}</span>
                    </h2>
                    {list.map((p) => (
                      <ArrivePick key={p.id} pick={p} tz={picks.data.tz} by={by} onBook={setBooking} onHistory={setHist} />
                    ))}
                  </section>
                ),
              )}
              {picks.data.note && <p className="px-1 text-[12px] text-muted lg:text-[14px]">{picks.data.note}</p>}
            </>
          )}
          {picks.status === 'ok' && picks.data.picks.length > 0 && !arrive && (
            <>
              {picks.data.picks.some((p) => !p.is_kurts_pick) && (
                <h2 className="mt-1 flex items-center gap-1 font-display text-[18px] font-bold lg:mt-0 lg:min-h-[60px] lg:text-[26px]">
                  {hasKurts ? tr('morePicks') : tr('allTrains')} <IconChevron size={16} className="rotate-90 text-muted lg:hidden" />
                </h2>
              )}
              {picks.data.picks.some((p) => !p.is_kurts_pick) && (
                <p className="-mt-2 text-[13px] text-muted lg:text-[15px]">{tr(mixed ? 'sortedByDeparture' : similar ? 'moreSnailsSimilar' : 'moreSnailsMoreOften20MinLate')}</p>
              )}
              {picks.data.picks
                .filter((p) => !p.is_kurts_pick)
                .map((p) => (
                  <CompactPick key={p.id} pick={p} tz={picks.data.tz} onBook={setBooking} onHistory={setHist} />
                ))}
              {picks.data.note && <p className="px-1 text-[12px] text-muted lg:text-[14px]">{picks.data.note}</p>}
            </>
          )}
          {!!res?.hidden && res.picks.length > 0 && <p className="px-1 text-[12px] text-muted lg:text-[14px]">{tx('hiddenTrips', res.hidden)}</p>}
          {/* Below the picks only once they are in, so nothing above jumps. */}
          {picks.status === 'ok' && (
            <div className="contents lg:mt-6 lg:block">
              <SignalsArea s={sig} loading={signals.status === 'loading'} date={date} shown={res && (res.picks.length > 0 || strikeDay) ? strike : null} />
            </div>
          )}
        </div>
      </div>
      {hist && <HistorySheet q={hist} onClose={() => setHist(null)} />}
      {booking && picks.status === 'ok' && <BookSheet pick={booking} tz={picks.data.tz} onClose={() => setBooking(null)} />}
    </>
  )
}
