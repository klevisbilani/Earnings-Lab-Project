PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS stocks (
  ticker TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  sector TEXT NOT NULL,
  price REAL NOT NULL,
  next_earnings_at TEXT NOT NULL,
  next_earnings_status TEXT NOT NULL DEFAULT 'DEMO' CHECK (next_earnings_status IN ('LIVE','DELAYED','DEMO','MISSING')),
  release_timing TEXT NOT NULL CHECK (release_timing IN ('BMO','AMC')),
  status TEXT NOT NULL CHECK (status IN ('LIVE','DELAYED','DEMO','MISSING')),
  implied_move REAL,
  analyst_eps REAL,
  analyst_revenue REAL,
  analyst_revision REAL,
  prediction_up_probability REAL,
  prediction_question TEXT,
  narrative_score REAL,
  social_score REAL,
  social_z_score REAL,
  data_quality REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS price_points (
  ticker TEXT NOT NULL REFERENCES stocks(ticker),
  date TEXT NOT NULL,
  close REAL NOT NULL,
  volume INTEGER NOT NULL,
  benchmark_close REAL NOT NULL,
  status TEXT NOT NULL,
  as_of TEXT NOT NULL,
  PRIMARY KEY (ticker, date)
);

CREATE TABLE IF NOT EXISTS market_price_observations (
  ticker TEXT NOT NULL REFERENCES stocks(ticker),
  close REAL NOT NULL,
  currency TEXT NOT NULL,
  as_of TEXT NOT NULL,
  published_at TEXT,
  first_observed_at TEXT NOT NULL,
  retrieved_at TEXT NOT NULL,
  data_cutoff TEXT NOT NULL,
  provider TEXT NOT NULL,
  source_id TEXT NOT NULL,
  raw_value TEXT NOT NULL,
  normalized_value TEXT NOT NULL,
  confidence REAL NOT NULL,
  content_hash TEXT,
  status TEXT NOT NULL CHECK (status IN ('LIVE','DELAYED','DEMO','MISSING')),
  PRIMARY KEY (ticker, as_of, provider)
);

-- Provider-derived bars are kept separate from deterministic demo history.
-- adjusted_close is used for returns and moving averages so splits do not create false moves.
CREATE TABLE IF NOT EXISTS market_daily_bars (
  ticker TEXT NOT NULL,
  date TEXT NOT NULL,
  close REAL NOT NULL,
  adjusted_close REAL NOT NULL,
  volume INTEGER NOT NULL,
  provider TEXT NOT NULL,
  source_id TEXT NOT NULL,
  as_of TEXT NOT NULL,
  retrieved_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('LIVE','DELAYED')),
  content_hash TEXT,
  PRIMARY KEY (ticker, date, provider)
);

CREATE INDEX IF NOT EXISTS market_daily_bars_ticker_date
ON market_daily_bars(ticker, date);

