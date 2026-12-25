import { tx, tr, useT } from '../i18n'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { HistoryQuery, Odds, Partner, Pick, SignalItem, Strike } from '../api'
import { partners } from '../core/picks'
import { historyOf } from './HistorySheet'
import { changesLabel, dateOnly, dayLabel, duration, hhmm, pct, pctNum, shortStation, weekdayPlural } from '../format'
import { Kurt, Snails } from './Kurt'
import { IconChevron, IconExternal } from './Icons'
import { NewsLine, StrikeLine, StrikeSource, TestTag } from './Signals'

export const hasOdds = (o: Odds | null): o is Odds & { p20: number } => !!o && o.basis !== 'none' && o.p20 !== null

// With a change, p20 is for the whole connection (a missed change counts) while late/n are the last train's own runs.
export function oddsLine(p: Pick) {
  const o = p.odds
  if (!hasOdds(o)) return tr(o?.no_odds ? 'noOddsWithChanges' : 'notEnoughHistoryForOdds')
  const days = weekdayPlural(o.weekday)
  const counts = o.late !== null && o.n !== null ? tx('pastRunCount', o.late, o.n, days) : null
  if (o.basis === 'estimate') {
    const last = p.legs[p.legs.length - 1]?.train ?? tr('lastTrain')
    return counts ? tx('missedConnectionCounts', last, counts) : tr('countsAMissedChangeAsLate')
  }
  return tx('lateCounts', counts ?? days)
}

// Odds from similar trains: the warning always shows, the details open.
function SimilarOdds({ odds: o, className }: { odds: Odds; className: string }) {
  const s = o.similar
  return (
    <details className={`group ${className}`}>
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
        <span className="flex flex-col">
          <span>{tr('similarLabel')}</span>
          <span className="font-normal">{o.change ? tr('countsAMissedChangeAsLate') : tx('similarRuns', o.n)}</span>
        </span>
        <IconChevron size={16} className="shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
      </summary>
      {s && (
        <p className="pb-1 pt-1.5 font-normal">
          {tr(s.started ? 'similarSince' : 'similarFrom')} {tx(o.change ? 'similarChangeDetail' : 'similarDetail', o.n)}{' '}
          {o.change && `${tx('similarChangeMiss', o.change.minutes, shortStation(o.change.at), pct(o.change.p_miss))} `}
          {s.mixed ? tx('similarMixed', dateOnly(s.from), dateOnly(s.to)) : tx('similarData', dateOnly(s.to))}
        </p>
      )}
    </details>
  )
}

// The odds line opens the runs behind it when the screen can show the history sheet.
export function OddsLine({ pick, onHistory, className = '' }: { pick: Pick; onHistory?: (q: HistoryQuery) => void; className?: string }) {
  useT()
  if (pick.odds?.basis === 'similar') return <SimilarOdds odds={pick.odds} className={className} />
  const q = onHistory && historyOf(pick)
  if (!q) return <p className={className}>{oddsLine(pick)}</p>
  return (
    <button type="button" onClick={() => onHistory(q)} className={`self-start text-left underline decoration-1 underline-offset-[3px] ${className}`}>
      {oddsLine(pick)}
    </button>
  )
}

const SOONER = () => tr('sameTicketAndYouGetThereSooner')
const EARLIER = () => tr('itLeavesBeforeYoursSoItOnly')

function rideLine(p: Pick, tz: string) {
  const r = p.ride_instead
  if (!r) return null
  return {
    times: `${hhmm(r.dep, tz)} → ${hhmm(r.arr, tz)}`,
    what: `${r.trains.join(' + ')}${r.changes === 0 ? tr('direct') : ` · ${changesLabel(r.changes)}`}`,
    earlier: r.dep < p.dep,
    changes: r.changes,
    partners: r.partners ?? [],
  }
}

// Names the train only when the trip has others.
export function PartnerNote({ partners, changes, className = '' }: { partners: Partner[]; changes: number; className?: string }) {
  useT()
  if (!partners.length) return null
  const names = partners.map(({ train, operator }) => (changes ? `${operator} (${train})` : operator))
  return <p className={`[overflow-wrap:anywhere] ${className}`}>{tx('partnerTrain', names.join(', '))}</p>
}

// Trains, changes and duration on one line: "ICE 650 · direct · 5 h 34 min".
export function meta(p: Pick) {
  return `${p.legs.map((l) => l.train).join(' + ')} · ${changesLabel(p.changes)} · ${duration(p.duration_min)}`
}

