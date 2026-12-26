import { tx, tr, useT } from '../i18n'
import { useId, useState, type ReactNode } from 'react'
import type { Odds, Partner, Pick, SignalItem } from '../api'
import { partners } from '../core/picks'
import { ARRIVE_SPARE_MIN, PICK_MIN_P20 } from '../core/rules'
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
const partnerNotes = (list: Partner[]) => list.map(({ train, operator }) => <p key={train}>{tx('partnerTrain', train, operator)}</p>)

function Backup({ pick, tz }: { pick: Pick; tz: string }) {
  const ride = pick.ride_instead
  return ride && (
    <div className="text-[14px] leading-snug lg:fs-15">
      <p className="text-[16px] font-semibold lg:fs-16">{tr('ifLateTake')}</p>
      <p className="mono whitespace-nowrap text-[21px] font-bold leading-snug lg:fs-24">{times(ride, tz)}</p>
      <p>{list(ride.trains)}, {changesLabel(ride.changes)}</p>
      {ride.dep < pick.dep && <p>{tr('backupLeavesFirst')}</p>}
      {partnerNotes(ride.partners ?? [])}
    </div>
  )
}

const missNote = (o: Odds | null) => o?.change && tx('missRisk', percent(o.change.p_miss), shortStation(o.change.at))
const basis = (o: Odds | null) => o?.n != null && tx('basedOn', o.change ? `${o.n}+` : o.n)

function BookLink({ pick, className = '' }: { pick: Pick; className?: string }) {
  return (
    <a href={pick.bahn_url} target="_blank" rel="noopener noreferrer" className={`btn-primary !min-h-[52px] w-full ${className}`}>
      {tr('openOnBahnDe')} <IconExternal size={18} />
    </a>
  )
}

const TEXT_BUTTON = 'min-h-[48px] text-[15px] font-semibold underline underline-offset-[3px] lg:fs-15'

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
    missNote(o),
    basis(o),
    pick.odds_tie && tr('sameChance'),
    !pick.ride_instead && tr('noQuickerTrain'),
    <button type="button" onClick={() => open('backtest')} className="-my-2 min-h-[44px] font-semibold underline underline-offset-[3px]">{tr('howGoodIsKurt')}</button>,
  ]
  return (
    <ul id={id} className="mb-3 flex flex-col gap-2 text-[14px] leading-snug lg:fs-15">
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
      <h2 id={`${id}-title`} className="pr-[70px] font-display text-[22px] font-bold leading-[1.15] lg:fs-26">
        {tr(Math.round(p20 * 100) < PICK_MIN_P20 * 100 ? 'bestBetOnTime' : ride ? 'bookThisOne' : 'bestBetNoBackup')}
      </h2>
      <p className="mono mt-3.5 whitespace-nowrap text-[27px] font-bold leading-[1.15] tracking-[-0.02em] lg:fs-34">{times(pick, tz)}</p>
      <p className="mt-0.5 text-[14px] lg:fs-16">{legsLine(pick.legs)}</p>
      <p className="mb-3.5 mt-2.5 font-semibold lg:fs-18">{tx('aboutChance', percent(p20))}</p>
      {pick.spare_min !== undefined && <p className="-mt-2.5 mb-3.5 text-[14px] lg:fs-16">{tx('evenLate', pick.spare_min >= 60 ? 60 : 20, by)}</p>}
      {ride && <div className="mb-3 rounded-[14px] bg-white px-3.5 py-3"><Backup pick={pick} tz={tz} /></div>}
      <div className="mb-3 flex flex-col gap-1 text-[14px] leading-snug lg:fs-15">{partnerNotes(partners(pick.legs))}<p>{tr('onlyDelayAfterBuying')}</p></div>
      <BookLink pick={pick} />
      <div className="flex flex-wrap justify-between gap-x-4">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setTapped(!open)} className={TEXT_BUTTON}>{tr('whyThisTrain')}</button>
        <button type="button" onClick={() => onBook(pick)} className={TEXT_BUTTON}>{tr('iBookedIt')}</button>
      </div>
      {open && <Why pick={pick} news={news} id={id} />}
    </section>
  )
}

// Why this train isn't Kurt's tip, if its number alone doesn't say so.
function whyNot(p: Pick, tip?: Pick) {
  if (p.already_posted) return tr(p.cancelled ? 'isCancelled' : 'alreadyLate')
  if (!hasOdds(p.odds)) return
  const need = ARRIVE_SPARE_MIN.find((min) => (tip?.spare_min ?? 0) >= min) ?? ARRIVE_SPARE_MIN.at(-1)!
  if (p.spare_min !== undefined && p.spare_min < need) return tx('onlySpare', p.spare_min)
  if (tip?.ride_instead && !p.ride_instead && p.odds.p20 > (tip.odds?.p20 ?? 0)) return tr('noBackup')
}

export function TrainRow({ pick, tip, tz, onBook }: { pick: Pick; tip?: Pick; tz: string; onBook: (p: Pick) => void }) {
  useT()
  const id = useId()
  const [open, setOpen] = useState(false)
  const ride = pick.ride_instead
  const late = pick.already_posted
  const reason = whyNot(pick, tip)
  const row = (
    <>
      <span className="min-w-0">
        <span className="mono block whitespace-nowrap text-[17px] font-bold lg:fs-19">{times(pick, tz)}</span>
        <span className="block text-[13px] leading-snug text-muted lg:fs-14">{legsLine(pick.legs)}{reason && <>, <b className="whitespace-nowrap">{reason}</b></>}</span>
      </span>
      {!late && (hasOdds(pick.odds)
        ? <span className="mono shrink-0 text-[17px] font-bold lg:fs-19">{percent(pick.odds.p20)}</span>
        : <span className="shrink-0 text-[13px] text-muted lg:fs-15">{tr('noNumber')}</span>)}
    </>
  )
  const layout = 'flex min-h-[58px] w-full items-center justify-between gap-3 py-2 text-left'
  if (late) return <li className={`${layout} border-b border-line text-muted`}>{row}</li>
  return (
    <li className="border-b border-line">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={layout}>{row}</button>
      {open && (
        <div id={id} className="flex flex-col gap-2 pb-3 text-[14px] leading-snug [overflow-wrap:anywhere] lg:fs-15">
          {!hasOdds(pick.odds) && <p>{noNumber(pick)}</p>}
          {ride ? <Backup pick={pick} tz={tz} /> : <p>{tr('noQuickerTrain')}</p>}
          {partnerNotes(partners(pick.legs))}
          {[missNote(pick.odds), basis(pick.odds), tr('onlyDelayAfterBuying')].map((s) => s && <p key={s}>{s}</p>)}
          <BookLink pick={pick} className="lg:w-fit" />
          <button type="button" onClick={() => onBook(pick)} className={`self-start ${TEXT_BUTTON}`}>{tr('iBookedIt')}</button>
        </div>
      )}
    </li>
  )
}
