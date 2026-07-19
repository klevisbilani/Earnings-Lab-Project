# Earnings Lab Design System

## Scene

A researcher compares the next earnings setups on a 27-inch monitor in a dim home office, then opens one name to inspect provenance and uncertainty before locking a hypothesis.

## Visual strategy

Restrained dark product UI. Warm charcoal surfaces prevent a generic blue finance-terminal look. A muted amber focus color marks active research context; green and red are reserved for directional meaning. Borders, spacing, and typography create hierarchy rather than ornamental cards.

## Tokens

- Background: `oklch(0.15 0.008 70)`
- Raised surface: `oklch(0.19 0.009 70)`
- Rule: `oklch(0.29 0.01 70)`
- Primary text: `oklch(0.92 0.008 75)`
- Muted text: `oklch(0.66 0.01 75)`
- Focus: `oklch(0.76 0.11 75)`
- Positive: `oklch(0.72 0.13 150)`
- Negative: `oklch(0.67 0.16 25)`
- Warning/demo: `oklch(0.76 0.12 85)`

Use the system sans stack for interface text and the system monospace stack for tickers, figures, timestamps, and provenance identifiers. Corners are modest (6 to 10px). Motion is limited to 160ms state transitions.

## Responsive behavior

Desktop uses a persistent compact left rail and wide tables. Below 900px the rail becomes a horizontal scrollable navigation bar. Tables retain information density through horizontal scrolling; summary panels stack without hiding provenance or status labels.
