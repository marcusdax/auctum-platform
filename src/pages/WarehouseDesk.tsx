import { lazy, Suspense, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { parseQrPayload } from "@/lib/qr";
import {
  getOutboxSnapshot,
  reviveDeadLetters,
  subscribeOutbox,
} from "@/lib/syncOutbox";
import { useHardwareScanner } from "@/hooks/useHardwareScanner";
import { useFloorVoiceNote, type ParsedFloorVoiceDraft } from "@/hooks/useFloorVoiceNote";
import ReleaseDeskPanel from "@/components/warehouse/ReleaseDeskPanel";
import ContainerReceivingPanel from "@/components/warehouse/ContainerReceivingPanel";
import StorageRecordPanel from "@/components/warehouse/StorageRecordPanel";
import TailAndWavePanel from "@/components/warehouse/TailAndWavePanel";
import SplitPackQueuePanel from "@/components/warehouse/SplitPackQueuePanel";
import WarehouseAuditPanel from "@/components/warehouse/WarehouseAuditPanel";
import WarehouseCommercialOverview from "@/components/warehouse/WarehouseCommercialOverview";

const CameraCapture = lazy(() => import("@/components/camera/CameraCapture"));

type WarehouseMode = "floor" | "desk" | "audit";
type WarehouseTab = "release" | "receiving" | "storage" | "waves" | "splits" | "audit";

const MODE_LABELS: Record<WarehouseMode, string> = {
  floor: "Floor-Ops Mode",
  desk: "Commercial Review",
  audit: "SOP & Audit Mode",
};

const TABS: readonly { id: WarehouseTab; label: string; shortLabel: string }[] = [
  { id: "release", label: "01 · Release Desk & 48h Clock", shortLabel: "Releases" },
  { id: "receiving", label: "02 · Devanning & Receipt", shortLabel: "Devanning" },
  { id: "storage", label: "03 · Storage Record & ERH", shortLabel: "Climate" },
  { id: "waves", label: "04 · Tail Lots & Pallets", shortLabel: "Waves" },
  { id: "splits", label: "05 · Split Packs & Labels", shortLabel: "Splits" },
  { id: "audit", label: "06 · Custody, X12 & Opt-In", shortLabel: "Audit" },
];

export default function WarehouseDesk({ embedded = false }: { embedded?: boolean } = {}) {
  const [mode, setMode] = useState<WarehouseMode>(() =>
    typeof window !== "undefined" && window.innerWidth < 768 ? "floor" : "desk",
  );
  const [tab, setTab] = useState<WarehouseTab>("release");
  const [highContrast, setHighContrast] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [scanInput, setScanInput] = useState("");
  const [activeScanCode, setActiveScanCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const outbox = useSyncExternalStore(subscribeOutbox, getOutboxSnapshot, getOutboxSnapshot);

  const handleDecodedScan = useCallback((raw: string) => {
    const parsed = parseQrPayload(raw);
    setCameraOpen(false);
    if (!parsed) return;
    let display = raw.trim();
    if (parsed.kind === "warehouse_receipt") {
      display = parsed.wrNumber;
      setTab("release");
    } else if (parsed.kind === "split_pack") {
      display = parsed.splitCode;
      setTab("splits");
    } else if (parsed.kind === "bay_location") {
      display = parsed.bayCode;
      setTab("storage");
    } else if (parsed.kind === "sscc18") {
      display = parsed.sscc;
      setTab("waves");
    } else if (parsed.kind === "lot") {
      display = parsed.lot;
      setTab("release");
    }
    setScanInput(display);
    setActiveScanCode(display);
    setNotice(`Scanned ${parsed.kind.replace("_", " ")}: ${display}`);
  }, []);

  useHardwareScanner(handleDecodedScan, { enabled: true });

  const handleVoiceDraft = useCallback((draft: ParsedFloorVoiceDraft) => {
    const code = draft.lotCode ?? draft.bayCode;
    if (code) {
      setScanInput(code);
      setActiveScanCode(code);
    }
    const parts = [
      draft.lotCode ? `Lot ${draft.lotCode}` : null,
      draft.bayCode ? `Bay ${draft.bayCode}` : null,
      draft.bagsCount !== null ? `${draft.bagsCount} bags` : null,
      draft.moisturePct !== null ? `${draft.moisturePct}% MC` : null,
      draft.waterActivity !== null ? `aw ${draft.waterActivity}` : null,
    ].filter(Boolean);
    setNotice(
      parts.length > 0
        ? `Voice draft (confirm before sealing): ${parts.join(" · ")}`
        : `Voice heard: "${draft.transcript}". Confirm or scan barcode.`,
    );
  }, []);

  const voice = useFloorVoiceNote(handleVoiceDraft);

  useEffect(() => {
    if (mode === "audit") setTab("audit");
  }, [mode]);

  const floorMode = mode === "floor";
  const btnMinH = floorMode ? "min-h-[56px]" : "min-h-[42px]";

  return (
    <div
      className={`${embedded ? "" : "min-h-screen bg-fabric-parchment py-8 md:py-12"} ${
        highContrast ? "contrast-125" : ""
      }`}
    >
      <div className={embedded ? "space-y-5" : "mx-auto max-w-[1296px] space-y-5 px-4 md:px-8"}>
        {/* Header & Mode Bar */}
        <header className="border border-[var(--hairline)] bg-burlap-band p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-oxblood">
                AUCTUM.COFFEE · PARTNER DESK · ANNEX-CLASS WAREHOUSE OPERATIONS
              </p>
              <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">
                Warehouse Desk &amp; 48-Hour Release Gate
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate">
                Read-only shadow overlay beside your existing WMS. Enforce fail-closed release checks, measure
                stage-by-stage release time, record multi-sensor bay climate, manage retained samples, and approve
                pre-funded bag splits. Billing stays off until April 1, 2027.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(["floor", "desk", "audit"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={`${btnMinH} cursor-pointer border px-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] ${
                    mode === m
                      ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                      : "border-[var(--hairline)] bg-burlap-card text-ink hover:border-ink"
                  }`}
                >
                  {MODE_LABELS[m]}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={highContrast}
                onClick={() => setHighContrast((v) => !v)}
                className={`${btnMinH} cursor-pointer border border-[var(--hairline)] bg-burlap-card px-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink hover:border-ink`}
              >
                {highContrast ? "Standard Contrast" : "Dock High-Contrast"}
              </button>
            </div>
          </div>

          {/* Offline & Outbox Status Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] pt-3 font-mono text-[11px]">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`border px-2.5 py-1 font-semibold uppercase tracking-[0.12em] ${
                  outbox.online
                    ? "border-[var(--ink)] bg-fabric-parchment text-ink"
                    : "border-[var(--oxblood)] bg-[var(--oxblood)] text-parchment"
                }`}
              >
                {outbox.online ? "ONLINE · SHADOW PILOT" : "OFFLINE · QUEUING TO INDEXEDDB"}
              </span>
              <span className="text-slate">
                Outbox queued: <strong className="text-ink">{outbox.pendingCount}</strong>
                {outbox.deadLetterCount > 0 ? ` · Held: ${outbox.deadLetterCount}` : ""}
              </span>
              <span className="text-slate">Bluetooth HID / USB scanner listening</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {outbox.deadLetterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const n = reviveDeadLetters();
                    setNotice(`Revived ${n} held outbox event(s) for retry.`);
                  }}
                  className="min-h-[36px] cursor-pointer border border-[var(--oxblood)] px-3 text-[10px] font-semibold uppercase text-oxblood"
                >
                  Revive Held ({outbox.deadLetterCount})
                </button>
              )}
              {!embedded && (
                <>
                  <a
                    href="/guides/warehouse.pdf"
                    target="_blank"
                    rel="noopener"
                    className="min-h-[36px] inline-flex items-center border border-[var(--hairline)] bg-burlap-card px-3 text-[10px] uppercase tracking-[0.12em] text-ink hover:border-ink"
                  >
                    Guide 10 (PDF) ↗
                  </a>
                  <Link
                    to="/steward"
                    className="min-h-[36px] inline-flex items-center border border-[var(--hairline)] bg-burlap-card px-3 text-[10px] uppercase tracking-[0.12em] text-ink hover:border-ink"
                  >
                    Door 06 Steward →
                  </Link>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Commercial Review Telemetry (Dual KPI Stack, Lot-State Machine, 5 Streams & Non-Negotiables) */}
        {mode === "desk" && <WarehouseCommercialOverview />}

        {/* Persistent Mobile Floor Scan & Voice Bar */}
        <section
          aria-label="Floor barcode and voice bar"
          className="border border-[var(--hairline)] bg-burlap-card p-4"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
            <input
              type="text"
              value={scanInput}
              onChange={(e) => {
                setScanInput(e.target.value);
                if (!e.target.value.trim()) setActiveScanCode(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && scanInput.trim()) handleDecodedScan(scanInput);
              }}
              placeholder="Scan or type WR-5521, AUCTUM-SPLIT:..., AUCTUM-BAY:B04, or GS1 SSCC-18"
              aria-label="Scan or enter warehouse receipt, lot, bay, or pallet barcode"
              className={`${btnMinH} flex-1 border border-[var(--hairline)] bg-fabric-parchment px-3.5 font-mono text-xs text-ink placeholder:text-slate focus:border-ink focus:outline-none`}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => scanInput.trim() && handleDecodedScan(scanInput)}
                className={`${btnMinH} cursor-pointer bg-[var(--ink)] px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-parchment`}
              >
                Lookup
              </button>
              <button
                type="button"
                onClick={() => setCameraOpen((v) => !v)}
                className={`${btnMinH} cursor-pointer border border-[var(--ink)] bg-fabric-parchment px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink`}
              >
                {cameraOpen ? "Close Camera" : "Camera Scan (1D/2D)"}
              </button>
              <button
                type="button"
                onClick={() => (voice.listening ? voice.stop() : voice.start())}
                className={`${btnMinH} cursor-pointer border border-[var(--hairline)] bg-fabric-parchment px-4 font-mono text-[11px] uppercase tracking-[0.12em] text-ink hover:border-ink`}
              >
                {voice.listening ? "Stop Voice" : "Voice Log"}
              </button>
              {activeScanCode && (
                <button
                  type="button"
                  onClick={() => {
                    setScanInput("");
                    setActiveScanCode(null);
                  }}
                  className={`${btnMinH} cursor-pointer border border-[var(--hairline)] px-3 font-mono text-[11px] uppercase text-slate`}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {voice.error && (
            <p role="alert" className="mt-2 font-mono text-xs text-oxblood">
              {voice.error}
            </p>
          )}
          {notice && (
            <p role="status" className="mt-2 border-l-2 border-[var(--ink)] bg-fabric-parchment px-3 py-1.5 font-mono text-xs text-ink">
              {notice}
            </p>
          )}

          {cameraOpen && (
            <Suspense fallback={<p className="mt-2 font-mono text-xs text-slate">Starting floor scanner…</p>}>
              <CameraCapture
                title="WAREHOUSE FLOOR SCAN (QR · CODE 128 · GS1-128 · DATAMATRIX)"
                onCode={handleDecodedScan}
                onClose={() => setCameraOpen(false)}
              />
            </Suspense>
          )}
        </section>

        {/* 6-Tab Navigation */}
        <nav
          role="tablist"
          aria-label="Warehouse Desk modules"
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
        >
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`${btnMinH} cursor-pointer border px-3 py-2 text-left font-mono text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                  active
                    ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                    : "border-[var(--hairline)] bg-burlap-card text-ink hover:border-ink"
                }`}
              >
                {floorMode ? t.shortLabel : t.label}
              </button>
            );
          })}
        </nav>

        {/* Active Module Workspace (kept mounted so floor actions persist across tab/mode switches) */}
        <main className="pb-24">
          <div hidden={tab !== "release"}>
            <ReleaseDeskPanel
              floorMode={floorMode}
              scannedCode={activeScanCode}
              onActionNotice={setNotice}
            />
          </div>
          <div hidden={tab !== "receiving"}>
            <ContainerReceivingPanel floorMode={floorMode} onActionNotice={setNotice} />
          </div>
          <div hidden={tab !== "storage"}>
            <StorageRecordPanel floorMode={floorMode} />
          </div>
          <div hidden={tab !== "waves"}>
            <TailAndWavePanel floorMode={floorMode} />
          </div>
          <div hidden={tab !== "splits"}>
            <SplitPackQueuePanel floorMode={floorMode} onActionNotice={setNotice} />
          </div>
          <div hidden={tab !== "audit"}>
            <WarehouseAuditPanel floorMode={floorMode} />
          </div>
        </main>
      </div>
    </div>
  );
}
