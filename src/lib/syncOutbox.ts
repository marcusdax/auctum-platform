import { supabase } from "@/lib/supabase";
import { currentMemberId, saveDeskRecords } from "@/lib/deskRecords";
import { isSampleKind, keepForStorage } from "@/lib/deskRecordMatch";

export type TelemetryState = "LIVE" | "SYNCING" | "STALE" | "DEGRADED" | "OFFLINE";

export type OutboxEntityType =
  | "harvest_log"
  | "farm_plot"
  | "custody_event"
  | "cupping_note"
  | "fermentation_run"
  | "warehouse_receiving"
  | "moisture_aw_log"
  | "release_scan"
  | "sample_draw"
  | "split_pick_ticket"
  | "warehouse_cycle_count"
  | "collector_receipt"
  | "plot_check"
  | "green_grade";

export type DisplayCurrency = "USD" | "VND" | "BRL" | "COP" | "EUR" | "CHF" | "CNY";

/** Fixed reference rates for display only. They are not live, so a converted price always shows "≈". */
export const CURRENCY_RATES: Record<DisplayCurrency, { symbol: string; rate: number; label: string }> = {
  USD: { symbol: "$", rate: 1, label: "USD · US Dollar" },
  EUR: { symbol: "€", rate: 0.92, label: "EUR · Euro" },
  CHF: { symbol: "CHF ", rate: 0.88, label: "CHF · Swiss Franc" },
  COP: { symbol: "COP ", rate: 4180, label: "COP · Colombian Peso" },
  BRL: { symbol: "R$", rate: 5.75, label: "BRL · Brazilian Real" },
  VND: { symbol: "₫", rate: 25400, label: "VND · Vietnamese Dong" },
  CNY: { symbol: "¥", rate: 7.24, label: "CNY · Chinese Yuan" },
};

export interface OutboxMutation {
  id: string;
  entityType: OutboxEntityType;
  lotCode: string;
  summary: string;
  payload: Record<string, unknown>;
  createdAtIso: string;
  /** "sample" records come from a desk that runs on invented data. They never leave the device. */
  status: "pending" | "retrying" | "synced" | "failed" | "dead_letter" | "sample";
  /** The member who was signed in when this was queued. Null for a visitor. */
  ownerId?: string | null;
  attempts?: number;
  nextRetryAfterIso?: string;
  leafHash?: string;
  lastError?: string;
}

export interface SyncOutboxSnapshot {
  mutations: OutboxMutation[];
  pendingCount: number;
  deadLetterCount: number;
  telemetry: TelemetryState;
  lastSyncedAt: string | null;
  lastMessage: string | null;
  currency: DisplayCurrency;
  online: boolean;
}

const STORAGE_KEY = "auctum_offline_outbox_v1";
const CURRENCY_KEY = "auctum_display_currency_v1";
const ROOM_DB_NAME = "auctum_room_db";
const ROOM_OUTBOX_TABLE = "sync_outbox";

interface AndroidRoomBridge {
  querySyncOutboxPendingCount?: () => number | Promise<number>;
  triggerSyncNow?: () => void | Promise<void>;
}

declare global {
  interface Window {
    AuctumRoomBridge?: AndroidRoomBridge;
  }
}

type Listener = () => void;
const listeners = new Set<Listener>();

function openRoomOutboxDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(ROOM_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(ROOM_OUTBOX_TABLE)) {
          const store = database.createObjectStore(ROOM_OUTBOX_TABLE, { keyPath: "id" });
          store.createIndex("status", "status", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function mirrorMutationsToRoomIdb(mutations: OutboxMutation[]): Promise<void> {
  const idb = await openRoomOutboxDb();
  if (!idb) return;
  try {
    const tx = idb.transaction(ROOM_OUTBOX_TABLE, "readwrite");
    const store = tx.objectStore(ROOM_OUTBOX_TABLE);
    store.clear();
    for (const row of keepForStorage(mutations, 100)) {
      store.put(row);
    }
  } catch {
    // ignore IndexedDB quota/privacy errors
  } finally {
    idb.close();
  }
}

/**
 * Room-parity DAO query:
 * Equivalent to `@Query("SELECT COUNT(*) FROM sync_outbox WHERE status NOT IN ('synced', 'sample')")`
 * Checks native Android Room WebView bridge first, then IndexedDB `sync_outbox` store,
 * and falls back cleanly to the in-memory/localStorage table snapshot.
 */
export async function querySyncOutboxPendingCount(): Promise<number> {
  if (typeof window !== "undefined" && window.AuctumRoomBridge?.querySyncOutboxPendingCount) {
    try {
      const nativeCount = await window.AuctumRoomBridge.querySyncOutboxPendingCount();
      if (typeof nativeCount === "number" && Number.isFinite(nativeCount)) {
        return Math.max(0, Math.round(nativeCount));
      }
    } catch {
      // fall through to IndexedDB / localStorage mirror
    }
  }

  const idb = await openRoomOutboxDb();
  if (idb) {
    try {
      const rows = await new Promise<OutboxMutation[]>((resolve) => {
        const tx = idb.transaction(ROOM_OUTBOX_TABLE, "readonly");
        const req = tx.objectStore(ROOM_OUTBOX_TABLE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as OutboxMutation[]) : []);
        req.onerror = () => resolve([]);
      });
      if (rows.length > 0) {
        return rows.filter((r) => r.status !== "synced" && r.status !== "sample").length;
      }
    } catch {
      // fall back to current snapshot
    } finally {
      idb.close();
    }
  }

  return state.mutations.filter((m) => m.status !== "synced" && m.status !== "sample").length;
}

function readMutations(): OutboxMutation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OutboxMutation[];
    if (!Array.isArray(parsed)) return [];
    // Older versions queued sample desk records as if they were real.
    return parsed.map((m) => (m.status !== "synced" && isSampleKind(m.entityType) ? { ...m, status: "sample" } : m));
  } catch {
    return [];
  }
}

