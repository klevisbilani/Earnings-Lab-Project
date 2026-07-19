import type Database from "better-sqlite3";
import { getDatabase } from "@/lib/db/database";
import type { EarningsEvent, ForecastInputSnapshot, LockedForecast, ManagementStatement, ManagementGoal, ManagementTheme, NarrativeTopic, PricePoint, Provenance, SocialAttention, SourceStatus, Stock } from "@/lib/domain/types";
import type { EarningsEventSourceStatus, EarningsReactionObservation, EarningsSetupSummary, VerifiedEarningsEvent } from "@/lib/earnings/types";
import { calculateMomentum } from "@/lib/forecast/calculations";
import { calculateStatementReaction } from "@/lib/management/reactions";
import { calculateVerifiedEventReaction, summarizeEarningsSetup } from "@/lib/earnings/event-reactions";

type Row = Record<string, unknown>;
const camel = (key: string) => key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
const mapKeys = <T>(row: Row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [camel(key), value])) as T;
const CANONICAL_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/;
const STOCK_SELECT = `
  SELECT s.*,
    COALESCE(p.close, s.price) AS effective_price,
    COALESCE(p.status, s.status) AS price_status,
    COALESCE(p.as_of, '') AS price_as_of,
    COALESCE(p.retrieved_at, '') AS price_retrieved_at,
    COALESCE(p.provider, 'Earnings Lab deterministic demo') AS price_provider,
    COALESCE(p.source_id, 'demo:' || s.ticker) AS price_source_id
  FROM stocks s
  LEFT JOIN market_price_observations p ON p.rowid = (
    SELECT latest.rowid FROM market_price_observations latest
    WHERE latest.ticker = s.ticker ORDER BY latest.as_of DESC, latest.retrieved_at DESC LIMIT 1
  )`;

function mapStock(row: Row): Stock {
  const mapped = mapKeys<Stock & { effectivePrice: number }>(row);
  return { ...mapped, price: mapped.effectivePrice };
}

function timestampMs(value: string): number | null {
  const match = CANONICAL_TIMESTAMP.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second, offsetHour, offsetMinute] = match;
  const validDay = Number(month) >= 1
    && Number(month) <= 12
    && Number(day) >= 1
    && Number(day) <= new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  if (
    !validDay
    || Number(hour) > 23
    || Number(minute) > 59
    || Number(second) > 59
    || (offsetHour !== undefined && (Number(offsetHour) > 23 || Number(offsetMinute) > 59))
  ) return null;
  const valueMs = Date.parse(value);
  return Number.isFinite(valueMs) ? valueMs : null;
}

function validateVerifiedEvent(event: VerifiedEarningsEvent) {
  const cutoffMs = timestampMs(event.provenance.dataCutoff);
  const timestamps = [
    event.filingAcceptedAt,
    event.announcementAt,
    event.provenance.publishedAt,
    event.provenance.firstObservedAt,
    event.provenance.retrievedAt,
  ].filter((value): value is string => value !== null);
  if (cutoffMs === null || timestamps.some((value) => {
    const valueMs = timestampMs(value);
    return valueMs === null || valueMs > cutoffMs;
  })) {
    throw new Error("Post-cutoff earnings observation rejected");
  }
}

export interface ForecastInputRepository {
  buildSnapshot(ticker: string, cutoffAt: string): ForecastInputSnapshot;
  saveLockedForecast(forecast: LockedForecast): void;
}

export class ResearchRepository implements ForecastInputRepository {
  constructor(private readonly db: Database.Database = getDatabase()) {}

  listStocks(): Stock[] {
    return (this.db.prepare(`${STOCK_SELECT} ORDER BY s.next_earnings_at`).all() as Row[]).map(mapStock);
  }

  getStock(ticker: string): Stock | null {
    const row = this.db.prepare(`${STOCK_SELECT} WHERE s.ticker = ?`).get(ticker.toUpperCase()) as Row | undefined;
    return row ? mapStock(row) : null;
  }

