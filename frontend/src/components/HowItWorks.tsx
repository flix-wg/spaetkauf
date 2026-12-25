import { tr, useT } from '../i18n'

const STEPS = () => [
  tr('searchYourRouteKurtShowsHowOften'),
  tr('bookTheCheapestTicketBoundToThat'),
  tr('kurtWatchesItLiveAndTellsYou'),
]

// Checked against bahn.de/fahrgastrechte on 2026-11-14 (national trips).
const RULES = () => [
  [tr('20Min'), tr('yourSaverTicketIsValidOnOther')],
  [tr('60Min'), tr('25OfTheFareBackKnownBefore')],
  [tr('120Min'), tr('50OfTheFareBack')],
]

export function HowItWorks() {
  useT()
  return (
    <>
      <ol className="flex flex-col gap-3">
        {STEPS().map((t, i) => (
          <li key={i} className="flex gap-3 font-semibold">
            <span className="mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-page">{i + 1}</span>
            <span className="pt-0.5">{t}</span>
          </li>
        ))}
      </ol>
      <p className="text-muted">{tr('skipTheFlexpreisItCostsMoreAnd')}</p>
      <h3 className="mt-2 font-display text-[18px] font-bold lg:text-[20px]">{tr('whatADelayGetsYou')}</h3>
      <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line">
        {RULES().map(([d, what]) => (
          <li key={d} className="flex items-baseline gap-3 px-3 py-2">
            <span className="mono w-[64px] shrink-0 whitespace-nowrap text-[13px] font-bold text-accent-text">{d}</span>
            <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{what}</span>
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-muted lg:text-[14px]">{tr('lateMeansExpectedOrActualAtYour')}{tr('amountsUnder4AreNotPaidNo')}</p>
    </>
  )
}
