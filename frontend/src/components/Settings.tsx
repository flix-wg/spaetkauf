import { tr, useT, type Lang, type Theme } from '../i18n'
import { IconSettings } from './Icons'
import { useSheet } from '../sheets'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { landingPath, pathLang, REPO } from '../site'
import { setSetting, useSetting, type Setting } from '../settings'
import { setStats, statsOffered, useStatsChoice, type StatsChoice } from '../stats'
export function SettingsButton() {
  const { t } = useT()
  const { open } = useSheet()
  return <button type="button" aria-label={t.settingsAndInfo} onClick={() => open('settings')} className="-mr-2.5 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface"><IconSettings /></button>
}
function Switch({ name, label, note }: { name: Setting; label: string; note: string }) {
  const on = useSetting(name)
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => setSetting(name, !on)} className="flex min-h-[60px] w-full items-center justify-between gap-4 border-b border-line py-2 text-left">
      <span><span className="block font-semibold">{label}</span><span className="block text-[13px] leading-snug text-muted">{note}</span></span>
      <span aria-hidden="true" className={`h-7 w-[46px] shrink-0 rounded-full p-[3px] ${on ? 'bg-ink' : 'bg-muted'}`}><span className={`block size-[22px] rounded-full bg-page ${on ? 'translate-x-[18px]' : ''}`} /></span>
    </button>
  )
}
function Choice<T extends string>({ legend, values, value, pick, label }: { legend: string; values: T[]; value: T | null; pick: (v: T) => void; label: (v: T) => string }) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className="flex gap-1 rounded-xl bg-surface p-1">
        {values.map((v) => <button key={v} type="button" aria-pressed={value === v} onClick={() => pick(v)} className={`min-h-11 flex-1 rounded-lg px-3 font-semibold ${value === v ? 'bg-page text-ink ring-1 ring-ink' : 'text-muted'}`}>{label(v)}</button>)}
      </div>
    </fieldset>
  )
}
export function Settings() {
  const { t, lang, setLang, theme, setTheme } = useT()
  const { open } = useSheet()
  const { pathname, search } = useLocation()
  const nav = useNavigate()
  const stats = useStatsChoice()
  // On a landing page the URL carries the language, so switching it moves between / and /en/.
  const pick = (value: Lang) => {
    setLang(value)
    if (pathLang(pathname)) nav(landingPath(value) + search, { replace: true })
  }
  const link = 'flex min-h-11 w-full items-center text-left font-semibold underline decoration-line underline-offset-4 hover:decoration-current'
  return <div className="flex flex-col gap-5">
    <div className="-mt-2">
      <Switch name="direct" label={tr('onlyDirect')} note={tr('onlyDirectNote')} />
      <Switch name="before" label={tr('backupEarlier')} note={tr('backupEarlierNote')} />
      <Switch name="details" label={tr('alwaysDetails')} note={tr('alwaysDetailsNote')} />
    </div>
    <Choice<Lang> legend={t.language} values={['de', 'en']} value={lang} pick={pick} label={(v) => (v === 'de' ? t.german : t.english)} />
    <Choice<Theme> legend={t.appearance} values={['system', 'light', 'dark']} value={theme} pick={setTheme} label={(v) => t[v]} />
    {statsOffered() && <div>
      <Choice<StatsChoice> legend={t.statsSetting} values={['no', 'yes']} value={stats} pick={setStats} label={(v) => t[v]} />
      <p className="mt-2 text-[13px] leading-snug text-muted">{t.statsSettingNote} <Link to="/datenschutz" className="whitespace-nowrap font-semibold text-ink underline">{t.statsMore}</Link></p>
    </div>}
    <ul className="grid grid-cols-2 gap-x-4 border-t border-line pt-3">
      <li><button type="button" className={link} onClick={() => open('sources')}>{tr('howItWorks')}</button></li>
      <li><button type="button" className={link} onClick={() => open('backtest')}>{tr('howGoodIsKurt')}</button></li>
      {/* Replaces the sheet's own history entry, so Back leads to the page below it. */}
      <li><Link replace className={link} to="/late">{tr('lateNow')}</Link></li>
      <li><Link replace className={link} to="/lookup">{tr('lookup')}</Link></li>
      <li><button type="button" className={link} onClick={() => open('addon')}>{tr('chromeExtension')}</button></li>
      <li><a className={link} href={`${REPO}/issues`} target="_blank" rel="noopener noreferrer">{tr('reportProblem')}</a></li>
      <li><Link replace className={link} to="/impressum">{tr('impressum')}</Link></li>
      <li><Link replace className={link} to="/datenschutz">{tr('datenschutz')}</Link></li>
      <li><a className={link} href={REPO} target="_blank" rel="noopener noreferrer">{tr('quellcode')}</a></li>
    </ul>
  </div>
}
