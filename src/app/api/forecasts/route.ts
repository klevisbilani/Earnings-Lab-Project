import { NextResponse } from "next/server";
import { createLockedForecast } from "@/lib/forecast/generator";
import { researchRepository } from "@/lib/repositories/research-repository";

export async function POST(request: Request) {
  try {
    const payload = await request.json() as { ticker?: string; cutoffAt?: string };
    if (!payload.ticker || !payload.cutoffAt) return NextResponse.json({ error: "ticker and cutoffAt are required" }, { status: 400 });
    const stock = researchRepository.getStock(payload.ticker);
    if (!stock) return NextResponse.json({ error: "Unknown ticker" }, { status: 404 });
    if (stock.nextEarningsStatus === "MISSING") return NextResponse.json({ error: "No verified upcoming earnings event is available" }, { status: 400 });
    if (Date.parse(payload.cutoffAt) > Date.parse(stock.nextEarningsAt)) return NextResponse.json({ error: "Cutoff cannot be after the earnings announcement" }, { status: 400 });
    const forecast = createLockedForecast(researchRepository, stock.ticker, payload.cutoffAt);
    return NextResponse.json({ id: forecast.id, hash: forecast.deterministicHash }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to lock forecast" }, { status: 400 });
  }
}
