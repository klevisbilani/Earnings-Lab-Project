import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import type { VerifiedEarningsEvent } from "@/lib/earnings/types";
import { earningsRefreshExitCode, refreshEarningsEvents } from "@/lib/earnings/refresh";
import type { EarningsCalendarProvider } from "@/lib/providers/types";
import { ResearchRepository } from "@/lib/repositories/research-repository";
import { seedDatabase } from "@/lib/seed";

const databases: Database.Database[] = [];
afterEach(() => databases.splice(0).forEach((db) => db.close()));

function setup() {
  const db = new Database(":memory:");
  db.exec(fs.readFileSync(path.join(process.cwd(), "src/lib/db/schema.sql"), "utf8"));
  seedDatabase(db);
  databases.push(db);
  return { db, repository: new ResearchRepository(db) };
}

function event(ticker = "NFLX", overrides: Partial<VerifiedEarningsEvent> = {}): VerifiedEarningsEvent {
  const accessionNumber = `0001065280-26-${ticker === "NFLX" ? "000123" : "000124"}`;
  const sourceUrl = `https://www.sec.gov/Archives/edgar/data/1065280/${accessionNumber.replaceAll("-", "")}/filing.htm`;
  return {
    id: `sec:${accessionNumber}`,
    ticker,
    accessionNumber,
    form: "8-K",
    fiscalPeriod: "2026-06-30",
    filingAcceptedAt: "2026-07-17T20:10:00.000Z",
    announcementAt: null,
    releaseTiming: null,
    timingBasis: "SEC_FILING_ONLY",
    reactionEligible: false,
    sourceUrl,
    provenance: {
      provider: "SEC EDGAR Submissions",
      sourceId: sourceUrl,
      publishedAt: "2026-07-17T20:10:00.000Z",
      firstObservedAt: "2026-07-19T10:00:00.000Z",
      retrievedAt: "2026-07-19T10:00:00.000Z",
      dataCutoff: "2026-07-19T10:00:00.000Z",
      rawValue: { accessionNumber, nested: { item: "2.02" } },
      normalizedValue: { releaseTiming: null, reactionEligible: false },
      confidence: 0.95,
      contentHash: `hash-${ticker}`,
      status: "LIVE",
    },
    ...overrides,
  };
}

describe("verified earnings event repository", () => {
  it("inserts a duplicate accession exactly once and preserves its first-observed provenance", () => {
    const { repository } = setup();
    const original = event();
    const duplicate = event("NFLX", {
      id: "sec:changed-id",
      provenance: {
        ...original.provenance,
        firstObservedAt: "2026-07-20T10:00:00.000Z",
        retrievedAt: "2026-07-20T10:00:00.000Z",
        dataCutoff: "2026-07-20T10:00:00.000Z",
        contentHash: "changed-hash",
      },
    });

    expect(repository.saveVerifiedEvents([original])).toEqual({ inserted: 1, duplicates: 0 });
    expect(repository.saveVerifiedEvents([duplicate])).toEqual({ inserted: 0, duplicates: 1 });

    expect(repository.getVerifiedEvents("nflx")).toHaveLength(1);
    expect(repository.getVerifiedEvents("NFLX")[0].provenance).toMatchObject({
      firstObservedAt: original.provenance.firstObservedAt,
      contentHash: original.provenance.contentHash,
    });
  });

  it("rejects a batch atomically when any observation is post-cutoff or non-canonical", () => {
    const { repository } = setup();
    const invalid = event("MU", {
      provenance: {
        ...event("MU").provenance,
        publishedAt: "2026-07-20T10:00:00.000Z",
        dataCutoff: "2026-07-19T10:00:00.000Z",
      },
    });

    expect(() => repository.saveVerifiedEvents([event(), invalid]))
      .toThrow("Post-cutoff earnings observation rejected");
    expect(repository.getVerifiedEvents()).toEqual([]);

    expect(() => repository.saveVerifiedEvents([event("MU", { filingAcceptedAt: "2026-07-17 20:10:00" })]))
      .toThrow("Post-cutoff earnings observation rejected");
    expect(repository.getVerifiedEvents()).toEqual([]);
  });

  it("retains database immutability for stored observations", () => {
    const { db, repository } = setup();
    repository.saveVerifiedEvents([event()]);

    expect(() => db.prepare("UPDATE earnings_event_observations SET content_hash = 'changed'").run())
      .toThrow(/immutable/);
    expect(() => db.prepare("DELETE FROM earnings_event_observations").run())
      .toThrow(/immutable/);
  });

  it("round-trips nullable timing, booleans, and raw and normalized provenance", () => {
    const { repository } = setup();
    const input = event();
    repository.saveVerifiedEvents([input]);

    expect(repository.getVerifiedEvents()).toEqual([input]);
  });

  it("rolls back earlier inserts when a later row fails a non-duplicate SQL constraint", () => {
    const { repository } = setup();
    const unknownStock = event("UNKNOWN", {
      id: "sec:unknown-stock",
      accessionNumber: "0001065280-26-999999",
    });

    expect(() => repository.saveVerifiedEvents([event(), unknownStock])).toThrow(/FOREIGN KEY/);
    expect(repository.getVerifiedEvents()).toEqual([]);
  });
});

