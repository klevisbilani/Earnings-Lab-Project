export const pct = (value: number | null, digits = 1) => value === null ? "MISSING" : `${value >= 0 ? "+" : ""}${(value * 100).toFixed(digits)}%`;
export const probability = (value: number | null) => value === null ? "MISSING" : `${Math.round(value * 100)}%`;
export const money = (value: number | null) => value === null ? "MISSING" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: value >= 100 ? 0 : 2 }).format(value);
export const compact = (value: number | null) => value === null ? "MISSING" : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
function validDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export const dateTime = (value: string | null | undefined) => {
  const date = validDate(value);
  return date === null ? "MISSING" : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" }).format(date);
};

export const shortDate = (value: string | null | undefined) => {
  const date = validDate(value);
  return date === null ? "MISSING" : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
};
