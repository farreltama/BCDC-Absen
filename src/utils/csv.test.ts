import { describe, expect, it } from "vitest";
import { csvField, csvFileName, sheetToCsv } from "./csv";

describe("CSV export for Google Sheets", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(csvField('a,"b"')).toBe('"a,""b"""');
    expect(csvField("baris\nbaru")).toBe('"baris\nbaru"');
    expect(csvField("biasa")).toBe("biasa");
  });

  it("neutralises formula starters in text but keeps real numbers", () => {
    expect(csvField("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvField("+62 811")).toBe("'+62 811");
    expect(csvField("-5 mnt")).toBe("'-5 mnt");
    expect(csvField(-5000)).toBe("-5000");
    expect(csvField({ v: 1500000, s: "rupiah" })).toBe("1500000");
  });

  it("writes empty cells, BOM and CRLF rows", () => {
    const csv = sheetToCsv({ name: "x", rows: [["a", null, 2], []] });
    expect(csv).toBe("\uFEFFa,,2\r\n\r\n");
  });

  it("makes plain file names", () => {
    expect(csvFileName("Jam & Selisih Terapis")).toBe("jam-selisih-terapis.csv");
  });
});
