import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Code2, Download, Plus, ShieldCheck } from "lucide-react";
import OfflineSyncBadge from "@/components/app/OfflineSyncBadge";
import MenuBarCustomizerPopover from "@/components/biz/MenuBarCustomizerPopover";
import {
  CURRENCY_RATES,
  clearSyncedOutbox,
  enqueueOutboxMutation,
  forceSyncOutbox,
  formatFloorPrice,
  getOutboxSnapshot,
  setDisplayCurrency,
  subscribeOutbox,
  type DisplayCurrency,
} from "@/lib/syncOutbox";
import {
  KOTLIN_AUDIT_RECONCILIATION_WORKER,
  clearVerifiedAudits,
  getAuditWorkerSnapshot,
  reconcileAuditLogsNow,
  recordOfflineAudit,
  startBackgroundAuditWorker,
  subscribeAuditWorker,
} from "@/lib/backgroundAuditWorker";
import { useAuth } from "@/lib/auth";
import {
  loadMenuPins,
  menuShortcutById,
  subscribeMenuPins,
} from "@/lib/dashboardBarista";
import type { DeskTabId } from "@/lib/bizArchitecture";

function resolveDeskForBar(tier: string | null | undefined): DeskTabId {
  switch (tier) {
    case "farmer":
    case "collector":
    case "roaster":
    case "steward":
    case "warehouse":
    case "shop":
    case "consumer":
    case "patron":
      return tier;
    default:
      return "roaster";
  }
}

/**
 * Signed-in member utility & Barista customizable menu bar injected into Layout.tsx:
 * Left: OfflineSyncBadge (sync_outbox + offline_audit_logs monitor) and Price Floor currency.
 * Center/Right: Up to 5 user-pinned shortcuts powered by Dashboard Barista, Customize Bar popover,
 * and Admin shortcut (admin accounts only). Replaces the former hardcoded GCP toolbar.
 */
