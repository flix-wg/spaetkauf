# Kurt

Static web app and Chrome extension. They show how often Deutsche Bahn long-distance trains arrive 20+ minutes late, pair each with a train to ride instead, and watch a booked trip. Everything runs in the browser; there is no server.

Where things are:
- `frontend/`: the app. `frontend/src/core/` holds the odds and picks code, which the extension bundles too.
- `extension/`: the Chrome extension, see `docs/extension.md`.
- `scripts/`: builds the data files, see `docs/odds.md` and `docs/history.md`.
- `marketing/`: artwork, screenshots and videos with their generators, see `marketing/README.md`.
- `backend/`, `deploy/`: the old server, no longer deployed (`docs/self-hosting.md`). Scripts and CI still import from `backend/app` and use its uv environment, so keep it working.
- `openspec/`: the original hackathon plan, history only. The docs and the code win.

Rules:
- Never send a request to bahn.de or any Deutsche Bahn host, in code, tests or by hand. Links only.
- Never print or commit secrets. They live in gitignored `.env` files and in GitHub secrets.
- No personal data in outside requests, neither in URLs, headers nor bodies. Scripts take their client name from `SPAETKAUF_CLIENT_NAME`.
- Odds describe past runs. Don't word them as a promise, in the app or the docs.
- Few, meaningful tests; few comments.
- Commit messages: short, imperative, no AI or tool attribution, no co-author trailers.
- A push to `main` deploys the site.

Checks (setup is in `README.md`):
- `frontend/`: `npm test`, `npm run typecheck`, `npm run build`
- `extension/`: `npm test`; `npm run e2e` for changes to the content script or service worker
- `backend/`: `uv run ruff check . && uv run pytest -q`
