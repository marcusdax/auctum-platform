import { useEffect, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  forceSyncOutbox,
  getOutboxSnapshot,
  querySyncOutboxPendingCount,
  subscribeOutbox,
  type TelemetryState,
} from "@/lib/syncOutbox";
import {
  getAuditWorkerSnapshot,
  reconcileAuditLogsNow,
  subscribeAuditWorker,
} from "@/lib/backgroundAuditWorker";
import { useAuth } from "@/lib/auth";

const STATE_TOKENS: Record<
  TelemetryState,
  { glyph: string; label: string; color: string; bg: string }
> = {
  LIVE: { glyph: "●", label: "LIVE", color: "#1F5B3C", bg: "rgba(31,91,60,0.08)" },
  SYNCING: { glyph: "◐", label: "SYNCING", color: "#8A5A12", bg: "rgba(138,90,18,0.09)" },
  STALE: { glyph: "▲", label: "STALE", color: "#8A5A12", bg: "rgba(138,90,18,0.09)" },
  DEGRADED: { glyph: "✖", label: "DEGRADED", color: "#8C2F22", bg: "rgba(140,47,34,0.09)" },
  OFFLINE: { glyph: "○", label: "OFFLINE", color: "#5C635D", bg: "rgba(92,99,93,0.11)" },
};

export interface OfflineSyncBadgeProps {
  syncing?: boolean;
  expanded?: boolean;
  onToggleExpand?: () => void;
  onSyncNow?: () => void;
}

/**
 * OfflineSyncBadge:
 * Queries the Room-parity `sync_outbox` table (`auctum_room_db.sync_outbox` /
 * `window.AuctumRoomBridge`) for pending offline records alongside the provenance
 * audit queue, displays an icon with the tabular pending count, and renders a
 * 'Sync Now' action button in the Layout top navigation telemetry strip.
 */
export default function OfflineSyncBadge({
  syncing: syncingProp,
  expanded = false,
  onToggleExpand,
  onSyncNow,
}: OfflineSyncBadgeProps) {
  const outbox = useSyncExternalStore(subscribeOutbox, getOutboxSnapshot, getOutboxSnapshot);
  const audit = useSyncExternalStore(
    subscribeAuditWorker,
    getAuditWorkerSnapshot,
    getAuditWorkerSnapshot
  );
  const { firebaseUser, getIdToken } = useAuth();
  const [roomPendingCount, setRoomPendingCount] = useState<number>(outbox.pendingCount);
  const [localSyncing, setLocalSyncing] = useState(false);

  // Actively query Room `sync_outbox` table whenever mutations or connectivity change
  useEffect(() => {
    let active = true;
    void querySyncOutboxPendingCount().then((count) => {
      if (active) setRoomPendingCount(count);
    });
    return () => {
      active = false;
    };
  }, [outbox.pendingCount, outbox.mutations.length, outbox.online]);

  const syncing = syncingProp ?? localSyncing;
  const outboxPending = Math.max(roomPendingCount, outbox.pendingCount);
  const totalPending = outboxPending + audit.pendingCount;

  const effectiveState: TelemetryState = !outbox.online
    ? "OFFLINE"
    : syncing || audit.running || outbox.telemetry === "SYNCING"
    ? "SYNCING"
    : outbox.telemetry === "DEGRADED"
    ? "DEGRADED"
    : totalPending > 0
    ? "STALE"
    : "LIVE";

  const token = STATE_TOKENS[effectiveState];

  const handleSyncClick = async () => {
    if (onSyncNow) {
      onSyncNow();
      return;
    }
    if (localSyncing) return;
    setLocalSyncing(true);
    try {
      if (typeof window !== "undefined" && window.AuctumRoomBridge?.triggerSyncNow) {
        await window.AuctumRoomBridge.triggerSyncNow();
      }
      const idToken = await getIdToken();
      const ctx = { uid: firebaseUser?.uid ?? null, idToken };
      await Promise.all([forceSyncOutbox(ctx), reconcileAuditLogsNow(ctx)]);
      const refreshed = await querySyncOutboxPendingCount();
      setRoomPendingCount(refreshed);
    } finally {
      setLocalSyncing(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="offline-sync-badge">
      <span
        className="inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]"
        style={{ borderColor: token.color, color: token.color, backgroundColor: token.bg }}
      >
        {effectiveState === "OFFLINE" ? (
          <CloudOff size={11} aria-hidden="true" />
        ) : effectiveState === "DEGRADED" ? (
          <AlertTriangle size={11} aria-hidden="true" />
        ) : effectiveState === "LIVE" ? (
          <CheckCircle2 size={11} aria-hidden="true" />
        ) : (
          <Cloud size={11} aria-hidden="true" />
        )}
        <span className="whitespace-nowrap">
          {token.glyph} {token.label}
        </span>
      </span>

      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={onToggleExpand ? expanded : undefined}
        title="Inspect Room sync_outbox and offline provenance audit queue"
        className="inline-flex items-center gap-2 border border-[var(--hairline)] bg-[var(--parchment)] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-[var(--ink)]"
      >
        <Database size={11} className="text-oxblood" aria-hidden="true" />
        <span className="whitespace-nowrap tabular-nums">
          sync_outbox: <strong>{outboxPending}</strong>
        </span>
        <span className="text-[var(--hairline)]" aria-hidden="true">
          |
        </span>
        <ShieldCheck size={11} className="text-[#1F5B3C]" aria-hidden="true" />
        <span className="whitespace-nowrap tabular-nums">
          audit: <strong>{audit.pendingCount}</strong>
        </span>
      </button>

      <button
        type="button"
        onClick={() => void handleSyncClick()}
        disabled={!outbox.online || syncing || audit.running}
        className={`inline-flex items-center gap-1.5 border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
          totalPending > 0
            ? "border-[var(--oxblood)] bg-[var(--oxblood)] text-[var(--parchment)] hover:opacity-90"
            : "border-[var(--ink)] bg-[var(--parchment)] text-ink hover:bg-[var(--ink)] hover:text-[var(--parchment)]"
        }`}
      >
        <RefreshCw
          size={10}
          aria-hidden="true"
          className={syncing || audit.running ? "animate-spin" : ""}
        />
        {!outbox.online
          ? "Offline"
          : syncing || audit.running
          ? "Syncing…"
          : totalPending > 0
          ? `Sync Now (${totalPending})`
          : "Sync Now"}
      </button>
    </div>
  );
}
