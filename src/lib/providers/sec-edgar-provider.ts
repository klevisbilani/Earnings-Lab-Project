import { createHash } from "node:crypto";
import type { VerifiedEarningsEvent } from "@/lib/earnings/types";
import type { EarningsCalendarProvider } from "@/lib/providers/types";

type FetchLike = typeof fetch;

export interface SecSubmissions {
  filings: {
    recent: {
      accessionNumber: string[];
      filingDate: string[];
      reportDate: string[];
      acceptanceDateTime: string[];
      form: string[];
      items: string[];
      primaryDocument: string[];
    };
  };
}

export interface SecEdgarProviderOptions {
  userAgent: string;
  fetcher?: FetchLike;
  timeoutMs?: number;
  now?: () => Date;
}

const PROVIDER_NAME = "SEC EDGAR Submissions";
const CANONICAL_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/;
const ACCESSION_NUMBER = /^\d{10}-\d{2}-\d{6}$/;
const SAFE_PRIMARY_DOCUMENT = /^[a-z0-9][a-z0-9._-]*$/i;

function canonicalDate(value: string): Date | null {
  const match = CANONICAL_TIMESTAMP.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second, offsetHour, offsetMinute] = match;
  const yearNumber = Number(year);
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  const validCalendarDay = monthNumber >= 1
    && monthNumber <= 12
    && dayNumber >= 1
    && dayNumber <= new Date(Date.UTC(yearNumber, monthNumber, 0)).getUTCDate();
  if (
    !validCalendarDay
    || Number(hour) > 23
    || Number(minute) > 59
    || Number(second) > 59
    || (offsetHour !== undefined && (Number(offsetHour) > 23 || Number(offsetMinute) > 59))
  ) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function normalizedCik(cik: string): { archive: string; submissions: string } | null {
  const trimmed = cik.trim();
  if (!/^\d{1,10}$/.test(trimmed)) return null;
  const archive = trimmed.replace(/^0+(?=\d)/, "");
  return { archive, submissions: archive.padStart(10, "0") };
}

function contentHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function valueAt(values: string[] | undefined, index: number): string {
  return typeof values?.[index] === "string" ? values[index] : "";
}

export function normalizeSecEvents(
  ticker: string,
  cik: string,
  payload: SecSubmissions,
  observedAt: string,
): VerifiedEarningsEvent[] {
  const observed = canonicalDate(observedAt);
  if (!observed) throw new Error("SEC observation timestamp is invalid");
  const observedIso = observed.toISOString();
  const cikParts = normalizedCik(cik);
  if (!cikParts) throw new Error(`Invalid SEC CIK: ${cik}`);

  const recent = payload.filings?.recent;
  if (!recent) return [];

  return (recent.accessionNumber ?? []).flatMap((accessionNumber, index) => {
    const form = valueAt(recent.form, index);
    const items = valueAt(recent.items, index);
    if (form !== "8-K" || !items.split(",").some((item) => item.trim() === "2.02")) return [];

    if (!ACCESSION_NUMBER.test(accessionNumber)) return [];
    const acceptanceDateTime = valueAt(recent.acceptanceDateTime, index).trim();
    if (!acceptanceDateTime) return [];
    const accepted = canonicalDate(acceptanceDateTime);
    if (!accepted) return [];
    if (accepted.getTime() > observed.getTime()) {
      throw new Error("SEC observation timestamp precedes SEC filing acceptance");
    }

    const primaryDocument = valueAt(recent.primaryDocument, index).trim();
    if (!SAFE_PRIMARY_DOCUMENT.test(primaryDocument) || primaryDocument === "." || primaryDocument === "..") return [];
    const accessionWithoutHyphens = accessionNumber.replaceAll("-", "");

    const filingAcceptedAt = accepted.toISOString();
    const sourceUrl = `https://www.sec.gov/Archives/edgar/data/${cikParts.archive}/${accessionWithoutHyphens}/${encodeURIComponent(primaryDocument)}`;
    const reportDate = valueAt(recent.reportDate, index).trim();
    const rawValue = {
      accessionNumber,
      filingDate: valueAt(recent.filingDate, index),
      reportDate,
      acceptanceDateTime: valueAt(recent.acceptanceDateTime, index),
      form,
      items,
      primaryDocument,
    };
    const normalizedValue = {
      accessionNumber,
      filingAcceptedAt,
      announcementAt: null,
      releaseTiming: null,
      timingBasis: "SEC_FILING_ONLY",
      reactionEligible: false,
      fiscalPeriod: reportDate || null,
      sourceUrl,
    };

    return [{
      id: `sec:${accessionNumber}`,
      ticker: ticker.toUpperCase(),
      accessionNumber,
      form: "8-K" as const,
      fiscalPeriod: reportDate || null,
      filingAcceptedAt,
      announcementAt: null,
      releaseTiming: null,
      timingBasis: "SEC_FILING_ONLY" as const,
      reactionEligible: false,
      sourceUrl,
      provenance: {
        provider: PROVIDER_NAME,
        sourceId: sourceUrl,
        publishedAt: filingAcceptedAt,
        firstObservedAt: observedIso,
        retrievedAt: observedIso,
        dataCutoff: observedIso,
        rawValue,
        normalizedValue,
        confidence: 0.95,
        contentHash: contentHash({ rawValue, normalizedValue }),
        status: "LIVE" as const,
      },
    }];
  });
}

