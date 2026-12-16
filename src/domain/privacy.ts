import { MONEY_FIELD_NAMES } from "../types/phase3";

const money = new Set<string>(MONEY_FIELD_NAMES);

/** True when any key anywhere inside the value is a money field. */
export function containsMoney(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsMoney);
  if (value && typeof value === "object")
    return Object.entries(value).some(
      ([key, nested]) => money.has(key) || containsMoney(nested),
    );
  return false;
}

/**
 * Defense in depth for therapist-facing payloads: removes money keys recursively.
 * The database already withholds money from therapists; this guards against regressions.
 */
export function stripMoney<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripMoney) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !money.has(key))
        .map(([key, nested]) => [key, stripMoney(nested)]),
    ) as T;
  return value;
}
