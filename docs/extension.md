# Browser extension

The extension in `extension/` adds Kurt's odds to a bahn.de results page you already have open. Each long-distance connection gets a badge, and one can get Kurt's mark: the highest odds of at least 30 % that has a backup on the same page leaving within 2 hours and arriving at most 20 minutes later. The app looks for the same train first, but when there is none it still names the best remaining one and says so. A card that already shows a delay or cancellation shows no odds and no mark, only that the posted delay won't count.

A card whose text names FlixTrain, WESTbahn, European Sleeper or Eurostar, or one of their train labels, gets a badge saying so. It has no odds and can't be the pick or a backup. The app hides these trips.

Optionally (settings, off by default), each badge also shows how often the trip reaches your stop on time, meaning under 5 minutes late, and how late it typically is when it is late, from the same train files, counting all days, only your trip's weekday, or the route in general. It is paused since the 13 December 2026 timetable change. See `docs/on-time.md`.

The extension only reads the page. It never clicks, fills in or loads anything on bahn.de.

After installing or updating, a page says what Kurt reads and sends. Until you agree there, the extension reads nothing on bahn.de and sends no requests. The switch in the popup turns it off again.

## Install

Run `npm ci && npm run build` in `extension/` (this bundles the app's odds code from `frontend/src/core/` into `extension/dist/odds.js`). Then open `chrome://extensions`, turn on Developer mode, choose Load unpacked and select `extension/`. The default site is `https://kurtfaehrt.de`. In the settings, you can change the Kurt site that serves `/data/odds/` (HTTPS, or HTTP on localhost).

## How it works

The service worker computes the odds with the same code as the app. It fetches `/data/odds/index-v2.json` and one file per train from the Kurt site (for trips arriving from 13 December 2026, one file per boarding station from `odds/similar-v1/` instead, and one from `odds/similar-miss-v1/` for a change, see `docs/odds.md`), and looks the route up on Transitous (`api.transitous.org`) to count a missed change, at most 60 `/plan` calls a day. A session `declarativeNetRequest` rule sets `User-Agent: kurt-extension/<version> (+https://github.com/flix-wg/spaetkauf)` on those Transitous requests, since extension requests carry no Referer. Odds are cached for ten minutes. A custom Kurt site must be rebuilt with this version's `export_static.py` first; without `index-v2.json` it counts as unreachable. A missing train file means no odds on that card; an unreachable site shows an error and the page retries.

## What it sends

The extension computes odds from Kurt files. The Kurt site (or your own server) sees your IP address and which files you load, so which trains and stations you look up. Transitous receives start, destination, date, departure time, IP address and a technical extension identifier. "Open in Kurt" passes start, destination, date and time to the Kurt site. Page structure, prices and account data are not sent. Chrome stores settings; Google syncs them if sync is on. Search counters and status data stay local. The extension loads no analytics. Nothing goes to bahn.de beyond the page you loaded.

## Tests

From `extension/`: `npm test` (builds the bundle; golden cases in `test/golden.json` come from `scripts/export_golden.py`). `npm run e2e` needs Playwright with Chromium and serves the fixtures and static odds locally, with bahn.de and Transitous blocked.

## Limits

The static version has not been tried on live bahn.de yet. The pick only sees backups shown on the page, so it can miss one the app would find. A bahn.de layout change can break the built-in parser. An excluded operator is only found by its name or train label on the card; a notice that names one flags the card too. For trips arriving before 13 December 2026: when Transitous fails, takes over 4 seconds or the start station is unknown, only the last train's history counts. From 13 December, trips with a change then get no odds, because the change station comes from Transitous: it has to list the same two trains with the same departure and arrival, and only one station to change at. Kurt looks up about the first 10 trips of the page's first day, so later cards with a change may get none. Direct trips need clear station names on the page.

## Data

Delay data: Deutsche Bahn (DB InfraGO Timetables API) via [piebro/deutsche-bahn-data](https://github.com/piebro/deutsche-bahn-data), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), aggregated by Kurt. Stations and routes: [Transitous](https://transitous.org/sources/), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. The popup and settings show the same credits.
