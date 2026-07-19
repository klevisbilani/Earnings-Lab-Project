import { NextResponse } from "next/server";
import { refreshMarketDataOnce } from "@/lib/market-data/refresh";

export const dynamic = "force-dynamic";

export async function POST() {
  const result = await refreshMarketDataOnce({ force: true });
  return NextResponse.json(result, { status: result.refreshed.length > 0 ? 200 : 503 });
}
