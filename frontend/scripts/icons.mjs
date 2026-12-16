import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const svg = name => readFileSync(`src/brand/${name}.svg`, 'utf8').trim()
const mark = svg('kurt')
const compact = svg('compact')
const icon = (size, fill = 0.84, round = false) => {
  const width = fill * 100
  const art = (size <= 32 ? compact : mark).replace('<svg ', `<svg width="${width}" height="${width * .75}" x="${50 - width / 2}" y="${50 - width * .375}" `)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="color:#14161a;--shell:white"><rect width="100" height="100" rx="${round ? 22 : 0}" fill="#FD4F00"/>${art}</svg>`
}

writeFileSync('public/favicon.svg', icon(32, .9, true) + '\n')
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const [file, size, fill, round] of [
    ['public/icon-192.png', 192], ['public/icon-512.png', 512],
    ['public/apple-touch-icon.png', 180], ['public/icon-maskable-512.png', 512, .66],
    ...[16, 32, 48, 128].map(n => [`../extension/icons/${n}.png`, n, n < 48 ? .9 : .84, true]),
  ]) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<body style="margin:0">${icon(size, fill, round)}</body>`)
    await page.screenshot({ path: file, omitBackground: !!round })
  }
} finally {
  await browser.close()
}
// One 32px PNG inside an ICO container.
const png = readFileSync('../extension/icons/32.png')
const head = Buffer.alloc(22)
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head[6] = head[7] = 32
head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18)
writeFileSync('public/favicon.ico', Buffer.concat([head, png]))

// Keep the first paint and the extension's isolated badge in sync without runtime fetches.
const splash = mark.replace('<svg ', '<svg class="kurt kurt-crawl" aria-hidden="true" ')
const html = readFileSync('index.html', 'utf8')
writeFileSync('index.html', html.replace(/<svg class="kurt kurt-crawl"[\s\S]*?<\/svg>/, splash.replaceAll('\n', '\n          ')))
const badge = compact.replace('<svg ', '<svg width="24" height="18" style="color:#14161a;--shell:white" aria-hidden="true" ').replace(/\n */g, '')
const overlay = '../extension/src/overlay.js'
writeFileSync(overlay, readFileSync(overlay, 'utf8').replace(/const snail = .*;/, `const snail = '${badge}';`))
