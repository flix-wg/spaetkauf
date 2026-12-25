import { mkdirSync, readFileSync } from 'node:fs'
import { brand, chromium, file, image, layout, read } from './common.mjs'
import { connections, offline } from './capture.mjs'

const copy = {
  de: [
    ['results', 'Wie oft kommt dein Zug zu spät?', 'Auf bahn.de zeigt Kurt bei direkten Fernzügen die Chance auf mindestens 20 Minuten Verspätung am Ziel.'],
    ['odds', 'Woher kommt die Zahl?', 'Seit dem Fahrplanwechsel vergleicht Kurt ähnliche Züge auf derselben Strecke. Das ist ungenauer. Ein Klick aufs Fragezeichen zeigt dir die Details.'],
    ['plan-b', 'Und wenn er wirklich zu spät ist?', 'In der App zeigt Kurt dir einen Ersatzzug. Hier fährt er 24 Minuten später los und kommt laut Fahrplan nur zwei Minuten später an.'],
    ['popup', 'Du entscheidest, wann Kurt mitfährt.', 'Im Chrome-Menü schaltest du die Anzeige auf bahn.de ein oder aus. Dafür brauchst du kein Konto bei Kurt.'],
  ],
  en: [
    ['results', 'How often is your train late?', 'On bahn.de, Kurt shows the chance of reaching your stop at least 20 minutes late on direct long-distance trains.'],
    ['odds', 'Where does that number come from?', 'Since the timetable changed, Kurt compares similar trains on the same route. That’s less accurate. Click the question mark for the details.'],
    ['plan-b', 'What if it really is late?', 'Open the pick in Kurt to see an alternative. This one leaves 24 minutes later and is due to arrive just two minutes later.'],
    ['popup', 'You decide when Kurt rides along.', 'Switch the odds on or off for bahn.de from the Chrome toolbar. You don’t need a Kurt account.'],
  ],
}

// The actual extension renders its closed shadow DOM on a neutral results fixture.
async function extension(browser, lang) {
  const page = await browser.newPage({ viewport: { width: 546, height: 850 }, deviceScaleFactor: 2, reducedMotion: 'reduce', timezoneId: 'Europe/Berlin' })
  page.on('pageerror', e => console.log('error', e.message))
  page.on('requestfailed', r => console.log('failed', r.url()))
  await offline(page)
  const messages = JSON.parse(read(`../extension/_locales/${lang}/messages.json`))
  const { meta } = JSON.parse(read('journey.json'))
  await page.addInitScript(({ messages, lang, connections, meta }) => {
    const status = { count: connections.length, ldCount: connections.length, sample: connections }
    Object.assign(window.chrome ??= {}, {
      i18n: {
        getUILanguage: () => lang,
        getMessage: (key, args) => messages[key]?.message.replace(/\$ARG(\d+)\$/gi, (_, n) => args[n - 1]),
      },
      storage: {
        sync: { get: async defaults => defaults }, local: { get: async defaults => ({ ...defaults, consent: true }) }, session: { get: async key => ({ [key]: status }) },
        onChanged: { addListener() {} },
      },
      runtime: { sendMessage: async () => ({ ok: true, dateTo: meta.date_to }) },
    })
  }, { messages, lang, connections, meta })
  await page.route('https://kurt.test/extension/**', route =>
    route.fulfill({ path: file('..' + new URL(route.request().url()).pathname) }))
  await page.route('https://kurt.test/example', route => route.fulfill({ contentType: 'text/html', body: `
    <!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#f4f4f2;color:#14161a;font:15px system-ui}
    main{padding:18px}header{font-size:19px;font-weight:650;margin:2px 4px 15px}
    article{padding:15px 16px 8px;border:1px solid #e0e1df;border-radius:15px;background:white}
    article+article{margin-top:10px}b{font-size:19px;margin-right:20px}small{font-size:14px;color:#545861}
    </style><main><header>Hamburg Hbf → Köln Hbf</header>
    ${connections.map(c => `<article><b>${c.dep} → ${c.arr}</b><small>${c.trains[0]} · ${lang === 'de' ? 'direkt' : 'direct'}</small></article>`).join('')}</main>` }))
  await page.goto('https://kurt.test/example')
  for (const path of ['dist/odds.js', 'src/overlay.js']) await page.addScriptTag({ path: file('../extension/' + path) })
  await page.evaluate(async connections => {
    const body = { from: 'Hamburg Hbf', to: 'Köln Hbf', date: '2026-12-19', connections }
    const { results, link, kurt } = await KurtOdds.extensionOdds(body, {
      odds: KurtOdds.httpOddsSource('/data'), tr: KurtOdds.createTransitous(),
    })
    if (kurt !== 0 || results.some(r => r.basis !== 'similar')) throw Error('Expected a direct pick with similar-train odds')
    document.querySelectorAll('article').forEach((el, i) =>
      SpkOverlay.render({ el, core: el, ...connections[i] }, results[i], { link, server: 'https://kurtfaehrt.de' }))
  }, connections)
  const grab = async selector => image(await page.locator(selector).first().screenshot({ animations: 'disabled' }))
  const results = await grab('main')
  const card = await grab('article')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.mouse.click(4, 4)
  const odds = await grab('article')
  if (odds === card || await page.locator('article').first().evaluate(el => el.offsetHeight) < 260)
    throw Error('The extension explanation did not open')
  await page.goto('https://kurt.test/extension/src/popup.html?tab=1')
  await page.locator('#sample li').first().waitFor({ timeout: 3000 })
  const popup = await grab('body')
  await page.close()
  return { results, card, odds, popup, 'plan-b': image(readFileSync(file(`phone/${lang}/pick.png`))) }
}

