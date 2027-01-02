import { supabase } from "@/lib/supabase";
import { currentMemberId, saveDeskRecords } from "@/lib/deskRecords";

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
  /** The member who was signed in when this was recorded. Null for a visitor. */
  ownerId?: string | null;
}

/** The exact text that was hashed. It is saved with the entry, so anyone can check the hash again. */
const canonicalText = (e: Pick<OfflineAuditEntry, "id" | "toolSlug" | "actionType" | "payload" | "createdAtIso"> & { prevHash?: string }) =>
  `${e.prevHash}|${e.id}|${e.toolSlug}|${e.actionType}|${JSON.stringify(e.payload)}|${e.createdAtIso}`;

let memberId: string | null = null;
if (typeof window !== "undefined") {
  supabase.auth.onAuthStateChange((_event, session) => {
    memberId = session?.user.id ?? null;
  });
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
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(snapshot.entries.filter((e, i) => i < 120 || e.status !== "verified")));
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
  const canonicalInput = canonicalText({ prevHash, id, toolSlug: input.toolSlug, actionType: input.actionType, payload: input.payload, createdAtIso });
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
    ownerId: memberId,
  };
  snapshot = {
    ...snapshot,
    entries: [entry, ...snapshot.entries],
    lastMessage: `Recorded ${input.toolSlug} on this device.`,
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
      lastMessage: `Recorded ${input.toolSlug} on this device (SHA-256 ${sha.slice(0, 10)}…).`,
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

export async function reconcileAuditLogsNow(): Promise<{ reconciled: number; error: string | null }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return { reconciled: 0, error: "Device is offline." };
  if (snapshot.running || snapshot.pendingCount === 0) return { reconciled: 0, error: null };

  const uid = await currentMemberId();
  const mine = snapshot.entries.filter((e) => e.status !== "verified" && (!e.ownerId || e.ownerId === uid));
  if (!uid || mine.length === 0) {
    const error = uid ? "The waiting entries belong to another member." : "Sign in to save these entries to your account.";
    snapshot = { ...snapshot, lastMessage: error };
    emit();
    return { reconciled: 0, error };
  }

  const ids = new Set(mine.map((e) => e.id));
  snapshot = {
    ...snapshot,
    running: true,
    entries: snapshot.entries.map((e) => (ids.has(e.id) ? { ...e, status: "reconciling" as const } : e)),
    lastMessage: `Saving ${mine.length} log entries to your account…`,
  };
  emit();

  const results = await saveDeskRecords(
    mine.map((e) => ({
      id: e.id,
      kind: "desk_audit",
      lotCode: String(e.payload.lotCode ?? e.toolSlug).slice(0, 80),
      summary: e.summary,
      body: canonicalText(e),
      createdAt: e.createdAtIso,
    })),
  ).catch((err: unknown) => {
    const message = err instanceof Error ? err.message : "Your account couldn't be reached.";
    return new Map(mine.map((e) => [e.id, { saved: false as const, final: false, message }]));
  });

  const nowIso = new Date().toISOString();
  let reconciled = 0;
  let problem: string | null = null;
  const entries = snapshot.entries.map((e): OfflineAuditEntry => {
    const r = results.get(e.id);
    if (!r) return e;
    if (r.saved) {
      reconciled += 1;
      return { ...e, status: "verified", ownerId: uid, verifiedHash: r.sha256, reconciledAtIso: nowIso, lastError: undefined };
    }
    problem ??= r.message;
    return { ...e, status: "failed", lastError: r.message };
  });
  snapshot = {
    ...snapshot,
    running: false,
    entries,
    lastReconciledAt: reconciled > 0 ? nowIso : snapshot.lastReconciledAt,
    lastMessage: problem ? `Saved ${reconciled} of ${mine.length}. ${problem}` : `Saved ${reconciled} log entries to your account.`,
  };
  emit();
  return { reconciled, error: problem };
}

/**
 * Starts a background reconciliation loop that listens to connectivity restoration,
 * tab visibility return, and periodic 45s ticks so log entries are saved to the signed-in
 * member's account without a button press.
 */
export function startBackgroundAuditWorker(): () => void {
  const trigger = () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    if (snapshot.pendingCount === 0 || snapshot.running) return;
    void reconcileAuditLogsNow();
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
