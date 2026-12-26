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
  // A new version took over. Don't reload under someone who is already typing: wait until they look away.
  // The browser can find the update before registerSW runs, so listen for the switch itself.
  if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!navigator.userActivation?.hasBeenActive) return location.reload()
    document.addEventListener('visibilitychange', () => document.hidden && location.reload())
  }, { once: true })
  // Registers after the page has loaded, so storing the app for offline use doesn't slow down the first visit.
  registerSW({ onNeedReload() {} })
}

startStats()

// The app replaces the page that came with the HTML. Keep what was typed there before this script arrived.
const root = document.getElementById('root')!
const typed = [...root.querySelectorAll<HTMLInputElement>('[data-start] input')]
  .filter((input) => input.value !== input.defaultValue).map(({ id, value }) => ({ id, value }))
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
