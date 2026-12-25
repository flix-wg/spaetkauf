// Renders the README animation and its still. Same approach as render.mjs, with English captions.
// Pass times in seconds to write only those frames as PNGs into the current directory.
import { readFileSync } from 'node:fs'
import { art, chromium, encode, file, image, layout } from '../common.mjs'

const [width, height, fps] = [830, 480, 20]
// Spotlights and taps are x, y, width, height in the 390 px wide phone captures.
const scenes = [
  { seconds: 2.8, screen: 'search', first: [12, 72, 366, 174], light: [16, 402, 358, 64], tap: true,
    html: '<h1>Search<br>your trip.</h1><p>Kurt looks for trains that are often late.</p>' },
  { seconds: 3.1, screen: 'pick', light: [22, 218, 346, 84],
    html: '<h1>Pick a late one.</h1><strong>47%</strong><p>chance of arriving 20+ min late, from past runs of similar trains</p>' },
  { seconds: 2.7, screen: 'pick', light: [26, 518, 338, 60], tap: true,
    html: `<h1>Buy the cheap ticket for it.</h1>
      <div class="ticket"><div>Saver ticket<b>11:45</b></div><div>only valid on<br>ICE 611</div></div>` },
  { seconds: 3.4, screen: 'pick', light: [26, 397, 338, 121],
    html: '<h1>If it’s late, ride another.</h1><p>DB shows 20+ min late in Köln? Take another eligible DB train.</p>' },
]
const total = scenes.reduce((sum, s) => sum + s.seconds, 0)
const screens = Object.fromEntries(['search', 'pick'].map(name => [name, image(readFileSync(file(`phone/en/${name}.png`)))]))

const html = `<style>
body{background:transparent}
section{position:absolute;inset:0;overflow:hidden;border-radius:24px;background:#fff7f1}
.band{position:absolute;right:-150px;top:-110px;width:440px;height:720px;border-radius:45% 0 0 45%;transform:rotate(18deg);background:#fd4f00}
.tag{position:absolute;left:36px;top:30px;font:700 20px Mono;letter-spacing:-.03em;color:#5a4a42}
.caption{position:absolute;left:36px;top:78px;width:400px}
h1{font-size:50px;text-wrap:balance}
p{margin-top:18px;font-size:27px;line-height:1.28;letter-spacing:-.03em;text-wrap:pretty}
strong{display:block;margin-top:14px;font:700 118px/1 Display;letter-spacing:-.035em;color:#fd4f00}
strong+p{margin-top:4px}
.ticket{display:flex;margin-top:28px;width:384px;background:#14161a;border-radius:16px;color:#fff;font-size:23px;line-height:1.25;letter-spacing:-.02em}
.ticket div{padding:18px 20px}
.ticket div:first-child{flex:1;border-right:3px dashed #fff7f1}
.ticket b{display:block;margin-top:4px;font:700 42px/1 Mono;letter-spacing:-.05em}
.ticket div:last-child{display:flex;align-items:center}
.rail{position:absolute;left:0;right:0;bottom:30px;height:4px;background:#14161a}
.stop{position:absolute;bottom:23px;width:18px;height:18px;border-radius:50%;border:4px solid #14161a;transform:translateX(-50%)}
.snail{position:absolute;left:0;bottom:33px;width:82px;line-height:0}
.kurt-eye{transform-box:fill-box;transform-origin:center}
.phone{position:absolute;left:458px;top:34px;width:342px;height:720px;border:9px solid #14161a;border-radius:46px;background:#fff;overflow:hidden;box-shadow:0 14px 36px #39120140}
.view{position:absolute;left:0;top:0;width:390px;height:844px;transform-origin:0 0;transform:scale(${324 / 390})}
.view img{position:absolute;left:0;width:390px}
.bar{position:absolute;inset:0 0 auto;height:60px;overflow:hidden}
.light{position:absolute;border-radius:16px;box-shadow:0 0 0 900px #14161a80}
.touch{position:absolute;width:64px;height:64px;border-radius:50%;background:#ffffff80;border:4px solid #fff;box-shadow:0 0 0 2px #14161a}
</style><section><div class="band"></div><div class="tag">Example: Hamburg to Köln</div>
${scenes.map(s => `<div class="caption">${s.html}</div>`).join('')}
<div class="rail"></div>${scenes.map(() => '<div class="stop"></div>').join('')}<div class="snail">${art('kurt')}</div>
<div class="phone"><div class="view"><img class="search" src="${screens.search}"><img class="pick" src="${screens.pick}">
<div class="bar"><img src="${screens.pick}"></div><div class="light"></div><div class="touch"></div></div></div></section>`

