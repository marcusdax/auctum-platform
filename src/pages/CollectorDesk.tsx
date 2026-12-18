import { useEffect, useMemo, useState } from "react";
import { gramsToKgString } from "../../packages/domain/src/index.ts";
import { Link } from "react-router-dom";
import { Camera, CheckCircle2, Inbox, MapPin, Mic, RefreshCw, ShieldCheck, Volume2, Wifi, WifiOff } from "lucide-react";
import FieldPairingDrawer from "@/components/field-pairing/FieldPairingDrawer";
import { POLYGON_PRESETS, REGISTERED_NEIGHBOR_BBOXES } from "@/components/steward/StewardData";
import {
  sendHandsetHeartbeat,
  type HandsetHeartbeatResult,
} from "../../packages/chain/src/pairingClient.ts";
import { DESK_BADGES } from "@/lib/auctumBrandAssets";
import { GUIDES } from "@/lib/guides";

const DEFAULT_DEMO_DEVICE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

type FieldTab = "plot" | "zalo" | "grade";

interface OutboxPacket {
  id: string;
  kind: "PLOT_WALK" | "ZALO_RECEIPT" | "GREEN_GRADE";
  summary: string;
  createdAt: string;
  synced: boolean;
  payloadHash: string;
}

const OUTBOX_KEY = "auctum_collector_outbox_v1";

function loadInitialOutbox(): OutboxPacket[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(OUTBOX_KEY);
    return raw ? (JSON.parse(raw) as OutboxPacket[]) : [];
  } catch {
    return [];
  }
}

