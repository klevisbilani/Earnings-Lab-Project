---
status: resolved
trigger: "Runtime RangeError: Invalid time value in dateTime on the stock page"
created: 2026-07-19
updated: 2026-07-19
---

## Root cause

After dynamic Yahoo history succeeded, the snapshot contained two provider-derived observations and no DEMO observation. `demoObservation?.retrievedAt` therefore produced `undefined`. The shared `dateTime` formatter guarded only against `null`, constructed an invalid Date, and `Intl.DateTimeFormat.format()` threw `RangeError: Invalid time value`.

## Fix

- `dateTime` and `shortDate` now accept null, undefined, empty, or malformed strings and return `MISSING` safely.
- The stock detail provenance call sites explicitly coalesce absent timestamps to null.
- Added formatting regression tests.

## Verification

- Targeted formatter tests: 2 passed.
- Full suite: 20 tests passed.
- TypeScript: passed.
- ESLint: passed.
- Next.js production build: passed, all 14 pages generated.
- Running dev server returned HTTP 200 for `/stocks/MU` after hot reload.

## Files changed

- `src/lib/format.ts`
- `src/lib/format.test.ts`
- `src/app/stocks/[ticker]/page.tsx`
