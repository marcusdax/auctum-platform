/**
 * Hybrid table store — Supabase first, durable local mirror second.
 *
 * Tables introduced by supabase/migrations/20261020_oss_patterns.sql may not
 * exist yet on a given project. Rather than letting a tool go blank, every
 * read/write goes through this module:
 *
 *   LIVE  — the table answered; rows came from / went to Postgres.
 *   LOCAL — the table is missing (PGRST205) or unreachable; rows live in
 *           localStorage under `auctum:<table>` and are seeded once from the
 *           same seed rows the migration inserts. The UI must say so.
 *
 * When the migration is applied, the next read flips the tool to LIVE and any
 * rows written locally are pushed up by `flushLocal()`.
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type StoreMode = "LIVE" | "LOCAL";
export type Row = { id: string };

const KEY = (t: string) => `auctum:${t}`;
const PENDING = (t: string) => `auctum:${t}:pending`;

function readLocal<T extends Row>(table: string): T[] | null {
  try {
    const raw = localStorage.getItem(KEY(table));
    return raw ? (JSON.parse(raw) as T[]) : null;
  } catch {
    return null;
  }
}

function writeLocal<T extends Row>(table: string, rows: T[]) {
  try {
    localStorage.setItem(KEY(table), JSON.stringify(rows));
  } catch {
    /* storage full or blocked — in-memory state still holds */
  }
}

function readPending(table: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(PENDING(table)) ?? "[]") as string[];
  } catch {
    return [];
  }
}