CREATE TABLE IF NOT EXISTS earnings_events (
  id TEXT PRIMARY KEY,
  ticker TEXT NOT NULL REFERENCES stocks(ticker),
  fiscal_quarter TEXT NOT NULL,
  announcement_at TEXT NOT NULL,
  forecast_cutoff_at TEXT NOT NULL,
  release_timing TEXT NOT NULL,
  previous_close REAL NOT NULL,
  consensus_eps REAL,
  reported_eps REAL,
  eps_surprise REAL,
  consensus_revenue REAL,
  reported_revenue REAL,
  revenue_surprise REAL,
  guidance TEXT,
  analyst_revision_trend REAL,
  implied_move REAL,
  prediction_market_contracts TEXT,
  pre_earnings_features TEXT,
  after_hours_return REAL,
  next_open_return REAL,
  next_close_return REAL,
  five_session_return REAL,
  intraday_high REAL,
  intraday_low REAL,
  initial_reaction_reversed INTEGER,
  provenance_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS narrative_topics (
  id TEXT PRIMARY KEY,
  ticker TEXT NOT NULL REFERENCES stocks(ticker),
  topic_json TEXT NOT NULL,
  as_of TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS social_attention (
  ticker TEXT PRIMARY KEY REFERENCES stocks(ticker),
  observation_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS management_statements (
  id TEXT PRIMARY KEY,
  ticker TEXT NOT NULL REFERENCES stocks(ticker),
  fiscal_quarter TEXT NOT NULL,
  published_at TEXT NOT NULL,
  release_timing TEXT NOT NULL CHECK (release_timing IN ('BMO','AMC')),
  headline TEXT NOT NULL,
  analysis_json TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_type TEXT NOT NULL,
  analysis_method TEXT NOT NULL,
  retrieved_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('LIVE','DELAYED','DEMO','MISSING')),
  content_hash TEXT NOT NULL UNIQUE
);

CREATE INDEX IF NOT EXISTS management_statements_ticker_published
ON management_statements(ticker, published_at DESC);

CREATE TRIGGER IF NOT EXISTS management_statements_immutable_update
BEFORE UPDATE ON management_statements BEGIN SELECT RAISE(ABORT, 'management statement observations are immutable'); END;
CREATE TRIGGER IF NOT EXISTS management_statements_immutable_delete
BEFORE DELETE ON management_statements BEGIN SELECT RAISE(ABORT, 'management statement observations are immutable'); END;

CREATE TABLE IF NOT EXISTS source_status (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  configured INTEGER NOT NULL,
  last_retrieved_at TEXT,
  description TEXT NOT NULL,
  env_var TEXT
);

-- Forecast inputs, generated forecasts, and outcomes intentionally use separate tables.
CREATE TABLE IF NOT EXISTS forecast_inputs (
  id TEXT PRIMARY KEY,
  ticker TEXT NOT NULL REFERENCES stocks(ticker),
  cutoff_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  input_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS forecasts (
  id TEXT PRIMARY KEY,
  input_id TEXT NOT NULL UNIQUE REFERENCES forecast_inputs(id),
  ticker TEXT NOT NULL REFERENCES stocks(ticker),
  cutoff_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  model_version TEXT NOT NULL,
  output_json TEXT NOT NULL,
  deterministic_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status = 'LOCKED')
);

CREATE TABLE IF NOT EXISTS actual_outcomes (
  id TEXT PRIMARY KEY,
  forecast_id TEXT NOT NULL UNIQUE REFERENCES forecasts(id),
  attached_at TEXT NOT NULL,
  outcome_json TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS forecasts_immutable_update
BEFORE UPDATE ON forecasts BEGIN SELECT RAISE(ABORT, 'locked forecasts are immutable'); END;
CREATE TRIGGER IF NOT EXISTS forecasts_immutable_delete
BEFORE DELETE ON forecasts BEGIN SELECT RAISE(ABORT, 'locked forecasts are immutable'); END;
CREATE TRIGGER IF NOT EXISTS forecast_inputs_immutable_update
BEFORE UPDATE ON forecast_inputs BEGIN SELECT RAISE(ABORT, 'locked forecast inputs are immutable'); END;
CREATE TRIGGER IF NOT EXISTS forecast_inputs_immutable_delete
BEFORE DELETE ON forecast_inputs BEGIN SELECT RAISE(ABORT, 'locked forecast inputs are immutable'); END;

CREATE TABLE IF NOT EXISTS earnings_event_observations (
  id TEXT PRIMARY KEY,
  ticker TEXT NOT NULL REFERENCES stocks(ticker),
  accession_number TEXT NOT NULL,
  form TEXT NOT NULL CHECK (form IN ('8-K','10-Q','10-K')),
  fiscal_period TEXT,
  filing_accepted_at TEXT NOT NULL,
  announcement_at TEXT,
  release_timing TEXT CHECK (release_timing IS NULL OR release_timing IN ('BMO','AMC')),
  timing_basis TEXT NOT NULL CHECK (timing_basis IN ('SEC_FILING_ONLY','COMPANY_IR','LICENSED_PROVIDER')),
  reaction_eligible INTEGER NOT NULL CHECK (reaction_eligible IN (0,1)),
  source_url TEXT NOT NULL,
  provider TEXT NOT NULL,
  source_id TEXT NOT NULL,
  published_at TEXT NOT NULL,
  first_observed_at TEXT NOT NULL,
  retrieved_at TEXT NOT NULL,
  data_cutoff TEXT NOT NULL,
  raw_value TEXT NOT NULL,
  normalized_value TEXT NOT NULL,
  confidence REAL NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  content_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('LIVE','DELAYED')),
  CHECK (
    reaction_eligible = 0 OR (
      announcement_at IS NOT NULL
      AND release_timing IS NOT NULL
      AND timing_basis IN ('COMPANY_IR','LICENSED_PROVIDER')
    )
  ),
  UNIQUE(ticker, accession_number)
);

CREATE INDEX IF NOT EXISTS earnings_event_observations_ticker_time
ON earnings_event_observations(ticker, filing_accepted_at DESC);

CREATE TRIGGER IF NOT EXISTS earnings_event_observations_immutable_update
BEFORE UPDATE ON earnings_event_observations
BEGIN SELECT RAISE(ABORT, 'earnings event observations are immutable'); END;

CREATE TRIGGER IF NOT EXISTS earnings_event_observations_immutable_delete
BEFORE DELETE ON earnings_event_observations
BEGIN SELECT RAISE(ABORT, 'earnings event observations are immutable'); END;

-- Event-window prices are outcomes. Forecast generation must never query this table.
CREATE TABLE IF NOT EXISTS earnings_reaction_observations (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  ticker TEXT NOT NULL REFERENCES stocks(ticker),
  event_type TEXT NOT NULL CHECK (event_type = 'EARNINGS_RESULTS'),
  event_source_url TEXT NOT NULL,
  announcement_at TEXT NOT NULL,
  release_timing TEXT NOT NULL CHECK (release_timing IN ('BMO','AMC')),
  provider TEXT NOT NULL,
  source_id TEXT NOT NULL,
  retrieved_at TEXT NOT NULL,
  bar_interval TEXT NOT NULL CHECK (bar_interval = '5m'),
  raw_bars_json TEXT NOT NULL,
  metrics_json TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('LIVE','DELAYED')),
  UNIQUE(event_id, provider, content_hash)
);

CREATE INDEX IF NOT EXISTS earnings_reaction_observations_ticker_time
ON earnings_reaction_observations(ticker, announcement_at DESC, retrieved_at DESC);

CREATE TRIGGER IF NOT EXISTS earnings_reaction_observations_immutable_update
BEFORE UPDATE ON earnings_reaction_observations
BEGIN SELECT RAISE(ABORT, 'earnings reaction observations are immutable'); END;

CREATE TRIGGER IF NOT EXISTS earnings_reaction_observations_immutable_delete
BEFORE DELETE ON earnings_reaction_observations
BEGIN SELECT RAISE(ABORT, 'earnings reaction observations are immutable'); END;

CREATE TABLE IF NOT EXISTS feature_registry (
  feature_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  admission_status TEXT NOT NULL CHECK (admission_status IN ('SHADOW','ELIGIBLE','ACTIVE')),
  forecast_weight REAL NOT NULL CHECK (forecast_weight = 0 OR admission_status = 'ACTIVE'),
  data_requirement TEXT NOT NULL,
  evaluation_note TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