export function Actions({
  pick,
  onBook,
  tone,
}: {
  pick: Pick
  onBook: (p: Pick) => void
  tone: 'accent' | 'plain'
}) {
  useT()
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-2">
      <a href={pick.bahn_url} target="_blank" rel="noopener noreferrer" className="btn-primary on-ink">{tr('openOnBahnDe')} <IconExternal size={18} />
      </a>
      <button type="button" onClick={() => onBook(pick)} className={tone === 'accent' ? 'btn-light' : 'btn-ghost'}>{tr('iBookedThis')} </button>
    </div>
  )
}

// `strike`: a strike with unclear dates, shown as a warning on the pick.
export function KurtsPick({
  pick,
  tz,
  strike,
  news = [],
  onBook,
  onHistory,
}: {
  pick: Pick
  tz: string
  strike: Strike | null
  news?: SignalItem[]
  onBook: (p: Pick) => void
  onHistory?: (q: HistoryQuery) => void
}) {
  useT()
  const ride = rideLine(pick, tz)
  const o = pick.odds
  const has = hasOdds(o)
  return (
    <section className="on-accent relative flex flex-col gap-3 rounded-[22px] bg-accent p-4 lg:gap-4 lg:rounded-[28px] lg:p-6" aria-label={tr('kurtSPick')}>
      <div className="flex items-center justify-between">
        <span className="tag inline-flex items-center gap-1.5 rounded-md bg-ink px-2 py-1 text-page lg:!text-[13px]">
          <Kurt width={16} shell="#FD4F00" body="var(--color-page)" /> {tr('kurtSPick37')} </span>
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="mono text-[24px] font-bold leading-tight lg:text-[32px]">
            {hhmm(pick.dep, tz)} → {hhmm(pick.arr, tz)}
          </span>
          <span className="text-[13px] leading-snug lg:text-[16px]">{meta(pick)}</span>
          <PartnerNote partners={partners(pick.legs)} changes={pick.changes} className="text-[12px] leading-snug lg:text-[14px]" />
        </div>
        <div className="flex shrink-0 flex-col items-end">
          {has ? (
            <>
              <span className="mono text-[40px] font-bold leading-none lg:text-[68px]">{pctNum(o.p20)}%</span>
              <span className="max-w-[88px] text-right text-[12px] leading-tight lg:max-w-none lg:text-[15px] lg:font-semibold">{tr('chanceOf20MinLate')}</span>
            </>
          ) : (
            <span className="text-[13px] font-semibold">{tr('noOddsYet')}</span>
          )}
        </div>
      </div>
      <OddsLine pick={pick} onHistory={onHistory} className="-mt-1 text-[13px] font-semibold lg:text-[16px] lg:leading-snug" />
      {o?.basis === 'similar' && (
        <p className="-mt-1 text-[13px] leading-snug lg:text-[16px]">
          {tr('similarPick')}{pick.odds_tie && ` ${tr('similarTie')}`}
        </p>
      )}
      {strike && <StrikeLine s={strike} tone="card" />}
      {!strike && news.length > 0 && <NewsLine items={news} />}
      {ride ? (
        <div className="flex flex-col gap-0.5 rounded-xl bg-page p-3 lg:gap-1 lg:rounded-2xl lg:p-4">
          <span className="tag text-accent-text lg:!text-[13px]">{tr('ifYoursIs20MinLateTake')}</span>
          <span className="mono text-[20px] font-bold leading-tight lg:text-[28px]">{ride.times}</span>
          <span className="text-[13px] font-semibold lg:text-[16px]">{ride.what}</span>
          <span className="text-[12px] lg:text-[14px]">{ride.earlier ? EARLIER() : SOONER()}</span>
          <PartnerNote partners={ride.partners} changes={ride.changes} className="text-[12px] lg:text-[14px]" />
        </div>
      ) : null}
      <Actions pick={pick} onBook={onBook} tone="accent" />
    </section>
  )
}

