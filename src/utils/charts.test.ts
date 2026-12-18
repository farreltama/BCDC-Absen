import { describe, expect, it } from "vitest";
import { attendanceRate, donutSlices, formatMinutes, trendSeries } from "./charts";

const point = (month: string, hadir: number, ganti: number, izin: number, hutang: number, hangus: number) => ({
  month, hadir, ganti, izin, hutang, hangus,
});

describe("attendance rate (A10)", () => {
  it("counts Hadir and Ganti over every recorded outcome", () => {
    expect(attendanceRate(point("2026-12-01", 6, 2, 1, 1, 0))).toBe(80);
    expect(attendanceRate(point("2026-12-01", 1, 0, 1, 1, 0))).toBe(33.3);
  });

  it("is null instead of 0% when the month has no sessions", () => {
    expect(attendanceRate(point("2026-12-01", 0, 0, 0, 0, 0))).toBeNull();
  });

  it("labels the series by month and keeps counts", () => {
    const series = trendSeries([point("2026-11-01", 4, 0, 1, 0, 0), point("2026-12-01", 0, 0, 0, 0, 0)]);
    expect(series.map((s) => s.label)).toEqual(["Nov", "Des"]);
    expect(series[0]).toMatchObject({ rate: 80, delivered: 4, total: 5 });
    expect(series[1].rate).toBeNull();
  });
});

describe("donut slices", () => {
  const rows = [
    { service_type_id: "a", code: "OT", name: "Okupasi", minutes: 120, sessions: 2 },
    { service_type_id: "b", code: "TW", name: "Wicara", minutes: 360, sessions: 6 },
    { service_type_id: "c", code: "E", name: "Evaluasi", minutes: 0, sessions: 0 },
  ];

  it("drops zero-minute services, sorts by size and covers the whole circle", () => {
    const slices = donutSlices(rows, 100);
    expect(slices.map((s) => s.code)).toEqual(["TW", "OT"]);
    expect(slices.map((s) => s.percent)).toEqual([75, 25]);
    expect(slices[0]).toMatchObject({ dash: 75, offset: -0 });
    expect(slices[1]).toMatchObject({ dash: 25, offset: -75 });
    expect(slices.reduce((n, s) => n + s.dash, 0)).toBeCloseTo(100);
  });

  it("returns nothing when no service has working minutes", () => {
    expect(donutSlices([rows[2]], 100)).toEqual([]);
  });

  it("formats minutes as hours", () => {
    expect([0, 45, 60, 90, 360].map(formatMinutes)).toEqual(["0 m", "45 m", "1 j", "1 j 30 m", "6 j"]);
  });
});
