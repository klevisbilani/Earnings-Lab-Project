---
spike: 001
name: netflix-point-in-time-forecast
type: standard
validates: "Given pre-release NFLX inputs, when a cutoff-safe model runs, then it emits a sealed direction probability and move distribution that can be scored separately"
verdict: PARTIAL
related: []
tags: [earnings, options, prediction-markets, momentum, backtest]
---

# Spike 001: Netflix Point-in-Time Forecast

## What This Validates

Given only data timestamped no later than Netflix's July 16, 2026 4:00 p.m. ET cutoff, the model must produce a deterministic probability and move distribution without opening the outcome file. A second process may then score the sealed output against the following regular-session close.

## Research

| Approach | Pros | Cons | Status |
|---|---|---|---|
| Untrained transparent ensemble | Auditable and leakage-resistant | Coefficients are not calibrated | Chosen for pipeline spike |
| Fit a model on one NFLX event | Appears quantitative | Impossible; severe overfit | Rejected |
| LLM narrative prediction | Can synthesize qualitative context | Non-deterministic and hindsight-prone | Rejected |
| Options-only forecast | Strong magnitude baseline | Little directional information | Used for distribution scale only |

The Polymarket contract was an EPS-beat contract, not a stock-direction contract. Its pre-cutoff probability was 59.5%, and its roughly $2.5K total volume makes it a low-confidence fundamental feature. Published options estimates ranged from 7.3% one week before the event to roughly 8.7–9.4% near the event; the spike freezes 8.7% as its day-of scale and records the uncertainty.

## How to Run

```bash
cd /Users/klevisbilani/earnings-lab/.planning/spikes/001-netflix-point-in-time-forecast
python3 -m unittest -v test_model.py
python3 model.py
python3 score.py
python3 -m unittest -v test_model_v02.py
python3 model_v02.py
python3 score_v02.py
python3 -m http.server 8765
```

Open `http://localhost:8765` and use the reveal button to show the held-out outcome.

## What to Expect

The model should emit a low-confidence DOWN call, a probability rather than certainty, and a range driven primarily by the pre-event options-implied move. Revealing the outcome must not change the forecast file.

## Investigation Trail

1. Yahoo's chart endpoint returned HTTP 429, so cutoff-filtered Nasdaq historical prices were used.
2. Polymarket search found an NFLX Q2 contract, but inspection showed it predicted GAAP EPS above $0.79 rather than stock direction. Its role was reduced accordingly.
3. The public Polymarket price history showed 59.5% at the 20:00 UTC cutoff. Later 99.95% observations were post-release and excluded.
4. NFLX was almost flat versus its 20-day average but 8.1% below its 50-day average, 20.9% below its 200-day average, and had underperformed QQQ by roughly 30.7 percentage points over 60 sessions.
5. Options estimates differed by observation time and methodology. The model records the range and assigns medium confidence instead of pretending there is one canonical value.

## Results

The original blind v0.1 forecast called DOWN with 56.84% probability and a −1.50% point estimate. The held-out next-close return was −7.2629%, so direction and the broad options-scaled interval were correct, while the point estimate missed by 5.7629 percentage points.

The v0.2 methodology separates four different questions:

- **Direction:** 63.26% DOWN, combining continuous momentum/trend features with Beta-smoothed recent reactions.
- **Magnitude:** 70% inside the ±8.7% implied band and 30% outside; Q10/Q25/Q50/Q75/Q90 are −12.82%, −7.51%, −2.57%, +3.93%, and +9.51%.
- **Fundamental expectation:** 59.5% probability of GAAP EPS beating $0.79, explicitly excluded from stock direction.
- **Reaction path:** no forecast issued because cutoff-safe after-hours/open/close history is missing.

All 10 v0.1 and v0.2 tests pass. v0.2 scores direction correctly, contains the actual return within Q25–Q75, and reduces the median absolute error to 4.6968 percentage points. This is **not evidence of predictive improvement**: v0.2 was designed after the NFLX result was known. It is a retrospective methodology test that must be frozen and evaluated on new events using walk-forward calibration.

**Verdict: PARTIAL.** The point-in-time isolation, signal separation, missing-data behavior, deterministic probabilities, and scoring pipeline work. Predictive value remains unvalidated.