function readCurrency(): DisplayCurrency {
  if (typeof window === "undefined") return "USD";
  try {
    const c = window.localStorage.getItem(CURRENCY_KEY) as DisplayCurrency | null;
    if (c && c in CURRENCY_RATES) return c;
  } catch {
    // ignore
  }
  return "USD";
}

const isWaiting = (m: OutboxMutation) => m.status === "pending" || m.status === "retrying" || m.status === "failed";

const loaded = readMutations();
let state: SyncOutboxSnapshot = {
  mutations: loaded,
  pendingCount: loaded.filter(isWaiting).length,
  deadLetterCount: loaded.filter((m) => m.status === "dead_letter").length,
  telemetry: typeof navigator !== "undefined" && !navigator.onLine ? "OFFLINE" : "LIVE",
  lastSyncedAt: null,
  lastMessage: null,
  currency: readCurrency(),
  online: typeof navigator !== "undefined" ? navigator.onLine : true,
};

function emit() {
  state = {
    ...state,
    pendingCount: state.mutations.filter(isWaiting).length,
    deadLetterCount: state.mutations.filter((m) => m.status === "dead_letter").length,
  };
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(keepForStorage(state.mutations, 100)));
    }
  } catch {
    // ignore storage quota errors
  }
  void mirrorMutationsToRoomIdb(state.mutations);
  listeners.forEach((l) => l());
}

let memberId: string | null = null;
if (typeof window !== "undefined") {
  supabase.auth.onAuthStateChange((_event, session) => {
    memberId = session?.user.id ?? null;
  });
  void mirrorMutationsToRoomIdb(state.mutations);
  window.addEventListener("online", () => {
    state = {
      ...state,
      online: true,
      telemetry: state.pendingCount > 0 ? "STALE" : "LIVE",
      lastMessage: state.pendingCount > 0 ? "Back online. Records are ready to save." : "Online.",
    };
    emit();
  });
  window.addEventListener("offline", () => {
    state = {
      ...state,
      online: false,
      telemetry: "OFFLINE",
      lastMessage: "Offline. New records stay on this device until you save them.",
    };
    emit();
  });
}

