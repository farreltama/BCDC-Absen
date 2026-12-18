// CSV for Google Sheets import (Gelombang 2, item 7). No Google account or OAuth is involved:
// the file is downloaded and imported by hand (File > Import). UTF-8 with BOM so Sheets and Excel
// read accented text correctly.
import type { Cell, SheetData } from "./xlsx";

/** A text cell that starts with = + - @ tab or CR can run as a formula when imported, so it is prefixed. */
export function csvField(cell: Cell): string {
  const value = cell !== null && typeof cell === "object" ? cell.v : cell;
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function sheetToCsv(sheet: SheetData): string {
  return "\uFEFF" + sheet.rows.map((row) => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}

export function csvFileName(sheetName: string): string {
  return `${sheetName.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "lembar"}.csv`;
}
