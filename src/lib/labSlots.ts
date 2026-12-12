/**
 * Fermentation Lab scheduling (Phase 2 of the Lot-to-Roast pipeline): pure rules for tanks and weekly slots.
 * Mirrors the guards in supabase/migrations/20261211000000_lab_slots.sql; scripts/labSlots.test.ts checks the
 * constants against that file. Dates are plain ISO strings (YYYY-MM-DD) and all maths is UTC, so a phone in
 * any timezone shows the same week.
 */
export const SLOT_STATUSES = ["open", "held", "booked", "done"] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];
export const TANK_KINDS = ["tank", "bed", "drum", "other"] as const;
export type TankKind = (typeof TANK_KINDS)[number];
export const SLOT_GRANULARITIES = ["week", "day"] as const;
export type SlotGranularity = (typeof SLOT_GRANULARITIES)[number];
export const MAX_KG = 100000;
export const MAX_AHEAD_DAYS = 400;
export const NAME_MAX = 60;
export const NOTES_MAX = 500;

export interface LabTank {
  id: string;
  account_id?: string;
  name: string;
  kind: TankKind;
  capacity_kg: number;
  notes: string | null;
  archived: boolean;
  is_sample?: boolean;
}
export interface LabSlot {
  id: string;
  account_id?: string;
  tank_id: string;
  granularity: SlotGranularity;
  starts_on: string;
  ends_on: string;
  capacity_kg: number;
  booked_kg: number;
  status: SlotStatus;
  notes: string | null;
  is_sample?: boolean;
}

