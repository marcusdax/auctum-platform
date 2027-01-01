import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";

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
  | "warehouse_cycle_count";

export type DisplayCurrency = "USD" | "VND" | "BRL" | "COP" | "EUR" | "CHF" | "CNY";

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
  status: "pending" | "retrying" | "synced" | "failed" | "dead_letter";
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
    for (const row of mutations.slice(0, 100)) {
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
 * Equivalent to `@Query("SELECT COUNT(*) FROM sync_outbox WHERE status != 'synced'")`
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
        return rows.filter((r) => r.status !== "synced").length;
      }
    } catch {
      // fall back to current snapshot
    } finally {
      idb.close();
    }
  }

  return state.mutations.filter((m) => m.status !== "synced").length;
}

function readMutations(): OutboxMutation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OutboxMutation[];
    return Array.isArray(parsed) ? parsed : [];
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

let state: SyncOutboxSnapshot = {
  mutations: readMutations(),
  pendingCount: readMutations().filter((m) => m.status !== "synced" && m.status !== "dead_letter").length,
  deadLetterCount: readMutations().filter((m) => m.status === "dead_letter").length,
  telemetry: typeof navigator !== "undefined" && !navigator.onLine ? "OFFLINE" : "LIVE",
  lastSyncedAt: null,
  lastMessage: null,
  currency: readCurrency(),
  online: typeof navigator !== "undefined" ? navigator.onLine : true,
};

function emit() {
  state = {
    ...state,
    pendingCount: state.mutations.filter((m) => m.status !== "synced" && m.status !== "dead_letter").length,
    deadLetterCount: state.mutations.filter((m) => m.status === "dead_letter").length,
  };
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.mutations.slice(0, 100)));
    }
  } catch {
    // ignore storage quota errors
  }
  void mirrorMutationsToRoomIdb(state.mutations);
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  void mirrorMutationsToRoomIdb(state.mutations);
  window.addEventListener("online", () => {
    state = {
      ...state,
      online: true,
      telemetry: state.pendingCount > 0 ? "STALE" : "LIVE",
      lastMessage: state.pendingCount > 0 ? "Connection restored — ready to Sync Now." : "Online.",
    };
    emit();
  });
  window.addEventListener("offline", () => {
    state = {
      ...state,
      online: false,
      telemetry: "OFFLINE",
      lastMessage: "Offline — new writes queue safely in sync_outbox.",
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
    return `${cfg.symbol}${Math.round(converted).toLocaleString()}`;
  }
  return `${cfg.symbol}${converted.toFixed(2)}`;
}

export function enqueueOutboxMutation(input: {
  entityType: OutboxEntityType;
  lotCode: string;
  summary: string;
  payload: Record<string, unknown>;
}): OutboxMutation {
  const id = `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const mutation: OutboxMutation = {
    id,
    entityType: input.entityType,
    lotCode: input.lotCode.trim() || "LOT-LOCAL",
    summary: input.summary.trim().slice(0, 480),
    payload: input.payload,
    createdAtIso: new Date().toISOString(),
    status: "pending",
  };
  state = {
    ...state,
    mutations: [mutation, ...state.mutations],
    telemetry: state.online ? "STALE" : "OFFLINE",
    lastMessage: `Queued ${mutation.entityType.replace("_", " ")} (${mutation.lotCode}) in Outbox.`,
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

export async function forceSyncOutbox(opts: {
  uid: string | null;
  idToken: string | null;
}): Promise<{ synced: number; error: string | null }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    state = { ...state, online: false, telemetry: "OFFLINE", lastMessage: "Cannot sync while offline." };
    emit();
    return { synced: 0, error: "Device is offline." };
  }

  const pending = state.mutations.filter((m) => m.status !== "synced" && m.status !== "dead_letter");
  if (pending.length === 0) {
    state = {
      ...state,
      telemetry: "LIVE",
      lastSyncedAt: new Date().toISOString(),
      lastMessage: "Outbox clear — local ledger matches cloud.",
    };
    emit();
    return { synced: 0, error: null };
  }

  if (!opts.uid || !opts.idToken) {
    state = {
      ...state,
      telemetry: "STALE",
      lastMessage: "Sign in with Google to flush queued records to Firestore & Cloud SQL.",
    };
    emit();
    return { synced: 0, error: "Sign in with Google to sync to Firestore & Cloud SQL." };
  }

  state = { ...state, telemetry: "SYNCING", lastMessage: `Syncing ${pending.length} queued record(s)…` };
  emit();

  try {
    // 1. Sync batch idempotently to Cloud SQL PostgreSQL
    const sqlRes = await fetch("/api/ledger/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${opts.idToken}`,
      },
      body: JSON.stringify({ mutations: pending }),
    });
    const sqlJson = (await sqlRes.json()) as {
      synced?: number;
      receipts?: { id: string; leafHash: string }[];
      error?: string;
    };
    if (!sqlRes.ok) {
      throw new Error(sqlJson.error || `Cloud SQL sync failed (${sqlRes.status})`);
    }

    const receiptMap = new Map((sqlJson.receipts ?? []).map((r) => [r.id, r.leafHash]));

    // 2. Mirror each mutation to user-scoped Firestore outbox collection
    for (const m of pending) {
      const path = `users/${opts.uid}/outbox/${m.id}`;
      try {
        await setDoc(doc(db, "users", opts.uid, "outbox", m.id), {
          id: m.id,
          uid: opts.uid,
          entityType: m.entityType,
          lotCode: m.lotCode,
          summary: m.summary,
          payloadJson: JSON.stringify(m.payload).slice(0, 4000),
          status: "synced",
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }

    const syncedIds = new Set(pending.map((p) => p.id));
    state = {
      ...state,
      mutations: state.mutations.map((m) =>
        syncedIds.has(m.id)
          ? { ...m, status: "synced", leafHash: receiptMap.get(m.id), lastError: undefined, nextRetryAfterIso: undefined }
          : m
      ),
      telemetry: "LIVE",
      lastSyncedAt: new Date().toISOString(),
      lastMessage: `Synced ${pending.length} record(s) to Firestore & Cloud SQL.`,
    };
    emit();
    return { synced: pending.length, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed.";
    const failedIds = new Set(pending.map((p) => p.id));
    state = {
      ...state,
      mutations: state.mutations.map((m) => {
        if (!failedIds.has(m.id)) return m;
        const attempts = (m.attempts ?? 0) + 1;
        const dead = attempts >= MAX_OUTBOX_ATTEMPTS;
        const delayMs = Math.min(300_000, 2_000 * 2 ** Math.min(attempts, 6));
        return {
          ...m,
          attempts,
          status: dead ? "dead_letter" : "retrying",
          nextRetryAfterIso: dead ? undefined : new Date(Date.now() + delayMs).toISOString(),
          lastError: message,
        };
      }),
      telemetry: "DEGRADED",
      lastMessage: message,
    };
    emit();
    return { synced: 0, error: message };
  }
}