export default function OfflineSyncBar() {
  const snap = useSyncExternalStore(subscribeOutbox, getOutboxSnapshot, getOutboxSnapshot);
  const auditSnap = useSyncExternalStore(
    subscribeAuditWorker,
    getAuditWorkerSnapshot,
    getAuditWorkerSnapshot
  );
  const { user, isAdmin, entitlements, firebaseUser, getIdToken, signInWithGoogle } = useAuth();
  const scopeId = user?.id ?? "member";
  const activeDesk = resolveDeskForBar(entitlements.persona);
  const [menuPins, setMenuPins] = useState<string[]>(() => loadMenuPins(scopeId, activeDesk));
  const [expanded, setExpanded] = useState(false);
  const [showKotlinWorker, setShowKotlinWorker] = useState(false);
  const [liveKotlinWorker, setLiveKotlinWorker] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setMenuPins(loadMenuPins(scopeId, activeDesk));
    return subscribeMenuPins(() => setMenuPins(loadMenuPins(scopeId, activeDesk)));
  }, [scopeId, activeDesk]);

  useEffect(() => {
    return startBackgroundAuditWorker(async () => ({
      uid: firebaseUser?.uid ?? null,
      idToken: await getIdToken(),
    }));
  }, [firebaseUser, getIdToken]);

  const handleToggleKotlinWorker = async () => {
    const next = !showKotlinWorker;
    setShowKotlinWorker(next);
    if (next && !liveKotlinWorker) {
      const res = await fetch("/api/sync/kotlin-worker").catch(() => null);
      if (res?.ok) {
        const json = (await res.json()) as { source?: string };
        if (json.source) setLiveKotlinWorker(json.source);
      }
    }
  };

  const handleDownloadKotlinWorker = () => {
    const src = liveKotlinWorker || KOTLIN_AUDIT_RECONCILIATION_WORKER;
    const blob = new Blob([src], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "AuditLogReconciliationWorker.kt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSyncNow = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const token = await getIdToken();
      const ctx = {
        uid: firebaseUser?.uid ?? null,
        idToken: token,
      };
      await Promise.all([forceSyncOutbox(ctx), reconcileAuditLogsNow(ctx)]);
    } finally {
      setSyncing(false);
    }
  };

  const handleQuickQueue = () => {
    const lotNum = Math.floor(2610 + Math.random() * 80);
    const lotCode = `COL-HUI-${lotNum}`;
    enqueueOutboxMutation({
      entityType: "harvest_log",
      lotCode,
      summary: `Sample offline pick logged: 145 kg Pink Bourbon · 22.1° Brix · 11.2% moisture · $4.65/lb FOB`,
      payload: {
        lotCode,
        weightKg: 145,
        brixAvg: 22.1,
        moisturePct: 11.2,
        processMethod: "Washed Anaerobic 36h",
        pricePerLbUsd: 4.65,
        sampleEntry: true,
      },
    });
    recordOfflineAudit({
      toolSlug: "harvest-ledger",
      actionType: "OFFLINE_HARVEST_SEAL",
      summary: `Sample offline receipt for ${lotCode} (145 kg, $4.65/lb >= $3.00/lb floor)`,
      payload: { lotCode, weightKg: 145, pricePerLbUsd: 4.65, sampleEntry: true },
    });
  };

  const totalPending = snap.pendingCount + auditSnap.pendingCount;

  return (
    <div
      className="bg-fabric-deep border-b border-[var(--hairline)] text-ink"
      role="region"
      aria-label="Offline Sync Status and Provenance Telemetry"
    >
      <div className="mx-auto flex max-w-[1296px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 md:px-8">
        {/* Left: OfflineSyncBadge + Sign-in nudge when pending */}
        <div className="flex flex-wrap items-center gap-2.5">
          <OfflineSyncBadge
            syncing={syncing}
            expanded={expanded}
            onToggleExpand={() => setExpanded((v) => !v)}
            onSyncNow={() => void handleSyncNow()}
          />

          {!firebaseUser && totalPending > 0 && (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood underline underline-offset-2"
            >
              SIGN IN WITH GOOGLE TO RECONCILE
            </button>
          )}

          {(auditSnap.lastMessage || snap.lastMessage) && (
            <span className="hidden max-w-[320px] truncate font-mono text-[10px] text-slate xl:inline">
              · {auditSnap.lastMessage || snap.lastMessage}
            </span>
          )}
        </div>

        {/* Right: Floor Currency + Direct Links */}
        <div className="flex flex-wrap items-center gap-3">
          <label
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate"
            title="AUCTUM platform rule: $3.00/lb USD True Price Floor · Disclosed 2.0% seller-paid marketplace fee on settled card trade ($0 for farmers & consumers)"
          >
            <span className="tabular-nums">FLOOR ≥ {formatFloorPrice(3.0, snap.currency)}/LB</span>
            <select
              aria-label="Display currency"
              value={snap.currency}
              onChange={(e) => setDisplayCurrency(e.target.value as DisplayCurrency)}
              className="border border-[var(--hairline)] bg-[var(--parchment)] px-1.5 py-0.5 font-mono text-[10px] text-ink focus:border-[var(--ink)] focus:outline-none"
            >
              {(Object.keys(CURRENCY_RATES) as DisplayCurrency[]).map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>

          <nav aria-label="Pinned menu shortcuts" className="flex flex-wrap items-center gap-3">
            {menuPins.map((id) => {
              const item = menuShortcutById(id);
              if (!item) return null;
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  title={item.summary}
                  className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:text-oxblood"
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <MenuBarCustomizerPopover scopeId={scopeId} activeDesk={activeDesk} compact />

          {isAdmin && (
            <Link
              to="/brand"
              className="border border-[var(--oxblood)] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-oxblood hover:bg-[var(--oxblood)] hover:text-[var(--parchment)]"
            >
              BRAND KIT (ADMIN)
            </Link>
          )}
        </div>
      </div>

      {expanded && (
        <div className="bg-fabric-parchment border-t border-[var(--hairline)]">
          <div className="mx-auto grid max-w-[1296px] gap-6 px-4 py-4 md:grid-cols-2 md:px-8">
            {/* Column 1: sync_outbox Table */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                  SYNC_OUTBOX (ROOM → FIRESTORE &amp; CLOUD SQL)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleQuickQueue}
                    className="inline-flex items-center gap-1 border border-[var(--hairline)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-[var(--ink)]"
                  >
                    <Plus size={10} /> QUEUE SAMPLE ENTRY
                  </button>
                  {snap.mutations.some((m) => m.status === "synced") && (
                    <button
                      type="button"
                      onClick={clearSyncedOutbox}
                      className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate underline"
                    >
                      CLEAR SYNCED
                    </button>
                  )}
                </div>
              </div>

              {snap.mutations.length === 0 ? (
                <p className="mt-2 font-mono text-[11px] text-slate">
                  sync_outbox is clear. Offline harvests, fermentation runs, plots, and custody handoffs queue here until synced.
                </p>
              ) : (
                <ul className="mt-2 max-h-44 space-y-1.5 overflow-y-auto">
                  {snap.mutations.slice(0, 12).map((m) => (
                    <li
                      key={m.id}
                      className="bg-fabric-deep flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] px-3 py-1.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                          [{m.entityType.replace("_", " ")}] {m.lotCode}
                        </span>
                        <span className="ml-2 text-slate">{m.summary}</span>
                      </div>
                      <span
                        className="font-mono text-[10px] uppercase tracking-[0.12em] tabular-nums"
                        style={{ color: m.status === "synced" ? "#1F5B3C" : "#8A5A12" }}
                      >
                        {m.status === "synced"
                          ? `● SYNCED ${m.leafHash ? `· ${m.leafHash.slice(0, 8)}` : ""}`
                          : "▲ PENDING"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Column 2: Background Audit Reconciliation Worker */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                  <ShieldCheck size={12} className="text-[#1F5B3C]" />
                  AUDITLOGRECONCILIATIONWORKER.KT (SHA-256)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleKotlinWorker()}
                    className="inline-flex items-center gap-1 border border-[var(--hairline)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-[var(--ink)]"
                  >
                    <Code2 size={10} /> {showKotlinWorker ? "HIDE KOTLIN" : "INSPECT .KT"}
                  </button>
                  {showKotlinWorker && (
                    <button
                      type="button"
                      onClick={handleDownloadKotlinWorker}
                      className="inline-flex items-center gap-1 border border-[var(--ink)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:bg-[var(--ink)] hover:text-[var(--parchment)]"
                    >
                      <Download size={10} /> .KT
                    </button>
                  )}
                  {auditSnap.verifiedCount > 0 && (
                    <button
                      type="button"
                      onClick={clearVerifiedAudits}
                      className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate underline"
                    >
                      CLEAR ATTESTED
                    </button>
                  )}
                </div>
              </div>

              {showKotlinWorker ? (
                <pre className="mt-2 max-h-56 overflow-auto border border-[var(--hairline)] bg-fabric-ink p-3 font-mono text-[10px] leading-relaxed text-[#F1F2EA]">
                  {liveKotlinWorker || KOTLIN_AUDIT_RECONCILIATION_WORKER}
                </pre>
              ) : auditSnap.entries.length === 0 ? (
                <p className="mt-2 font-mono text-[11px] text-slate">
                  No local audit logs pending. Background worker automatically checks SHA-256 continuity and reconciles offline provenance records with Cloud SQL &amp; Firestore when online.
                </p>
              ) : (
                <ul className="mt-2 max-h-44 space-y-1.5 overflow-y-auto">
                  {auditSnap.entries.slice(0, 12).map((a) => (
                    <li
                      key={a.id}
                      className="bg-fabric-deep flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] px-3 py-1.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                          [{a.toolSlug}] {a.actionType}
                        </span>
                        <span className="ml-2 text-slate">{a.summary}</span>
                      </div>
                      <span
                        className="font-mono text-[10px] uppercase tracking-[0.12em] tabular-nums"
                        style={{
                          color:
                            a.status === "verified"
                              ? "#1F5B3C"
                              : a.status === "failed"
                              ? "#8C2F22"
                              : "#8A5A12",
                        }}
                      >
                        {a.status === "verified"
                          ? `● HASH ATTESTED · ${(a.verifiedHash || a.localHash).slice(0, 8)}`
                          : a.status === "failed"
                          ? "✖ RETRY"
                          : `▲ PENDING · ${a.localHash.slice(0, 8)}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