  getPrices(ticker: string, cutoffAt?: string): PricePoint[] {
    const providerRow = cutoffAt
      ? this.db.prepare(`SELECT provider, COUNT(*) AS count FROM market_daily_bars
          WHERE ticker = ? AND as_of <= ? AND retrieved_at <= ?
          GROUP BY provider ORDER BY MAX(retrieved_at) DESC LIMIT 1`).get(ticker, cutoffAt, cutoffAt)
      : this.db.prepare(`SELECT provider, COUNT(*) AS count FROM market_daily_bars
          WHERE ticker = ? GROUP BY provider ORDER BY MAX(retrieved_at) DESC LIMIT 1`).get(ticker) as { provider: string; count: number } | undefined;
    const selected = providerRow as { provider: string; count: number } | undefined;
    if (selected && selected.count >= 253) {
      const params = cutoffAt ? [selected.provider, ticker, cutoffAt, cutoffAt] : [selected.provider, ticker];
      const realRows = this.db.prepare(`
        SELECT b.ticker, b.date, b.adjusted_close AS close, b.volume,
          benchmark.adjusted_close AS benchmark_close, b.status, b.as_of, b.retrieved_at, b.provider, b.source_id
        FROM market_daily_bars b
        LEFT JOIN market_daily_bars benchmark
          ON benchmark.ticker = 'SPY' AND benchmark.date = b.date AND benchmark.provider = b.provider
        WHERE b.provider = ? AND b.ticker = ?
          ${cutoffAt ? "AND b.as_of <= ? AND b.retrieved_at <= ?" : ""}
        ORDER BY b.date
      `).all(...params) as Row[];
      return realRows.map((row) => mapKeys<PricePoint>(row));
    }

    const rows = cutoffAt
      ? this.db.prepare("SELECT * FROM price_points WHERE ticker = ? AND as_of <= ? ORDER BY date").all(ticker, cutoffAt)
      : this.db.prepare("SELECT * FROM price_points WHERE ticker = ? ORDER BY date").all(ticker);
    return (rows as Row[]).map((row) => mapKeys<PricePoint>(row));
  }

  getEarningsEvents(ticker?: string): EarningsEvent[] {
    const rows = ticker
      ? this.db.prepare("SELECT * FROM earnings_events WHERE ticker = ? ORDER BY announcement_at DESC").all(ticker)
      : this.db.prepare("SELECT * FROM earnings_events ORDER BY announcement_at DESC").all();
    return (rows as Row[]).map((row) => {
      const mapped = mapKeys<EarningsEvent & { provenanceJson: string; initialReactionReversed: number | null }>(row);
      return { ...mapped, initialReactionReversed: mapped.initialReactionReversed === null ? null : Boolean(mapped.initialReactionReversed), provenance: JSON.parse(mapped.provenanceJson) as Provenance };
    });
  }

  saveVerifiedEvents(events: VerifiedEarningsEvent[]): { inserted: number; duplicates: number } {
    events.forEach(validateVerifiedEvent);
    const insert = this.db.prepare(`
      INSERT INTO earnings_event_observations
        (id,ticker,accession_number,form,fiscal_period,filing_accepted_at,announcement_at,release_timing,
         timing_basis,reaction_eligible,source_url,provider,source_id,published_at,first_observed_at,
         retrieved_at,data_cutoff,raw_value,normalized_value,confidence,content_hash,status)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(ticker, accession_number) DO NOTHING
    `);
    return this.db.transaction(() => {
      let inserted = 0;
      for (const event of events) {
        const provenance = event.provenance;
        inserted += insert.run(
          event.id,
          event.ticker.toUpperCase(),
          event.accessionNumber,
          event.form,
          event.fiscalPeriod,
          event.filingAcceptedAt,
          event.announcementAt,
          event.releaseTiming,
          event.timingBasis,
          event.reactionEligible ? 1 : 0,
          event.sourceUrl,
          provenance.provider,
          provenance.sourceId,
          provenance.publishedAt,
          provenance.firstObservedAt,
          provenance.retrievedAt,
          provenance.dataCutoff,
          JSON.stringify(provenance.rawValue),
          JSON.stringify(provenance.normalizedValue),
          provenance.confidence,
          provenance.contentHash,
          provenance.status,
        ).changes;
      }
      return { inserted, duplicates: events.length - inserted };
    })();
  }

  saveEarningsEventSourceStatus(status: EarningsEventSourceStatus): void {
    this.db.prepare(`
      INSERT INTO source_status
        (id,category,provider,status,configured,last_retrieved_at,description,env_var)
      VALUES ('sec-edgar-events','Filings',?,?,?,?,?,'SEC_USER_AGENT')
      ON CONFLICT(id) DO UPDATE SET
        category=excluded.category, provider=excluded.provider, status=excluded.status,
        configured=excluded.configured, last_retrieved_at=excluded.last_retrieved_at,
        description=excluded.description, env_var=excluded.env_var
    `).run(
      status.provider,
      status.status,
      status.configured ? 1 : 0,
      status.lastRetrievedAt,
      status.description,
    );
  }

