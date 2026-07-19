# Live market-data correction implementation plan

**Goal:** Replace synthetic price-derived calculations with dynamic, split-adjusted provider data while making provenance and remaining demo fields unmistakable.

## Tasks

1. Add a normalized market-series provider contract and a Yahoo Chart adapter for credential-free local fallback. Parse adjusted closes, volume, quote timestamp, delay metadata, and source identifiers. Treat Yahoo as unofficial and DELAYED, never guaranteed LIVE.
2. Add an optional Twelve Data configuration path for a supported credentialed integration, documented without hardcoded keys.
3. Add a provenance-rich `market_daily_bars` table and repository upserts. Prefer real provider bars over deterministic demo `price_points`; join SPY adjusted history for relative-performance calculations.
4. Add a refresh service with an age threshold, network timeout, per-symbol error isolation, source-status updates, and a route for manual refresh.
5. Refresh before rendering the watchlist and stock detail pages. Clearly expose provider, as-of time, adjusted-history status, and refresh failures.
6. Ensure demo earnings, options, analyst, forecast, narrative, and social fields remain explicitly labelled DEMO/EXPERIMENTAL and are never described as verified or live.
7. Add fixture-based provider/parser and repository/calculation tests, then run test, lint, typecheck, and production build.
8. Run the local app and verify the homepage and a stock-detail route end-to-end.
