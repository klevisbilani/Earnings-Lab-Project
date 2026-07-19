import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { migrateDatabase } from "./migrations";

let db: Database.Database | undefined;

afterEach(() => db?.close());

describe("database migrations", () => {
  it("preserves legacy filing evidence without claiming announcement timing", () => {
    db = new Database(":memory:");
    db.exec(`
      CREATE TABLE stocks (ticker TEXT PRIMARY KEY);
      INSERT INTO stocks VALUES ('MU');
      CREATE TABLE earnings_event_observations (
        id TEXT PRIMARY KEY, ticker TEXT NOT NULL, accession_number TEXT NOT NULL,
        form TEXT NOT NULL, fiscal_period TEXT, announcement_at TEXT NOT NULL,
        release_timing TEXT NOT NULL, source_url TEXT NOT NULL, provider TEXT NOT NULL,
        published_at TEXT NOT NULL, first_observed_at TEXT NOT NULL, retrieved_at TEXT NOT NULL,
        data_cutoff TEXT NOT NULL, confidence REAL NOT NULL, content_hash TEXT NOT NULL,
        status TEXT NOT NULL
      );
      INSERT INTO earnings_event_observations VALUES (
        'old-1','MU','000001','8-K','Q3 2026','2026-06-25T16:05:00.000Z','AMC',
        'https://www.sec.gov/example','SEC EDGAR','2026-06-25T20:10:00.000Z',
        '2026-06-25T20:11:00.000Z','2026-06-25T20:11:00.000Z','2026-06-25T20:11:00.000Z',
        0.9,'hash','DELAYED'
      );
    `);

    migrateDatabase(db);

    const row = db.prepare("SELECT * FROM earnings_event_observations").get() as Record<string, unknown>;
    expect(row.filing_accepted_at).toBe("2026-06-25T20:10:00.000Z");
    expect(row.announcement_at).toBeNull();
    expect(row.release_timing).toBeNull();
    expect(row.timing_basis).toBe("SEC_FILING_ONLY");
    expect(row.reaction_eligible).toBe(0);
    expect(() =>
      db?.prepare("UPDATE earnings_event_observations SET confidence = 1 WHERE id = 'old-1'").run(),
    ).toThrow(/immutable/);
  });

  it("is idempotent for the current schema", () => {
    db = new Database(":memory:");
    db.exec("CREATE TABLE stocks (ticker TEXT PRIMARY KEY)");
    migrateDatabase(db);
    expect(() => migrateDatabase(db!)).not.toThrow();
  });

  it("marks the stale Netflix July 23 demo date as missing", () => {
    db = new Database(":memory:");
    db.exec(`
      CREATE TABLE stocks (
        ticker TEXT PRIMARY KEY,
        next_earnings_at TEXT NOT NULL
      );
      INSERT INTO stocks VALUES ('NFLX', '2026-07-23T20:05:00.000Z');
      INSERT INTO stocks VALUES ('NVDA', '2026-08-26T20:20:00.000Z');
    `);

    migrateDatabase(db);

    const rows = db.prepare("SELECT ticker, next_earnings_at, next_earnings_status FROM stocks ORDER BY ticker").all() as Array<{ ticker: string; next_earnings_at: string; next_earnings_status: string }>;
    expect(rows).toEqual([
      { ticker: "NFLX", next_earnings_at: "", next_earnings_status: "MISSING" },
      { ticker: "NVDA", next_earnings_at: "2026-08-26T20:20:00.000Z", next_earnings_status: "DEMO" },
    ]);
    expect(() => migrateDatabase(db!)).not.toThrow();
  });
});
