import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import './index.css'
import { I18nProvider } from './i18n'
import { startStats } from './stats'

if (import.meta.env.PROD) registerSW({ immediate: true })

startStats()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider><App /></I18nProvider>
  </StrictMode>,
)

// The splash from index.html covers the blank page until the app is there. Once per session.
const splash = document.getElementById('splash')
if (splash) {
  requestAnimationFrame(() => splash.classList.add('out'))
  setTimeout(() => splash.remove(), 200)
  try {
    sessionStorage.setItem('spaetkauf.splash', '1')
  } catch {
    /* private mode: the splash shows again next time */
  }
}
