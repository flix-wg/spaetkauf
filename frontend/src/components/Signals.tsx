import { tr, useT } from '../i18n'
import type { SignalItem, SignalsResponse, Strike } from '../api'
import { dayLabel, hhmm } from '../format'
import { IconAlert, IconExternal } from './Icons'

// Only a change on a watched union page counts as a strike signal (Strike, banners); the per-article
// kind is unreliable (track works come back as "strike"), so articles get no kind label.
// Summaries that say the article does not concern long-distance trains go last.
const weak = (r: string) => /\b(not|no|does not|doesn't)\b[^.;]{0,40}\b(long-distance|mention|strike|report|affect)/i.test(r)
  || /\b(Fernverkehr|Fernzüge)\b[^.;]{0,40}\bnicht (erwähnt|betroffen)\b/i.test(r)

const TestTag = ({ className = '' }: { className?: string }) => (
  <span className={`tag rounded bg-page px-1.5 py-0.5 text-ink ring-1 ring-ink ${className}`}>{tr('test')}</span>
)

// One line above the tip: a strike on the travel day, or one whose days aren't known yet.
export function StrikeLine({ s }: { s: Strike }) {
  useT()
  return (
    <p role="note" className="flex items-start gap-2 text-[14px] font-semibold leading-snug lg:text-[16px]">
      <IconAlert size={18} className="mt-px shrink-0" />
      <span>
        {s.test && <TestTag className="mr-1.5" />}
        {tr(s.dates ? 'strikeThatDay' : 'strikeSomeDay')}{' '}
        <a href={s.url} target="_blank" rel="noopener noreferrer" className="-my-3 inline-flex min-h-[44px] items-center underline">{s.source}</a>
      </span>
    </p>
  )
}

// Watched-page changes.
export function Banners({ s }: { s: SignalsResponse | null }) {
  useT()
  if (!s?.banners.length) return null
  return (
    <>
      {s.banners.map((b) => (
        <a
          key={b.url + b.changed_at}
          href={b.url}
          target="_blank"
          rel="noopener noreferrer"
          className="on-ink flex items-start gap-2.5 rounded-2xl bg-ink p-3 text-[13px] leading-snug text-page no-underline"
        >
          <IconAlert size={20} className="mt-0.5 shrink-0" />
          <span>
            {b.test && <TestTag className="mr-1.5" />}
            <b>{b.is_strike ? tr('strikeWatch') : tr('pageWatch')}</b> {b.is_strike && b.title ? `${b.title}. ` : ''}
            {b.source} {tr('changedAt')} {hhmm(b.changed_at)} {tr('on')} {dayLabel(b.changed_at)}. {tr('openPage')}{' '}
            <IconExternal size={13} className="inline" />
          </span>
        </a>
      ))}
    </>
  )
}

// The summaries often open with "Article reports …"; drop that so the news itself leads.
export function tidy(r: string) {
  const t = r.replace(/^(the )?(article|report|page)( reports| discusses| describes| mentions| says| covers)?( that| on| a| an)? /i, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
// News for this route and day that names long-distance trains. The odds come from past runs, which
// may not include a closure or detour like this, so "Why this train?" says so.
const longDistance = /\b(long[- ]distance|fernverkehr|fernzüge|ICEs?|intercity|high[- ]speed)\b/i
export const disruptions = (s: SignalsResponse | null): SignalItem[] =>
  s?.status === 'ok' ? s.items.filter((it) => longDistance.test(it.reason) && !weak(it.reason)) : []
