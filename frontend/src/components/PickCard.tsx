import { tx, tr, useT } from '../i18n'
import { useId, useState, type ReactNode } from 'react'
import type { Odds, Pick, SignalItem } from '../api'
import { partners } from '../core/picks'
import { PICK_MIN_P20 } from '../core/rules'
import { changesLabel, hhmm, legsLine, list, percent, shortStation } from '../format'
import { useSetting } from '../settings'
import { useSheet } from '../sheets'
import { IconExternal } from './Icons'
import { Kurt } from './Kurt'
import { tidy } from './Signals'

export const hasOdds = (o: Odds | null): o is Odds & { p20: number } => !!o && o.basis !== 'none' && o.p20 !== null

const times = (t: { dep: string; arr: string }, tz: string) => `${hhmm(t.dep, tz)} → ${hhmm(t.arr, tz)}`

export const noNumber = (p: Pick) =>
  tr(!p.odds?.no_odds ? 'tooFewRuns' : p.changes > 1 ? 'onlyOneChange' : 'onlyLongDistanceChange')

// What to know before relying on another operator's train or on a backup that leaves first.
function cautions(p: Pick) {
  const backup = p.ride_instead
  return [
    backup && backup.dep < p.dep && tr('backupLeavesFirst'),
    ...[...partners(p.legs), ...(backup?.partners ?? [])].map(({ train, operator }) => tx('partnerTrain', train, operator)),
  ].filter((s) => typeof s === 'string')
}

function BookLink({ pick }: { pick: Pick }) {
  return (
    <a href={pick.bahn_url} target="_blank" rel="noopener noreferrer" className="btn-primary !min-h-[52px] w-full">
      {tr('openOnBahnDe')} <IconExternal size={18} />
    </a>
  )
}

const TEXT_BUTTON = 'min-h-[48px] text-[15px] font-semibold underline underline-offset-[3px]'

function Why({ pick, news, id }: { pick: Pick; news: SignalItem[]; id: string }) {
  const { open } = useSheet()
  const o = pick.odds
  const [first] = news
  const items: ReactNode[] = [
    first && (
      <>
        {tidy(first.reason)}{' '}
        <a href={first.url} target="_blank" rel="noopener noreferrer" className="-my-3 inline-flex min-h-[44px] items-center font-semibold underline">{first.source}</a>
      </>
    ),
    o?.change && tx('missRisk', percent(o.change.p_miss), shortStation(o.change.at)),
    o?.n != null && tx('basedOn', o.change ? `${o.n}+` : o.n),
    pick.odds_tie && tr('sameChance'),
    !pick.ride_instead && tr('noQuickerTrain'),
    ...cautions(pick),
    tr('onlyDelayAfterBuying'),
    <button type="button" onClick={() => open('backtest')} className="-my-2 min-h-[44px] font-semibold underline underline-offset-[3px]">{tr('howGoodIsKurt')}</button>,
  ]
  return (
    <ul id={id} className="mb-3 flex flex-col gap-2 text-[14px] leading-snug lg:text-[15px]">
      {items.map((item, i) => item && <li key={i} className="border-t border-[#14161a]/25 pt-2 [overflow-wrap:anywhere]">{item}</li>)}
    </ul>
  )
}

