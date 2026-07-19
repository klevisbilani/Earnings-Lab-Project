import { NextResponse } from "next/server";
import type { ChartRange } from "@/lib/chart-ranges";
import { isIntradayChartRange, YahooChartProvider } from "@/lib/providers/yahoo-chart-provider";
import { researchRepository } from "@/lib/repositories/research-repository";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ticker = searchParams.get("ticker")?.toUpperCase() ?? "";
  const range = (searchParams.get("range") ?? "") as ChartRange;

  if (!researchRepository.getStock(ticker)) {
    return NextResponse.json({ error: "Unknown watchlist ticker" }, { status: 404 });
  }
  if (!isIntradayChartRange(range)) {
    return NextResponse.json({ error: "Intraday range must be 1D, 5D or 1M" }, { status: 400 });
  }

  try {
    const series = await new YahooChartProvider().getIntradaySeries(ticker, range);
    return NextResponse.json(series, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Intraday chart unavailable" }, { status: 503 });
  }
}
