// Build step: licence notices for everything that ships in the site, read from the installed packages.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Dev dependencies whose code still ends up in the bundle, the stylesheet or the service worker.
const BUNDLED = [
  'idb', 'rolldown', 'tailwindcss', 'vite', 'vite-plugin-pwa', 'workbox-core', 'workbox-expiration', 'workbox-precaching',
  'workbox-routing', 'workbox-strategies', 'workbox-window',
]

// Packages published without their licence file, copied from the repository at the pinned version.
const MISSING: Record<string, string> = {
  '@duckdb/duckdb-wasm': `Copyright 2018-2025 Stichting DuckDB Foundation

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`,
}

// Libraries compiled into DuckDB's WebAssembly; update with scripts/fetch_duckdb_ext.sh.
const DUCKDB = 'licenses/duckdb-1.4.3.txt'

interface Package {
  name: string
  version: string
  license?: string
  licenses?: { type: string }[]
  repository?: string | { url: string }
}

function notice(dir: string) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Package
  const license = pkg.license ?? pkg.licenses?.map((l) => l.type).join(', ')
  const repository = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
  const texts = readdirSync(dir)
    .filter((file) => /^(licen[cs]e|notice|copying|copyright)/i.test(file))
    .sort()
    // Vite also lists the dependencies of its build tool there; those don't ship.
    .map((file) => readFileSync(join(dir, file), 'utf8').split('# Licenses of bundled dependencies')[0].trim())
  if (!texts.length && MISSING[pkg.name]) texts.push(MISSING[pkg.name])
  return [`${pkg.name} ${pkg.version}\nLicence: ${license}${repository ? `\n${repository}` : ''}`, ...texts].join('\n\n')
}

export function licensesTxt(root = '.') {
  const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as { packages: Record<string, { dev?: boolean }> }
  const dirs = Object.keys(lock.packages).filter((dir) => dir && !lock.packages[dir].dev)
  const all = [...dirs, ...BUNDLED.map((name) => `node_modules/${name}`)].sort()
  const notices = [...all.map((dir) => notice(join(root, dir))), readFileSync(join(root, DUCKDB), 'utf8').trim()]
  return `Kurt uses the following software and fonts.\n\n${notices.join(`\n\n${'-'.repeat(80)}\n\n`)}\n`
}
