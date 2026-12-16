// Run from anywhere after capture.mjs. Each frame uses a fixed timeline, independent of render speed.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { art, brand, chromium, file, image, layout } from '../common.mjs'

const scenes = [
  { seconds: 4, title: 'Würdest du extra einen Zug buchen, der oft zu spät kommt?', intro: true },
  { seconds: 4, screen: 'search', title: 'Du willst günstig nach Köln.', line: 'Schau vor dem Buchen bei Kurt nach, welche Direktzüge oft zu spät sind.', tap: [242, 435] },
  { seconds: 5, screen: 'pick', title: 'Der ICE um 11:45 Uhr?', line: 'Die Chance, dass er in Köln mindestens 20 Minuten zu spät ankommt, liegt hier bei 47 %.', tap: [347, 341] },
  { seconds: 7, screen: 'details', title: 'Wie kommt Kurt darauf?', line: 'Seit dem 13. Dezember zählt Kurt ähnliche Züge auf derselben Strecke, die bis zu zwei Stunden früher oder später fahren. Das ist ungenauer.' },
  { seconds: 7, title: 'Ab 20 Minuten', line: 'Sind am Ziel in Deutschland mindestens 20 Minuten Verspätung zu erwarten, entfällt die Zugbindung beim Sparpreis.', note: 'War die Verspätung beim Kauf schon bekannt, zählt sie nicht.', rule: true },
  { seconds: 5, screen: 'pick', title: 'Dann geht auch der um 12:09 Uhr.', line: 'Du darfst einen anderen zugelassenen DB-Zug nehmen. Dieser fährt 24 Minuten später los.', tap: [205, 632] },
  { seconds: 4, screen: 'watch', title: 'Schon gebucht?', line: 'Speichere die Fahrt bei Kurt und lass die Seite offen, um den Zug im Blick zu behalten.' },
  { seconds: 4, title: 'Und wenn er pünktlich ist?', line: 'Dann hast du immer noch den Sparpreis.', end: true },
]
const loop = { seconds: 6, screen: 'pick', title: 'Kommt dein Zug 20 Minuten zu spät?', line: 'Kurt zeigt dir vor dem Buchen, wie wahrscheinlich das ist.', loop: true }
const station = `<div class="station">${art('platform')}<div class="snail">${art('kurt')}</div></div>`
const css = `<style>
body{background:#fff7f1}
section{position:absolute;inset:0;overflow:hidden}
.brand{position:absolute;left:6%;top:8%;font-size:45px}
.caption{position:absolute;left:6%;top:49%;transform:translateY(-50%);width:47%}
h1{font-size:71px;text-wrap:balance}
p{margin-top:26px;font-size:32px;line-height:1.32;letter-spacing:-.03em;text-wrap:pretty}
small{font:700 18px Mono;position:absolute;left:6%;bottom:8%}
.band{background:#fd4f00;position:absolute;right:-16%;top:-20%;width:55%;height:150%;border-radius:45% 0 0 45%;transform:rotate(23deg)}
.phone{position:absolute;top:50%;left:76%;width:405px;border:9px solid #14161a;border-radius:48px;background:white;overflow:hidden;box-shadow:0 18px 45px #39120136;transform:translate(-50%,-50%)}
.phone img{display:block;width:100%}
.touch{position:absolute;width:60px;height:60px;border-radius:50%;background:#ffffff75;border:4px solid white;box-shadow:0 0 0 2px #14161a}
.station{position:absolute;bottom:5%;left:6%;width:88%;overflow:hidden;line-height:0}
.snail{position:absolute;bottom:3%;width:20%;left:72%}
.kurt-eye{transform-box:fill-box;transform-origin:center}
.poster .caption{width:88%;top:42%}
.poster h1{font-size:80px}
.poster p{font-size:41px}
.end{background:#fd4f00;--shell:white}
.end .station{--shell:white}
.end .station>svg>circle:first-of-type{fill:white}
.end .caption{top:43%}
.end strong{display:block;font:700 52px Display;margin-top:22px;letter-spacing:-.04em}
.rule{background:#14161a;color:#fff;--glint:#14161a}
.rule .caption{width:85%;top:54%}
.rule h1{color:#fd4f00;font-size:112px}
.rule p{font-size:42px}
.rule aside{margin-top:32px;font-size:28px;line-height:1.35;color:#ffb999}
.loop .caption{top:43%;width:48%}
.loop h1{font-size:65px}
.loop .station{width:47%;bottom:14%}
.loop .phone{width:425px}
.loop small{bottom:6%}
.rail{position:absolute;bottom:0;left:0;right:0;height:7px;transform-origin:left;background:#14161a}
.rule .rail{background:#fd4f00}
@media (orientation:portrait) {
 .brand{top:5%;left:7%;font-size:39px}
 .caption{left:7%;top:13%;transform:none;width:86%}
 h1{font-size:56px}
 p{font-size:29px;margin-top:18px;line-height:1.27}
 .phone{width:454px;left:50%;top:72%}
 .band{width:160%;height:80%;top:47%;right:-34%;border-radius:45% 45% 0 0}
 small{left:auto;right:7%;top:6%;font-size:14px}
 .poster .caption{top:26%}
 .poster h1{font-size:77px}
 .station{bottom:18%;width:124%;left:-17%}
 .rule .caption{top:23%}
 .rule h1{font-size:93px}
 .rule p{font-size:39px}
 .end strong{font-size:50px;margin-top:40px}
}
</style>`

