import type { DataStatus } from "@/lib/domain/types";

export function StatusBadge({ status }: { status: DataStatus | "LOCKED" | "BASELINE" | "EXPERIMENTAL" | "NOT AVAILABLE" }) {
  const normalized = status.toLowerCase().replaceAll(" ", "-");
  return <span className={`status status-${normalized}`}>{status}</span>;
}