const backdrop = `<svg class="map" viewBox="0 0 1280 800" preserveAspectRatio="xMaxYMid slice">
  <path d="M990 -30H1320V850H560V680Q560 595 626 529L824 331Q890 265 890 180V70Q890 -30 990 -30Z" fill="#fd4f00"/>
  <g fill="none" stroke="white" stroke-width="7" opacity=".64">
    <path d="M552 845V679Q552 591 618 525L816 327Q882 261 882 176V-30" transform="translate(92)"/>
    <path d="M552 845V679Q552 591 618 525L816 327Q882 261 882 176V-30" transform="translate(126)"/>
    <path d="M1330 600h-91q-90 0-90 90v150"/>
    <circle cx="1149" cy="738" r="13" fill="#fd4f00"/>
  </g></svg>`
const css = `<style>
body{background:#fff7f1}
.map{position:absolute;width:100%;height:100%;inset:0}
.brand{position:absolute;top:54px;left:60px}
.copy{position:absolute;left:64px;top:49%;transform:translateY(-50%);width:484px}
p{margin-top:28px;color:#393c42;font-size:25px;line-height:1.42;letter-spacing:-.02em}
footer{position:absolute;bottom:48px;left:64px;font:700 17px Mono;display:flex;align-items:center;gap:15px}
footer i{width:78px;border-top:4px solid #FD4F00;position:relative}
footer i:before,footer i:after{content:'';position:absolute;top:-9px;left:-2px;width:9px;height:9px;border:3px solid;border-radius:50%;background:white}
footer i:after{left:auto;right:-2px}
.frame{position:absolute;top:50%;left:72%;transform:translate(-50%,-50%);width:590px;border-radius:24px;
background:white;box-shadow:0 1px 3px #14161a22,0 18px 50px #471b0924;overflow:hidden}
.frame img{display:block;width:100%}
.frame.odds{width:636px}
.frame.popup{width:430px}
.frame.plan-b{width:384px;top:64px;transform:translateX(-50%);border:8px solid #14161a;border-radius:42px}
.frame.card{width:640px;left:73%}
.frame.results{border:7px solid white}
</style>`

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const lang of ['de', 'en']) {
    const de = lang === 'de'
    const screens = await extension(browser, lang)
    const dir = file('store/' + lang)
    mkdirSync(dir, { recursive: true })
    const frame = name => `<div class="frame ${name}"><img src="${screens[name]}"></div>`
    const shot = async (name, width, height, html) => {
      await layout(page, width, height, css + html)
      await page.screenshot({ path: `${dir}/${name}.png` })
    }
    for (const [i, [name, title, text]] of copy[lang].entries()) {
      await shot(`${i + 1}-${name}`, 1280, 800, `${backdrop}${brand}
        <div class="copy"><h1>${title}</h1><p>${text}</p></div>
        <footer>0${i + 1}<i></i>${de ? 'Beispiel' : 'Example'} · Hamburg → Köln</footer>${frame(name)}`)
    }
    await shot('promo-marquee', 1400, 560, `${backdrop}${brand}
      <div class="copy" style="width:640px;top:53%"><h1>${de ? 'Kommt dein Zug<br>20 Minuten zu spät?' : 'Could your train be<br>20 minutes late?'}</h1>
      <p>${de ? 'Kurt zeigt dir die Chance auf bahn.de.' : 'Kurt shows you the odds on bahn.de.'}</p></div>
      <footer><i></i>${de ? 'Beispiel' : 'Example'} · Hamburg → Köln</footer>${frame('card')}`)
    await shot('promo-small', 440, 280, `<style>body{background:#fd4f00;--shell:white}.brand{top:35px;left:31px;font-size:73px}</style>
      ${brand}<h1 style="position:absolute;left:35px;top:151px;font-size:37px">${de ? 'Verspätungschancen<br>auf bahn.de' : 'Delay odds for<br>trains on bahn.de'}</h1>`)
  }
} finally {
  await browser.close()
}