function html(scene) {
  const { title, line, note, screen, end, rule, loop } = scene
  const shot = screen && image(readFileSync(file('phone/de/' + screen + '.png')))
  return `${css}<section class="${rule ? 'rule' : screen ? 'product' : 'poster'} ${end ? 'end' : ''} ${loop ? 'loop' : ''}">
    ${screen ? '<div class="band"></div>' : ''}${brand}
    <div class="caption"><div class="text"><h1>${title}</h1>${line ? `<p>${line}</p>` : ''}
    ${note ? `<aside>${note}</aside>` : ''}${end ? '<strong>kurtfaehrt.de</strong>' : ''}</div></div>
    ${screen ? `<small>Beispiel · Hamburg → Köln</small>
      <div class="phone"><img src="${shot}"><div class="touch"></div></div>` : ''}
    ${scene.intro || end || loop ? station : ''}
    ${loop ? '' : '<div class="rail"></div>'}
  </section>`
}

// Coordinates of the taps refer to the original 390 × 844 viewport.
function animate({ t, elapsed, scene, portrait }) {
  const { seconds, tap, screen, loop } = scene
  const element = selector => document.querySelector(selector)
  const clamp = x => Math.max(0, Math.min(1, x))
  const ease = x => 1 - (1 - clamp(x)) ** 3
  const f = t / seconds
  const inView = loop ? 1 : ease(t / .45)
  element('.text').style.transform = `translateY(${36 * (1 - inView)}px)`
  element('.text').style.opacity = .25 + .75 * inView
  if (!loop) element('.rail').style.transform = `scaleX(${(elapsed + t) / 40})`
  if (element('.station')) {
    const x = loop ? -190 + 595 * (f - Math.sin(2 * Math.PI * f) / (2 * Math.PI)) : -178 + 264 * ease(f)
    element('.platform-train').style.transform = `translateX(${x}px)`
    element('.snail').style.transform = `translateX(${loop ? 3 * Math.cos(f * 2 * Math.PI) : 9 - f * 17}%) scaleX(${1 + .04 * Math.sin(6 * Math.PI * f)})`
    for (const eye of document.querySelectorAll('.kurt-eye')) eye.style.transform = `scaleY(${.1 + .9 * clamp(Math.abs(f - .66) * 28)})`
  }
  if (screen) {
    const phone = element('.phone')
    if (portrait && screen === 'watch') phone.style.width = '374px'
    const offset = portrait ? { watch: -126, search: -30, details: 16, pick: -30 } : { watch: -115, search: 110, details: 86, pick: 10 }
    const y = loop ? 4 * Math.cos(f * Math.PI * 2) : offset[screen] - 10 * f
    phone.style.transform = `translate(-50%, -50%) translateY(${y + (1 - inView) * 35}px)`
    const touch = element('.touch')
    const pulse = clamp((t - seconds + .7) / .65)
    touch.style.opacity = tap ? Math.sin(Math.PI * pulse) : 0
    if (tap) {
      touch.style.left = tap[0] / 390 * 100 + '%'
      touch.style.top = tap[1] / 844 * 100 + '%'
      touch.style.transform = `translate(-50%, -50%) scale(${.35 + pulse})`
    }
    if (portrait && element('.caption').getBoundingClientRect().bottom > phone.getBoundingClientRect().top - 15)
      throw Error('Caption touches screen: ' + scene.title)
  }
}

const fps = 24
async function render(browser, kind) {
  const portrait = kind === 'portrait'
  const short = kind === 'loop'
  const [width, height] = portrait ? [720, 1280] : [1280, 720]
  const page = await browser.newPage({ deviceScaleFactor: short ? .75 : 1.5 })
  const output = short ? file('../frontend/public/kurt-loop') : file('video/kurt-' + kind)
  const args = ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
    '-an', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', short ? '24' : '18', '-movflags', '+faststart', output + '.mp4']
  if (short) args.push('-an', '-pix_fmt', 'yuv420p', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '32', '-row-mt', '1', output + '.webm')
  const ff = spawn(process.env.FFMPEG || 'ffmpeg', args, { stdio: ['pipe', 'ignore', 'inherit'] })
  await once(ff, 'spawn')
  const done = once(ff, 'close')
  let elapsed = 0
  try {
    for (const scene of short ? [loop] : scenes) {
      await layout(page, width, height, html(scene))
      for (let i = 0; i < fps * scene.seconds; i++) {
        await page.evaluate(animate, { scene, portrait, elapsed, t: i / fps })
        const frame = await page.screenshot()
        if (!ff.stdin.write(frame)) await once(ff.stdin, 'drain')
      }
      elapsed += scene.seconds
      console.log(kind, elapsed, scene.title)
    }
  } finally {
    ff.stdin.end()
    await page.close()
  }
  if ((await done)[0]) throw Error('FFmpeg failed')
}

const kinds = ['loop', 'landscape', 'portrait']
if (process.argv[2] && !kinds.includes(process.argv[2])) throw Error('Choose loop, landscape or portrait')
const browser = await chromium.launch()
try {
  for (const kind of kinds)
    if (!process.argv[2] || process.argv[2] === kind) await render(browser, kind)
} finally {
  await browser.close()
}
