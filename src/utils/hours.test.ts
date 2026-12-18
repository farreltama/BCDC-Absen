import { describe, expect, it } from "vitest";
import { discrepancyText, discrepancyTone, signedMinutes, sumHours } from "./hours";

describe("therapist hour helpers", () => {
  it("sums weekday, Saturday and Sunday separately", () => {
    const rows = [
      { therapist_id: "a", therapist_name: "A", weekday_minutes: 240, saturday_minutes: 60, sunday_minutes: 0, total_minutes: 300 },
      { therapist_id: "b", therapist_name: "B", weekday_minutes: 100, saturday_minutes: 0, sunday_minutes: 30, total_minutes: 130 },
    ];
    expect(sumHours(rows)).toEqual({ weekday_minutes: 340, saturday_minutes: 60, sunday_minutes: 30, total_minutes: 430 });
    expect(sumHours([]).total_minutes).toBe(0);
  });

  it("shows the sign of admin minus reported minutes (A11)", () => {
    expect([30, -15, 0].map(signedMinutes)).toEqual(["+30 mnt", "−15 mnt", "0 mnt"]);
  });

  it("maps every label to a tone and a readable text", () => {
    expect(discrepancyTone("sesuai")).toBe("success");
    expect(discrepancyTone("dikoreksi")).toBe("warning");
    expect(discrepancyTone("menunggu verifikasi")).toBe("info");
    expect(discrepancyTone("tanpa laporan terapis")).toBe("neutral");
    expect(discrepancyText("tanpa laporan terapis")).toBe("Tanpa laporan terapis");
  });
});
