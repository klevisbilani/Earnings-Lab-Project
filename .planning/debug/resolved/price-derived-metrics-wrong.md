# Resolved: price-derived metrics were wrong

## Root cause

The dashboard calculated returns and moving averages from deterministic demonstration `price_points`. A later correction rescaled those curves to newer closes but did not replace their shape, so every derived metric remained synthetic.

## Fix

- Added dynamic Yahoo Chart fallback and optional Massive REST providers.
- Added provenance-rich `market_daily_bars` storage and use of split-adjusted close.
- Provider history takes precedence only when at least 253 usable bars exist.
- SPY relative performance uses aligned bars from the same provider.
- Failed/unavailable dynamic history now renders MISSING instead of synthetic return/MA values.
- Demo analyst revisions and options values are excluded from forecast calculations.
- Untrained baseline confidence is capped and cannot show HIGH confidence.

## Verification

- Parser fixture confirms a 10:1 raw-price split does not enter adjusted return calculations.
- Repository fixture confirms provider bars and aligned SPY bars drive momentum.
- Short/incomplete provider histories retain honest DEMO fallback status.
- 16 automated tests passed.
- TypeScript, ESLint, and Next.js production build passed.
- The managed workspace denied external DNS/provider access, and the application recorded the refresh as MISSING instead of presenting stale synthetic metrics.
