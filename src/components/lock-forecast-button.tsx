"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function LockForecastButton({ ticker, cutoffAt }: { ticker: string; cutoffAt: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  async function lock() {
    setState("loading");
    const response = await fetch("/api/forecasts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ticker, cutoffAt }) });
    if (!response.ok) { setState("error"); return; }
    const data = await response.json() as { id: string };
    router.push(`/forecasts/${data.id}`);
    router.refresh();
  }
  return <button className="button" type="button" onClick={lock} disabled={state === "loading"}>{state === "loading" ? "Locking snapshot…" : state === "error" ? "Retry lock" : "Lock baseline forecast"}</button>;
}
