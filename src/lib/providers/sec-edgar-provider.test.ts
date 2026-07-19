import { describe, expect, it, vi } from "vitest";
import { normalizeSecEvents, SecEdgarProvider, type SecSubmissions } from "@/lib/providers/sec-edgar-provider";

const observedAt = "2026-07-21T12:00:00.000Z";
const identifyingUserAgent = "Earnings Lab research admin@earningslab.dev";

function submissions(overrides: Partial<SecSubmissions["filings"]["recent"]> = {}): SecSubmissions {
  return {
    filings: {
      recent: {
        accessionNumber: [
          "0001065280-26-000123",
          "0001065280-26-000124",
          "0001065280-26-000125",
          "0001065280-26-000126",
        ],
        filingDate: ["2026-07-17", "2026-07-17", "2026-07-18", "2026-07-22"],
        reportDate: ["2026-06-30", "2026-07-17", "2026-06-30", "2026-06-30"],
        acceptanceDateTime: [
          "2026-07-17T20:10:00.000Z",
          "2026-07-17T21:00:00.000Z",
          "2026-07-18T12:00:00.000Z",
          "2026-07-22T12:00:00.000Z",
        ],
        form: ["8-K", "8-K", "10-Q", "8-K"],
        items: ["2.02,9.01", "5.02", "", "5.02"],
        primaryDocument: ["nflx-20260717.htm", "nflx-8k.htm", "nflx-10q.htm", "nflx-future.htm"],
        ...overrides,
      },
    },
  };
}

describe("SEC EDGAR submissions normalization", () => {
  it("records an item 2.02 filing as SEC-only evidence with complete bounded provenance", () => {
    const events = normalizeSecEvents("nflx", "0001065280", submissions(), observedAt);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      id: "sec:0001065280-26-000123",
      ticker: "NFLX",
      accessionNumber: "0001065280-26-000123",
      form: "8-K",
      fiscalPeriod: "2026-06-30",
      filingAcceptedAt: "2026-07-17T20:10:00.000Z",
      announcementAt: null,
      releaseTiming: null,
      timingBasis: "SEC_FILING_ONLY",
      reactionEligible: false,
      sourceUrl: "https://www.sec.gov/Archives/edgar/data/1065280/000106528026000123/nflx-20260717.htm",
      provenance: {
        provider: "SEC EDGAR Submissions",
        sourceId: "https://www.sec.gov/Archives/edgar/data/1065280/000106528026000123/nflx-20260717.htm",
        publishedAt: "2026-07-17T20:10:00.000Z",
        firstObservedAt: observedAt,
        retrievedAt: observedAt,
        dataCutoff: observedAt,
        confidence: 0.95,
        status: "LIVE",
      },
    });
    expect(events[0].provenance.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(events[0].provenance.normalizedValue).toMatchObject({
      filingAcceptedAt: "2026-07-17T20:10:00.000Z",
      announcementAt: null,
      releaseTiming: null,
      timingBasis: "SEC_FILING_ONLY",
      reactionEligible: false,
    });
    expect(normalizeSecEvents("nflx", "0001065280", submissions(), observedAt)[0].provenance.contentHash)
      .toBe(events[0].provenance.contentHash);
    expect(Date.parse(events[0].filingAcceptedAt)).toBeLessThanOrEqual(Date.parse(events[0].provenance.dataCutoff));
  });

  it("retains a following-morning SEC filing without claiming the prior AMC announcement", () => {
    const events = normalizeSecEvents("MU", "723125", submissions({
      accessionNumber: ["0000723125-26-000042"],
      filingDate: ["2026-07-18"],
      reportDate: ["2026-05-31"],
      acceptanceDateTime: ["2026-07-18T12:15:00.000Z"],
      form: ["8-K"],
      items: ["2.02, 9.01"],
      primaryDocument: ["mu-20260718.htm"],
    }), observedAt);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      filingAcceptedAt: "2026-07-18T12:15:00.000Z",
      announcementAt: null,
      releaseTiming: null,
      timingBasis: "SEC_FILING_ONLY",
      reactionEligible: false,
    });
  });

  it("retains during-market filing acceptances as SEC-only evidence", () => {
    const events = normalizeSecEvents("MU", "723125", submissions({
      accessionNumber: ["0000723125-26-000043"],
      filingDate: ["2026-07-17"],
      reportDate: ["2026-05-31"],
      acceptanceDateTime: ["2026-07-17T15:30:00.000Z"],
      form: ["8-K"],
      items: ["2.02"],
      primaryDocument: ["mu-20260717.htm"],
    }), observedAt);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ releaseTiming: null, reactionEligible: false });
  });

  it("requires canonical timestamps with Z or an explicit offset", () => {
    const payload = submissions({
      accessionNumber: ["0000723125-26-000044", "0000723125-26-000045", "0000723125-26-000046", "0000723125-26-000047", "0000723125-26-000048"],
      filingDate: Array(5).fill("2026-07-17"),
      reportDate: Array(5).fill("2026-05-31"),
      acceptanceDateTime: ["2026-07-17", "2026-07-17T20:00:00", "2026-07-17T16:00:00-04:00", "", "not-a-timestamp"],
      form: Array(5).fill("8-K"),
      items: Array(5).fill("2.02"),
      primaryDocument: ["mu-date.htm", "mu-local.htm", "mu-offset.htm", "mu-missing.htm", "mu-invalid.htm"],
    });

    const events = normalizeSecEvents("MU", "723125", payload, observedAt);
    expect(events.map((event) => event.accessionNumber)).toEqual(["0000723125-26-000046"]);
    expect(events[0].filingAcceptedAt).toBe("2026-07-17T20:00:00.000Z");
    for (const invalidObservedAt of ["not-a-cutoff", "2026-07-21", "2026-07-21T12:00:00"]) {
      expect(() => normalizeSecEvents("MU", "723125", payload, invalidObservedAt))
        .toThrow("SEC observation timestamp is invalid");
    }
  });

  it("rejects observations before the filing acceptance", () => {
    expect(() => normalizeSecEvents("NFLX", "1065280", submissions(), "2026-07-16T12:00:00.000Z"))
      .toThrow(/precedes SEC filing acceptance/);
  });

  it("rejects non-8-K forms, malformed accessions, and unsafe primary documents", () => {
    const unsafeDocuments = ["", ".", "..", "../filing.htm", "folder/filing.htm", "folder\\filing.htm", "https://sec.gov/filing.htm"];
    const accessionNumber = ["0000723125-26-000047", "723125-26-000048", ...unsafeDocuments.map((_, index) => `0000723125-26-${String(49 + index).padStart(6, "0")}`)];
    const size = accessionNumber.length;
    const events = normalizeSecEvents("MU", "723125", submissions({
      accessionNumber,
      filingDate: Array(size).fill("2026-07-17"),
      reportDate: Array(size).fill("2026-05-31"),
      acceptanceDateTime: Array(size).fill("2026-07-17T20:00:00.000Z"),
      form: ["10-K", "8-K", ...Array(unsafeDocuments.length).fill("8-K")],
      items: Array(size).fill("2.02"),
      primaryDocument: ["mu-10k.htm", "mu-bad-accession.htm", ...unsafeDocuments],
    }), observedAt);

    expect(events).toEqual([]);
  });
});