  getVerifiedEvents(ticker?: string): VerifiedEarningsEvent[] {
    const rows = ticker
      ? this.db.prepare("SELECT * FROM earnings_event_observations WHERE ticker = ? ORDER BY filing_accepted_at DESC")
        .all(ticker.toUpperCase())
      : this.db.prepare("SELECT * FROM earnings_event_observations ORDER BY filing_accepted_at DESC").all();
    return (rows as Row[]).map((row) => {
      const mapped = mapKeys<{
        id: string;
        ticker: string;
        accessionNumber: string;
        form: VerifiedEarningsEvent["form"];
        fiscalPeriod: string | null;
        filingAcceptedAt: string;
        announcementAt: string | null;
        releaseTiming: VerifiedEarningsEvent["releaseTiming"];
        timingBasis: VerifiedEarningsEvent["timingBasis"];
        reactionEligible: number;
        sourceUrl: string;
        provider: string;
        sourceId: string;
        publishedAt: string;
        firstObservedAt: string;
        retrievedAt: string;
        dataCutoff: string;
        rawValue: string;
        normalizedValue: string;
        confidence: number;
        contentHash: string;
        status: VerifiedEarningsEvent["provenance"]["status"];
      }>(row);
      return {
        id: mapped.id,
        ticker: mapped.ticker,
        accessionNumber: mapped.accessionNumber,
        form: mapped.form,
        fiscalPeriod: mapped.fiscalPeriod,
        filingAcceptedAt: mapped.filingAcceptedAt,
        announcementAt: mapped.announcementAt,
        releaseTiming: mapped.releaseTiming,
        timingBasis: mapped.timingBasis,
        reactionEligible: Boolean(mapped.reactionEligible),
        sourceUrl: mapped.sourceUrl,
        provenance: {
          provider: mapped.provider,
          sourceId: mapped.sourceId,
          publishedAt: mapped.publishedAt,
          firstObservedAt: mapped.firstObservedAt,
          retrievedAt: mapped.retrievedAt,
          dataCutoff: mapped.dataCutoff,
          rawValue: JSON.parse(mapped.rawValue) as unknown,
          normalizedValue: JSON.parse(mapped.normalizedValue) as unknown,
          confidence: mapped.confidence,
          contentHash: mapped.contentHash,
          status: mapped.status,
        },
      };
    });
  }

  getEarningsSetupSummary(ticker: string): EarningsSetupSummary {
    const normalizedTicker = ticker.toUpperCase();
    const events = this.getVerifiedEvents(normalizedTicker);
    const prices = this.getPrices(normalizedTicker);
    const reactions = events.map((event) => calculateVerifiedEventReaction(event, prices));
    return summarizeEarningsSetup(events, reactions, calculateMomentum(prices));
  }