export function CompactPick({
  pick,
  tz,
  onBook,
  onHistory,
}: {
  pick: Pick
  tz: string
  onBook: (p: Pick) => void
  onHistory?: (q: HistoryQuery) => void
}) {
  useT()
  const [open, setOpen] = useState(false)
  const ride = rideLine(pick, tz)
  const o = pick.odds
  const dead = pick.already_posted
  return (
    <article className={`rounded-2xl border ${open ? 'border-ink' : 'border-line'} bg-page`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-[64px] w-full flex-col gap-1 px-3.5 py-3 text-left lg:min-h-[78px] lg:px-5 lg:py-3.5"
      >
        <span className="flex w-full items-center justify-between gap-2">
          <span className={`mono whitespace-nowrap text-[17px] font-bold lg:text-[22px] ${dead ? 'text-muted line-through' : ''}`}>
            {hhmm(pick.dep, tz)} → {hhmm(pick.arr, tz)}
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {!dead && hasOdds(o) && (
              <span
                className="flex items-center gap-1.5 rounded-full bg-tint py-1 pl-2 pr-2.5"
                role="img"
                aria-label={tx('lateChancePick', pct(o.p20))}
              >
                <span className="hidden min-[360px]:inline-flex"><Snails p20={o.p20} /></span>
                <span className="mono text-[14px] font-bold lg:text-[19px]">{pctNum(o.p20)}%</span>
              </span>
            )}
            <IconChevron size={18} className={`text-muted transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-snug text-muted lg:text-[15px]">
          <span>
            {dead
              ? tr('alreadyPostedDoesNotCount')
              : !hasOdds(o)
                ? tx(o?.no_odds ? 'noOddsDuration' : 'thinHistoryDuration', changesLabel(pick.changes))
                : ride
                  ? tx('rideInstead', ride.times)
                  : tx('noBackup', meta(pick))}
          </span>
          {!open && !dead && o?.basis === 'similar' && <span>{tr('similarLabel')}</span>}
          {!open && (partners(pick.legs).length > 0 || !!ride?.partners.length) && <span>{tr('ticketValidityNotChecked')}</span>}
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 border-t border-line px-3.5 pb-3.5 pt-3 lg:px-5 lg:pb-5">
          <div className="flex flex-col text-[13px] leading-snug lg:text-[15px]">
            <OddsLine pick={pick} onHistory={onHistory} className="font-semibold" />
            <p className="text-muted">{meta(pick)}</p>
            <PartnerNote partners={partners(pick.legs)} changes={pick.changes} className="text-muted" />
          </div>
          {ride && (
            <div className="rounded-xl bg-surface p-3">
              <span className="tag text-accent-text">{tr('ifYoursIs20MinLateTake')}</span>
              <p className="mono text-[16px] font-bold lg:text-[20px]">{ride.times}</p>
              <p className="text-[13px] font-semibold lg:text-[15px]">{ride.what}</p>
              <p className="text-[12px] lg:text-[14px]">{ride.earlier ? EARLIER() : SOONER()}</p>
              <PartnerNote partners={ride.partners} changes={ride.changes} className="text-[12px] lg:text-[14px]" />
            </div>
          )}
          <Actions pick={pick} onBook={onBook} tone="plain" />
        </div>
      )}
    </article>
  )
}

// Kurt's call when an announced strike covers the travel day: no pick, the reason, the source, another day.
export function StrikeCall({ s, day, tryHref }: { s: Strike; day: string; tryHref: string | null }) {
  useT()
  return (
    <section className="on-ink flex flex-col gap-3 rounded-[22px] bg-ink p-4 text-page lg:gap-4 lg:rounded-[28px] lg:p-6" aria-label={tr('kurtSCall')}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="tag inline-flex items-center gap-1.5 rounded-md bg-accent px-2 py-1 text-page lg:!text-[13px]">
          <Kurt width={16} shell="#FFFFFF" body="#14161A" /> {tr('kurtSCallStrikeDay')} </span>
        {s.test && <TestTag className="lg:!text-[13px]" />}
      </div>
      <div className="flex items-start gap-3 lg:gap-4">
        <Kurt width={56} shell="#FD4F00" body="var(--color-page)" className="mt-1 shrink-0" />
        <span className="flex min-w-0 flex-col gap-1.5">
          <span className="font-display text-[22px] font-bold leading-tight lg:text-[30px]">{tr('noPickFor')} {day}</span>
          <span className="text-[14px] leading-snug lg:text-[17px]">{s.note}</span>
        </span>
      </div>
      <div className="flex flex-col gap-0.5 rounded-xl bg-page/10 p-3 lg:rounded-2xl lg:p-4">
        <span className="tag opacity-70 lg:!text-[13px]">{tr('source')}</span>
        <span className="text-[14px] font-semibold leading-snug lg:text-[17px]">{s.title}</span>
        <StrikeSource s={s} when className="mt-1 text-[12px] opacity-80 lg:text-[14px]" />
      </div>
      {tryHref && s.try_date && (
        <Link to={tryHref} className="btn-light !bg-page">{tr('try')} {dayLabel(`${s.try_date}T12:00:00Z`)}
        </Link>
      )}
    </section>
  )
}