describe("earnings event refresh", () => {
  it("isolates ticker failures, persists successes sequentially, and reports source status honestly", async () => {
    const { db, repository } = setup();
    let active = 0;
    let maxActive = 0;
    const calls: string[] = [];
    const provider: EarningsCalendarProvider = {
      id: "fixture-sec",
      async getHistoricalEvents(ticker) {
        calls.push(ticker);
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 2));
        active -= 1;
        if (ticker === "NVDA") throw new Error("fixture outage");
        return [event(ticker, {
          id: `fixture:${ticker}`,
          accessionNumber: `0001065280-26-${ticker === "NFLX" ? "000123" : "000125"}`,
        })];
      },
    };

    const result = await refreshEarningsEvents({
      repository,
      provider,
      watchlist: { NFLX: "0001065280", NVDA: "0001045810", AMD: "0000002488" },
      now: () => new Date("2026-07-21T12:00:00.000Z"),
    });

    expect(calls).toEqual(["NFLX", "NVDA", "AMD"]);
    expect(maxActive).toBe(1);
    expect(result).toEqual({
      provider: "fixture-sec",
      refreshed: [{ ticker: "NFLX", eventCount: 1 }, { ticker: "AMD", eventCount: 1 }],
      failed: [{ ticker: "NVDA", error: "fixture outage" }],
    });
    expect(repository.getVerifiedEvents().map((item) => item.ticker).sort()).toEqual(["AMD", "NFLX"]);
    expect(db.prepare("SELECT * FROM source_status WHERE id = 'sec-edgar-events'").get()).toMatchObject({
      status: "LIVE",
      configured: 1,
      last_retrieved_at: "2026-07-19T10:00:00.000Z",
      env_var: "SEC_USER_AGENT",
    });
    expect((db.prepare("SELECT description FROM source_status WHERE id = 'sec-edgar-events'").get() as { description: string }).description)
      .toMatch(/2 succeeded.*1 failed/i);
    expect(db.prepare("SELECT COUNT(*) AS count FROM earnings_events WHERE id NOT LIKE '%-demo-%'").get())
      .toEqual({ count: 0 });
  });

  it("fails explicitly for a missing or placeholder SEC user-agent without promoting demo data", async () => {
    const { db, repository } = setup();
    const previous = process.env.SEC_USER_AGENT;
    process.env.SEC_USER_AGENT = "contact@example.com";
    try {
      const result = await refreshEarningsEvents({
        repository,
        watchlist: { NFLX: "0001065280", NVDA: "0001045810" },
        now: () => new Date("2026-07-21T12:00:00.000Z"),
      });

      expect(result.refreshed).toEqual([]);
      expect(result.failed).toHaveLength(2);
      expect(result.failed.every((failure) => /identifying User-Agent/.test(failure.error))).toBe(true);
      expect(db.prepare("SELECT status, configured FROM source_status WHERE id = 'sec-edgar-events'").get())
        .toEqual({ status: "MISSING", configured: 0 });
      expect(repository.getVerifiedEvents()).toEqual([]);
      expect(db.prepare("SELECT COUNT(*) AS count FROM earnings_events").get()).toEqual({ count: 80 });
    } finally {
      if (previous === undefined) delete process.env.SEC_USER_AGENT;
      else process.env.SEC_USER_AGENT = previous;
    }
  });

  it.each([
    ["confidence", (input: VerifiedEarningsEvent) => ({
      ...input,
      provenance: { ...input.provenance, confidence: 2 },
    })],
    ["status", (input: VerifiedEarningsEvent) => ({
      ...input,
      provenance: { ...input.provenance, status: "DEMO" as "LIVE" },
    })],
  ] as const)("reports an invalid %s as a ticker failure instead of ignoring it", async (_field, makeInvalid) => {
    const { db, repository } = setup();
    const provider: EarningsCalendarProvider = {
      id: "invalid-fixture",
      getHistoricalEvents: async () => [makeInvalid(event())],
    };

    const result = await refreshEarningsEvents({
      repository,
      provider,
      watchlist: { NFLX: "0001065280" },
      now: () => new Date("2026-07-21T12:00:00.000Z"),
    });

    expect(result.refreshed).toEqual([]);
    expect(result.failed).toHaveLength(1);
    expect(repository.getVerifiedEvents()).toEqual([]);
    expect(db.prepare("SELECT status FROM source_status WHERE id = 'sec-edgar-events'").get())
      .toEqual({ status: "MISSING" });
  });

  it("rejects a self-consistent future event against the refresh-owned cutoff", async () => {
    const { repository } = setup();
    const future = event("NFLX", {
      filingAcceptedAt: "2026-07-22T09:00:00.000Z",
      provenance: {
        ...event().provenance,
        publishedAt: "2026-07-22T09:00:00.000Z",
        firstObservedAt: "2026-07-22T10:00:00.000Z",
        retrievedAt: "2026-07-22T10:00:00.000Z",
        dataCutoff: "2026-07-22T10:00:00.000Z",
      },
    });
    const provider: EarningsCalendarProvider = {
      id: "future-fixture",
      getHistoricalEvents: async () => [future],
    };

    const result = await refreshEarningsEvents({
      repository,
      provider,
      watchlist: { NFLX: "0001065280" },
      now: () => new Date("2026-07-21T12:00:00.000Z"),
    });

    expect(result.refreshed).toEqual([]);
    expect(result.failed[0]?.error).toBe("Post-cutoff earnings observation rejected");
    expect(repository.getVerifiedEvents()).toEqual([]);
  });

  it("keeps source status MISSING when provider connectivity succeeds with zero events", async () => {
    const { db, repository } = setup();
    const provider: EarningsCalendarProvider = { id: "empty-fixture", getHistoricalEvents: async () => [] };

    const result = await refreshEarningsEvents({
      repository,
      provider,
      watchlist: { NFLX: "0001065280" },
      now: () => new Date("2026-07-21T12:00:00.000Z"),
    });

    expect(result).toMatchObject({ refreshed: [{ ticker: "NFLX", eventCount: 0 }], failed: [] });
    expect(db.prepare("SELECT status, last_retrieved_at FROM source_status WHERE id = 'sec-edgar-events'").get())
      .toEqual({ status: "MISSING", last_retrieved_at: null });
  });

  it("keeps LIVE for a valid current-run duplicate and reports that run's retrieval time", async () => {
    const { db, repository } = setup();
    const original = event();
    repository.saveVerifiedEvents([original]);
    const duplicate = event("NFLX", {
      provenance: {
        ...original.provenance,
        firstObservedAt: "2026-07-21T11:00:00.000Z",
        retrievedAt: "2026-07-21T11:00:00.000Z",
        dataCutoff: "2026-07-21T11:00:00.000Z",
      },
    });
    const provider: EarningsCalendarProvider = {
      id: "duplicate-fixture",
      getHistoricalEvents: async () => [duplicate],
    };

    await refreshEarningsEvents({
      repository,
      provider,
      watchlist: { NFLX: "0001065280" },
      now: () => new Date("2026-07-21T12:00:00.000Z"),
    });

    expect(repository.getVerifiedEvents()).toEqual([original]);
    expect(db.prepare("SELECT status, last_retrieved_at FROM source_status WHERE id = 'sec-edgar-events'").get())
      .toEqual({ status: "LIVE", last_retrieved_at: "2026-07-21T11:00:00.000Z" });
  });

  it("marks all-provider-failure runs MISSING", async () => {
    const { db, repository } = setup();
    const provider: EarningsCalendarProvider = {
      id: "down-fixture",
      getHistoricalEvents: async () => { throw new Error("offline"); },
    };

    const result = await refreshEarningsEvents({
      repository,
      provider,
      watchlist: { NFLX: "0001065280", NVDA: "0001045810" },
      now: () => new Date("2026-07-21T12:00:00.000Z"),
    });

    expect(result.failed).toHaveLength(2);
    expect(db.prepare("SELECT status, last_retrieved_at FROM source_status WHERE id = 'sec-edgar-events'").get())
      .toEqual({ status: "MISSING", last_retrieved_at: null });
  });
});

describe("earnings refresh CLI exit semantics", () => {
  it("returns zero when at least one ticker call succeeded, including a zero-event success", () => {
    expect(earningsRefreshExitCode({
      provider: "fixture",
      refreshed: [{ ticker: "NFLX", eventCount: 0 }],
      failed: [{ ticker: "NVDA", error: "offline" }],
    })).toBe(0);
  });

  it("returns nonzero only when every requested ticker failed", () => {
    expect(earningsRefreshExitCode({
      provider: "fixture",
      refreshed: [],
      failed: [{ ticker: "NFLX", error: "offline" }],
    })).toBe(1);
  });
});