const DAY = 86_400_000;
const parse = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (iso: string, n: number) => fmt(parse(iso) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((parse(b) - parse(a)) / DAY);
/** Local calendar date of a Date as ISO (what "today" means to the person using it). */
export const isoOfLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** ISO weekday, Monday = 1 … Sunday = 7. */
export const isoWeekday = (iso: string) => ((new Date(parse(iso)).getUTCDay() + 6) % 7) + 1;
export const mondayOf = (iso: string) => addDays(iso, 1 - isoWeekday(iso));
export const weekEnd = (monday: string) => addDays(monday, 6);
/** `count` consecutive Mondays starting at the week containing `from`. */
export const weeksFrom = (from: string, count: number): string[] => {
  const m = mondayOf(from);
  return Array.from({ length: count }, (_, i) => addDays(m, i * 7));
};

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const dm = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
/** "27 OCT – 2 NOV" */
export const weekLabel = (monday: string) => `${dm(monday)} – ${dm(weekEnd(monday))}`;

export const freeKg = (s: Pick<LabSlot, "capacity_kg" | "booked_kg">) => Math.max(0, s.capacity_kg - s.booked_kg);
/** 0–100, how much of a slot is spoken for. */
export const fillPct = (s: Pick<LabSlot, "capacity_kg" | "booked_kg">) => (s.capacity_kg > 0 ? Math.min(100, Math.round((s.booked_kg / s.capacity_kg) * 100)) : 0);

export const slotFor = (slots: readonly LabSlot[], tankId: string, monday: string) =>
  slots.find((s) => s.tank_id === tankId && s.starts_on <= weekEnd(monday) && s.ends_on >= monday) ?? null;

/** Kg a roaster could still book: open slots only. */
export const openKg = (slots: readonly LabSlot[], monday: string) =>
  slots.filter((s) => s.status === "open" && s.starts_on <= weekEnd(monday) && s.ends_on >= monday).reduce((n, s) => n + freeKg(s), 0);

export function totals(slots: readonly LabSlot[], weeks: readonly string[]) {
  const inRange = slots.filter((s) => weeks.some((w) => s.starts_on <= weekEnd(w) && s.ends_on >= w));
  const sum = (st: SlotStatus) => inRange.filter((s) => s.status === st).reduce((n, s) => n + (st === "open" ? freeKg(s) : s.capacity_kg), 0);
  return { open: sum("open"), held: sum("held"), booked: inRange.filter((s) => s.status === "booked").reduce((n, s) => n + s.booked_kg, 0), slots: inRange.length };
}

/** What the farmer may move a slot to. Booking by roasters arrives with the Phase 3 lifecycle. */
export function nextStatuses(from: SlotStatus): SlotStatus[] {
  switch (from) {
    case "open": return ["held", "booked"];
    case "held": return ["open", "booked"];
    case "booked": return ["done"];
    default: return [];
  }
}
export const canDelete = (s: Pick<LabSlot, "status" | "booked_kg" | "is_sample">) => s.is_sample === true || (s.status !== "booked" && s.status !== "done" && s.booked_kg === 0);

const num = (v: string | number) => (typeof v === "number" ? v : v.trim() === "" ? NaN : Number(v));

export function validateTank(i: { name: string; capacity: string | number; notes?: string }, existing: readonly Pick<LabTank, "name" | "archived">[] = []): string | null {
  const name = i.name.trim();
  if (!name) return "NAME THE TANK.";
  if (name.length > NAME_MAX) return `NAME IS ${NAME_MAX} CHARACTERS AT MOST.`;
  const kg = num(i.capacity);
  if (!Number.isFinite(kg) || kg <= 0) return "CAPACITY IS A NUMBER OF KG ABOVE 0.";
  if (kg > MAX_KG) return `CAPACITY IS ${MAX_KG} KG AT MOST.`;
  if ((i.notes ?? "").length > NOTES_MAX) return `NOTES ARE ${NOTES_MAX} CHARACTERS AT MOST.`;
  if (existing.some((t) => !t.archived && t.name.trim().toLowerCase() === name.toLowerCase())) return "YOU ALREADY HAVE A TANK WITH THAT NAME.";
  return null;
}

export function validateSlot(
  i: { tank: Pick<LabTank, "capacity_kg" | "archived">; monday: string; capacity: string | number; today: string; notes?: string },
  slots: readonly Pick<LabSlot, "id" | "tank_id" | "starts_on" | "ends_on">[] = [],
  tankId = "",
  ignoreId?: string,
): string | null {
  if (i.tank.archived) return "THIS TANK IS ARCHIVED.";
  if (isoWeekday(i.monday) !== 1) return "A WEEKLY SLOT STARTS ON A MONDAY.";
  const kg = num(i.capacity);
  if (!Number.isFinite(kg) || kg <= 0) return "KG IS A NUMBER ABOVE 0.";
  if (kg > i.tank.capacity_kg) return `ABOVE THE TANK CAPACITY OF ${i.tank.capacity_kg} KG.`;
  if (i.monday < mondayOf(i.today)) return "THAT WEEK HAS PASSED.";
  if (daysBetween(i.today, i.monday) > MAX_AHEAD_DAYS) return `SLOTS OPEN ${MAX_AHEAD_DAYS} DAYS AHEAD AT MOST.`;
  if ((i.notes ?? "").length > NOTES_MAX) return `NOTES ARE ${NOTES_MAX} CHARACTERS AT MOST.`;
  if (slots.some((s) => s.tank_id === tankId && s.id !== ignoreId && s.starts_on <= weekEnd(i.monday) && s.ends_on >= i.monday)) return "THAT WEEK ALREADY HAS A SLOT ON THIS TANK.";
  return null;
}

/** Weeks of a tank row that have no slot yet and may still be opened (not past, within the horizon). */
export const emptyWeeks = (slots: readonly LabSlot[], tankId: string, weeks: readonly string[], today: string) =>
  weeks.filter((w) => w >= mondayOf(today) && daysBetween(today, w) <= MAX_AHEAD_DAYS && !slotFor(slots, tankId, w));

export const STATUS_LABEL: Record<SlotStatus, string> = { open: "OPEN", held: "HELD", booked: "BOOKED", done: "DONE" };
export const STATUS_HELP: Record<SlotStatus, string> = {
  open: "Roasters can see this capacity",
  held: "Blocked for your own lots",
  booked: "Promised to a roaster",
  done: "Finished, kept as a record",
};

/** Friendly text for a Postgres / PostgREST error from the scheduling tables. */
export function scheduleError(e: { message?: string; code?: string } | null): string {
  if (!e) return "";
  if (e.code === "42P01" || e.code === "PGRST205" || (/lab_(tanks|slots)/.test(e.message ?? "") && /not find|does not exist/.test(e.message ?? ""))) return "CAPACITY SCHEDULING IS NOT SWITCHED ON YET.";
  if (e.code === "23P01") return "THAT WEEK ALREADY HAS A SLOT ON THIS TANK.";
  if (e.code === "23505") return "YOU ALREADY HAVE A TANK WITH THAT NAME.";
  return (e.message ?? "SAVE FAILED").toUpperCase();
}
