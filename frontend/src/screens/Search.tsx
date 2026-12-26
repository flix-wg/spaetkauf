import { tr, useT } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, type Station } from '../api'
import { IconSearch, IconSwap } from '../components/Icons'
import { Kurt } from '../components/Kurt'
import { RouteCards } from '../components/RouteCards'
import { useSheet } from '../sheets'
import { useDebounced } from '../hooks'
import { nowHHMM, todayISO } from '../format'
import { addRecent, type Route } from '../recent'
import { Faq, LangHint } from '../components/Faq'
import { COPY } from '../site'

interface Field {
  text: string
  station: Station | null
}

const LABEL = 'mb-1 block text-[13px] font-semibold text-muted lg:mb-0 lg:flex lg:h-(--lab) lg:items-center lg:pb-2 lg:fs-14'
const WHEN = 'h-[52px] w-full min-w-0 rounded-xl border-[1.5px] border-line bg-page px-3 text-[16px] font-semibold focus:border-ink max-[359px]:px-2 lg:h-(--h) lg:border-field lg:focus:border-ink lg:fs-16 xl:max-[87.5rem]:px-2.5'

function StationField({
  label,
  field,
  onChange,
  error,
  inset,
}: {
  label: string
  field: Field
  onChange: (f: Field) => void
  error?: string
  inset: string
}) {
  useT()
  const [list, setList] = useState<Station[] | null>(null)
  const [active, setActive] = useState(-1)
  const [focus, setFocus] = useState(false)
  const q = useDebounced(field.text, 200)
  const id = useRef(`st-${label}`).current
  useEffect(() => {
    setActive(-1)
    if (!focus || field.station || q.trim().length < 2) return setList(null)
    let live = true
    api.stations(q.trim()).then(
      (r) => live && setList(r),
      () => live && setList(null),
    )
    return () => {
      live = false
    }
  }, [q, focus, field.station])

  return (
    <div className="relative min-w-0">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        value={field.text}
        title={field.text}
        autoComplete="off"
        autoCapitalize="words"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        placeholder={label === tr('from') ? tr('hamburgExample') : tr('munichExample')}
        onFocus={() => setFocus(true)}
        onBlur={() => setTimeout(() => setFocus(false), 150)}
        onChange={(e) => {
          setActive(-1)
          setList(null)
          onChange({ text: e.target.value, station: null })
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setList(null)
            setActive(-1)
          } else if (focus && list?.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault()
            const next = e.key === 'ArrowDown'
              ? (active + 1) % list.length
              : (active < 0 ? list.length - 1 : (active - 1 + list.length) % list.length)
            setActive(next)
            document.getElementById(`${id}-option-${next}`)?.scrollIntoView({ block: 'nearest' })
          } else if (e.key === 'Enter' && focus && list && active >= 0) {
            e.preventDefault()
            const station = list[active]
            onChange({ text: station.name, station })
            setList(null)
            setActive(-1)
          }
        }}
        role="combobox"
        aria-expanded={focus && !!list}
        aria-autocomplete="list"
        aria-activedescendant={focus && list && active >= 0 ? `${id}-option-${active}` : undefined}
        aria-controls={`${id}-list`}
        aria-invalid={!!error}
        className={`h-[52px] w-full text-ellipsis rounded-xl border-[1.5px] bg-page pl-4 pr-14 text-[17px] font-semibold focus:border-ink lg:h-(--h) lg:placeholder:font-medium lg:placeholder:text-muted lg:fs-17 xl:max-[87.5rem]:text-[16px] ${inset} ${error ? 'border-accent-text' : 'border-line lg:border-field lg:focus:border-ink'}`}
      />
      {error && <p className="mt-1 text-[13px] text-accent-text lg:absolute lg:top-full lg:mt-0 lg:text-[14px]" role="alert">{error}</p>}
      {focus && list && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-[240px] overflow-auto rounded-xl border border-ink bg-page shadow-lg"
        >
          {list.length === 0 ? (
            <li className="px-4 py-3 text-[14px] text-muted">{tr('nothingFoundKeepTypingOrTryAnother')}</li>
          ) : (
            list.map((s, i) => (
              <li key={s.id} id={`${id}-option-${i}`} role="option" aria-selected={active === i}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange({ text: s.name, station: s })
                    setList(null)
                  }}
                  className={`flex min-h-[48px] w-full items-center px-4 text-left text-[16px] hover:bg-surface ${active === i ? 'bg-surface outline outline-2 outline-inset outline-ink' : ''}`}
                >
                  {s.name}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}

export function Search() {
  const { lang } = useT()
  const nav = useNavigate()
  const { open } = useSheet()
  const [sp] = useSearchParams()
  const [from, setFrom] = useState<Field>({ text: sp.get('fn') ?? '', station: null })
  const [to, setTo] = useState<Field>({ text: sp.get('tn') ?? '', station: null })
  const [date, setDate] = useState(sp.get('date') ?? todayISO())
  const [time, setTime] = useState(sp.get('time') ?? nowHHMM())
  const [mode, setMode] = useState<'depart' | 'arrive'>(sp.get('mode') === 'arrive' ? 'arrive' : 'depart')
  const [errs, setErrs] = useState<{ from?: string; to?: string }>({})
  const [busy, setBusy] = useState(false)

  const start = from.station?.name
  useEffect(() => {
    if (start) api.warm(start)
  }, [start])

  async function resolve(f: Field, who: 'from' | 'to') {
    if (f.station) return f.station
    const t = f.text.trim()
    if (!t) return who === 'from' ? Promise.reject(tr('whereDoYouStart')) : Promise.reject(tr('whereAreYouGoing'))
    const r = await api.stations(t).catch(() => [])
    const typed = t.toLowerCase()
    const exact = r[0]?.name.toLowerCase().startsWith(typed) ? r[0] : r.find((s) => s.name.toLowerCase() === typed) ?? r[0]
    if (!exact) throw tr('kurtDoesNotKnowThatStation')
    return exact
  }

  async function search(from: Field, to: Field, date: string, time: string, mode: string) {
    if (busy) return
    setBusy(true)
    const [a, b] = await Promise.allSettled([resolve(from, 'from'), resolve(to, 'to')])
    const next = {
      from: a.status === 'rejected' ? String(a.reason) : undefined,
      to: b.status === 'rejected' ? String(b.reason) : undefined,
    }
    setErrs(next)
    setBusy(false)
    if (a.status !== 'fulfilled' || b.status !== 'fulfilled') return
    setFrom({ text: a.value.name, station: a.value })
    setTo({ text: b.value.name, station: b.value })
    addRecent(a.value.name, b.value.name)
    const p = new URLSearchParams({ from: a.value.id, to: b.value.id, fn: a.value.name, tn: b.value.name, date, time })
    if (mode === 'arrive') p.set('mode', 'arrive')
    const path = `/picks?${p}`
    try {
      sessionStorage.setItem('spaetkauf.lastSearch', path)
    } catch {
      /* ignore */
    }
    nav(path)
  }

  // A route is searched at once, for trains from now on.
  function pickRoute(route: Route) {
    if (busy) return
    const [a, b] = [route.from, route.to].map((text) => ({ text, station: null }))
    const [today, now] = [todayISO(), nowHHMM()]
    setFrom(a)
    setTo(b)
    setDate(today)
    setTime(now)
    setMode('depart')
    void search(a, b, today, now, 'depart')
  }

  return (
    <>
      <LangHint />
      <div className="flex flex-col gap-4 px-5 pb-8 pt-4 lg:shrink-0 lg:grow lg:on-axis lg:gap-0 lg:pb-1 lg:before:flex-[5] lg:after:flex-[6] xl:pb-3 xl:pt-6">
        <div className="flex items-start justify-between gap-3 lg:justify-center">
          <h1 className="text-balance font-display text-[26px] font-bold leading-[1.15] lg:text-center lg:fs-42 lg:leading-[1.1] lg:tracking-[-0.01em] xl:fs-50">{tr('homeTitle')}</h1>
          <Kurt width={64} className="shrink-0 lg:!hidden" />
        </div>
        <p className="-mt-2 leading-snug lg:mx-auto lg:mt-[calc(14*var(--s))] lg:w-[calc(660*var(--s))] lg:text-balance lg:text-center lg:fs-18 lg:leading-[1.45]">{tr('homeWhat')}</p>
        <search>
          {/* Desktop: one line, or two below 1280 px. --h is the height of a field, --lab of the row of labels above it. */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void search(from, to, date, time, mode)
            }}
            className="flex flex-col gap-3 [--h:calc(56*var(--s))] [--lab:40px] lg:mt-[18px] lg:grid lg:grid-cols-[1fr_210px] lg:gap-y-0 xl:mt-[calc(34*var(--s))] xl:grid-cols-[minmax(0,1fr)_auto_auto] xl:gap-x-[calc(12*var(--s))]"
          >
            <div className="relative flex flex-col gap-3 lg:max-xl:col-span-2 lg:max-xl:[--lab:32px] lg:grid lg:grid-cols-2 lg:pb-6">
              <StationField label={tr('from')} field={from} onChange={setFrom} error={errs.from} inset="lg:pr-[30px]" />
              <StationField label={tr('to335')} field={to} onChange={setTo} error={errs.to} inset="lg:pl-[30px] lg:pr-4" />
              <button
                type="button"
                aria-label={tr('swapFromAndTo')}
                onClick={() => {
                  setFrom(to)
                  setTo(from)
                }}
                className="absolute right-3 top-[58px] flex h-11 w-11 items-center justify-center rounded-full border border-line bg-page text-muted hover:bg-surface lg:left-[calc(50%-22px)] lg:right-auto lg:top-[calc(var(--lab)+var(--h)/2-22px)] lg:border-field lg:text-ink"
              >
                <IconSwap size={20} className="rotate-90 lg:rotate-none" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:content-start lg:gap-y-0 xl:grid-cols-[calc(154*var(--s))_calc(128*var(--s))] xl:gap-x-[calc(12*var(--s))] xl:max-[87.5rem]:grid-cols-[146px_118px]">
              <div role="radiogroup" aria-label={tr('theTimeIsWhenYou')} className="col-span-2 grid grid-cols-2 gap-1 rounded-xl bg-surface p-1 lg:mb-1.5 lg:h-[34px] lg:gap-0.5 lg:rounded-[10px] lg:p-[3px]">
                {(['depart', 'arrive'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    onClick={() => setMode(m)}
                    className={`relative min-h-[44px] rounded-lg text-[15px] font-semibold lg:min-h-7 lg:rounded-[7px] lg:fs-14 lg:after:absolute lg:after:inset-x-0 lg:after:-inset-y-2 ${mode === m ? 'bg-page text-ink shadow-[0_1px_2px_var(--color-shadow)]' : 'text-muted hover:text-ink'}`}
                  >
                    {m === 'depart' ? tr('departAt') : tr('arriveBy392')}
                  </button>
                ))}
              </div>
              <div>
                <label htmlFor="date" className="mb-1 block text-[13px] font-semibold text-muted lg:sr-only">{tr('date')}</label>
                <input id="date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={WHEN} />
              </div>
              <div>
                <label htmlFor="time" className="mb-1 block text-[13px] font-semibold text-muted lg:sr-only">{mode === 'arrive' ? tr('arriveBy392') : tr('departAt')}</label>
                <input id="time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={WHEN} />
              </div>
            </div>
            <div className="relative mt-1 grid lg:mt-(--lab) lg:content-start">
              {/* Desktop: Kurt sits on the button. */}
              <Kurt motion={busy ? 'crawl' : 'blink'} className="pointer-events-none absolute bottom-[calc(100%-5.5*var(--s))] left-1/2 !w-[calc(88*var(--s))] -translate-x-1/2 max-lg:!hidden" />
              <button type="submit" data-early="search" disabled={busy} className="btn-primary !min-h-[54px] !text-[16px] lg:!min-h-(--h) lg:!rounded-xl lg:!fs-17 xl:min-w-[calc(158*var(--s))] xl:max-[87.5rem]:min-w-[148px] xl:max-[87.5rem]:!px-3">
                <IconSearch size={20} /> {busy ? tr('looking') : tr('findLateTrains')}
              </button>
            </div>
          </form>
        </search>
        <RouteCards onPick={pickRoute} />
        <div className="flex flex-wrap gap-x-6 lg:mt-1.5 lg:justify-center lg:gap-x-7 xl:mt-[calc(18*var(--s))]">
          {([['sources', tr('howItWorks')], ['backtest', tr('howGoodIsKurt')], ['faq', COPY[lang].faq]] as const).map(([sheet, label]) => (
            <button key={sheet} type="button" onClick={() => open(sheet)} className={`min-h-[44px] text-[15px] font-semibold underline underline-offset-[3px] lg:fs-15 ${sheet === 'faq' ? 'max-lg:hidden' : ''}`}>{label}</button>
          ))}
        </div>
        <Faq />
      </div>
    </>
  )
}
