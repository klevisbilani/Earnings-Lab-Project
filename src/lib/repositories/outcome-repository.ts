import type Database from "better-sqlite3";
import { getDatabase } from "@/lib/db/database";

export interface ActualOutcome {
  nextCloseReturn: number;
  observedAt: string;
  provenance: string;
}

// This module is intentionally never imported by forecast generation code.
export class OutcomeRepository {
  constructor(private readonly db: Database.Database = getDatabase()) {}

  attach(forecastId: string, outcome: ActualOutcome) {
    this.db.prepare("INSERT INTO actual_outcomes VALUES (?,?,?,?)").run(`outcome:${forecastId}`, forecastId, new Date().toISOString(), JSON.stringify(outcome));
  }

  get(forecastId: string): ActualOutcome | null {
    const row = this.db.prepare("SELECT outcome_json FROM actual_outcomes WHERE forecast_id = ?").get(forecastId) as { outcome_json: string } | undefined;
    return row ? JSON.parse(row.outcome_json) as ActualOutcome : null;
  }
}
