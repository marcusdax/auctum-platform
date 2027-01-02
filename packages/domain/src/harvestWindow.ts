/**
 * AUCTUM Harvest Window parser.
 *
 * Reads the human-written `harvest_window` strings on Lot records (e.g.
 * "NOV 2024 — JAN 2025", "DEC 2024 — FEB 2025", "IN TRIAL") into a
 * deterministic shape the harvest-timeline map can draw without guessing.
 *
 * Pure TypeScript, zero Node-only imports. The parser is tolerant: if the
 * string cannot be read, it returns `{ kind: "unknown" }` rather than
 * throwing, because a lot's window can legitimately be "IN TRIAL" or any
 * other free-form label a farmer typed.
 */

export type HarvestWindow =
  | { kind: "range"; startMonth: number; startYear: number; endMonth: number; endYear: number; raw: string }
  | { kind: "single"; month: number; year: number; raw: string }
  | { kind: "trial"; raw: string }
  | { kind: "unknown"; raw: string };

const MONTH_NAMES = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const;

function monthIndex(token: string): number | null {
  const t = token.trim().toUpperCase().slice(0, 3);
  const i = MONTH_NAMES.indexOf(t as (typeof MONTH_NAMES)[number]);
  return i >= 0 ? i : null;
}

/**
 * Parse a harvest-window string. Accepts the house format
 * "MMM YYYY — MMM YYYY" with an em-dash, en-dash, or hyphen between the
 * bounds, and a single "MMM YYYY" value. Case-insensitive; extra spaces
 * are tolerated. Returns `{ kind: "unknown" }` for anything it cannot read.
 */
export function parseHarvestWindow(raw: string | null | undefined): HarvestWindow {
  const input = (raw ?? "").trim();
  if (input.length === 0) return { kind: "unknown", raw: "" };
  const upper = input.toUpperCase();
  if (upper.includes("TRIAL")) return { kind: "trial", raw: input };

  // Range form: "NOV 2024 — JAN 2025" (em-dash, en-dash, hyphen, or "TO").
  const rangeMatch = upper.match(
    /^([A-Z]{3,})\s+(\d{4})\s*(?:[—–-]|TO)\s*([A-Z]{3,})\s+(\d{4})$/
  );
  if (rangeMatch) {
    const sM = monthIndex(rangeMatch[1]!);
    const eM = monthIndex(rangeMatch[3]!);
    const sY = Number(rangeMatch[2]);
    const eY = Number(rangeMatch[4]);
    if (sM != null && eM != null && Number.isFinite(sY) && Number.isFinite(eY)) {
      return { kind: "range", startMonth: sM, startYear: sY, endMonth: eM, endYear: eY, raw: input };
    }
  }

  // Single-month form: "DEC 2024".
  const singleMatch = upper.match(/^([A-Z]{3,})\s+(\d{4})$/);
  if (singleMatch) {
    const m = monthIndex(singleMatch[1]!);
    const y = Number(singleMatch[2]);
    if (m != null && Number.isFinite(y)) {
      return { kind: "single", month: m, year: y, raw: input };
    }
  }

  return { kind: "unknown", raw: input };
}

/**
 * True when the window includes the given `(year, month)` pair. Trial and
 * unknown windows return false — the timeline shows them in a dedicated
 * "trials & unparsed" row rather than highlighting them on any month.
 */
export function windowCovers(
  w: HarvestWindow,
  year: number,
  month: number
): boolean {
  if (w.kind === "single") return w.year === year && w.month === month;
  if (w.kind !== "range") return false;
  const target = year * 12 + month;
  const start = w.startYear * 12 + w.startMonth;
  const end = w.endYear * 12 + w.endMonth;
  return target >= start && target <= end;
}

/**
 * Total length of the window, in months (inclusive of both ends). Used by
 * the timeline to size each lot's bar. Trial / unknown / single-month
 * windows return 1.
 */
export function windowLengthMonths(w: HarvestWindow): number {
  if (w.kind !== "range") return 1;
  return w.endYear * 12 + w.endMonth - (w.startYear * 12 + w.startMonth) + 1;
}
