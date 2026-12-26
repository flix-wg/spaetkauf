import { useRef, useState } from 'react'
import { shortStation } from '../format'
import { tr, tx, useT } from '../i18n'
import { clearRecent, recentRoutes, type Route } from '../recent'

const EXAMPLES = [['Hamburg Hbf', 'München Hbf'], ['Berlin Hbf', 'Köln Hbf'], ['Frankfurt(Main)Hbf', 'Hannover Hbf']]
  .map(([from, to]) => ({ from: { id: '', name: from }, to: { id: '', name: to } }))

// Examples until the first search, then the visitor's own. An example has no station id yet.
export function RouteCards({ onPick }: { onPick: (route: Route) => void }) {
  useT()
  const [own, setOwn] = useState(recentRoutes)
  const [cleared, setCleared] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const recent = own.length > 0
  return (
    // index.html hides this block for returning visitors until the app shows their own routes.
    <section id="routes" aria-labelledby="routes-title" className="lg:mt-[calc(8*var(--s))] xl:mt-[calc(14*var(--s))]">
      <div className="flex min-h-7 items-center justify-between text-[13px] font-semibold text-muted lg:min-h-11 lg:justify-center lg:gap-3.5 lg:fs-14">
        <h2 id="routes-title" ref={heading} tabIndex={-1}>{tr(recent ? 'recentRoutes' : 'exampleRoutes')}</h2>
        {recent && (
          <button
            type="button"
            aria-label={`${tr('recentRoutes')}: ${tr('clearRecent')}`}
            onClick={() => {
              clearRecent()
              setOwn([])
              setCleared(true)
              heading.current?.focus()
            }}
            className="-my-2 min-h-11 min-w-11 px-0.5 text-ink underline underline-offset-[3px] lg:my-0"
          >
            {tr('clearRecent')}
          </button>
        )}
      </div>
      <ul data-own={recent || undefined} className="grid grid-cols-3 gap-2 max-[359px]:grid-cols-2 data-own:grid-cols-2 lg:flex lg:justify-center xl:gap-3">
        {(recent ? own : EXAMPLES).map((route, i) => {
          const { from, to } = route
          return (
            <li key={`${from.name}|${to.name}`} className="grid lg:min-w-[140px] xl:min-w-[calc(176*var(--s))]">
              <button
                type="button"
                data-early={`route-${i}`}
                aria-label={tx('fromTo', shortStation(from.name), shortStation(to.name))}
                title={tx('fromTo', from.name, to.name)}
                onClick={() => onPick(route)}
                className="flex min-h-16 min-w-0 flex-col justify-center gap-1 rounded-xl border-[1.5px] border-transparent bg-surface py-[9px] pl-[11px] pr-2 text-left text-[14px] font-semibold leading-5 hover:border-ink lg:py-[calc(11*var(--s))] lg:pl-[calc(16*var(--s))] lg:pr-[calc(20*var(--s))] lg:fs-16 lg:leading-[calc(23*var(--s))]"
              >
                {[from, to].map(({ name }, end) => <span key={end} className="stop"><span>{shortStation(name)}</span></span>)}
              </button>
            </li>
          )
        })}
      </ul>
      <p role="status" className="sr-only">{cleared && tr('recentCleared')}</p>
    </section>
  )
}