export function subscribeOutbox(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getOutboxSnapshot(): SyncOutboxSnapshot {
  return state;
}

export function setDisplayCurrency(currency: DisplayCurrency) {
  try {
    localStorage.setItem(CURRENCY_KEY, currency);
  } catch {
    // ignore
  }
  state = { ...state, currency };
  emit();
}

export function formatFloorPrice(usdAmount: number, currency: DisplayCurrency): string {
  const cfg = CURRENCY_RATES[currency];
  const converted = usdAmount * cfg.rate;
  if (currency === "VND" || currency === "COP") {
    return `≈ ${cfg.symbol}${Math.round(converted).toLocaleString()}`;
  }
  return `${currency === "USD" ? "" : "≈ "}${cfg.symbol}${converted.toFixed(2)}`;
}

export function enqueueOutboxMutation(input: {
  entityType: OutboxEntityType;
  lotCode: string;
  summary: string;
  payload: Record<string, unknown>;
  /** True when the record comes from sample data. */
  sample?: boolean;
}): OutboxMutation {
  const id = `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const mutation: OutboxMutation = {
    id,
    entityType: input.entityType,
    lotCode: input.lotCode.trim() || "LOT-LOCAL",
    summary: input.summary.trim().slice(0, 480),
    payload: input.payload,
    createdAtIso: new Date().toISOString(),
    status: input.sample || isSampleKind(input.entityType) ? "sample" : "pending",
    ownerId: memberId,
  };
  const isSample = mutation.status === "sample";
  const label = mutation.entityType.replaceAll("_", " ");
  state = {
    ...state,
    mutations: [mutation, ...state.mutations],
    telemetry: !state.online ? "OFFLINE" : isSample ? state.telemetry : "STALE",
    lastMessage: isSample
      ? `Sample ${label} (${mutation.lotCode}) kept on this device only.`
      : `Queued ${label} (${mutation.lotCode}) on this device.`,
  };
  emit();
  return mutation;
}

export function clearSyncedOutbox() {
  state = {
    ...state,
    mutations: state.mutations.filter((m) => m.status !== "synced"),
  };
  emit();
}

/** Revives dead-letter mutations back to pending for manual operator retry (Fieldwright OutboxProcessor parity). */
export function reviveDeadLetters(): number {
  let count = 0;
  state = {
    ...state,
    mutations: state.mutations.map((m) => {
      if (m.status !== "dead_letter" && m.status !== "failed") return m;
      count += 1;
      return { ...m, status: "pending", attempts: 0, nextRetryAfterIso: undefined, lastError: undefined };
    }),
    telemetry: state.online ? "STALE" : "OFFLINE",
    lastMessage: count > 0 ? `Revived ${count} held record(s) for retry.` : state.lastMessage,
  };
  emit();
  return count;
}

const MAX_OUTBOX_ATTEMPTS = 5;

export async function forceSyncOutbox(): Promise<{ synced: number; error: string | null }> {
  const say = (telemetry: TelemetryState, lastMessage: string) => {
    state = { ...state, telemetry, lastMessage };
    emit();
  };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    state = { ...state, online: false };
    say("OFFLINE", "You're offline. Records stay on this device.");
    return { synced: 0, error: "Device is offline." };
  }
  if (state.telemetry === "SYNCING") return { synced: 0, error: null };

  if (!state.mutations.some(isWaiting)) {
    say("LIVE", "Nothing is waiting on this device.");
    return { synced: 0, error: null };
  }

  const uid = await currentMemberId();
  if (!uid) {
    say("STALE", "Sign in to save these records to your account.");
    return { synced: 0, error: "Sign in to save these records to your account." };
  }
  // On a shared device, one member's records are never saved into another member's account.
  const waiting = state.mutations.filter((m) => isWaiting(m) && (!m.ownerId || m.ownerId === uid));
  if (waiting.length === 0) {
    say("STALE", "The waiting records belong to another member. They need to sign in to save them.");
    return { synced: 0, error: "The waiting records belong to another member." };
  }

  say("SYNCING", `Saving ${waiting.length} record(s) to your account…`);
  const results = await saveDeskRecords(
    waiting.map((m) => ({
      id: m.id,
      kind: m.entityType,
      lotCode: m.lotCode.slice(0, 80),
      summary: m.summary,
      body: JSON.stringify(m.payload),
      createdAt: m.createdAtIso,
    })),
  ).catch((e: unknown) => {
    const message = e instanceof Error ? e.message : "Your account couldn't be reached.";
    return new Map(waiting.map((m) => [m.id, { saved: false as const, final: false, message }]));
  });

  let synced = 0;
  let firstProblem: string | null = null;
  const mutations = state.mutations.map((m): OutboxMutation => {
    const r = results.get(m.id);
    if (!r) return m;
    if (r.saved) {
      synced += 1;
      return { ...m, status: "synced", ownerId: uid, leafHash: r.sha256, lastError: undefined, nextRetryAfterIso: undefined };
    }
    firstProblem ??= r.message;
    const attempts = (m.attempts ?? 0) + 1;
    const held = r.final || attempts >= MAX_OUTBOX_ATTEMPTS;
    return {
      ...m,
      attempts,
      status: held ? "dead_letter" : "retrying",
      nextRetryAfterIso: held ? undefined : new Date(Date.now() + Math.min(300_000, 2_000 * 2 ** Math.min(attempts, 6))).toISOString(),
      lastError: r.message,
    };
  });
  state = {
    ...state,
    mutations,
    telemetry: firstProblem ? "DEGRADED" : "LIVE",
    lastSyncedAt: synced > 0 ? new Date().toISOString() : state.lastSyncedAt,
    lastMessage: firstProblem
      ? `Saved ${synced} of ${waiting.length}. ${firstProblem}`
      : `Saved ${synced} record(s) to your account.`,
  };
  emit();
  return { synced, error: firstProblem };
}
