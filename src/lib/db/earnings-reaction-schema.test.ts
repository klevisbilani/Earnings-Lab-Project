import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

describe("earnings reaction observation integrity", () => {
  const databases: Database.Database[] = [];
  afterEach(() => databases.splice(0).forEach((db) => db.close()));

  it("stores versioned raw event bars and rejects mutation", () => {
    const db = new Database(":memory:");
    databases.push(db);
    db.exec(fs.readFileSync(path.join(process.cwd(), "src/lib/db/schema.sql"), "utf8"));
    db.prepare(`INSERT INTO stocks
      (ticker,company_name,sector,price,next_earnings_at,release_timing,status,data_quality)
      VALUES ('NFLX','Netflix','Media',1,'','AMC','DEMO',1)`).run();

    db.prepare(`INSERT INTO earnings_reaction_observations
      (id,event_id,ticker,event_type,event_source_url,announcement_at,release_timing,provider,source_id,retrieved_at,
       bar_interval,raw_bars_json,metrics_json,content_hash,status)
      VALUES ('rx-1','event-1','NFLX','EARNINGS_RESULTS','https://ir.netflix.net/q2','2026-07-16T20:01:00.000Z','AMC','fixture',
       'fixture:NFLX','2026-07-19T12:00:00.000Z','5m','[]','{}','hash-1','DELAYED')`).run();

    expect(() => db.prepare("UPDATE earnings_reaction_observations SET metrics_json = '{}' WHERE id = 'rx-1'").run()).toThrow(/immutable/);
    expect(() => db.prepare("DELETE FROM earnings_reaction_observations WHERE id = 'rx-1'").run()).toThrow(/immutable/);
  });
});
