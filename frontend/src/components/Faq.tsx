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
  // Desktop: in the top bar, beside the icons.
  return <OtherLang id="lang-hint" hidden={prerender} className="mx-5 mt-3 block w-fit rounded-full border border-line px-4 py-2 text-[14px] font-semibold no-underline hover:bg-surface lg:fixed lg:right-[calc((100%-var(--w))/2+94px)] lg:top-[13.5px] lg:m-0 lg:flex lg:min-h-11 lg:items-center" />
}

export function FaqList() {
  const { lang } = useT()
  return (
    <dl className="flex flex-col gap-1 pb-4 text-[14px] leading-relaxed lg:fs-16">
      {FAQ[lang].map(([q, a]) => (
        <Fragment key={q}>
          <dt className="mt-2 font-semibold">{q}</dt>
          <dd className="text-muted">{a}</dd>
        </Fragment>
      ))}
    </dl>
  )
}

// Phone: folds out in the page. Desktop opens the same text as a sheet, but it stays in the HTML for search engines.
export function Faq() {
  const { lang } = useT()
  return (
    <details className="group border-y border-line lg:hidden">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
        {COPY[lang].faq}
        <IconChevron size={18} className="shrink-0 text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" />
      </summary>
      <FaqList />
      <OtherLang className="mb-4 inline-flex min-h-[44px] items-center text-[14px] font-semibold underline" />
    </details>
  )
}