describe("SecEdgarProvider", () => {
  it("captures retrieval time internally and sends identifying SEC headers", async () => {
    vi.useFakeTimers();
    try {
      const fetcher = vi.fn(async () => new Response(JSON.stringify(submissions()), { status: 200 }));
      const provider = new SecEdgarProvider({
        userAgent: identifyingUserAgent,
        fetcher: fetcher as typeof fetch,
        timeoutMs: 100,
        now: () => new Date(observedAt),
      });

      const events = await provider.getHistoricalEvents("NFLX", "1065280");

      expect(events).toHaveLength(1);
      expect(events[0].provenance.retrievedAt).toBe(observedAt);
      expect(fetcher).toHaveBeenCalledWith(
        "https://data.sec.gov/submissions/CIK0001065280.json",
        expect.objectContaining({
          headers: { Accept: "application/json", "User-Agent": identifyingUserAgent },
          cache: "no-store",
          signal: expect.any(AbortSignal),
        }),
      );
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears its timer for non-OK and JSON parse failures", async () => {
    vi.useFakeTimers();
    try {
      const responses = [
        new Response("rate limited", { status: 429, statusText: "Too Many Requests" }),
        new Response("not-json", { status: 200 }),
      ];
      const fetcher = vi.fn(async () => responses.shift()!);
      const provider = new SecEdgarProvider({
        userAgent: identifyingUserAgent,
        fetcher: fetcher as typeof fetch,
        now: () => new Date(observedAt),
      });

      await expect(provider.getHistoricalEvents("NFLX", "1065280"))
        .rejects.toThrow("SEC submissions request failed (429 Too Many Requests)");
      expect(vi.getTimerCount()).toBe(0);
      await expect(provider.getHistoricalEvents("NFLX", "1065280")).rejects.toBeInstanceOf(SyntaxError);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(["", "test", "admin@earningslab.dev", "Earnings Lab contact@example.com", "Earnings Lab your-email@earningslab.dev"])(
    "rejects a non-identifying User-Agent: %j",
    (userAgent) => expect(() => new SecEdgarProvider({ userAgent })).toThrow(/identifying User-Agent/),
  );

  it("aborts a timed-out request and clears its timeout", async () => {
    vi.useFakeTimers();
    try {
      let requestSignal: AbortSignal | undefined;
      const fetcher = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
        requestSignal = init?.signal ?? undefined;
        requestSignal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }));
      const provider = new SecEdgarProvider({
        userAgent: identifyingUserAgent,
        fetcher: fetcher as typeof fetch,
        timeoutMs: 25,
        now: () => new Date(observedAt),
      });

      const request = provider.getHistoricalEvents("NFLX", "1065280");
      const rejection = expect(request).rejects.toMatchObject({ name: "AbortError" });
      await vi.advanceTimersByTimeAsync(25);
      await rejection;
      expect(requestSignal?.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
