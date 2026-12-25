import { tr, useT } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, type Station } from '../api'
import { IconSearch, IconSwap } from '../components/Icons'
import { Kurt } from '../components/Kurt'
import { CornerSettings } from '../components/Shell'
import { useSheet } from '../sheets'
import { useDebounced } from '../hooks'
import { nowHHMM, todayISO } from '../format'
import { Faq, LangHint } from '../components/Faq'

interface Field {
  text: string
  station: Station | null
}

function StationField({
  label,
  field,
  onChange,
  error,
}: {
  label: string
  field: Field
  onChange: (f: Field) => void
  error?: string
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
    <div className="relative">
      <label htmlFor={id} className="mb-1 block text-[13px] font-semibold text-muted">
        {label}
      </label>
      <input
        id={id}
        value={field.text}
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
        className={`h-[52px] w-full rounded-xl border-[1.5px] bg-page pl-4 pr-14 text-[17px] font-semibold focus:border-ink ${error ? 'border-accent-text' : 'border-line'}`}
      />
      {error && <p className="mt-1 text-[13px] text-accent-text" role="alert">{error}</p>}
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
  useT()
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

  async function go(e: React.FormEvent) {
    e.preventDefault()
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

  return (
    <>
      <CornerSettings />
      <LangHint />
      <div className="flex flex-col gap-4 px-5 pb-8 pt-4 lg:max-w-[600px] lg:gap-5 lg:px-10 lg:pt-6">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-balance font-display text-[26px] font-bold leading-[1.15] lg:text-[38px]">{tr('homeTitle')}</h1>
          <Kurt width={64} className="shrink-0" />
        </div>
        <p className="-mt-2 leading-snug lg:text-[18px]">{tr('homeWhat')}</p>
        <search>
          <form onSubmit={go} className="flex flex-col gap-3">
            <div className="relative flex flex-col gap-3">
              <StationField label={tr('from')} field={from} onChange={setFrom} error={errs.from} />
              <StationField label={tr('to335')} field={to} onChange={setTo} error={errs.to} />
              <button
                type="button"
                aria-label={tr('swapFromAndTo')}
                onClick={() => {
                  setFrom(to)
                  setTo(from)
                }}
                className="absolute right-3 top-[58px] flex h-11 w-11 items-center justify-center rounded-full border border-line bg-page text-muted hover:bg-surface"
              >
                <IconSwap size={20} className="rotate-90" />
              </button>
            </div>
            <div role="radiogroup" aria-label={tr('theTimeIsWhenYou')} className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
              {(['depart', 'arrive'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => setMode(m)}
                  className={`min-h-[44px] rounded-lg text-[15px] font-semibold ${mode === m ? 'bg-page text-ink shadow-[0_1px_2px_var(--color-shadow)]' : 'text-muted hover:text-ink'}`}
                >
                  {m === 'depart' ? tr('departAt') : tr('arriveBy392')}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="date" className="mb-1 block text-[13px] font-semibold text-muted">{tr('date')}</label>
                <input id="date" type="date" required value={date} onChange={(e) => setDate(e.target.value)}
                  className="h-[52px] w-full min-w-0 rounded-xl border-[1.5px] border-line bg-page px-3 text-[16px] max-[359px]:px-2 font-semibold focus:border-ink" />
              </div>
              <div>
                <label htmlFor="time" className="mb-1 block text-[13px] font-semibold text-muted">{mode === 'arrive' ? tr('arriveBy392') : tr('departAt')}</label>
                <input id="time" type="time" required value={time} onChange={(e) => setTime(e.target.value)}
                  className="h-[52px] w-full min-w-0 rounded-xl border-[1.5px] border-line bg-page px-3 text-[16px] max-[359px]:px-2 font-semibold focus:border-ink" />
              </div>
            </div>
            <button type="submit" disabled={busy} className="btn-primary mt-1 !min-h-[54px] !text-[16px]">
              <IconSearch size={20} /> {busy ? tr('looking') : tr('findLateTrains')}
            </button>
          </form>
        </search>
        <div className="flex flex-wrap gap-x-6">
          {([['sources', 'howItWorks'], ['backtest', 'howGoodIsKurt']] as const).map(([sheet, label]) => (
            <button key={sheet} type="button" onClick={() => open(sheet)} className="min-h-[44px] text-[15px] font-semibold underline underline-offset-[3px]">{tr(label)}</button>
          ))}
        </div>
        <Faq />
      </div>
    </>
  )
}
