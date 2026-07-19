import { describe, expect, it } from "vitest";
import { dateTime, shortDate } from "@/lib/format";

describe("date formatting", () => {
  it("returns MISSING for absent or malformed timestamps instead of throwing", () => {
    expect(dateTime(null)).toBe("MISSING");
    expect(dateTime(undefined)).toBe("MISSING");
    expect(dateTime("")).toBe("MISSING");
    expect(dateTime("not-a-date")).toBe("MISSING");
    expect(shortDate(undefined)).toBe("MISSING");
    expect(shortDate("not-a-date")).toBe("MISSING");
  });

  it("still formats valid ISO timestamps", () => {
    expect(dateTime("2026-07-19T13:19:36.840Z")).toContain("Jul 19, 2026");
    expect(shortDate("2026-07-19T13:19:36.840Z")).toBe("Jul 19, 2026");
  });
});
