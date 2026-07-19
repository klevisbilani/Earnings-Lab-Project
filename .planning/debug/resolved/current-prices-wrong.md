---
status: resolved
trigger: "Screenshot shows incorrect current prices, including TSLA $330 and pre-split NFLX $1,218, and user requests correct reliable prices."
created: 2026-07-19
updated: 2026-07-19
---

## Symptoms

- Expected behavior: Price column shows a clearly sourced, split-adjusted latest market close with a timestamp.
- Actual behavior: Price column shows deterministic synthetic seed anchors such as NFLX 1218.4 and TSLA 329.8.
- Errors: No runtime error; this is a data-integrity failure.
- Timeline: Present since initial demo seed creation.
- Reproduction: Open `/` and inspect the Price column.

## Current Focus

- hypothesis: Hardcoded demonstration anchors are presented prominently enough to be mistaken for market observations, and the synthetic price series inherits those anchors.
- test: Trace `stocks.price` from SQLite to seed source and compare all ten values with sourced split-adjusted closes.
- expecting: Every displayed price matches `src/lib/seed.ts`, not a real provider.
- next_action: Resolved and verified.
- reasoning_checkpoint: Current price and historical chart cannot be corrected independently if the same synthetic series supplies momentum and moving-average features.

## Evidence

- timestamp: 2026-07-19T00:00:00+02:00
  finding: `src/lib/seed.ts` hardcodes NFLX 1218.4, TSLA 329.8, MU 151.3, and GOOGL 196.5.
- timestamp: 2026-07-19T00:00:01+02:00
  finding: SQLite `stocks` table exactly matches those hardcoded values and marks each row DEMO.

## Eliminated

- hypothesis: UI formatting or currency conversion error.
  reason: The raw SQLite values match the rendered values.

## Resolution

- root_cause: Current prices were hardcoded synthetic anchors and the price column did not expose source-specific status or timestamps. NFLX also ignored its November 2025 ten-for-one split.
- fix: Added separate delayed market-price observations with source URLs and timestamps, corrected all ten July 17 closes, rescaled only the synthetic chart path to preserve its percentage features, retained DEMO labels for historical and model inputs, and migrated the existing database without deleting locked forecasts.
- verification: 12 tests passed, lint passed, TypeScript passed, production build passed, and repository output matched all ten verified closes with DELAYED status and July 17 timestamps.
- files_changed: src/lib/db/schema.sql, src/lib/domain/types.ts, src/lib/seed.ts, src/lib/repositories/research-repository.ts, src/lib/repositories/price-snapshot.test.ts, scripts/update-price-snapshots.ts, src/components/app-shell.tsx, src/components/watchlist-table.tsx, src/app/page.tsx, src/app/stocks/[ticker]/page.tsx, src/app/earnings/page.tsx, README.md, package.json
