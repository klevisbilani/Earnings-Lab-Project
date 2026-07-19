"use client";

import { useState } from "react";

export function RefreshMarketDataButton() {
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  async function refresh() {
    setState("loading");
    try {
      const response = await fetch("/api/market-data/refresh", { method: "POST" });
      if (!response.ok) throw new Error("Refresh failed");
      window.location.reload();
    } catch {
      setState("failed");
    }
  }
  return <button className="control" type="button" onClick={refresh} disabled={state === "loading"}>
    {state === "loading" ? "Refreshing…" : state === "failed" ? "Refresh unavailable" : "Refresh market data"}
  </button>;
}