export function KurtsPick({ pick, tz, by, news, onBook }: {
  pick: Pick; tz: string; by: string; news: SignalItem[]; onBook: (p: Pick) => void
}) {
  useT()
  const id = useId()
  const details = useSetting('details')
  const [tapped, setTapped] = useState<boolean | null>(null)
  const open = tapped ?? details
  const p20 = pick.odds?.p20 ?? 0
  const ride = pick.ride_instead
  return (
    <section className="on-accent relative rounded-[22px] bg-accent px-4 pb-1.5 pt-[18px] lg:rounded-[28px] lg:px-6 lg:pb-3 lg:pt-6" aria-labelledby={`${id}-title`}>
      <Kurt width={54} shell="#FFFFFF" body="#14161A" glint="#FFFFFF" className="absolute right-4 top-3.5 lg:right-6 lg:top-5" />
      <h2 id={`${id}-title`} className="pr-[70px] font-display text-[22px] font-bold leading-[1.15] lg:text-[26px]">
        {tr(p20 < PICK_MIN_P20 ? 'bestBetOnTime' : ride ? 'bookThisOne' : 'bestBetNoBackup')}
      </h2>
      <p className="mono mt-3.5 whitespace-nowrap text-[27px] font-bold leading-[1.15] tracking-[-0.02em] lg:text-[34px]">{times(pick, tz)}</p>
      <p className="mt-0.5 text-[14px] lg:text-[16px]">{legsLine(pick.legs)}</p>
      <p className="mb-3.5 mt-2.5 font-semibold lg:text-[18px]">{tx('aboutChance', percent(p20))}</p>
      {pick.spare_min !== undefined && <p className="-mt-2.5 mb-3.5 text-[14px] lg:text-[16px]">{tx('evenLate', pick.spare_min >= 60 ? 60 : 20, by)}</p>}
      {ride && (
        <div className="mb-3 rounded-[14px] bg-white px-3.5 py-3">
          <p className="font-semibold">{tr('ifLateTake')}</p>
          <p className="mono whitespace-nowrap text-[21px] font-bold leading-snug lg:text-[24px]">{times(ride, tz)}</p>
          <p className="text-[14px]">{list(ride.trains)}, {changesLabel(ride.changes)}</p>
        </div>
      )}
      <BookLink pick={pick} />
      <div className="flex flex-wrap justify-between gap-x-4">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setTapped(!open)} className={TEXT_BUTTON}>{tr('whyThisTrain')}</button>
        <button type="button" onClick={() => onBook(pick)} className={TEXT_BUTTON}>{tr('iBookedIt')}</button>
      </div>
      {open && <Why pick={pick} news={news} id={id} />}
    </section>
  )
}

// `tip` is Kurt's pick: a likelier train that lost to it only for want of a backup says so.
export function TrainRow({ pick, tip, tz, onBook }: { pick: Pick; tip?: Pick; tz: string; onBook: (p: Pick) => void }) {
  useT()
  const id = useId()
  const [open, setOpen] = useState(false)
  const ride = pick.ride_instead
  const late = pick.already_posted
  const passedOver = tip?.ride_instead && !ride && (pick.odds?.p20 ?? 0) > (tip.odds?.p20 ?? 0)
  const row = (
    <>
      <span className="min-w-0">
        <span className="mono block whitespace-nowrap text-[17px] font-bold lg:text-[19px]">{times(pick, tz)}</span>
        <span className="block text-[13px] leading-snug text-muted lg:text-[14px]">{late ? tr('alreadyLate') : legsLine(pick.legs)}{!late && passedOver && <>, <b className="whitespace-nowrap">{tr('noBackup')}</b></>}</span>
      </span>
      {!late && (hasOdds(pick.odds)
        ? <span className="mono shrink-0 text-[17px] font-bold lg:text-[19px]">{percent(pick.odds.p20)}</span>
        : <span className="shrink-0 text-[13px] text-muted">{tr('noNumber')}</span>)}
    </>
  )
  const layout = 'flex min-h-[58px] w-full items-center justify-between gap-3 py-2 text-left'
  if (late) return <li className={`${layout} border-b border-line text-muted`}>{row}</li>
  return (
    <li className="border-b border-line">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={layout}>{row}</button>
      {open && (
        <div id={id} className="flex flex-col gap-2 pb-3 text-[14px] leading-snug [overflow-wrap:anywhere] lg:text-[15px]">
          {!hasOdds(pick.odds) && <p>{noNumber(pick)}</p>}
          <p>{ride ? <>{tr('ifLateTake')} <b className="whitespace-nowrap">{times(ride, tz)}</b>, {list(ride.trains)}, {changesLabel(ride.changes)}.</> : tr('noQuickerTrain')}</p>
          {cautions(pick).map((s) => <p key={s}>{s}</p>)}
          <BookLink pick={pick} />
          <button type="button" onClick={() => onBook(pick)} className={`self-start ${TEXT_BUTTON}`}>{tr('iBookedIt')}</button>
        </div>
      )}
    </li>
  )
}