function validateUserAgent(userAgent: string): string {
  const trimmed = userAgent.trim();
  const placeholderPattern = /example\.com|placeholder|your[-_\s]?email|change[-_\s]?me|dummy/i;
  const emailMatch = trimmed.match(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}/i);
  const email = emailMatch?.[0] ?? "";
  const domain = email.slice(email.lastIndexOf("@") + 1).toLowerCase();
  const applicationIdentifier = emailMatch
    ? `${trimmed.slice(0, emailMatch.index)} ${trimmed.slice((emailMatch.index ?? 0) + email.length)}`
      .replace(/[^a-z0-9]+/gi, " ")
      .trim()
    : "";
  const identifierLetters = applicationIdentifier.replace(/[^a-z]/gi, "");
  const genericIdentifier = /^(?:test|app|application|client|unknown)$/i.test(applicationIdentifier);
  const reservedDomain = /(?:^|\.)(?:invalid|example|test|localhost)$/.test(domain);

  if (
    !trimmed
    || placeholderPattern.test(trimmed)
    || !email
    || reservedDomain
    || identifierLetters.length < 4
    || genericIdentifier
  ) {
    throw new Error("SEC requests require a configured identifying User-Agent with real contact information");
  }
  return trimmed;
}

export class SecEdgarProvider implements EarningsCalendarProvider {
  readonly id = "sec-edgar";
  private readonly userAgent: string;
  private readonly fetcher: FetchLike;
  private readonly timeoutMs: number;
  private readonly now: () => Date;

  constructor(options: SecEdgarProviderOptions) {
    this.userAgent = validateUserAgent(options.userAgent);
    this.fetcher = options.fetcher ?? fetch;
    this.now = options.now ?? (() => new Date());
    const configuredTimeout = options.timeoutMs ?? 6_000;
    this.timeoutMs = Number.isFinite(configuredTimeout)
      ? Math.min(30_000, Math.max(1, configuredTimeout))
      : 6_000;
  }

  async getHistoricalEvents(ticker: string, cik: string): Promise<VerifiedEarningsEvent[]> {
    const cikParts = normalizedCik(cik);
    if (!cikParts) throw new Error(`Invalid SEC CIK: ${cik}`);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetcher(
        `https://data.sec.gov/submissions/CIK${cikParts.submissions}.json`,
        {
          headers: { Accept: "application/json", "User-Agent": this.userAgent },
          cache: "no-store",
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        const status = response.statusText ? `${response.status} ${response.statusText}` : String(response.status);
        throw new Error(`SEC submissions request failed (${status})`);
      }
      const payload = JSON.parse(await response.text()) as SecSubmissions;
      return normalizeSecEvents(ticker, cikParts.archive, payload, this.now().toISOString());
    } finally {
      clearTimeout(timeout);
    }
  }
}
