# Context detected

- **UI framework** — Browser ES modules, DOM and CSS.
- **Backend** — Yes. Node serves local assets and proxies two public archive routes in `web/server.js`.
- **Data access** — REST and local storage in `web/public/archive.js`. Stockfish runs in a local web worker.
- **Skipped checks** — No database or authentication layer exists. Vendored packages, generated assets and lockfiles are outside the review.

## Structural review

| Scope | Severity | Findings and recommendations |
| --- | --- | --- |
| web/server.js and web/public/archive.js | Low | The server restricts archive routes and forwards read-only requests. Keep API parsing and username storage in the archive module. |
| web/public/app.js, studio.js and ui.js | Low | Archive controls, review state and shared rendering are separate. Large archives stay in memory. If large histories cause memory pressure, move older PGNs into IndexedDB in the archive layer. |
| web/public/engine.js and chesslogic.js | Low | Worker scheduling and chess reasoning are separate. Keep the forced-mate regression test when changing search settings. |
| web/public/index.html, theme.css and layout.css | Low | No structural issue found. The shared theme exceeds 400 nonblank lines of declarative CSS, with responsive rules grouped together. |
| web/review.test.js | Low | Browser checks need a running local server and Google Chrome. No structural issue found. |

Counts exclude blank lines and comments. Retain the current file structure. Browser checks covered desktop and phone layouts, the sample game, game selection and public archive access. A full personal archive was unavailable for verification.

## Summary review

**Low severity**. The browser modules in `web/public/stats.js` and `web/public/summary.js` separate score calculations from presentation. There are no new backend or storage calls. Keep grade definitions and score thresholds in the stats module. The endgame and tactical boundaries are estimates, documented in README.md.
