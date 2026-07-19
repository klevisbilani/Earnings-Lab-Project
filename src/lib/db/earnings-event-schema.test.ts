import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const observedAt = "2026-07-21T12:00:00.000Z";

describe("earnings event observation integrity constraints", () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(":memory:");
    db.exec(fs.readFileSync(path.join(process.cwd(), "src/lib/db/schema.sql"), "utf8"));
    db.prepare(`INSERT INTO stocks
      (ticker,company_name,sector,price,next_earnings_at,release_timing,status,data_quality)
      VALUES ('NFLX','Netflix','Media',1,'2026-07-17T20:00:00.000Z','AMC','LIVE',1)`).run();
  });

  afterEach(() => db.close());

  function insertObservation(overrides: Record<string, unknown> = {}) {
    const value = {
      id: "sec:0001065280-26-000123",
      ticker: "NFLX",
      accession_number: "0001065280-26-000123",
      form: "8-K",
      fiscal_period: "2026-06-30",
      filing_accepted_at: "2026-07-18T12:15:00.000Z",
      announcement_at: null,
      release_timing: null,
      timing_basis: "SEC_FILING_ONLY",
      reaction_eligible: 0,
      source_url: "https://www.sec.gov/Archives/edgar/data/1065280/000106528026000123/nflx.htm",
      provider: "SEC EDGAR Submissions",
      source_id: "https://www.sec.gov/Archives/edgar/data/1065280/000106528026000123/nflx.htm",
      published_at: "2026-07-18T12:15:00.000Z",
      first_observed_at: observedAt,
      retrieved_at: observedAt,
      data_cutoff: observedAt,
      raw_value: "{}",
      normalized_value: "{}",
      confidence: 0.95,
      content_hash: "hash",
      status: "LIVE",
      ...overrides,
    };
    return db.prepare(`INSERT INTO earnings_event_observations
      (id,ticker,accession_number,form,fiscal_period,filing_accepted_at,announcement_at,release_timing,timing_basis,reaction_eligible,
       source_url,provider,source_id,published_at,first_observed_at,retrieved_at,data_cutoff,raw_value,normalized_value,confidence,content_hash,status)
      VALUES (@id,@ticker,@accession_number,@form,@fiscal_period,@filing_accepted_at,@announcement_at,@release_timing,@timing_basis,@reaction_eligible,
       @source_url,@provider,@source_id,@published_at,@first_observed_at,@retrieved_at,@data_cutoff,@raw_value,@normalized_value,@confidence,@content_hash,@status)`)
      .run(value);
  }

  it("allows SEC-only evidence without announcement timing", () => {
    expect(() => insertObservation()).not.toThrow();
  });

  it("requires complete non-SEC timing before a reaction can be eligible", () => {
    expect(() => insertObservation({
      id: "bad-sec",
      reaction_eligible: 1,
      announcement_at: "2026-07-17T20:00:00.000Z",
      release_timing: "AMC",
    })).toThrow(/CHECK constraint failed/);
    expect(() => insertObservation({ id: "bad-missing", timing_basis: "COMPANY_IR", reaction_eligible: 1 })).toThrow(/CHECK constraint failed/);
    expect(() => insertObservation({
      id: "company-ir",
      timing_basis: "COMPANY_IR",
      reaction_eligible: 1,
      announcement_at: "2026-07-17T20:00:00.000Z",
      release_timing: "AMC",
    })).not.toThrow();
  });
});
