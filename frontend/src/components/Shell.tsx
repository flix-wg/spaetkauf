import { tr, useT } from '../i18n'
import { useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Settings, SettingsButton } from './Settings'
import { Kurt, Wordmark } from './Kurt'
import { IconPhone } from './Icons'
import { FaqList } from './Faq'
import { Sheet } from './Sheet'
import { SourcesSheet, BacktestSheet } from './InfoSheets'
import { AddonSheet } from './Addon'
import { useSheet } from '../sheets'
import { MOCK } from '../api'
import { COPY, ORIGIN, pathLang } from '../site'
import { statsOffered, useStatsChoice } from '../stats'
import { StatsBar } from './StatsBar'

export function lastSearchPath() {
  try {
    return sessionStorage.getItem('spaetkauf.lastSearch') ?? '/'
  } catch {
    return '/'
  }
}

export function ScreenHeader({ title, back }: { title: string; back?: React.ReactNode }) {
  useT()
  return (
    <header className="flex shrink-0 items-center gap-1 px-5 pb-1 pt-4 lg:min-h-[92px] lg:on-axis lg:pb-5 lg:pt-7">
      {back}
      <h1 className="truncate font-display text-[26px] font-bold leading-tight lg:fs-30">{title}</h1>
    </header>
  )
}

// From another tab it returns to the last results, from the results to the search form.
function NavLinks({ className, on, off }: { className: string; on: string; off: string }) {
  const { pathname } = useLocation()
  const trips = pathname.startsWith('/trip')
  const items = [
    { to: trips ? lastSearchPath() : '/', label: tr('findATrain'), current: !!pathLang(pathname) || pathname === '/picks' },
    { to: '/trips', label: tr('myTrips'), current: trips },
  ]
  return items.map(({ to, label, current }) => (
    <Link key={label} to={to} aria-current={current ? 'page' : undefined} className={`flex items-center font-semibold no-underline ${className} ${current ? on : off}`}>
      {label}
    </Link>
  ))
}

// It sits outside the scrolling area, so neither scrolling nor a pull at the top can move it.
function TopBar() {
  useT()
  return (
    <header className="shrink-0 border-b border-line bg-page">
      <div className="flex h-[59px] items-center justify-between px-5 lg:grid lg:h-[71px] lg:grid-cols-[1fr_auto_1fr] lg:on-axis">
        <Link to="/" aria-label={tr('kurtHome')} className="flex items-center gap-2.5 justify-self-start no-underline">
          <Kurt width={48} motion="blink" />
          <Wordmark width={72} />
        </Link>
        <nav aria-label={tr('main')} className="flex gap-9 self-stretch max-lg:hidden">
          <NavLinks className="px-1 lg:fs-16" on="shadow-[inset_0_-3px_0_var(--color-accent)]" off="text-muted hover:text-ink" />
        </nav>
        <div className="flex items-center gap-1 justify-self-end">
          {MOCK && <span className="tag rounded-md bg-tint px-2 py-1 text-accent-text max-lg:hidden">{tr('mockData')}</span>}
          <PhoneCode />
          <SettingsButton />
        </div>
      </div>
    </header>
  )
}

// Desktop: a QR code to open the site on a phone. The library loads with the first click.
function PhoneCode() {
  const [qr, setQr] = useState('')
  const load = async () => {
    const { default: qrcode } = await import('qrcode')
    setQr(await qrcode.toString(window.location.origin, { type: 'svg', margin: 0, color: { dark: '#14161A', light: '#FFFFFF' } }))
  }
  const label = tr('qrCodeThatOpensThisSiteOn')
  return (
    <>
      <button type="button" popoverTarget="qr" disabled={typeof document === 'undefined'} aria-label={label} title={label} className="flex size-11 items-center justify-center rounded-full hover:bg-surface max-lg:hidden"><IconPhone /></button>
      <div
        id="qr"
        popover="auto"
        onBeforeToggle={() => void (qr || load().catch(() => undefined))}
        className="inset-auto hidden lg:open:block right-[calc((100%-var(--w))/2+38px)] top-[66px] rounded-2xl border border-line bg-white p-4 text-center text-[#14161a] shadow-[0_10px_30px_var(--color-shadow)]"
      >
        <div role="img" aria-label={label} className="mb-2 size-[168px]" dangerouslySetInnerHTML={{ __html: qr }} />
        <span className="mono text-[14px]">{(globalThis.location ?? new URL(ORIGIN)).host}</span>
      </div>
    </>
  )
}

function Footer() {
  useT()
  const link = 'flex min-h-[44px] items-center underline-offset-2 hover:text-ink hover:underline'
  return (
    <footer className="shrink-0 px-5 pb-5 pt-9 text-[13px] text-muted lg:mt-auto lg:pb-1 lg:pt-1 xl:pb-4 xl:pt-3">
      <nav className="mx-auto flex max-w-[640px] flex-wrap justify-center gap-x-5">
        <Link className={link} to="/impressum">{tr('impressum')}</Link>
        <Link className={link} to="/datenschutz">{tr('datenschutz')}</Link>
      </nav>
    </footer>
  )
}

export function Shell() {
  const { lang } = useT()
  const { current, close } = useSheet()
  const asking = useStatsChoice() === null && statsOffered()
  // One layout for both sizes, switched in CSS, so the page written into the HTML at build time fits every screen.
  return (
    <div className="relative mx-auto flex h-dvh w-full max-w-[480px] flex-col overflow-hidden bg-page lg:max-w-none">
      <TopBar />
      <main className="scroll-y min-h-0 flex-1 lg:flex lg:flex-col">
        <Outlet />
        <Footer />
      </main>
      {asking && <StatsBar />}
      <nav aria-label={tr('main')} className="grid shrink-0 grid-cols-2 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden">
        <NavLinks className="min-h-[50px] justify-center text-[14px]" on="shadow-[inset_0_3px_0_var(--color-accent)]" off="text-muted" />
      </nav>
      {current === 'settings' && <Sheet title={tr('settings')} onClose={close}><Settings /></Sheet>}
      {current === 'sources' && (
        <Sheet title={tr('howItWorks')} onClose={close}>
          <SourcesSheet />
        </Sheet>
      )}
      {current === 'backtest' && (
        <Sheet title={tr('howGoodIsKurt')} onClose={close}>
          <BacktestSheet />
        </Sheet>
      )}
      {current === 'faq' && <Sheet title={COPY[lang].faq} onClose={close}><FaqList /></Sheet>}
      {current === 'addon' && (
        <Sheet title={tr('kurtForBahnDe')} onClose={close}>
          <AddonSheet />
        </Sheet>
      )}
    </div>
  )
}
