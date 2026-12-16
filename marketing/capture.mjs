import { mkdirSync } from 'node:fs'
import { chromium, file, read } from './common.mjs'

const { stations, meta, rows } = JSON.parse(read('journey.json'))
const date = '2026-12-19'
const from = { name: stations.hamburg.name, id: 'de_8002549' }
const to = { name: stations.koeln.name, id: 'de_8000207' }
export const connections = [
  ['ICE 611', '11:45', '15:46'], ['ICE 927', '12:09', '15:48'], ['ICE 613', '13:45', '17:46'],
].map(([train, dep, arr]) => ({ trains: [train], dep, arr, changes: 0 }))
const time = hhmm => `${date}T${hhmm}:00+01:00`
const itineraries = connections.map(({ trains: [train], dep, arr }) => ({
  startTime: time(dep),
  legs: [{ tripId: train, routeShortName: train, from, to, scheduledStartTime: time(dep), scheduledEndTime: time(arr) }],
}))

// Everything, including the app build, is served from disk. No network fallback.
export async function offline(page) {
  await page.clock.setFixedTime(new Date('2026-12-16T12:00:00Z'))
  await page.route('**/*', route => {
    const { hostname, pathname, searchParams } = new URL(route.request().url())
    if (hostname === 'api.transitous.org') {
      if (pathname === '/api/v1/plan') return route.fulfill({ json: { from, to, itineraries } })
      if (pathname === '/api/v1/geocode') return route.fulfill({ json: [from, to]
        .filter(s => s.name === searchParams.get('text')).map(s => ({ ...s, type: 'STOP', modes: ['LONG_DISTANCE'] })) })
    }
    if (hostname !== 'kurt.test') return route.abort()
    if (pathname === '/data/odds/index-v2.json') return route.fulfill({ json: { stations } })
    if (pathname === '/data/odds/similar-v1/meta.json') return route.fulfill({ json: meta })
    if (pathname === '/data/odds/similar-v1/from/hamburg.json') return route.fulfill({ json: { koeln: { IC: rows } } })
    if (pathname === '/' || pathname === '/en/' || pathname.startsWith('/assets/'))
      return route.fulfill({ path: file('../frontend/dist' + pathname + (pathname.endsWith('/') ? 'index.html' : '')) })
    return route.abort()
  })
}

async function phones(browser, lang) {
  const dir = file('phone/' + lang)
  mkdirSync(dir, { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, serviceWorkers: 'block',
    locale: lang === 'de' ? 'de-DE' : 'en-GB', timezoneId: 'Europe/Berlin', reducedMotion: 'reduce',
  })
  await offline(page)
  page.setDefaultTimeout(5000)
  page.on('pageerror', e => console.error(e.message))
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `${dir}/${name}.png`, animations: 'disabled' })
  }
  await page.goto(`https://kurt.test/${lang === 'de' ? '' : 'en/'}?date=${date}&time=11:30`)
  await page.locator('#splash').waitFor({ state: 'detached' })
  await page.locator('.platform').waitFor()
  await shot('welcome')
  await page.evaluate(() => localStorage.setItem('spaetkauf.seen', '1'))
  await page.reload()
  await page.locator('search').waitFor()
  await page.getByRole('combobox').first().fill(from.name)
  await page.getByRole('combobox').last().fill(to.name)
  await page.getByRole('option', { name: to.name }).click()
  await page.getByRole('combobox').last().blur()
  await shot('search')
  await page.locator('form button[type=submit]').click()
  const pick = page.locator('section.on-accent')
  await pick.waitFor()
  const text = await pick.innerText()
  if (!/47\s*%/.test(text) || !text.includes('12:09') || !text.includes('15:48'))
    throw Error('Example odds or alternative changed. Check the captions before rendering.')
  await shot('pick')
  await pick.locator('summary').click()
  await pick.evaluate(el => {
    el.scrollIntoView({ block: 'start' })
    el.closest('main').scrollBy(0, -14)
  })
  await shot('details')
  await pick.locator('summary').click()
  await page.locator('main').evaluate(el => el.scrollTo(0, 0))
  await pick.locator('button.btn-light').click()
  await page.locator('#price').waitFor()
  await shot('watch')
  await page.close()
}

if (import.meta.main) {
  const browser = await chromium.launch()
  try {
    for (const lang of ['de', 'en']) await phones(browser, lang)
  } finally {
    await browser.close()
  }
}
