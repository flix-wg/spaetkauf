import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import './index.css'
import { I18nProvider } from './i18n'
import { startStats } from './stats'

if (import.meta.env.PROD) {
  // A new version took over: reload, but never under someone who is using the page or has something open or typed in.
  // The browser can find the update before registerSW runs, so listen for the switch itself.
  const reloadIfUnused = () => {
    const used = navigator.userActivation?.hasBeenActive || document.querySelector('main')?.scrollTop
    const open = document.querySelector('dialog[open]')
      || [...document.querySelectorAll('input')].some((i) => !/date|time|checkbox|radio/.test(i.type) && i.value)
    if (!open && (document.hidden || !used)) location.reload()
  }
  let controlled = !!navigator.serviceWorker?.controller
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    if (controlled) {
      reloadIfUnused()
      document.addEventListener('visibilitychange', reloadIfUnused)
    }
    controlled = true
  })
  // Registers after the page has loaded, so storing the app for offline use doesn't slow down the first visit.
  registerSW({ onNeedReload() {} })
}

startStats()

// The app replaces the page that came with the HTML. Keep what was done there before this script arrived.
const root = document.getElementById('root')!
const typed = [...root.querySelectorAll<HTMLInputElement>('[data-start] input')]
  .filter((input) => input.value !== input.defaultValue).map(({ id, value }) => ({ id, value }))
const scrolled = root.querySelector('main')?.scrollTop ?? 0
const faqOpen = !!root.querySelector('details[open]')
const { answered, pressed } = root.querySelector<HTMLElement>('[data-start]')?.dataset ?? {}
const focused = root.contains(document.activeElement) ? document.activeElement!.id : ''

flushSync(() => createRoot(root).render(
  <StrictMode>
    <I18nProvider><BrowserRouter><App /></BrowserRouter></I18nProvider>
  </StrictMode>,
))

if (focused) document.getElementById(focused)?.focus()
for (const { id, value } of typed) {
  const input = document.getElementById(id) as HTMLInputElement | null
  if (!input) continue
  // React only notices a value set through the element's own setter.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
if (faqOpen) root.querySelector('details')!.open = true
if (scrolled) root.querySelector('main')!.scrollTop = scrolled
for (const early of [answered, pressed]) if (early) setTimeout(() => root.querySelector<HTMLElement>(`[data-early="${early}"]`)?.click())
