import { Fragment } from 'react'
import { useLocation } from 'react-router-dom'
import { useT } from '../i18n'
import { browserLang, changeLang, savedLang } from '../i18n-core'
import { COPY, FAQ, landingPath, pathLang } from '../site'
import { IconChevron } from './Icons'

// A plain link, so the page loads in the other language the same way a search engine sees it.
function OtherLang(props: { className: string; id?: string; hidden?: boolean }) {
  const { lang } = useT()
  const other = lang === 'de' ? 'en' : 'de'
  // Saved, so a choice made earlier in Settings doesn't switch `/` back. No re-render: the page reloads anyway.
  return <a href={landingPath(other)} hrefLang={other} lang={other} onClick={() => changeLang(other)} {...props}>{COPY[lang].other}</a>
}

// First visit on the landing page in a language the browser doesn't prefer: offer the other one.
export function LangHint() {
  const { lang } = useT()
  const { pathname } = useLocation()
  // In the prerendered page it is there but hidden: index.html knows the visitor's language.
  const prerender = typeof document === 'undefined'
  if (!pathLang(pathname) || (!prerender && (savedLang() || browserLang() === lang))) return null
  return <OtherLang id="lang-hint" hidden={prerender} className="mx-5 mt-3 block w-fit rounded-full border border-line px-4 py-2 text-[14px] font-semibold no-underline hover:bg-surface lg:mx-10" />
}

export function Faq() {
  const { lang } = useT()
  return (
    <details className="group border-y border-line">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
        {COPY[lang].faq}
        <IconChevron size={18} className="shrink-0 text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" />
      </summary>
      <dl className="flex flex-col gap-1 pb-4 text-[14px] leading-relaxed lg:text-[16px]">
        {FAQ[lang].map(([q, a]) => (
          <Fragment key={q}>
            <dt className="mt-2 font-semibold">{q}</dt>
            <dd className="text-muted">{a}</dd>
          </Fragment>
        ))}
      </dl>
      <OtherLang className="mb-4 inline-flex min-h-[44px] items-center text-[14px] font-semibold underline" />
    </details>
  )
}