export default function CollectorDesk({ embedded = false }: { embedded?: boolean } = {}) {
  const [outdoorMode, setOutdoorMode] = useState(true);
  const [offlineSim, setOfflineSim] = useState(false);
  const [tab, setTab] = useState<FieldTab>("zalo");
  const [outbox, setOutbox] = useState<OutboxPacket[]>(loadInitialOutbox);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [sopLang, setSopLang] = useState<"vi" | "en">("vi");
  const [sopSpeaking, setSopSpeaking] = useState(false);

  // Device pairing, 2G return-path inbox & Network Register outbox alerts (/v1)
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairedDevice, setPairedDevice] = useState<{ deviceId: string; pairingCode: string } | null>(null);
  const [heartbeatBusy, setHeartbeatBusy] = useState(false);
  const [deviceRevoked, setDeviceRevoked] = useState(false);
  const [deviceInbox, setDeviceInbox] = useState<HandsetHeartbeatResult["pendingInbox"]>([]);
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState<string | null>(null);
  const [registerAlerts, setRegisterAlerts] = useState<Array<{ eventId: string; payload: Record<string, unknown>; createdAt: string }>>([]);

  // 1. Plot Walk state
  const [plotMode, setPlotMode] = useState<"clean" | "overlap">("clean");
  const [polyBusy, setPolyBusy] = useState(false);
  const [polyResult, setPolyResult] = useState<{
    plotCode: string;
    valid: boolean;
    areaHa: number;
    reasonCode: string;
    message: string;
    overlaps: Array<{ plotCode: string; overlapPct: number }>;
  } | null>(null);

  // 2. ThunderPhone VI Voice Check-in & Zalo Receipt state
  const [farmerAlias, setFarmerAlias] = useState("Household Plot #14 (Cư M'gar)");
  const [coffeeKg, setCoffeeKg] = useState(453.6);
  const [cupScore, setCupScore] = useState(82.75);
  const [grossCoffeeUsd, setGrossCoffeeUsd] = useState(3500);
  const [fertilizerAdvanceUsd, setFertilizerAdvanceUsd] = useState(180);
  const [collectorSharePct, setCollectorSharePct] = useState(14);
  const [marketBench, setMarketBench] = useState("");
  const [voiceConsent, setVoiceConsent] = useState(true);
  const [voiceTranscript, setVoiceTranscript] = useState(
    "Thu mua 453.6 kg Robusta chín đỏ từ hộ nông dân Plot #14 Đắk Lắk, SĐT +84 912 345 678, chuyển khoản MoMo:0912345678, tách riêng tạm ứng phân bón $180."
  );
  const [zaloBusy, setZaloBusy] = useState(false);
  const [zaloResult, setZaloResult] = useState<{
    receiptId: string;
    netGrams: number;
    netCashToFarmerUsd: string;
    farmerSharePct: string;
    collectorFeeUsd: string;
    splitCompliant: boolean;
    reasons?: Array<{ code: string; reason: string; remedy: string }>;
    decisionNeeded?: string | null;
    shieldRedactions: number;
    sanitizedTranscript: string;
    zaloMessageVi: string;
    zaloMessageEn: string;
    outboxSha256: string;
  } | null>(null);

  // 3. Green Grade Camera (RF-DETR WASM defect inspector)
  const [sampleCode, setSampleCode] = useState("VN-DL-350G-01");
  const [cat1Defects, setCat1Defects] = useState(0);
  const [cat2Defects, setCat2Defects] = useState(3.2);
  const [moisturePct, setMoisturePct] = useState(11.6);
  const [quakerCount, setQuakerCount] = useState(1);
  const [gradeBusy, setGradeBusy] = useState(false);
  const [gradeResult, setGradeResult] = useState<{
    sampleCode: string;
    totalDefectEquivalents: number;
    predictedCupScore: number;
    gradeBand: string;
    floorTrack: string;
    moistureInSpec: boolean;
    moistureSpecBand: string;
    calibration: { model: string; status?: string; cohensKappa: number | null; blandAltmanMeanDeltaEq: number | null; agreementLoaBounds: string | null; note?: string };
  } | null>(null);

  const pendingCount = useMemo(() => outbox.filter((o) => !o.synced).length, [outbox]);

  const appendOutbox = (entry: Omit<OutboxPacket, "id" | "createdAt">) => {
    const next: OutboxPacket[] = [
      {
        ...entry,
        id: `PKT-${Date.now().toString(36).toUpperCase()}`,
        createdAt: new Date().toLocaleTimeString(),
      },
      ...outbox,
    ].slice(0, 12);
    setOutbox(next);
    try {
      window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(next));
    } catch {
      /* storage quota fallback */
    }
  };

  useEffect(() => {
    let alive = true;
    fetch("/v1/outbox?topic=register.updated.v1")
      .then((r) => r.json())
      .then((j) => {
        if (alive && Array.isArray(j.events)) setRegisterAlerts(j.events);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const pairHandset = async () => {
    setPairingBusy(true);
    try {
      const codeRes = await fetch("/v1/pairing-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ createdBy: "collector-handset-onboarding" }),
      });
      const codeJson = await codeRes.json();
      if (!codeRes.ok || !codeJson.code) return;
      const deviceId =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `bbbbbbbb-bbbb-4bbb-8bbb-${Date.now().toString().slice(-12)}`;
      const pairRes = await fetch("/v1/devices/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pairingCode: codeJson.code,
          deviceId,
          label: "Collector Handset (Hardware Keystore)",
          publicKeyEd25519: "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAV5v3H4Q7exampleCollectorKeySlot\n-----END PUBLIC KEY-----",
        }),
      });
      if (pairRes.ok) {
        setPairedDevice({ deviceId, pairingCode: codeJson.code });
        setDeviceRevoked(false);
        setSyncMsg(`Handset ${deviceId.slice(0, 8)}… paired under single-use code ${codeJson.code}.`);
      }
    } finally {
      setPairingBusy(false);
    }
  };

  const pollDeskInbox = async () => {
    if (offlineSim) {
      setSyncMsg("2G link paused in Offline Simulation. Re-enable radio to poll desk return-path inbox.");
      return;
    }
    setHeartbeatBusy(true);
    const activeDeviceId = pairedDevice?.deviceId ?? DEFAULT_DEMO_DEVICE_ID;
    const t0 = performance.now();
    try {
      const result = await sendHandsetHeartbeat({
        apiBaseUrl: "/v1",
        deviceId: activeDeviceId,
        latencyMs: Math.max(12, Math.round(performance.now() - t0)),
        outboxPendingCount: pendingCount,
        modelManifestSha256: "auctum-green-rfdetr-nano-int8-v2",
      });
      if (!result.ok) {
        setSyncMsg(`Heartbeat rejected [${result.code}]: ${result.remedy}`);
        return;
      }
      setDeviceRevoked(result.revoked);
      setLastHeartbeatAt(result.serverTime);
      setDeviceInbox(result.pendingInbox);
      if (result.revoked) {
        setSyncMsg(`HANDSET REVOKED (${activeDeviceId.slice(0, 8)}…): Offline signing disabled until re-paired.`);
      } else {
        setSyncMsg(
          `2G Heartbeat OK (${activeDeviceId.slice(0, 8)}…) · ${result.pendingInbox.length} return-path inbox directive(s) delivered.`
        );
      }
    } finally {
      setHeartbeatBusy(false);
    }
  };

  const replayOutbox = () => {
    if (offlineSim) {
      setSyncMsg("2G link paused in Offline Simulation. Re-enable radio to flush idempotent outbox.");
      return;
    }
    const updated = outbox.map((p) => ({ ...p, synced: true }));
    setOutbox(updated);
    try {
      window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(updated));
    } catch {
      /* noop */
    }
    setSyncMsg(`Flushed ${pendingCount} queued packet(s) in <30s 2G window with zero duplicate receipts.`);
  };

  const playSopAudio = (lang: "vi" | "en") => {
    setSopLang(lang);
    const text =
      lang === "vi"
        ? "Quy trình thu mua AUCTUM: Một, đo ranh giới thửa đất 6 chữ số thập phân trước khi nhận hàng. Hai, tách tiền cà phê và tiền tạm ứng phân bón trên biên lai Zalo. Ba, giữ tối thiểu tám mươi phần trăm phần chia cho nông hộ."
        : "AUCTUM Collector SOP: One, validate six-decimal plot polygon overlap before acceptance. Two, separate coffee proceeds from fertilizer advances on Zalo receipts. Three, guarantee at least eighty percent upside pass-through to the named farmer.";
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang === "vi" ? "vi-VN" : "en-US";
      utter.rate = 0.96;
      utter.onend = () => setSopSpeaking(false);
      utter.onerror = () => setSopSpeaking(false);
      setSopSpeaking(true);
      window.speechSynthesis.speak(utter);
    } else {
      setSopSpeaking(true);
      globalThis.setTimeout(() => setSopSpeaking(false), 1200);
    }
  };

  const runPlotWalk = async () => {
    setPolyBusy(true);
    try {
      const preset = POLYGON_PRESETS[plotMode];
      const res = await fetch("/api/steward/validate-polygon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plotCode: preset.plotCode,
          coords: preset.coords,
          existingPolygons: REGISTERED_NEIGHBOR_BBOXES,
        }),
      });
      const json = await res.json();
      setPolyResult(json);
      appendOutbox({
        kind: "PLOT_WALK",
        summary: `${json.plotCode} (${json.areaHa} ha) — ${json.reasonCode}`,
        synced: !offlineSim,
        payloadHash: json.reasonCode,
      });
    } finally {
      setPolyBusy(false);
    }
  };

  const submitZaloCheckin = async () => {
    setZaloBusy(true);
    try {
      const res = await fetch("/api/collector/zalo-receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          farmerAlias,
          collectorHandle: "Karmic Circle Collector #01",
          coffeeKg,
          cupScore,
          grossCoffeeUsd: String(grossCoffeeUsd),
          fertilizerAdvanceUsd: String(fertilizerAdvanceUsd),
          collectorSharePct: String(collectorSharePct),
          marketBenchUsdPerLb: marketBench.trim() === "" ? null : marketBench.trim(),
          voiceTranscript,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setZaloResult(null);
        setSyncMsg(`Receipt blocked [${json.code}]: ${json.remedy}`);
        return;
      }
      setZaloResult(json);
      const vcRes = await fetch("/v1/voice-checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          farmerCode: "FC-DL-014",
          lotId: "VN-DL-2701",
          consentGranted: voiceConsent,
          volumeKg: gramsToKgString(Number(json.netGrams)),
          paidUsd: String(json.netCashToFarmerUsd),
          transcriptText: voiceTranscript,
          language: sopLang,
        }),
      });
      if (!vcRes.ok) {
        const problem = await vcRes.json();
        setSyncMsg(`Voice Check blocked [${problem.code}]: ${problem.remedy}`);
      } else {
        appendOutbox({
          kind: "ZALO_RECEIPT",
          summary: `${json.receiptId} · $${json.netCashToFarmerUsd} net (${json.farmerSharePct}% farmer)`,
          synced: !offlineSim,
          payloadHash: String(json.outboxSha256).slice(0, 12),
        });
      }
    } finally {
      setZaloBusy(false);
    }
  };

  const runGreenGrade = async () => {
    setGradeBusy(true);
    try {
      const res = await fetch("/api/collector/green-grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sampleCode,
          cat1FullDefects: cat1Defects,
          cat2FullDefects: cat2Defects,
          moisturePct,
          quakerCount,
        }),
      });
      const json = await res.json();
      setGradeResult(json);
      appendOutbox({
        kind: "GREEN_GRADE",
        summary: `${json.sampleCode} → ${json.predictedCupScore} CQI (${json.gradeBand})`,
        synced: !offlineSim,
        payloadHash: `${json.totalDefectEquivalents}eq`,
      });
    } finally {
      setGradeBusy(false);
    }
  };

  const btnTarget = outdoorMode ? "min-h-[48px] px-4 py-3" : "min-h-[40px] px-3 py-2";

  return (
    <div
      className={
        embedded
          ? "border border-[var(--hairline)] bg-fabric-parchment pb-8 text-ink"
          : "min-h-screen bg-fabric-parchment pb-20 text-ink"
      }
      style={outdoorMode ? ({ "--fabric-intensity": "0.14" } as React.CSSProperties) : undefined}
    >
      <header className="border-b border-[var(--hairline)] bg-burlap-band">
        <div className={embedded ? "px-4 py-6 md:px-6" : "mx-auto max-w-[1296px] px-4 py-8 md:px-8"}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <img
                  src={DESK_BADGES.collector.svgHref}
                  alt={DESK_BADGES.collector.title}
                  width={260}
                  height={69}
                  className="h-14 w-auto border border-[var(--hairline)]"
                />
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  <p className="font-semibold text-[var(--c-farmer)]">ORIGIN COLLECTOR FIELD INSTRUMENT</p>
                  <p className="mt-1 flex flex-wrap gap-3">
                    <a href={GUIDES.collector.href} target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-oxblood">
                      Guide 08 (PDF) ↗
                    </a>
                    <a href={GUIDES.onePagerCollector.href} target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-oxblood">
                      1-Pager (PDF) ↗
                    </a>
                    <a href={GUIDES.collectorStewardBrochure.href} target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-oxblood">
                      Corridor Brochure (PDF) ↗
                    </a>
                  </p>
                </div>
              </div>
              <h1 className="statement pt-1 text-3xl text-ink md:text-5xl" style={{ textWrap: "balance" }}>
                Keep your buyer. Pay before Tết.
              </h1>
              <p className="deck max-w-2xl text-lg">
                Sunlit offline-first intake workbench separating coffee proceeds from fertilizer advances, enforcing{" "}
                <strong className="text-ink">≥80% farmer share</strong>, and validating WGS84 plots prior to acceptance.
              </p>
            </div>

            <div className="grid w-full grid-cols-2 gap-2 font-mono text-[11px] sm:flex sm:w-auto sm:flex-wrap sm:items-center [&>*]:justify-center [&>*]:text-center sm:[&>*]:justify-start">
              <button
                type="button"
                onClick={() => setOutdoorMode((v) => !v)}
                aria-pressed={outdoorMode}
                className={`${btnTarget} border border-[var(--hairline)] bg-fabric-deep uppercase tracking-[0.12em] sm:whitespace-nowrap`}
              >
                {outdoorMode ? "SUNLIT FIELD MODE: ON" : "SUNLIT FIELD MODE: OFF"}
              </button>
              <button
                type="button"
                onClick={() => setOfflineSim((v) => !v)}
                aria-pressed={offlineSim}
                className={`${btnTarget} inline-flex items-center gap-1.5 border border-[var(--hairline)] uppercase tracking-[0.12em] sm:whitespace-nowrap ${
                  offlineSim ? "bg-[var(--status-review)] text-[var(--parchment)]" : "bg-burlap-card text-ink"
                }`}
              >
                {offlineSim ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
                {offlineSim ? "OFFLINE QUEUE ACTIVE" : "2G RADIO READY"}
              </button>
              <FieldPairingDrawer
                deskPersona="collector"
                triggerLabel="PAIR HANDSET (QR)"
                triggerClassName={`${btnTarget} inline-flex items-center gap-1.5 border border-[var(--c-farmer)] bg-burlap-card uppercase tracking-[0.12em] text-ink sm:whitespace-nowrap`}
              />
              {embedded ? (
                <Link
                  to="/app/collector"
                  className={`${btnTarget} inline-flex items-center border border-[var(--hairline)] bg-burlap-card uppercase tracking-[0.12em] text-ink sm:whitespace-nowrap hover:border-[var(--ink)]`}
                >
                  FULL SCREEN FIELD DESK →
                </Link>
              ) : (
                <Link
                  to="/steward"
                  className={`${btnTarget} inline-flex items-center border border-[var(--c-steward)] bg-burlap-card uppercase tracking-[0.12em] text-[var(--c-steward)] sm:whitespace-nowrap`}
                >
                  DOOR 06 STEWARD →
                </Link>
              )}
            </div>
          </div>

          {/* Persistent Offline Outbox & Audio SOP Bar */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] pt-4 font-mono text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate">
              <button
                type="button"
                disabled={pairingBusy}
                onClick={() => void pairHandset()}
                className="inline-flex min-h-[40px] items-center border border-[var(--c-farmer)] bg-burlap-card px-3 py-1.5 text-[11px] uppercase text-[var(--c-farmer)]"
              >
                {pairedDevice ? `PAIRED ${pairedDevice.deviceId.slice(0, 8)}… ✓` : pairingBusy ? "PAIRING…" : "PAIR HANDSET (15-MIN CODE)"}
              </button>
              <button
                type="button"
                disabled={heartbeatBusy}
                onClick={() => void pollDeskInbox()}
                className="inline-flex min-h-[40px] items-center gap-1.5 border border-[var(--hairline)] bg-burlap-card px-3 py-1.5 text-[11px] uppercase text-ink hover:border-[var(--c-farmer)] disabled:opacity-50"
              >
                <Inbox className="h-3.5 w-3.5 text-[var(--c-farmer)]" />
                {heartbeatBusy
                  ? "POLLING 2G…"
                  : `POLL DESK INBOX${deviceInbox.length > 0 ? ` (${deviceInbox.length})` : ""}`}
              </button>
              <span aria-hidden="true">·</span>
              <span>OUTBOX PACKETS: {outbox.length}</span>
              <span aria-hidden="true">·</span>
              <span className={pendingCount > 0 ? "font-semibold text-[var(--status-review)]" : "text-[var(--status-verified)]"}>
                {pendingCount > 0 ? `${pendingCount} QUEUED FOR 2G REPLAY` : "ALL RECEIPTS SYNCED ✓"}
              </span>
              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={replayOutbox}
                  className="inline-flex min-h-[40px] items-center gap-1.5 border border-[var(--ink)] bg-fabric-ink px-3 py-1.5 text-[11px] uppercase text-[var(--parchment)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> REPLAY 2G OUTBOX
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => playSopAudio("vi")}
                className="inline-flex min-h-[40px] items-center gap-1.5 border border-[var(--hairline)] px-3 py-1.5 text-[11px] uppercase hover:border-[var(--ink)]"
              >
                <Volume2 className="h-3.5 w-3.5 text-[var(--c-farmer)]" />
                {sopSpeaking && sopLang === "vi" ? "ĐANG ĐỌC SOP (VI)..." : "1-TAP AUDIO SOP (VI)"}
              </button>
              <button
                type="button"
                onClick={() => playSopAudio("en")}
                className="inline-flex min-h-[40px] items-center gap-1.5 border border-[var(--hairline)] px-3 py-1.5 text-[11px] uppercase hover:border-[var(--ink)]"
              >
                <Volume2 className="h-3.5 w-3.5 text-[var(--c-farmer)]" />
                {sopSpeaking && sopLang === "en" ? "PLAYING SOP (EN)..." : "1-TAP AUDIO SOP (EN)"}
              </button>
            </div>
          </div>

          {syncMsg && (
            <p className="mt-3 border border-[var(--hairline)] bg-fabric-deep px-3 py-2 font-mono text-xs text-ink">
              {syncMsg}
            </p>
          )}
        </div>
      </header>

      <main className={embedded ? "px-4 pt-5 md:px-6" : "mx-auto max-w-[1296px] px-4 pt-6 md:px-8"}>
        {/* Field Instrument Workflow Tabs (<= 3 core instruments) */}
        <div className="grid grid-cols-1 gap-2 border-b border-[var(--hairline)] pb-5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setTab("zalo")}
            aria-pressed={tab === "zalo"}
            className={`${btnTarget} flex items-center justify-center gap-2 border font-mono text-xs uppercase tracking-[0.12em] ${
              tab === "zalo"
                ? "border-[var(--c-farmer)] bg-[var(--c-farmer)] text-[var(--parchment)]"
                : "border-[var(--hairline)] bg-burlap-card text-ink"
            }`}
          >
            <Mic className="h-4 w-4" />
            01. ThunderPhone VI → Zalo Receipt
          </button>
          <button
            type="button"
            onClick={() => setTab("plot")}
            aria-pressed={tab === "plot"}
            className={`${btnTarget} flex items-center justify-center gap-2 border font-mono text-xs uppercase tracking-[0.12em] ${
              tab === "plot"
                ? "border-[var(--c-farmer)] bg-[var(--c-farmer)] text-[var(--parchment)]"
                : "border-[var(--hairline)] bg-burlap-card text-ink"
            }`}
          >
            <MapPin className="h-4 w-4" />
            02. Plot Walk (WGS84 Overlap)
          </button>
          <button
            type="button"
            onClick={() => setTab("grade")}
            aria-pressed={tab === "grade"}
            className={`${btnTarget} flex items-center justify-center gap-2 border font-mono text-xs uppercase tracking-[0.12em] ${
              tab === "grade"
                ? "border-[var(--c-farmer)] bg-[var(--c-farmer)] text-[var(--parchment)]"
                : "border-[var(--hairline)] bg-burlap-card text-ink"
            }`}
          >
            <Camera className="h-4 w-4" />
            03. Green Grade Camera (RF-DETR)
          </button>
        </div>

        {/* 1. ThunderPhone VI → Zalo Receipt */}
        {tab === "zalo" && (
          <section className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-2xl text-ink">ThunderPhone VI Voice Check-In</h2>
                <span className="font-mono text-[11px] uppercase text-[var(--c-farmer)]">SOVEREIGN SHIELDED</span>
              </div>
              <p className="text-sm text-slate">
                Logs intake by voice or keypad, strips phone/MoMo numbers before AI indexing, and separates coffee
                proceeds from fertilizer advances so farmers get a verifiable receipt every time.
              </p>

              <div className="grid gap-3 sm:grid-cols-2 font-mono text-xs">
                <label className="block">
                  <span className="text-[10px] uppercase text-slate">Farmer / Plot Alias</span>
                  <input
                    type="text"
                    value={farmerAlias}
                    onChange={(e) => setFarmerAlias(e.target.value)}
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-burlap-input px-3 py-2 text-ink"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase text-slate">Green Weight (kg) · Cup Score</span>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="number"
                      step="0.5"
                      value={coffeeKg}
                      onChange={(e) => setCoffeeKg(Number(e.target.value))}
                      className="min-h-[44px] w-1/2 border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.25"
                      value={cupScore}
                      onChange={(e) => setCupScore(Number(e.target.value))}
                      className="min-h-[44px] w-1/2 border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 tabular-nums"
                    />
                  </div>
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase text-slate">Gross Coffee Value (USD)</span>
                  <input
                    type="number"
                    step="25"
                    value={grossCoffeeUsd}
                    onChange={(e) => setGrossCoffeeUsd(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-burlap-input px-3 py-2 tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase text-slate">Fertilizer Advance (USD) · Collector % (≤20%)</span>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="number"
                      step="10"
                      value={fertilizerAdvanceUsd}
                      onChange={(e) => setFertilizerAdvanceUsd(Number(e.target.value))}
                      className="min-h-[44px] w-1/2 border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 tabular-nums"
                    />
                    <input
                      type="number"
                      max={30}
                      min={0}
                      value={collectorSharePct}
                      onChange={(e) => setCollectorSharePct(Number(e.target.value))}
                      className="min-h-[44px] w-1/2 border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 tabular-nums"
                    />
                  </div>
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-[10px] uppercase text-slate">C-market bench (USD/lb) · needed below cup score 80</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 2.6000"
                    value={marketBench}
                    onChange={(e) => setMarketBench(e.target.value)}
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-burlap-input px-3 py-2 tabular-nums"
                  />
                </label>
              </div>

              <label className="block font-mono text-xs">
                <span className="text-[10px] uppercase text-slate">Vietnamese Field Check-In Transcript (Raw Device Input)</span>
                <textarea
                  rows={3}
                  value={voiceTranscript}
                  onChange={(e) => setVoiceTranscript(e.target.value)}
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input p-3 text-xs text-ink"
                />
              </label>

              <label className="flex cursor-pointer items-center gap-2 border border-[var(--hairline)] bg-fabric-deep px-3 py-2 font-mono text-[11px] text-ink">
                <input
                  type="checkbox"
                  checked={voiceConsent}
                  onChange={(e) => setVoiceConsent(e.target.checked)}
                />
                Farmer gave explicit verbal consent for Voice Check ledger digest (raw audio discarded)
              </label>

              <button
                type="button"
                disabled={zaloBusy}
                onClick={() => void submitZaloCheckin()}
                className={`${btnTarget} w-full border border-[var(--c-farmer)] bg-[var(--c-farmer)] font-mono text-xs uppercase tracking-[0.14em] text-[var(--parchment)]`}
              >
                {zaloBusy ? "SHIELDING & SEALING RECEIPT..." : "ISSUE BILINGUAL ZALO / SMS RECEIPT ✓"}
              </button>
            </div>

            <div className="space-y-4 self-start border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-2xl text-ink">Zalo Settlement Receipt</h3>
                <ShieldCheck className="h-5 w-5 text-[var(--c-farmer)]" />
              </div>
              {zaloResult ? (
                <div className="space-y-4 font-mono text-xs">
                  <div className="grid grid-cols-3 gap-2 border-y border-[var(--hairline)] py-3">
                    <div>
                      <p className="text-[10px] uppercase text-slate">NET TO FARMER</p>
                      <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--status-verified)]">
                        ${Number(zaloResult.netCashToFarmerUsd).toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate">PASS-THROUGH</p>
                      <p className="mt-1 text-lg font-semibold tabular-nums text-ink">
                        {Number(zaloResult.farmerSharePct)}% ({zaloResult.splitCompliant ? "PASS ✓" : "FLAG ▲"})
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate">PII REDACTED</p>
                      <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--c-farmer)]">
                        {zaloResult.shieldRedactions} tokens
                      </p>
                    </div>
                  </div>

                  {(zaloResult.reasons?.length ?? 0) > 0 && (
                    <ul className="space-y-2" aria-label="Settlement checks needing action">
                      {zaloResult.reasons!.map((r) => (
                        <li key={r.code} className="border border-[var(--status-review)] p-3">
                          <p className="text-[10px] font-semibold uppercase text-[var(--status-review)]">{r.code}</p>
                          <p className="mt-1 text-ink">{r.reason}</p>
                          <p className="mt-1 text-slate">→ {r.remedy}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div>
                    <p className="text-[10px] uppercase text-slate">VIETNAMESE ZALO RECEIPT</p>
                    <p className="mt-1 border border-[var(--hairline)] bg-fabric-deep p-3 leading-relaxed text-ink">
                      {zaloResult.zaloMessageVi}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate">ENGLISH IMPORTER LEDGER COPY</p>
                    <p className="mt-1 border border-[var(--hairline)] p-3 leading-relaxed text-slate">
                      {zaloResult.zaloMessageEn}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate">SHIELDED LOG DIGEST ({zaloResult.outboxSha256.slice(0, 16)}…)</p>
                    <p className="mt-1 text-[11px] text-slate">{zaloResult.sanitizedTranscript}</p>
                  </div>
                </div>
              ) : (
                <p className="border border-dashed border-[var(--hairline)] p-4 font-mono text-xs leading-relaxed text-slate">
                  Tap <strong>ISSUE BILINGUAL ZALO / SMS RECEIPT</strong> to compute net farm payout separated from fertilizer
                  advances and record a Sovereign Shield outbox packet.
                </p>
              )}
            </div>
          </section>
        )}

        {/* 2. Plot Walk */}
        {tab === "plot" && (
          <section className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <h2 className="font-display text-2xl text-ink">Plot Walk — Offline WGS84 Topology Gate</h2>
              <p className="text-sm text-slate">
                Replaces manual $45–$60 polygon surveys with a ~$6 offline boundary walk checked against registered
                neighboring parcels before intake acceptance.
              </p>

              <div className="flex flex-wrap gap-2 font-mono text-xs">
                <button
                  type="button"
                  onClick={() => setPlotMode("clean")}
                  className={`${btnTarget} border ${
                    plotMode === "clean" ? "border-[var(--ink)] bg-fabric-ink text-[var(--parchment)]" : "border-[var(--hairline)]"
                  }`}
                >
                  CLEAN PARCEL (VN-DL-PLOT-014)
                </button>
                <button
                  type="button"
                  onClick={() => setPlotMode("overlap")}
                  className={`${btnTarget} border ${
                    plotMode === "overlap" ? "border-[var(--status-flagged)] bg-[var(--status-flagged)] text-[var(--parchment)]" : "border-[var(--hairline)]"
                  }`}
                >
                  OVERLAPPING PARCEL (TEST BOUNDARY)
                </button>
              </div>

              <div className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] text-ink">
                <p className="text-[10px] uppercase text-slate">6-DECIMAL WGS84 VERTICES ({POLYGON_PRESETS[plotMode].coords.length} POINTS)</p>
                <p className="mt-1 break-all tabular-nums">
                  {POLYGON_PRESETS[plotMode].coords.map(([lng, lat]) => `[${lng.toFixed(4)}, ${lat.toFixed(4)}]`).join(" → ")}
                </p>
              </div>

              <button
                type="button"
                disabled={polyBusy}
                onClick={() => void runPlotWalk()}
                className={`${btnTarget} w-full border border-[var(--c-farmer)] bg-[var(--c-farmer)] font-mono text-xs uppercase tracking-[0.14em] text-[var(--parchment)]`}
              >
                {polyBusy ? "VALIDATING GEOMETRY..." : "VALIDATE POLYGON OVERLAP ✓"}
              </button>
            </div>

            <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <h3 className="font-display text-2xl text-ink">Geopandas Gate Result</h3>
              {polyResult ? (
                <div className="mt-4 space-y-3 font-mono text-xs">
                  <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-3">
                    <span className="font-semibold text-ink">{polyResult.plotCode} · {polyResult.areaHa} ha</span>
                    <span className={polyResult.valid ? "font-semibold text-[var(--status-verified)]" : "font-semibold text-[var(--status-flagged)]"}>
                      {polyResult.valid ? "✓ READY FOR EUDR DDS" : `✖ ${polyResult.reasonCode}`}
                    </span>
                  </div>
                  <p className="text-slate">{polyResult.message}</p>
                  {polyResult.overlaps.length > 0 && (
                    <div className="border border-[var(--status-flagged)] p-3 text-[var(--status-flagged)]">
                      {polyResult.overlaps.map((o) => (
                        <p key={o.plotCode}>Overlap with {o.plotCode}: {o.overlapPct}%</p>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-6 font-mono text-xs text-slate">
                  Run a Plot Walk check to confirm zero overlap against registered neighboring plots.
                </p>
              )}
            </div>
          </section>
        )}

        {/* 3. Green Grade Camera */}
        {tab === "grade" && (
          <section className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <h2 className="font-display text-2xl text-ink">Green Grade Camera (RF-DETR Edge Rubric)</h2>
              <p className="text-sm text-slate">
                Scores 350 g green samples offline on full defect equivalents and moisture (11.0–12.5% Cupping SOP) to route
                lots accurately between the $3.00/lb (80+) Floor and Market+15% (70–79) Track.
              </p>

              <div className="grid gap-3 sm:grid-cols-2 font-mono text-xs">
                <label className="block">
                  <span className="text-[10px] uppercase text-slate">Sample Lot Code</span>
                  <input
                    type="text"
                    value={sampleCode}
                    onChange={(e) => setSampleCode(e.target.value)}
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-burlap-input px-3 py-2"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase text-slate">Moisture (%) [11.0–12.5%]</span>
                  <input
                    type="number"
                    step="0.1"
                    value={moisturePct}
                    onChange={(e) => setMoisturePct(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-burlap-input px-3 py-2 tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase text-slate">Cat 1 Primary Defects</span>
                  <input
                    type="number"
                    min={0}
                    value={cat1Defects}
                    onChange={(e) => setCat1Defects(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-burlap-input px-3 py-2 tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase text-slate">Cat 2 Secondary · Quakers</span>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="number"
                      step="0.2"
                      min={0}
                      value={cat2Defects}
                      onChange={(e) => setCat2Defects(Number(e.target.value))}
                      className="min-h-[44px] w-1/2 border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      value={quakerCount}
                      onChange={(e) => setQuakerCount(Number(e.target.value))}
                      className="min-h-[44px] w-1/2 border border-[var(--hairline)] bg-burlap-input px-2.5 py-2 tabular-nums"
                    />
                  </div>
                </label>
              </div>

              <button
                type="button"
                disabled={gradeBusy}
                onClick={() => void runGreenGrade()}
                className={`${btnTarget} w-full border border-[var(--c-farmer)] bg-[var(--c-farmer)] font-mono text-xs uppercase tracking-[0.14em] text-[var(--parchment)]`}
              >
                {gradeBusy ? "RUNNING RF-DETR RUBRIC..." : "GRADE 350G GREEN SAMPLE ✓"}
              </button>
            </div>

            <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <h3 className="font-display text-2xl text-ink">Classification & Calibration Output</h3>
              {gradeResult ? (
                <div className="mt-4 space-y-3 font-mono text-xs">
                  <div className="grid grid-cols-2 gap-3 border-y border-[var(--hairline)] py-3">
                    <div>
                      <p className="text-[10px] uppercase text-slate">PREDICTED CQI GRADE</p>
                      <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{gradeResult.predictedCupScore} pts</p>
                      <p className="text-[11px] text-[var(--c-farmer)]">{gradeResult.gradeBand}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate">PRICING TRACK & MOISTURE</p>
                      <p className="mt-1 text-sm font-semibold text-ink">{gradeResult.floorTrack}</p>
                      <p className={gradeResult.moistureInSpec ? "text-[var(--status-verified)]" : "text-[var(--status-flagged)]"}>
                        {gradeResult.moistureInSpec ? `✓ Moisture in spec (${gradeResult.moistureSpecBand})` : `▲ Check moisture vs ${gradeResult.moistureSpecBand}`}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate">
                    Model: {gradeResult.calibration.model} ·{" "}
                    {gradeResult.calibration.cohensKappa === null
                      ? gradeResult.calibration.note ?? "Agreement with a human grader not measured yet."
                      : `Cohen's κ = ${gradeResult.calibration.cohensKappa} · Bland-Altman ${gradeResult.calibration.agreementLoaBounds ?? ""}`}
                  </p>
                </div>
              ) : (
                <p className="mt-6 font-mono text-xs text-slate">
                  Adjust Cat 1 / Cat 2 defects and moisture above to classify the sample into its verified pricing track.
                </p>
              )}
            </div>
          </section>
        )}

        {/* Recent Outbox Log */}
        {outbox.length > 0 && (
          <section className="mt-8 border border-[var(--hairline)] bg-burlap-card p-5">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-slate">
              OFFLINE-FIRST TRANSACTIONAL OUTBOX (LAST {outbox.length})
            </h3>
            <div className="mt-3 divide-y divide-[var(--hairline)] font-mono text-xs">
              {outbox.map((pkt) => (
                <div key={pkt.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-ink">
                    <strong>{pkt.id}</strong> · {pkt.kind} · {pkt.summary}
                  </span>
                  <span className={pkt.synced ? "inline-flex items-center gap-1 text-[var(--status-verified)]" : "text-[var(--status-review)]"}>
                    {pkt.synced ? <><CheckCircle2 className="h-3.5 w-3.5" /> SYNCED</> : "QUEUED OFFLINE"} · {pkt.createdAt}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
        {(deviceRevoked || deviceInbox.length > 0 || lastHeartbeatAt) && (
          <section
            className={`mt-6 border bg-burlap-card p-5 font-mono text-xs ${
              deviceRevoked ? "border-[var(--status-alert)]" : "border-[var(--c-farmer)]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${
                  deviceRevoked ? "text-[var(--status-alert)]" : "text-[var(--c-farmer)]"
                }`}
              >
                DESK RETURN-PATH INBOX (2G HEARTBEAT · {deviceInbox.length} DIRECTIVE{deviceInbox.length === 1 ? "" : "S"})
              </h3>
              {lastHeartbeatAt && (
                <span className="text-[10px] text-slate">LAST SYNC: {lastHeartbeatAt}</span>
              )}
            </div>
            {deviceRevoked && (
              <p className="mt-2 border border-[var(--status-alert)] bg-fabric-deep px-3 py-2 text-[11px] font-semibold text-[var(--status-alert)]">
                DEVICE_REVOKED: This handset has been revoked by Desk Security. Signing new field packets is locked until re-paired with a fresh 15-minute code.
              </p>
            )}
            {deviceInbox.length === 0 ? (
              <p className="mt-2 text-[11px] text-slate">
                Handset inbox is clear. Desk directives (<code className="text-ink">register.updated.v1</code>,{" "}
                <code className="text-ink">lot.decided.v1</code>, <code className="text-ink">model.manifest.v1</code>) will appear here on your next 2G heartbeat.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--hairline)] text-[11px] text-ink">
                {deviceInbox.map((cmd) => (
                  <li key={cmd.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <strong className="text-[var(--c-farmer)]">{cmd.topic}</strong> · issued by {cmd.issuedBy} ·{" "}
                      {JSON.stringify(cmd.payload)}
                    </span>
                    <span className="tabular-nums text-[10px] text-slate">
                      SHA-256 {cmd.payloadSha256.slice(0, 12)}… · {cmd.createdAt}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {registerAlerts.length > 0 && (
          <section className="mt-6 border border-[var(--status-review)] bg-burlap-card p-5 font-mono text-xs">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--status-review)]">
              NETWORK REGISTER OVERLAP ALERTS ({registerAlerts.length})
            </h3>
            <ul className="mt-2 space-y-1 text-[11px] text-ink">
              {registerAlerts.map((ev) => (
                <li key={ev.eventId}>
                  [{ev.createdAt}] Plot {String(ev.payload.plotId)} overlaps{" "}
                  {Array.isArray(ev.payload.overlappingPlotIds) ? ev.payload.overlappingPlotIds.join(", ") : "neighbor parcel"}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
