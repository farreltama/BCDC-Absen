import { describe, expect, it } from "vitest";
import { buildXlsx, columnLetter, crc32, escapeXml, safeSheetName, sheetXml } from "./xlsx";
import { readStoredZip } from "./xlsxReader";

describe("xlsx writer", () => {
  it("matches the CRC-32 check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("names columns like a spreadsheet", () => {
    expect([0, 25, 26, 27, 701, 702].map(columnLetter)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"]);
  });

  it("escapes markup and drops control characters", () => {
    expect(escapeXml('a<b>&"c"\u0001')).toBe("a&lt;b&gt;&amp;&quot;c&quot;");
  });

  it("makes safe unique sheet names of at most 31 characters", () => {
    const used = new Set<string>();
    expect(safeSheetName("Jam & Selisih: [Terapis]/x", used)).toBe("Jam & Selisih   Terapis  x");
    expect(safeSheetName("Jam & Selisih: [Terapis]/x", used)).toBe("Jam & Selisih   Terapis  x 2");
    expect(safeSheetName("x".repeat(40), new Set())).toHaveLength(31);
  });

  it("writes numbers as numbers and text as inline strings, never formulas", () => {
    const xml = sheetXml({
      name: "t",
      rows: [["=1+1", 5, { v: 1500, s: "rupiah" }, null, { v: "Rp", s: "header" }]],
    });
    expect(xml).toContain('<c r="A1" t="inlineStr"><is><t xml:space="preserve">=1+1</t></is></c>');
    expect(xml).toContain('<c r="B1"><v>5</v></c>');
    expect(xml).toContain('<c r="C1" s="4"><v>1500</v></c>');
    expect(xml).not.toContain('r="D1"');
    expect(xml).toContain('s="1" t="inlineStr"');
    expect(xml).not.toContain("<f>");
  });

  it("builds a readable package with one worksheet per sheet", () => {
    const bytes = buildXlsx([
      { name: "Satu", rows: [["a", 1]], freezeHeader: true, widths: [10, 10] },
      { name: "Dua", rows: [["b"]] },
    ]);
    const parts = readStoredZip(bytes);
    expect([...parts.keys()]).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
    ]);
    expect(parts.get("xl/workbook.xml")).toContain('<sheet name="Satu" sheetId="1" r:id="rId1"/>');
    expect(parts.get("xl/workbook.xml")).toContain('<sheet name="Dua" sheetId="2" r:id="rId2"/>');
    expect(parts.get("xl/worksheets/sheet1.xml")).toContain('state="frozen"');
    expect(parts.get("[Content_Types].xml")).toContain("/xl/worksheets/sheet2.xml");
  });

  it("rejects an empty workbook", () => {
    expect(() => buildXlsx([])).toThrow();
  });
});