  saveEarningsReaction(observation: EarningsReactionObservation): boolean {
    const result = this.db.prepare(`INSERT OR IGNORE INTO earnings_reaction_observations
      (id,event_id,ticker,event_type,event_source_url,announcement_at,release_timing,provider,source_id,retrieved_at,
       bar_interval,raw_bars_json,metrics_json,content_hash,status)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      observation.id,
      observation.eventId,
      observation.ticker,
      observation.eventType,
      observation.eventSourceUrl,
      observation.announcementAt,
      observation.releaseTiming,
      observation.provider,
      observation.sourceId,
      observation.retrievedAt,
      observation.barInterval,
      JSON.stringify(observation.rawBars),
      JSON.stringify(observation.metrics),
      observation.contentHash,
      observation.status,
    );
    return result.changes === 1;
  }

  getEarningsReactions(ticker: string): EarningsReactionObservation[] {
    const rows = this.db.prepare(`
      WITH ranked AS (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY event_id, provider ORDER BY retrieved_at DESC, id DESC) AS version_rank
        FROM earnings_reaction_observations WHERE ticker = ?
      )
      SELECT * FROM ranked WHERE version_rank = 1 ORDER BY announcement_at DESC, provider
    `).all(ticker.toUpperCase()) as Row[];
    return rows.map((row) => {
      const mapped = mapKeys<Omit<EarningsReactionObservation, "rawBars" | "metrics"> & { rawBarsJson: string; metricsJson: string }>(row);
      return { ...mapped, rawBars: JSON.parse(mapped.rawBarsJson), metrics: JSON.parse(mapped.metricsJson) } as EarningsReactionObservation;
    });
  }

  getNarratives(ticker: string): NarrativeTopic[] {
    return (this.db.prepare("SELECT topic_json FROM narrative_topics WHERE ticker = ? ORDER BY id").all(ticker) as Array<{ topic_json: string }>).map((row) => JSON.parse(row.topic_json) as NarrativeTopic);
  }

  getSocial(ticker: string): SocialAttention | null {
    const row = this.db.prepare("SELECT observation_json FROM social_attention WHERE ticker = ?").get(ticker) as { observation_json: string } | undefined;
    return row ? JSON.parse(row.observation_json) as SocialAttention : null;
  }

  getManagementStatements(ticker: string, limit = 4): ManagementStatement[] {
    const rows = this.db.prepare(`
      WITH ranked AS (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY ticker, fiscal_quarter ORDER BY retrieved_at DESC, id DESC) AS version_rank
        FROM management_statements WHERE ticker = ?
      )
      SELECT * FROM ranked WHERE version_rank = 1 ORDER BY published_at DESC LIMIT ?
    `).all(ticker.toUpperCase(), limit) as Row[];
    const prices = this.getPrices(ticker.toUpperCase());
    return rows.map((row) => {
      const mapped = mapKeys<Omit<ManagementStatement, "themes" | "goals" | "risks" | "reaction"> & { analysisJson: string }>(row);
      const analysis = JSON.parse(mapped.analysisJson) as { themes: ManagementTheme[]; goals: ManagementGoal[]; risks: string[] };
      return {
        ...mapped,
        themes: analysis.themes,
        goals: analysis.goals,
        risks: analysis.risks,
        reaction: calculateStatementReaction(prices, mapped.publishedAt, mapped.releaseTiming),
      };
    });
  }

  listSourceStatus(): SourceStatus[] {
    return (this.db.prepare("SELECT * FROM source_status ORDER BY category, provider").all() as Row[]).map((row) => {
      const item = mapKeys<Omit<SourceStatus, "configured"> & { configured: number }>(row);
      return { ...item, configured: Boolean(item.configured) } as SourceStatus;
    });
  }

  buildSnapshot(ticker: string, cutoffAt: string): ForecastInputSnapshot {
    const stock = this.getStock(ticker);
    if (!stock) throw new Error(`Unknown ticker: ${ticker}`);
    const prices = this.getPrices(ticker, cutoffAt);
    const cutoffMs = Date.parse(cutoffAt);
    if (!Number.isFinite(cutoffMs)) throw new Error("Invalid forecast cutoff");
    const observations: Provenance[] = [
      {
        provider: stock.priceProvider, sourceId: stock.priceSourceId, publishedAt: stock.priceAsOf,
        firstObservedAt: stock.priceRetrievedAt, retrievedAt: stock.priceRetrievedAt,
        dataCutoff: stock.priceRetrievedAt, rawValue: { close: stock.price, currency: "USD" },
        normalizedValue: stock.price, confidence: 0.8, status: stock.priceStatus,
      },
      {
        provider: prices.at(-1)?.provider ?? "Earnings Lab deterministic demo", sourceId: prices.at(-1)?.sourceId ?? `prices:${ticker}`, publishedAt: prices.at(-1)?.asOf ?? null,
        firstObservedAt: prices.at(-1)?.retrievedAt ?? prices.at(-1)?.asOf ?? cutoffAt, retrievedAt: prices.at(-1)?.retrievedAt ?? prices.at(-1)?.asOf ?? cutoffAt,
        dataCutoff: cutoffAt, rawValue: null, normalizedValue: { count: prices.length, adjusted: Boolean(prices.at(-1)?.provider) }, confidence: prices.at(-1)?.status === "DEMO" ? 0.45 : 0.7, status: prices.at(-1)?.status ?? "MISSING",
      },
    ];
    for (const observation of observations) {
      if (Date.parse(observation.firstObservedAt) > cutoffMs || Date.parse(observation.retrievedAt) > cutoffMs || Date.parse(observation.dataCutoff) > cutoffMs) {
        throw new Error("Post-cutoff observation rejected");
      }
    }
    return { ticker, cutoffAt, createdAt: new Date().toISOString(), stock, momentum: calculateMomentum(prices), observations, narrativeWeight: 0, socialWeight: 0 };
  }

  saveLockedForecast(forecast: LockedForecast): void {
    const inputId = `${forecast.id}:input`;
    const inputHash = forecast.deterministicHash.slice(0, 32);
    this.db.transaction(() => {
      this.db.prepare("INSERT INTO forecast_inputs VALUES (?,?,?,?,?,?)").run(inputId, forecast.ticker, forecast.cutoffAt, forecast.createdAt, JSON.stringify(forecast.inputSnapshot), inputHash);
      this.db.prepare("INSERT INTO forecasts VALUES (?,?,?,?,?,?,?,?,?)").run(forecast.id, inputId, forecast.ticker, forecast.cutoffAt, forecast.createdAt, forecast.modelVersion, JSON.stringify(forecast), forecast.deterministicHash, "LOCKED");
    })();
  }

  listForecasts(): LockedForecast[] {
    return (this.db.prepare("SELECT output_json FROM forecasts ORDER BY created_at DESC").all() as Array<{ output_json: string }>).map((row) => JSON.parse(row.output_json) as LockedForecast);
  }

  getForecast(id: string): LockedForecast | null {
    const row = this.db.prepare("SELECT output_json FROM forecasts WHERE id = ?").get(id) as { output_json: string } | undefined;
    return row ? JSON.parse(row.output_json) as LockedForecast : null;
  }
}

export const researchRepository = new ResearchRepository();