function animate({ time, scenes }) {
  const all = selector => [...document.querySelectorAll(selector)]
  const one = selector => document.querySelector(selector)
  const clamp = x => Math.max(0, Math.min(1, x))
  const ease = x => (x = clamp(x), x * x * (3 - 2 * x))
  const mix = (a, b, f) => a + (b - a) * f
  let index = 0, t = time
  while (index < scenes.length - 1 && t >= scenes[index].seconds) t -= scenes[index++].seconds
  const scene = scenes[index], last = scenes[(index + scenes.length - 1) % scenes.length]
  const left = scene.seconds - t

  all('.caption').forEach((el, i) => {
    const shown = i === index ? Math.min(ease((t - .05) / .3), ease(left / .2)) : 0
    el.style.opacity = shown
    el.style.transform = `translateY(${i === index && t < 1 ? 14 * (1 - shown) : 0}px)`
  })

  // The screens slide like pages; the pick is scrolled so its card starts under the header.
  const pick = mix(+(last.screen === 'pick'), +(scene.screen === 'pick'), ease(t / .5))
  one('.search').style.transform = `translateX(${-390 * pick}px)`
  one('.pick').style.transform = `translate(${390 * (1 - pick)}px, -102px)`

  // The spotlight fades around a page change and glides within a page.
  const cut = last.screen !== scene.screen
  const next = scenes[(index + 1) % scenes.length].screen !== scene.screen
  const light = one('.light')
  const start = scene.first || (cut ? scene.light : last.light)
  const glide = ease((t - (scene.first ? 1.35 : 0)) / .5)
  const scroll = scene.screen === 'pick' ? 102 : 0
  const [x, y, w, h] = scene.light.map((to, i) => mix(start[i], to, glide))
  Object.assign(light.style, { left: x + 'px', top: y - scroll + 'px', width: w + 'px', height: h + 'px' })
  light.style.opacity = Math.min(cut ? ease((t - .5) / .3) : 1, next ? ease(left / .2) : 1)

  const press = scene.tap ? clamp((t - scene.seconds + .9) / .65) : 0
  const touch = one('.touch')
  touch.style.opacity = Math.sin(Math.PI * press)
  touch.style.left = x + w / 2 + 'px'
  touch.style.top = y - scroll + h / 2 + 'px'
  touch.style.transform = `translate(-50%, -50%) scale(${.45 + .75 * press})`

  // Kurt crawls one stop per scene. After the last stop he passes behind the phone and comes back in from the left.
  const stop = i => 76 + 108 * i
  const crawl = ease(t / .9)
  let snail = mix(stop(index - 1), stop(index), crawl)
  if (index === 0) snail = crawl < .5 ? mix(stop(3), 520, crawl * 2) : mix(-60, stop(0), crawl * 2 - 1)
  one('.snail').style.transform = `translateX(${snail - 41}px) scaleX(${-1 + .08 * Math.sin(crawl * 4 * Math.PI)})`
  const blink = clamp(Math.abs(t - scene.seconds * .62) / .12)
  for (const eye of all('.kurt-eye')) eye.style.transform = `scaleY(${.1 + .9 * blink})`
  all('.stop').forEach((el, i) => {
    el.style.left = stop(i) + 'px'
    el.style.background = i < index || (i === index && crawl > .8) ? '#fd4f00' : '#fff7f1'
  })
}

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ deviceScaleFactor: 2 })
  await layout(page, width, height, html)
  // Start inside the first scene, so a paused or loading image shows a finished frame.
  const at = seconds => page.evaluate(animate, { scenes, time: (seconds + .9) % total })
  const shot = { omitBackground: true }
  const times = process.argv.slice(2).map(Number)
  for (const t of times) {
    await at(t)
    await page.screenshot({ ...shot, path: `readme-${t}.png` })
  }
  if (!times.length) {
    await encode(page, fps, ['-c:v', 'libwebp_anim', '-pix_fmt', 'yuva420p', '-quality', '80', '-compression_level', '6', '-loop', '0', file('video/kurt-readme.webp')], async frame => {
      for (let i = 0; i < Math.round(total * fps); i++) {
        await at(i / fps)
        await frame()
      }
    }, shot)
    await at(scenes[0].seconds + .5)
    await encode(page, 1, ['-c:v', 'libwebp', '-pix_fmt', 'yuva420p', '-quality', '85', file('video/kurt-readme-still.webp')], frame => frame(), shot)
  }
} finally {
  await browser.close()
}
