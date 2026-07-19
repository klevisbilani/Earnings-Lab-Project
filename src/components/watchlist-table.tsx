"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { DataStatus, MomentumFeatures, ReleaseTiming } from "@/lib/domain/types";
import { money, pct, probability, shortDate } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";

export interface WatchlistRow {
  ticker: string;
  companyName: string;
  price: number;
  priceStatus: DataStatus;
  priceAsOf: string;
  priceRetrievedAt: string;
  priceProvider: string;
  priceSourceId: string;
  nextEarningsAt: string;
  nextEarningsStatus: DataStatus;
  releaseTiming: ReleaseTiming;
  status: DataStatus;
  historyStatus: DataStatus;
  impliedMove: number | null;
  probabilityUp: number;
  confidence: number;
  forecastAvailable: boolean;
  narrativeScore: number | null;
  socialScore: number | null;
  socialZScore: number | null;
  dataQuality: number;
  momentum: MomentumFeatures;
}

type SortKey = "earnings" | "conviction" | "implied" | "momentum" | "quality";
const valueFor = (row: WatchlistRow, key: SortKey) => {
  if (key === "earnings") return row.nextEarningsStatus === "MISSING" ? Number.NEGATIVE_INFINITY : -Date.parse(row.nextEarningsAt);
  if (key === "conviction") return Math.abs(row.probabilityUp - 0.5);
  if (key === "implied") return row.impliedMove ?? -1;
  if (key === "momentum") return row.momentum.return20d ?? -99;
  return row.dataQuality;
};

function NumberCell({ value }: { value: number | null }) {
  if (value === null) return <span className="missing">MISSING</span>;
  return <span className={`numeric ${value > 0 ? "tone-positive" : value < 0 ? "tone-negative" : ""}`}>{pct(value)}</span>;
}

export function WatchlistTable({ rows }: { rows: WatchlistRow[] }) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("earnings");
  const [timing, setTiming] = useState<"ALL" | ReleaseTiming>("ALL");
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return rows
      .filter((row) => !normalized || row.ticker.toLowerCase().includes(normalized) || row.companyName.toLowerCase().includes(normalized))
      .filter((row) => timing === "ALL" || row.releaseTiming === timing)
      .sort((a, b) => valueFor(b, sortKey) - valueFor(a, sortKey));
  }, [query, rows, sortKey, timing]);

  return (
    <>
      <div className="toolbar">
        <input className="control" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter ticker or company" aria-label="Filter watchlist" />
        <select className="control" value={sortKey} onChange={(event) => setSortKey(event.target.value as SortKey)} aria-label="Sort watchlist">
          <option value="earnings">Next earnings</option>
          <option value="conviction">Highest conviction</option>
          <option value="implied">Largest implied move</option>
          <option value="momentum">20-day momentum</option>
          <option value="quality">Data quality</option>
        </select>
        <select className="control" value={timing} onChange={(event) => setTiming(event.target.value as "ALL" | ReleaseTiming)} aria-label="Filter release timing">
          <option value="ALL">All release times</option>
          <option value="BMO">Before market</option>
          <option value="AMC">After market</option>
        </select>
      </div>
      <div className="table-wrap">
        <table>
          <caption className="sr-only">Ten-stock pre-earnings watchlist with demonstration observations</caption>
          <thead><tr>
            <th>Company</th><th>Price</th><th>Next earnings · demo</th><th>5D</th><th>20D</th><th>60D</th><th>1Y</th><th>vs MA20</th><th>vs MA50</th><th>vs MA200</th><th>Implied · demo</th><th>Baseline</th><th>Narrative · demo</th><th>Social · demo</th><th>Coverage</th><th>Baseline confidence</th><th>Price history</th>
          </tr></thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.ticker}>
                <td className="ticker-cell"><Link className="table-link" href={`/stocks/${row.ticker}`}><strong>{row.ticker}</strong><span>{row.companyName}</span></Link></td>
                <td><div className="cell-stack"><span className="numeric">{money(row.price)}</span><span className="cell-sub">{shortDate(row.priceAsOf)} · <StatusBadge status={row.priceStatus} /></span></div></td>
                <td>{row.nextEarningsStatus === "MISSING" ? <div className="cell-stack"><span className="missing">MISSING</span><span className="cell-sub">Not announced</span></div> : <div className="cell-stack"><span>{shortDate(row.nextEarningsAt)}</span><span className="cell-sub">Earnings · {row.releaseTiming === "AMC" ? "after market" : "before market"} · {row.nextEarningsStatus}</span></div>}</td>
                <td><NumberCell value={row.momentum.return5d} /></td>
                <td><NumberCell value={row.momentum.return20d} /></td>
                <td><NumberCell value={row.momentum.return60d} /></td>
                <td><NumberCell value={row.momentum.return252d} /></td>
                <td><NumberCell value={row.momentum.distanceMa20} /></td>
                <td><NumberCell value={row.momentum.distanceMa50} /></td>
                <td><NumberCell value={row.momentum.distanceMa200} /></td>
                <td className="numeric">{pct(row.impliedMove)}</td>
                <td className="probability-cell">{row.forecastAvailable ? <><div className="probability-line"><span className={row.probabilityUp >= .5 ? "tone-positive numeric" : "tone-negative numeric"}>{row.probabilityUp >= .5 ? "UP" : "DOWN"}</span><span className="numeric">{probability(row.probabilityUp >= .5 ? row.probabilityUp : 1 - row.probabilityUp)}</span></div><div className="probability-track"><div className="probability-fill" style={{ width: `${row.probabilityUp * 100}%` }} /></div></> : <span className="missing">NOT AVAILABLE</span>}</td>
                <td><div className="cell-stack"><span className="numeric">{probability(row.narrativeScore)}</span><span className="cell-sub">Experimental</span></div></td>
                <td><div className="cell-stack"><span className="numeric">{probability(row.socialScore)}</span><span className="cell-sub">z {row.socialZScore?.toFixed(1) ?? "MISSING"}</span></div></td>
                <td><div className="cell-stack"><span className="numeric">{probability(row.dataQuality)}</span><span className="cell-sub">Verified-source coverage</span></div></td>
                <td><div className="cell-stack"><span className="numeric">{probability(row.confidence)}</span><div className="confidence-track"><div className="confidence-fill" style={{ width: `${row.confidence * 100}%` }} /></div></div></td>
                <td><StatusBadge status={row.historyStatus} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 ? <div className="empty-state"><strong>No matching stocks</strong>Change the ticker, company, or release-time filter.</div> : null}
      </div>
    </>
  );
}