function writePending(table: string, ids: string[]) {
  try {
    localStorage.setItem(PENDING(table), JSON.stringify([...new Set(ids)]));
  } catch {
    /* ignore */
  }
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Tables with an account_id owner column (supabase/migrations/20261023000000_tenant_rls.sql).
 * Signed in, a member sees their own rows there; signed out, the shared sample rows.
 * Order cycles, certificates and tree heads are public logs and stay unfiltered.
 */
export const TENANT_TABLES = new Set([
  "pos_sales", "inventory_moves", "recipe_lines", "subscribers", "campaigns", "campaign_deliveries", "automations",
  "score_rules", "crm_contacts", "crm_activities", "loyalty_cards", "stamp_events", "referral_codes", "referral_events",
  "cycle_ledger", "price_lists", "quality_inspections", "rfqs", "review_sources", "farm_logs",
  "email_queue", "automation_runs", "customer_group_members", "pos_shifts", "green_inventory", "crm_tasks", "crm_quotes", "form_definitions",
]);

async function sessionUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

/** Remote availability per table, memoised for the session. */
const remoteOk = new Map<string, boolean>();

async function probe(table: string): Promise<boolean> {
  if (remoteOk.has(table)) return remoteOk.get(table)!;
  try {
    const { error } = await supabase.from(table).select("id").limit(1);
    const ok = !error;
    remoteOk.set(table, ok);
    return ok;
  } catch {
    remoteOk.set(table, false);
    return false;
  }
}

/** Load rows: LIVE if the table answers, otherwise the local mirror (seeded). */
export async function loadRows<T extends Row>(
  table: string,
  seed: T[],
  order?: { column: string; ascending?: boolean }
): Promise<{ rows: T[]; mode: StoreMode }> {
  if (await probe(table)) {
    try {
      let q = supabase.from(table).select("*");
      const uid = TENANT_TABLES.has(table) ? await sessionUserId() : null;
      if (uid) q = q.eq("account_id", uid);
      if (order) q = q.order(order.column, { ascending: order.ascending ?? true });
      const { data, error } = await q;
      if (!error && data) {
        await flushLocal(table);
        return { rows: data as T[], mode: "LIVE" };
      }
    } catch {
      /* fall through to local */
    }
  }
  // Signed-in members never get sample rows from the local mirror (Phase 1, decision 3):
  // only their own not-yet-synced writes. Signed out, the mirror is the labelled preview.
  if (await sessionUserId()) {
    const pending = new Set(readPending(table));
    return { rows: (readLocal<T>(table) ?? []).filter((r) => pending.has(r.id)), mode: "LOCAL" };
  }
  const local = readLocal<T>(table);
  if (local) return { rows: local, mode: "LOCAL" };
  writeLocal(table, seed);
  return { rows: seed, mode: "LOCAL" };
}

/** Insert one row; returns the stored row and where it landed. */
export async function insertRow<T extends Row>(table: string, row: Omit<T, "id"> & { id?: string }): Promise<{ row: T; mode: StoreMode }> {
  const full = { ...row, id: row.id ?? newId() } as T;
  if (await probe(table)) {
    try {
      const { data, error } = await supabase.from(table).insert(full).select().maybeSingle();
      if (!error) return { row: (data as T) ?? full, mode: "LIVE" };
    } catch {
      /* fall through */
    }
  }
  const local = readLocal<T>(table) ?? [];
  writeLocal(table, [...local, full]);
  writePending(table, [...readPending(table), full.id]);
  return { row: full, mode: "LOCAL" };
}

/** Patch one row by id. */
export async function updateRow<T extends Row>(table: string, id: string, patch: Partial<T>): Promise<StoreMode> {
  if (await probe(table)) {
    try {
      const { error } = await supabase.from(table).update(patch as never).eq("id", id);
      if (!error) return "LIVE";
    } catch {
      /* fall through */
    }
  }
  const local = readLocal<T>(table) ?? [];
  writeLocal(
    table,
    local.map((r) => (r.id === id ? { ...r, ...patch } : r))
  );
  writePending(table, [...readPending(table), id]);
  return "LOCAL";
}

/** Delete one row by id. */
export async function deleteRow(table: string, id: string): Promise<StoreMode> {
  if (await probe(table)) {
    try {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (!error) return "LIVE";
    } catch {
      /* fall through */
    }
  }
  const local = readLocal<Row>(table) ?? [];
  writeLocal(
    table,
    local.filter((r) => r.id !== id)
  );
  return "LOCAL";
}

/** Push locally-written rows up once the table exists. */
export async function flushLocal(table: string): Promise<number> {
  const pending = readPending(table);
  if (!pending.length) return 0;
  const local = readLocal<Row>(table) ?? [];
  const rows = local.filter((r) => pending.includes(r.id));
  if (!rows.length) {
    writePending(table, []);
    return 0;
  }
  try {
    const { error } = await supabase.from(table).upsert(rows);
    // refused by row-level security (e.g. edits to shared sample rows): keep them local, stop retrying
    if (error?.code === "42501") writePending(table, []);
    if (error) return 0;
    writePending(table, []);
    return rows.length;
  } catch {
    return 0;
  }
}

/**
 * React hook over one table. `rows` is always populated (seed at worst);
 * `mode` tells the UI whether it is looking at Postgres or the local mirror.
 */
export function useTable<T extends Row>(table: string, seed: T[], order?: { column: string; ascending?: boolean }) {
  // start empty, never with the seed: members must not see sample rows flash before their own load (Phase 3)
  const [rows, setRows] = useState<T[]>([]);
  const [mode, setMode] = useState<StoreMode>("LOCAL");
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const r = await loadRows<T>(table, seed, order);
    setRows(r.rows);
    setMode(r.mode);
    setLoaded(true);
    // seed is a module constant at every call site; order is static
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const insert = useCallback(
    async (row: Omit<T, "id"> & { id?: string }) => {
      const r = await insertRow<T>(table, row);
      setRows((rs) => [...rs, r.row]);
      setMode((m) => (r.mode === "LOCAL" ? "LOCAL" : m));
      return r.row;
    },
    [table]
  );

  const update = useCallback(
    async (id: string, patch: Partial<T>) => {
      const m = await updateRow<T>(table, id, patch);
      setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
      if (m === "LOCAL") setMode("LOCAL");
    },
    [table]
  );

  const remove = useCallback(
    async (id: string) => {
      await deleteRow(table, id);
      setRows((rs) => rs.filter((r) => r.id !== id));
    },
    [table]
  );

  return { rows, mode, loaded, insert, update, remove, reload, setRows };
}
