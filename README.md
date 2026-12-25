# Kurt

Buy the cheap ticket for a train that is often late; if it is, ride another one.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="marketing/video/kurt-readme-still.webp">
  <img src="marketing/video/kurt-readme.webp" width="830" alt="Example in the Kurt app: search Hamburg to Köln. Kurt picks the 11:45 train, with a 47% chance of arriving 20 or more minutes late, from past runs of similar trains. Buy the saver ticket for it. Once DB shows it 20 or more minutes late in Köln, take another eligible DB train instead, here the one at 12:09.">
</picture>

[Open Kurt](https://kurtfaehrt.de) · [Chrome extension](https://chromewebstore.google.com/detail/hkoaajnnlmdnbnmkllghpnbidcjffppd) · [![CI](https://github.com/flix-wg/spaetkauf/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/flix-wg/spaetkauf/actions/workflows/ci.yml)

## How it works

1. **Search your trip.** Kurt shows how likely a train is to arrive 20 or more minutes late, and which one to take instead.
2. **Buy the cheap ticket for the late one.** You book it on bahn.de yourself.
3. **If it is late, ride another.** If it is on time, you still paid the low price.

A Deutsche Bahn saver ticket (Sparpreis) is only valid on the train you booked. Once DB shows that train reaching your destination 20 or more minutes late, the binding is lifted and you can take another eligible DB train (within Germany; 60 minutes on international trips); from 60 minutes late you usually also get part of the fare back. A delay that was already posted when you bought the ticket doesn't count.

Kurt ranks long-distance connections by how often they arrived 20+ minutes late in the past and suggests a backup. Since the timetable change on 13 December 2026, the odds come from similar trains on the same route instead of the exact train, and only exist for direct trips and trips with one change of 10 to 60 minutes between two long-distance trains ([details](docs/odds.md#new-timetable-arrivals-from-13-december-2026)). They describe past runs, not a promise.

Kurt started at Junction 2026. It is not affiliated with Deutsche Bahn and never calls bahn.de or any DB service; you book and claim there yourself.

## Run it yourself

You need Python 3.12 with [uv](https://docs.astral.sh/uv/) and Node 22 or newer:

```bash
bash scripts/fetch_data.sh
uv run --project backend python scripts/export_static.py --odds data/odds.sqlite --history data/history.duckdb --out frontend/public/data
bash scripts/fetch_duckdb_ext.sh
cd frontend && npm ci && npm run dev
```

Open http://localhost:5710. No backend or API keys are needed: the browser computes odds, queries history with DuckDB-WASM, and requests routes from Transitous. Booked trips stay in this browser. Set operator details in `frontend/.env.local` using `frontend/.env.example`.

Checks: in `frontend/`, run `npm test`, `npm run typecheck` and `npm run build`; in `extension/`, run `npm test`. The retained backend has its own checks: `cd backend && uv run ruff check . && uv run pytest -q`. See [self-hosting](docs/self-hosting.md) for the static build and Pages deployment.

## Browser extension

The extension shows Kurt's odds on a bahn.de results page. Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/hkoaajnnlmdnbnmkllghpnbidcjffppd), or by hand: clone this repo, run `npm ci && npm run build` in `extension/`, open `chrome://extensions`, turn on Developer mode, click Load unpacked and pick the `extension/` folder. It works out the odds itself from the Kurt site's static files; set that site in the extension's options.

## Docs

- [How the odds are computed](docs/odds.md)
- [Run history](docs/history.md)
- [On-time figures in the extension](docs/on-time.md)
- [The extension](docs/extension.md)
- [Self-hosting](docs/self-hosting.md)
- [Artwork and videos](marketing/README.md)

## Data and licence

Delay history: Deutsche Bahn (DB InfraGO Timetables API), collected by [piebro/deutsche-bahn-data](https://github.com/piebro/deutsche-bahn-data) and licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The odds and run history are derived from it (arrivals in the newest 12 months it publishes, aggregated into late rates per train and stop; rebuilt when a new month comes out and published as `data-*` releases of this repository), as is `data/backtest.json`; all are also CC BY 4.0.

Routes and live delays: [Transitous](https://transitous.org) ([data sources](https://transitous.org/sources/)), map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

Code: [MIT](LICENSE).
