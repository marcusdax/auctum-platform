/** Reads a sensor file in the browser and talks to the three import functions in the database. */
import type { RackSensorReading } from "../../packages/domain/src/index.ts";
import { supabase } from "@/lib/supabase";

export type RackLevel = RackSensorReading["rackTier"];
export interface Warehouse { id: string; facility_name: string }
export type Placements = Record<string, [bay: string, level: RackLevel]>;
export interface SavedImport { id: string; created_at: string; rows_saved: number; first_reading_at: string; last_reading_at: string; placements: Placements; undone: boolean }

export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** "CODE: plain words" from the database becomes the plain words. Anything else stays out of sight. */
export function plainError(message: string | undefined, otherwise: string): string {
  const m = /^[A-Z_]+:\s*(.+)$/s.exec(message ?? "");
  if (!m) return otherwise;
  const t = m[1]!.trim();
  return `${t[0]!.toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? "" : "."}`;
}

/** Text from a file in UTF-8, Excel's UTF-16, or the older Windows encoding that many loggers still write. */
export function decodeSensorFile(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}

export async function readSensorFile(file: File): Promise<{ text: string; sha256: string }> {
  if (file.size > MAX_FILE_BYTES) throw new Error("This file is larger than 20 MB. Export one month at a time.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) throw new Error("This is an Excel workbook. Open it in Excel, choose Save As, pick CSV, and choose that file here.");
  if (bytes.subarray(0, 4096).includes(0) && !(bytes[0] === 0xff && bytes[1] === 0xfe)) throw new Error("This isn't a text file. Export the readings as CSV from your sensor's app.");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return { text: decodeSensorFile(bytes), sha256: Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("") };
}

export async function myWarehouses(): Promise<Warehouse[]> {
  const { data: auth } = await supabase.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) return [];
  const { data } = await supabase.from("warehouse_partner_profiles").select("id,facility_name").eq("tenant_id", uid).eq("opt_in_status", "active");
  return (data ?? []) as Warehouse[];
}

export async function recentImports(profile: string): Promise<SavedImport[]> {
  const { data, error } = await supabase.from("warehouse_reading_imports")
    .select("id,created_at,rows_saved,first_reading_at,last_reading_at,placements,warehouse_reading_import_undos(created_at)")
    .eq("warehouse_profile_id", profile).order("created_at", { ascending: false }).limit(20);
  if (error) throw new Error("Your saved imports could not be loaded. Refresh the page.");
  return (data ?? []).map((r) => {
    const { warehouse_reading_import_undos: u, ...rest } = r as unknown as SavedImport & { warehouse_reading_import_undos: unknown };
    // A one-to-one link comes back as an object, or as a list on older servers.
    return { ...rest, undone: Array.isArray(u) ? u.length > 0 : u !== null && u !== undefined };
  });
}

export async function saveReadings(input: {
  profile: string; sha256: string; recipe: object; engineVersion: string; placements: Placements;
  readings: RackSensorReading[]; seen: number; refused: number; repeated: number;
}): Promise<{ saved: number; repeated: number; clashed: number }> {
  const { data, error } = await supabase.rpc("import_warehouse_readings", {
    p_profile: input.profile, p_file_sha256: input.sha256, p_recipe: input.recipe, p_engine_version: input.engineVersion, p_placements: input.placements,
    p_readings: input.readings.map((r) => [r.sensorId, r.at, r.tempC, r.rhPct]), p_rows_seen: input.seen, p_rows_refused: input.refused, p_rows_repeated: input.repeated,
  });
  const row = (data as { saved: number; repeated: number; clashed: number }[] | null)?.[0];
  if (error || !row) throw new Error(plainError(error?.message, "The readings could not be saved. Nothing was stored. Try again."));
  return row;
}

export async function undoImport(id: string): Promise<void> {
  const { error } = await supabase.rpc("undo_warehouse_reading_import", { p_import: id });
  if (error) throw new Error(plainError(error.message, "The import could not be undone. Try again."));
}

export async function bayHistory(profile: string, bayCode: string, fromIso: string, toIso: string): Promise<RackSensorReading[]> {
  const { data, error } = await supabase.rpc("warehouse_bay_history", { p_profile: profile, p_bay: bayCode, p_from: fromIso, p_to: toIso });
  if (error) throw new Error(plainError(error.message, "The readings could not be loaded. Try again."));
  return ((data ?? []) as [string, RackLevel, string, number, number][]).map(([sensorId, rackTier, at, tempC, rhPct]) => ({ sensorId, rackTier, at, tempC: Number(tempC), rhPct: Number(rhPct), bayCode }));
}

/** Keeps a finished storage record for 5 years after the stay ended. It counts as kept only if the database stored the same bytes. */
export async function keepStorageRecord(input: { profile: string; lot: string; bay: string; fromIso: string; toIso: string; body: string; engineVersion: string }): Promise<string> {
  const { data, error } = await supabase.rpc("save_warehouse_storage_record", {
    p_profile: input.profile, p_lot: input.lot, p_bay: input.bay, p_from: input.fromIso, p_to: input.toIso, p_body: input.body, p_engine_version: input.engineVersion,
  });
  const row = (data as { id: string; body_sha256: string }[] | null)?.[0];
  if (error || !row) throw new Error(plainError(error?.message, "The record could not be kept. Nothing was stored. Try again."));
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input.body)));
  if (Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("") !== row.body_sha256) throw new Error("The kept copy doesn't match this record. Make the record again and retry.");
  return row.body_sha256;
}
