// Build step only: the start page as HTML, so it shows before any JavaScript has loaded.
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { App } from './App'
import { I18nProvider } from './i18n'
import { changeLang, type Lang } from './i18n-core'
import { landingPath } from './site'

export function startPage(lang: Lang) {
  changeLang(lang)
  const html = renderToString(<I18nProvider><StaticRouter location={landingPath(lang)}><App /></StaticRouter></I18nProvider>)
  // The build's date and time mean nothing to a visitor; index.html fills in theirs.
  return html.replace(/(<input id="(?:date|time)"[^>]*?) value="[^"]*"/g, '$1')
}
