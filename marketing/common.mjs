import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const frontend = createRequire(new URL('../frontend/package.json', import.meta.url))
export const { chromium } = frontend('playwright')
export const file = path => fileURLToPath(new URL(path, import.meta.url))
export const read = path => readFileSync(file(path), 'utf8')
export const art = name => read(`../frontend/src/brand/${name}.svg`)
export const image = data => 'data:image/png;base64,' + data.toString('base64')
export const brand = `<div class="brand">${art('kurt')}${art('wordmark')}</div>`
export const styles = [
  ['Display', 'space-grotesk', 700], ['Text', 'inter', 500], ['Mono', 'jetbrains-mono', 700],
].map(([family, pkg, weight]) => {
  const font = readFileSync(file(`../frontend/node_modules/@fontsource/${pkg}/files/${pkg}-latin-${weight}-normal.woff2`))
  return `@font-face{font-family:${family};font-weight:${weight};src:url(data:font/woff2;base64,${font.toString('base64')})}`
}).join('') + `
*{box-sizing:border-box}
body{margin:0;background:white;color:#14161a;font:500 26px/1.4 Text;overflow:hidden}
.brand{display:flex;align-items:center;gap:.25em;font-size:46px}
.brand svg:first-child{width:1.66em}
.brand svg:last-child{width:2.95em}
h1{margin:0;font:700 64px/1.02 Display;letter-spacing:-.055em}
p{margin:0}
`
export async function layout(page, width, height, content) {
  await page.setViewportSize({ width, height })
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>${styles}</style>${content}`)
  await page.evaluate(() => document.fonts.ready)
}

// Pipes PNG frames to FFmpeg. `draw` gets a function that takes one screenshot and sends it.
export async function encode(page, fps, args, draw, screenshot) {
  const ff = spawn(process.env.FFMPEG || 'ffmpeg',
    ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-', ...args], { stdio: ['pipe', 'ignore', 'inherit'] })
  await once(ff, 'spawn')
  const done = once(ff, 'close')
  try {
    await draw(async () => {
      if (!ff.stdin.write(await page.screenshot(screenshot))) await once(ff.stdin, 'drain')
    })
  } finally {
    ff.stdin.end()
  }
  if ((await done)[0]) throw Error('FFmpeg failed')
}
