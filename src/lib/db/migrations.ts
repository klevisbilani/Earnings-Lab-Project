import type Database from "better-sqlite3";

const REQUIRED_EVENT_COLUMNS = [
  "filing_accepted_at",
  "timing_basis",
  "reaction_eligible",
  "source_id",
  "raw_value",
  "normalized_value",
] as const;

const CREATE_EVENT_TABLE = `
  CREATE TABLE earnings_event_observations (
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
  CREATE INDEX earnings_event_observations_ticker_time
    ON earnings_event_observations(ticker, filing_accepted_at DESC);
  CREATE TRIGGER earnings_event_observations_immutable_update
    BEFORE UPDATE ON earnings_event_observations
    BEGIN SELECT RAISE(ABORT, 'earnings event observations are immutable'); END;
  CREATE TRIGGER earnings_event_observations_immutable_delete
    BEFORE DELETE ON earnings_event_observations
    BEGIN SELECT RAISE(ABORT, 'earnings event observations are immutable'); END;
`;

type LegacyEventRow = {
  id: string;
  ticker: string;
  accession_number: string;
  form: string;
  fiscal_period: string | null;
  announcement_at: string;
  source_url: string;
  provider: string;
  published_at: string;
  first_observed_at: string;
  retrieved_at: string;
  data_cutoff: string;
  confidence: number;
  content_hash: string;
  status: string;
};

/** Upgrades the pre-provenance event table without inventing announcement timing. */
export function migrateDatabase(db: Database.Database) {
  const stockTable = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'stocks'").get();
  if (stockTable) {
    const stockColumns = new Set(
      (db.prepare("PRAGMA table_info(stocks)").all() as Array<{ name: string }>).map(({ name }) => name),
    );
    if (stockColumns.has("next_earnings_at")) {
      if (!stockColumns.has("next_earnings_status")) {
        db.exec("ALTER TABLE stocks ADD COLUMN next_earnings_status TEXT NOT NULL DEFAULT 'DEMO' CHECK (next_earnings_status IN ('LIVE','DELAYED','DEMO','MISSING'))");
      }
      db.prepare(`UPDATE stocks SET next_earnings_status = 'MISSING', next_earnings_at = ''
        WHERE ticker = 'NFLX' AND next_earnings_at = '2026-07-23T20:05:00.000Z'`).run();
      if (["implied_move", "analyst_eps", "analyst_revenue", "analyst_revision", "prediction_up_probability", "prediction_question"].every((column) => stockColumns.has(column))) {
        db.prepare(`UPDATE stocks SET implied_move = NULL, analyst_eps = NULL, analyst_revenue = NULL,
          analyst_revision = NULL, prediction_up_probability = NULL, prediction_question = NULL
          WHERE ticker = 'NFLX' AND next_earnings_status = 'MISSING'`).run();
      }
    }
  }

  const table = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'earnings_event_observations'")
    .get();
  if (!table) return;

  const columns = new Set(
    (db.prepare("PRAGMA table_info(earnings_event_observations)").all() as Array<{ name: string }>).map(
      ({ name }) => name,
    ),
  );
  if (REQUIRED_EVENT_COLUMNS.every((column) => columns.has(column))) return;

  const migrate = db.transaction(() => {
    const legacyRows = db.prepare("SELECT * FROM earnings_event_observations").all() as LegacyEventRow[];

    db.exec(`
      DROP TRIGGER IF EXISTS earnings_event_observations_immutable_update;
      DROP TRIGGER IF EXISTS earnings_event_observations_immutable_delete;
      DROP INDEX IF EXISTS earnings_event_observations_ticker_time;
      ALTER TABLE earnings_event_observations RENAME TO earnings_event_observations_legacy;
      ${CREATE_EVENT_TABLE}
    `);

    const insert = db.prepare(`
      INSERT INTO earnings_event_observations
        (id,ticker,accession_number,form,fiscal_period,filing_accepted_at,announcement_at,release_timing,
         timing_basis,reaction_eligible,source_url,provider,source_id,published_at,first_observed_at,
         retrieved_at,data_cutoff,raw_value,normalized_value,confidence,content_hash,status)
      VALUES
        (@id,@ticker,@accession_number,@form,@fiscal_period,@filing_accepted_at,NULL,NULL,
         'SEC_FILING_ONLY',0,@source_url,@provider,@source_id,@published_at,@first_observed_at,
         @retrieved_at,@data_cutoff,@raw_value,@normalized_value,@confidence,@content_hash,@status)
    `);

    for (const row of legacyRows) {
      insert.run({
        ...row,
        filing_accepted_at: row.published_at || row.announcement_at,
        source_id: "sec-edgar-events",
        raw_value: JSON.stringify({
          migratedFromLegacySchema: true,
          legacyAnnouncementAt: row.announcement_at,
        }),
        normalized_value: JSON.stringify({
          accessionNumber: row.accession_number,
          filingAcceptedAt: row.published_at || row.announcement_at,
          announcementAt: null,
          releaseTiming: null,
        }),
      });
    }

    db.exec("DROP TABLE earnings_event_observations_legacy");
  });

  migrate();
}
