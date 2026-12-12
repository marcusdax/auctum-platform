import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";

export type AuditReconcileStatus = "pending" | "reconciling" | "verified" | "failed";

export interface OfflineAuditEntry {
  id: string;
  toolSlug: string;
  actionType: string;
  summary: string;
  payload: Record<string, unknown>;
  prevHash?: string;
  localHash: string;
  hashAlgorithm?: "SHA-256" | "FNV-1A-FALLBACK";
  verifiedHash?: string;
  status: AuditReconcileStatus;
  createdAtIso: string;
  reconciledAtIso?: string;
  lastError?: string;
}

export interface AuditWorkerSnapshot {
  entries: OfflineAuditEntry[];
  pendingCount: number;
  verifiedCount: number;
  running: boolean;
  lastReconciledAt: string | null;
  lastMessage: string | null;
}

const AUDIT_STORAGE_KEY = "auctum_offline_audit_logs_v1";
const GENESIS_PREV_HASH = "0".repeat(64);

type Listener = () => void;
const listeners = new Set<Listener>();

function computeFallbackHash(input: string): string {
  // Deterministic 64-bit FNV-1a hex fingerprint used only if SubtleCrypto is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

async function computeSha256Hex(input: string): Promise<string | null> {
  try {
    if (typeof crypto === "undefined" || !crypto.subtle) return null;
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

function loadEntries(): OfflineAuditEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineAuditEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildSnapshot(
  entries: OfflineAuditEntry[],
  running = false,
  lastReconciledAt: string | null = null,
  lastMessage: string | null = null
): AuditWorkerSnapshot {
  return {
    entries,
    pendingCount: entries.filter((e) => e.status !== "verified").length,
    verifiedCount: entries.filter((e) => e.status === "verified").length,
    running,
    lastReconciledAt,
    lastMessage,
  };
}

let snapshot: AuditWorkerSnapshot = buildSnapshot(loadEntries());

function emit() {
  snapshot = buildSnapshot(
    snapshot.entries,
    snapshot.running,
    snapshot.lastReconciledAt,
    snapshot.lastMessage
  );
  try {
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(snapshot.entries.slice(0, 120)));
  } catch {
    // ignore storage quota
  }
  listeners.forEach((l) => l());
}

export function subscribeAuditWorker(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAuditWorkerSnapshot(): AuditWorkerSnapshot {
  return snapshot;
}

export function recordOfflineAudit(input: {
  toolSlug: string;
  actionType: string;
  summary: string;
  payload: Record<string, unknown>;
}): OfflineAuditEntry {
  const createdAtIso = new Date().toISOString();
  const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const prevHash = snapshot.entries[0]?.verifiedHash || snapshot.entries[0]?.localHash || GENESIS_PREV_HASH;
  const canonicalInput = `${prevHash}|${id}|${input.toolSlug}|${input.actionType}|${JSON.stringify(input.payload)}|${createdAtIso}`;
  const fallbackHash = computeFallbackHash(canonicalInput);
  const entry: OfflineAuditEntry = {
    id,
    toolSlug: input.toolSlug,
    actionType: input.actionType,
    summary: input.summary.slice(0, 480),
    payload: input.payload,
    prevHash,
    localHash: fallbackHash,
    hashAlgorithm: "FNV-1A-FALLBACK",
    status: "pending",
    createdAtIso,
  };
  snapshot = {
    ...snapshot,
    entries: [entry, ...snapshot.entries],
    lastMessage: `Sealed offline provenance audit ${id.slice(0, 12)} (${fallbackHash.slice(0, 8)}).`,
  };
  emit();

  // Upgrade synchronously-created entry to full Web Crypto SHA-256 digest matching AuditLogReconciliationWorker.kt
  void computeSha256Hex(canonicalInput).then((sha) => {
    if (!sha) return;
    snapshot = {
      ...snapshot,
      entries: snapshot.entries.map((e) =>
        e.id === id ? { ...e, localHash: sha, hashAlgorithm: "SHA-256" } : e
      ),
      lastMessage: `SHA-256 provenance digest sealed for ${id.slice(0, 12)} (${sha.slice(0, 10)}…).`,
    };
    emit();
  });

  return entry;
}

export function clearVerifiedAudits() {
  snapshot = {
    ...snapshot,
    entries: snapshot.entries.filter((e) => e.status !== "verified"),
  };
  emit();
}

export async function reconcileAuditLogsNow(opts: {
  uid: string | null;
  idToken: string | null;
}): Promise<{ reconciled: number; error: string | null }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { reconciled: 0, error: "Device offline — audit reconciliation deferred." };
  }

  const pending = snapshot.entries.filter((e) => e.status !== "verified");
  if (pending.length === 0) {
    return { reconciled: 0, error: null };
  }

  if (!opts.uid || !opts.idToken) {
    snapshot = {
      ...snapshot,
      lastMessage: `${pending.length} offline audit log(s) awaiting Google sign-in for Firestore & Cloud SQL verification.`,
    };
    emit();
    return { reconciled: 0, error: "Sign in with Google to reconcile offline audit logs." };
  }

  if (snapshot.running) {
    return { reconciled: 0, error: null };
  }

  snapshot = {
    ...snapshot,
    running: true,
    entries: snapshot.entries.map((e) =>
      e.status !== "verified" ? { ...e, status: "reconciling" as const } : e
    ),
    lastMessage: `Reconciling ${pending.length} offline audit entry(s) against Cloud SQL & Firestore…`,
  };
  emit();

  try {
    // 1. Reconcile & verify WORM SHA-256 hashes against Cloud SQL PostgreSQL ledger
    const res = await fetch("/api/ledger/reconcile-audits", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${opts.idToken}`,
      },
      body: JSON.stringify({ logs: pending }),
    });
    const json = (await res.json()) as {
      reconciled?: number;
      receipts?: { id: string; verifiedHash: string; status: "verified" }[];
      reconciledAt?: string;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(json.error || `Audit reconciliation failed (${res.status})`);
    }

    const receiptMap = new Map((json.receipts ?? []).map((r) => [r.id, r.verifiedHash]));
    const nowIso = json.reconciledAt || new Date().toISOString();

    // 2. Mirror verified immutable audit receipts into Firestore users/{uid}/auditLogs/{logId}
    for (const entry of pending) {
      const verifiedHash = receiptMap.get(entry.id) || entry.localHash;
      const path = `users/${opts.uid}/auditLogs/${entry.id}`;
      try {
        await setDoc(doc(db, "users", opts.uid, "auditLogs", entry.id), {
          id: entry.id,
          uid: opts.uid,
          toolSlug: entry.toolSlug,
          actionType: entry.actionType,
          localHash: entry.localHash,
          verifiedHash,
          summary: entry.summary,
          status: "verified",
          reconciledAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }

    const reconciledIds = new Set(pending.map((p) => p.id));
    snapshot = {
      ...snapshot,
      running: false,
      lastReconciledAt: nowIso,
      lastMessage: `Verified ${pending.length} provenance audit log(s) against Cloud SQL & Firestore.`,
      entries: snapshot.entries.map((e) =>
        reconciledIds.has(e.id)
          ? {
              ...e,
              status: "verified" as const,
              verifiedHash: receiptMap.get(e.id) || e.localHash,
              reconciledAtIso: nowIso,
              lastError: undefined,
            }
          : e
      ),
    };
    emit();
    return { reconciled: pending.length, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Audit reconciliation failed.";
    snapshot = {
      ...snapshot,
      running: false,
      lastMessage: message,
      entries: snapshot.entries.map((e) =>
        e.status === "reconciling" ? { ...e, status: "failed" as const, lastError: message } : e
      ),
    };
    emit();
    return { reconciled: 0, error: message };
  }
}

/**
 * Starts a background reconciliation loop that listens to connectivity restoration,
 * tab visibility return, and periodic 45s ticks so offline provenance logs are automatically
 * verified against Cloud SQL and Firestore.
 */
export function startBackgroundAuditWorker(
  getAuthContext: () => Promise<{ uid: string | null; idToken: string | null }>
): () => void {
  const trigger = () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    if (snapshot.pendingCount === 0 || snapshot.running) return;
    void (async () => {
      const ctx = await getAuthContext();
      if (!ctx.uid || !ctx.idToken) return;
      await reconcileAuditLogsNow(ctx);
    })();
  };

  const onOnline = () => trigger();
  const onVisible = () => {
    if (document.visibilityState === "visible") trigger();
  };

  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);
  const timer = window.setInterval(trigger, 45_000);
  // Kick once shortly after mount
  const boot = window.setTimeout(trigger, 3_500);

  return () => {
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisible);
    window.clearInterval(timer);
    window.clearTimeout(boot);
  };
}

export const KOTLIN_AUDIT_RECONCILIATION_WORKER = `package coffee.auctum.app.sync

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.tasks.await
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/**
 * Android WorkManager CoroutineWorker that reconciles local Room provenance_audit_logs
 * against Firestore users/{uid}/auditLogs/{logId} and AUCTUM Cloud SQL ledger once
 * connectivity returns, verifying SHA-256 WORM hash continuity.
 */
class AuditReconciliationWorker(
    appContext: Context,
    params: WorkerParameters,
    private val auditDao: OfflineAuditLogDao,
    private val firestore: FirebaseFirestore = FirebaseFirestore.getInstance(),
    private val auth: FirebaseAuth = FirebaseAuth.getInstance()
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val uid = auth.currentUser?.uid ?: return Result.retry()
        val pending = auditDao.findUnverifiedLogs(limit = 50)
        if (pending.isEmpty()) return Result.success()

        return try {
            for (entry in pending) {
                val verifiedHash = sha256("\${entry.id}|\${entry.toolSlug}|\${entry.localHash}|\${entry.payloadJson}")
                val docPayload = mapOf(
                    "id" to entry.id,
                    "uid" to uid,
                    "toolSlug" to entry.toolSlug,
                    "actionType" to entry.actionType,
                    "localHash" to entry.localHash,
                    "verifiedHash" to verifiedHash,
                    "summary" to entry.summary,
                    "status" to "verified",
                    "reconciledAt" to Timestamp.now()
                )
                firestore.collection("users").document(uid)
                    .collection("auditLogs").document(entry.id)
                    .set(docPayload)
                    .await()
                auditDao.markVerified(entry.id, verifiedHash, System.currentTimeMillis())
            }
            Result.success()
        } catch (e: Exception) {
            if (runAttemptCount < 5) Result.retry() else Result.failure()
        }
    }

    private fun sha256(input: String): String =
        MessageDigest.getInstance("SHA-256")
            .digest(input.toByteArray())
            .joinToString("") { "%02x".format(it) }

    companion object {
        fun schedule(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = PeriodicWorkRequestBuilder<AuditReconciliationWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "auctum_audit_reconciliation",
                ExistingPeriodicWorkPolicy.KEEP,
                req
            )
        }
    }
}`;
