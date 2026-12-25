# Kurt artwork and video

Open the SVGs, PNGs and MP4s directly. For the animated station, run `npm --prefix frontend run dev` and open the printed URL in a fresh browser profile. The search page plays the 4.8-second scene once, or shows a still with reduced motion.

## Rebuild from the repository root

Use Node 24, Chromium from Playwright and FFmpeg with libx264, libvpx-vp9 and libwebp. Set `FFMPEG` if the executable is outside PATH.

```sh
npm --prefix frontend ci
npm --prefix extension ci
(cd frontend && npx playwright install chromium)
(cd frontend && node scripts/icons.mjs && node scripts/og.mjs && npm run build)
npm --prefix extension run build
node marketing/capture.mjs
node marketing/store.mjs
node marketing/video/render.mjs
node marketing/video/readme.mjs
```

The SVGs in `frontend/src/brand/` are the editable originals. `kurt.svg` and `compact.svg` use an 80×60 viewBox, `wordmark.svg` uses 186×60 and `platform.svg` uses 400×64. The icon command also syncs the inline splash and extension badge. The station lives in `frontend/src/components/Platform.tsx` and `platform.css`.

## Exports

Paths start at the repository root. Sizes are in bytes. Paired values follow the order of the paths or languages shown. Run the commands above in order after changing the artwork or product.

| File | Pixels | Bytes | Generator |
| --- | --- | ---: | --- |
| `frontend/public/favicon.svg`, `favicon.ico` | vector, 32² | 738, 1544 | `icons.mjs` |
| `frontend/public/apple-touch-icon.png` | 180² | 8107 | `icons.mjs` |
| `frontend/public/icon-{192,512}.png` | 192², 512² | 8569, 24121 | `icons.mjs` |
| `frontend/public/icon-maskable-512.png` | 512² | 19631 | `icons.mjs` |
| `extension/icons/{16,32,48,128}.png` | 16², 32², 48², 128² | 668, 1522, 2454, 6981 | `icons.mjs` |
| `frontend/public/og.png`, `og-en.png` | 1200×630 | 81619, 78525 | `og.mjs` |
| `marketing/phone/{de,en}/welcome.png` | 1170×2532 | 290227, 254026 | `capture.mjs` |
| `marketing/phone/{de,en}/search.png` | 1170×2532 | 171752, 155027 | `capture.mjs` |
| `marketing/phone/{de,en}/pick.png` | 1170×2532 | 231870, 213833 | `capture.mjs` |
| `marketing/phone/{de,en}/details.png` | 1170×2532 | 290656, 261205 | `capture.mjs` |
| `marketing/phone/{de,en}/watch.png` | 1170×2532 | 234497, 213830 | `capture.mjs` |
| `marketing/store/{de,en}/1-results.png` | 1280×800 | 122194, 114354 | `store.mjs` |
| `marketing/store/{de,en}/2-odds.png` | 1280×800 | 234007, 212012 | `store.mjs` |
| `marketing/store/{de,en}/3-plan-b.png` | 1280×800 | 143716, 128833 | `store.mjs` |
| `marketing/store/{de,en}/4-popup.png` | 1280×800 | 136504, 128434 | `store.mjs` |
| `marketing/store/{de,en}/promo-small.png` | 440×280 | 20632, 18767 | `store.mjs` |
| `marketing/store/{de,en}/promo-marquee.png` | 1400×560 | 93247, 89013 | `store.mjs` |
| `kurt-loop.{mp4,webm}` (release) | 960×540, 6 s | 304726, 376175 | `render.mjs loop` |
| `kurt-landscape.mp4` (release) | 1920×1080, 40 s | 5533773 | `render.mjs landscape` |
| `kurt-portrait.mp4` (release) | 1080×1920, 40 s | 7590218 | `render.mjs portrait` |
| `marketing/video/kurt-readme.webp` | 1660×960, 12 s | 1840788 | `readme.mjs` |
| `marketing/video/kurt-readme-still.webp` | 1660×960 | 73140 | `readme.mjs` |

The loop and the two promos are in the [`promo-videos` release](https://github.com/flix-wg/spaetkauf/releases/tag/promo-videos), not in git; `render.mjs` writes them to `marketing/video/`. Both promos use German on-screen captions. The MP4 and WebM videos run at 24 fps without audio. Use a generator argument to render just one format.

The README animation is an animated WebP with English captions, 20 fps and transparent corners, because GitHub does not play a committed MP4 inline. The still replaces it for readers who prefer reduced motion. `readme.mjs 0 3.6 9` only writes those seconds as PNGs into the current directory.

## Example journey

The captures run offline. Playwright drives the production build and renders the extension’s real badges and popup against a neutral results layout with simulated Chrome storage and server status. The travel times come from the 31 October 2026 Hamburg–Köln example, replayed for Saturday 19 December to exercise the new timetable logic. Label phone shots as examples when posting. These times are not a live timetable.

`journey.json` contains the two station records and Hamburg → Köln IC/ICE departure rows from 09:45 through 15:45 from the local similar-v1 export. The app and extension calculate the odds independently. Credit [piebro/deutsche-bahn-data](https://huggingface.co/datasets/piebro/deutsche-bahn-data), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), aggregated and filtered for this route, November 2025 through October 2026.
