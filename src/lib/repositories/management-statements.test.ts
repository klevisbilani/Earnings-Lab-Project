import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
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

describe("management statement repository", () => {
  it("returns four source-linked Netflix statements and no fabricated records for other companies", () => {
    const { repository } = setup();
    const statements = repository.getManagementStatements("NFLX");
    expect(statements).toHaveLength(4);
    expect(statements[0].fiscalQuarter).toBe("Q2 2026");
    expect(statements[0].sourceUrl).toMatch(/^https:\/\/s22\.q4cdn\.com/);
    expect(statements[0].analysisMethod).toBe("SOURCE_REVIEWED");
    expect(statements[0].themes.length).toBeGreaterThan(2);
    expect(statements[0].reaction.status).toBe("MISSING");
    expect(repository.getManagementStatements("MU")).toEqual([]);
  });

  it("keeps source observations immutable", () => {
    const { db } = setup();
    expect(() => db.prepare("UPDATE management_statements SET headline = 'changed' WHERE ticker = 'NFLX'").run()).toThrow(/immutable/);
  });
});
