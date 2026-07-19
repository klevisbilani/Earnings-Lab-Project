# Spike Manifest

## Idea

Test whether a private earnings-research system can create auditable, point-in-time forecasts from only information available before a company's earnings release, then score those forecasts against outcomes kept in a separate file.

## Requirements

- Forecast inputs must have timestamps at or before the declared cutoff.
- The forecast model must not read the outcome file.
- Direction and magnitude must be forecast separately.
- The primary outcome is previous regular close to next regular close.
- After-hours and next-open returns are secondary outcomes.
- Prediction-market contracts must be used according to their exact resolution question.
- Missing data must reduce confidence rather than be invented.
- One event is a pipeline test, not evidence of predictive power.

## Spikes

| # | Name | Type | Validates | Verdict | Tags |
|---|------|------|-----------|---------|------|
| 001 | netflix-point-in-time-forecast | standard | Given pre-release NFLX inputs, when a cutoff-safe model runs, then it emits a sealed direction probability and move distribution that can be scored separately | PARTIAL | earnings, options, prediction-markets, momentum, backtest |
