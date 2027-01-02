import { deskFetch, readDesk, type DeskProblem } from "@/lib/deskServer";
import { enqueueOutboxMutation, forceSyncOutbox, getOutboxSnapshot, subscribeOutbox, type OutboxEntityType } from "@/lib/syncOutbox";
import { DeskProblemNotice, SampleNotice } from "@/components/shared/SampleNotice";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Camera, CheckCircle2, Inbox, MapPin, Mic, RefreshCw, ShieldCheck, Volume2, Wifi, WifiOff } from "lucide-react";
import FieldPairingDrawer from "@/components/field-pairing/FieldPairingDrawer";
import { POLYGON_PRESETS, REGISTERED_NEIGHBOR_BBOXES } from "@/components/steward/StewardData";
import { supabase } from "@/lib/supabase";
import { DESK_BADGES } from "@/lib/auctumBrandAssets";
import { GUIDES } from "@/lib/guides";

type FleetSummary = { handsets: number; records: number; waiting: number; lastSyncAt: string | null };

type FieldTab = "plot" | "zalo" | "grade";

/** Records this desk makes, as they appear in the outbox every desk shares. */
const DESK_KINDS: OutboxEntityType[] = ["collector_receipt", "plot_check", "green_grade"];
const STATUS_TEXT = {
  pending: "ON THIS DEVICE",
  retrying: "ON THIS DEVICE · WILL RETRY",
  failed: "ON THIS DEVICE · WILL RETRY",
  dead_letter: "HELD · NOT SAVED",
  synced: "SAVED TO YOUR ACCOUNT",
  sample: "SAMPLE · NOT SAVED",
} as const;

const SAMPLE_ALIAS = "Household Plot #14 (Cư M'gar)";
const SAMPLE_CODE = "VN-DL-350G-01";

export default function CollectorDesk({ embedded = false }: { embedded?: boolean } = {}) {
  const [outdoorMode, setOutdoorMode] = useState(true);
  const [tab, setTab] = useState<FieldTab>("zalo");
  const shared = useSyncExternalStore(subscribeOutbox, getOutboxSnapshot, getOutboxSnapshot);
  const outbox = shared.mutations.filter((m) => DESK_KINDS.includes(m.entityType)).slice(0, 12);
  const pendingCount = shared.mutations.filter((m) => DESK_KINDS.includes(m.entityType) && ["pending", "retrying", "failed"].includes(m.status)).length;
  const [problem, setProblem] = useState<DeskProblem | null>(null);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [sopLang, setSopLang] = useState<"vi" | "en">("vi");
  const [sopSpeaking, setSopSpeaking] = useState(false);

  // Paired AUCTUM Field handsets (Supabase field_devices) & Network Register outbox alerts (/v1)
  const [fleet, setFleet] = useState<FleetSummary | null>(null);
  const [fleetBusy, setFleetBusy] = useState(false);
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
    overlaps: string[];
  } | null>(null);

  // 2. ThunderPhone VI Voice Check-in & Zalo Receipt state
  const [farmerAlias, setFarmerAlias] = useState(SAMPLE_ALIAS);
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
  const [sampleCode, setSampleCode] = useState(SAMPLE_CODE);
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

  useEffect(() => {
    let alive = true;
    deskFetch("/v1/outbox?topic=register.updated.v1")
      .then((r) => r.json())
      .then((j) => {
        if (alive && Array.isArray(j.events)) setRegisterAlerts(j.events);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const loadFleet = async () => {
    setFleetBusy(true);
    try {
      const { data, error } = await supabase.rpc("my_field_fleet");
      if (error || !data) {
        setFleet(null);
        return;
      }
      const devices = ((data as { devices?: Array<Record<string, unknown>> }).devices ?? []).filter((d) => !d.revokedAt);
      const syncs = devices.map((d) => d.lastHeartbeatAt).filter((t): t is string => typeof t === "string").sort();
      setFleet({
        handsets: devices.length,
        records: devices.reduce((n, d) => n + Number(d.packetCount ?? 0), 0),
        waiting: devices.reduce((n, d) => n + Number(d.outboxPendingCount ?? 0), 0),
        lastSyncAt: syncs.length ? syncs[syncs.length - 1] : null,
      });
    } finally {
      setFleetBusy(false);
    }
  };

  useEffect(() => {
    void loadFleet();
  }, []);

  const saveOutbox = async () => {
    const { synced, error } = await forceSyncOutbox();
    setSyncMsg(error ? error : `Saved ${synced} record(s) to your account.`);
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
      const res = await deskFetch("/api/steward/validate-polygon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plotCode: preset.plotCode,
          coords: preset.coords,
          existingPolygons: REGISTERED_NEIGHBOR_BBOXES,
        }),
      });
      const { data, problem: p } = await readDesk<NonNullable<typeof polyResult>>(res);
      setProblem(p);
      setPolyResult(data);
      if (!data) return;
      enqueueOutboxMutation({
        entityType: "plot_check",
        lotCode: data.plotCode,
        summary: `${data.plotCode} (${data.areaHa} ha): ${data.reasonCode}`,
        payload: { plotCode: data.plotCode, areaHa: data.areaHa, valid: data.valid, reasonCode: data.reasonCode, overlaps: data.overlaps },
        sample: true, // both plots on this tab are presets
      });
    } finally {
      setPolyBusy(false);
    }
  };

  const submitZaloCheckin = async () => {
    setZaloBusy(true);
    try {
      const res = await deskFetch("/api/collector/zalo-receipt", {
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
      const { data, problem: p } = await readDesk<NonNullable<typeof zaloResult>>(res);
      setProblem(p);
      setZaloResult(data);
      if (!data) return;
      // The farmer's name stays on the receipt. The saved record holds the receipt number and the amounts.
      enqueueOutboxMutation({
        entityType: "collector_receipt",
        lotCode: data.receiptId,
        summary: `${data.receiptId}: $${Number(data.netCashToFarmerUsd).toFixed(2)} net to farmer (${Number(data.farmerSharePct)}% share)`,
        payload: {
          receiptId: data.receiptId,
          netGrams: data.netGrams,
          cupScore,
          netCashToFarmerUsd: data.netCashToFarmerUsd,
          collectorFeeUsd: data.collectorFeeUsd,
          farmerSharePct: data.farmerSharePct,
          compliant: data.splitCompliant,
          checks: (data.reasons ?? []).map((r) => r.code),
          ...(voiceConsent ? { transcript: data.sanitizedTranscript } : {}),
        },
        sample: farmerAlias === SAMPLE_ALIAS,
      });
    } finally {
      setZaloBusy(false);
    }
  };

  const runGreenGrade = async () => {
    setGradeBusy(true);
    try {
      const res = await deskFetch("/api/collector/green-grade", {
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
      const { data, problem: p } = await readDesk<NonNullable<typeof gradeResult>>(res);
      setProblem(p);
      setGradeResult(data);
      if (!data) return;
      enqueueOutboxMutation({
        entityType: "green_grade",
        lotCode: data.sampleCode,
        summary: `${data.sampleCode}: ${data.gradeBand}, estimated ${data.predictedCupScore} points`,
        payload: { sampleCode: data.sampleCode, cat1Defects, cat2Defects, quakerCount, moisturePct, gradeBand: data.gradeBand, estimatedCupScore: data.predictedCupScore },
        sample: sampleCode === SAMPLE_CODE,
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
                Work out what a farmer is paid, check that the farmer keeps{" "}
                <strong className="text-ink">at least 80%</strong>, and look for overlapping plots before you accept the coffee. It works without a connection.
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
              <span
                role="status"
                className={`${btnTarget} inline-flex items-center gap-1.5 border border-[var(--hairline)] uppercase tracking-[0.12em] sm:whitespace-nowrap ${
                  shared.online ? "bg-burlap-card text-ink" : "bg-[var(--status-review)] text-[var(--parchment)]"
                }`}
              >
                {shared.online ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                {shared.online ? "ONLINE" : "OFFLINE · RECORDS STAY HERE"}
              </span>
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
                disabled={fleetBusy}
                onClick={() => void loadFleet()}
                className="inline-flex min-h-[40px] items-center gap-1.5 border border-[var(--hairline)] bg-burlap-card px-3 py-1.5 text-[11px] uppercase text-ink hover:border-[var(--c-farmer)] disabled:opacity-50"
              >
                <Inbox className="h-3.5 w-3.5 text-[var(--c-farmer)]" />
                {fleetBusy
                  ? "CHECKING HANDSETS…"
                  : fleet === null
                    ? "SIGN IN TO SEE HANDSETS"
                    : fleet.handsets === 0
                      ? "NO HANDSETS PAIRED YET"
                      : `${fleet.handsets} HANDSET${fleet.handsets === 1 ? "" : "S"} · ${fleet.records} RECORDS RECEIVED${fleet.waiting ? ` · ${fleet.waiting} WAITING ON PHONES` : ""}${fleet.lastSyncAt ? ` · LAST SYNC ${new Date(fleet.lastSyncAt).toLocaleString()}` : ""}`}
              </button>
              <span aria-hidden="true">·</span>
              <span>RECORDS FROM THIS DESK: {outbox.length}</span>
              <span aria-hidden="true">·</span>
              <span className={pendingCount > 0 ? "font-semibold text-[var(--status-review)]" : "text-[var(--status-verified)]"}>
                {pendingCount > 0 ? `${pendingCount} WAITING ON THIS DEVICE` : "NOTHING WAITING"}
              </span>
              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => void saveOutbox()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 border border-[var(--ink)] bg-fabric-ink px-3 py-1.5 text-[11px] uppercase text-[var(--parchment)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> SAVE TO MY ACCOUNT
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
        <div className="mb-5 space-y-3">
          <SampleNotice>
            The forms start with an invented farmer, plot and sample so you can try the desk. Change the alias or the sample code
            to your own and the record is yours. The three checks run on your device. This desk writes the receipt text; it does not
            send Zalo or SMS messages.
          </SampleNotice>
          <DeskProblemNotice problem={problem} onClose={() => setProblem(null)} />
        </div>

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
            01. Check-in → Receipt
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
            02. Plot Overlap Check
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
            03. Green Grade by Count
          </button>
        </div>

        {/* 1. ThunderPhone VI → Zalo Receipt */}
        {tab === "zalo" && (
          <section className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-2xl text-ink">Farmer Check-In</h2>
                <span className="font-mono text-[11px] uppercase text-[var(--c-farmer)]">PHONE AND ACCOUNT NUMBERS REMOVED</span>
              </div>
              <p className="text-sm text-slate">
                Type or paste the check-in. The desk removes phone and wallet numbers, separates coffee money from fertilizer
                advances, and writes the receipt in Vietnamese and English.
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
                <span className="text-[10px] uppercase text-slate">Check-in notes (typed or pasted)</span>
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
                The farmer agreed that these notes, without phone and account numbers, are kept with the record
              </label>

              <button
                type="button"
                disabled={zaloBusy}
                onClick={() => void submitZaloCheckin()}
                className={`${btnTarget} w-full border border-[var(--c-farmer)] bg-[var(--c-farmer)] font-mono text-xs uppercase tracking-[0.14em] text-[var(--parchment)]`}
              >
                {zaloBusy ? "WRITING RECEIPT..." : "WRITE THE TWO-LANGUAGE RECEIPT ✓"}
              </button>
            </div>

            <div className="space-y-4 self-start border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-2xl text-ink">Settlement Receipt</h3>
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
                    <p className="text-[10px] uppercase text-slate">VIETNAMESE RECEIPT · COPY INTO ZALO OR SMS</p>
                    <p className="mt-1 border border-[var(--hairline)] bg-fabric-deep p-3 leading-relaxed text-ink">
                      {zaloResult.zaloMessageVi}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate">ENGLISH COPY</p>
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
                  Tap <strong>WRITE THE TWO-LANGUAGE RECEIPT</strong> to work out what the farmer is paid after the fertilizer
                  advance. The receipt appears here.
                </p>
              )}
            </div>
          </section>
        )}

        {/* 2. Plot Walk */}
        {tab === "plot" && (
          <section className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <h2 className="font-display text-2xl text-ink">Plot Overlap Check</h2>
              <p className="text-sm text-slate">
                Compares a plot with two sample neighbors by drawing a box around each. It catches possible overlaps; it is not a
                survey. Walk a real plot with the AUCTUM Field app.
              </p>

              <div className="flex flex-wrap gap-2 font-mono text-xs">
                <button
                  type="button"
                  onClick={() => setPlotMode("clean")}
                  className={`${btnTarget} border ${
                    plotMode === "clean" ? "border-[var(--ink)] bg-fabric-ink text-[var(--parchment)]" : "border-[var(--hairline)]"
                  }`}
                >
                  CLEAN SAMPLE (VN-DL-PLOT-088)
                </button>
                <button
                  type="button"
                  onClick={() => setPlotMode("overlap")}
                  className={`${btnTarget} border ${
                    plotMode === "overlap" ? "border-[var(--status-flagged)] bg-[var(--status-flagged)] text-[var(--parchment)]" : "border-[var(--hairline)]"
                  }`}
                >
                  OVERLAPPING SAMPLE (VN-DL-PLOT-014)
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
              <h3 className="font-display text-2xl text-ink">Overlap Result</h3>
              {polyResult ? (
                <div className="mt-4 space-y-3 font-mono text-xs">
                  <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-3">
                    <span className="font-semibold text-ink">{polyResult.plotCode} · {polyResult.areaHa} ha</span>
                    <span className={polyResult.valid ? "font-semibold text-[var(--status-verified)]" : "font-semibold text-[var(--status-flagged)]"}>
                      {polyResult.valid ? "✓ NO OVERLAP FOUND" : `✖ ${polyResult.reasonCode}`}
                    </span>
                  </div>
                  <p className="text-slate">{polyResult.message}</p>
                  {polyResult.overlaps.length > 0 && (
                    <div className="border border-[var(--status-flagged)] p-3 text-[var(--status-flagged)]">
                      {polyResult.overlaps.map((o) => (
                        <p key={o}>Possible overlap with {o}</p>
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
              <h2 className="font-display text-2xl text-ink">Green Grade by Count</h2>
              <p className="text-sm text-slate">
                Enter the defects you counted in a 350 g sample. A fixed rule estimates the grade and the price track. No camera is used,
                and a cupping decides the real score.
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
                {gradeBusy ? "GRADING..." : "GRADE 350G GREEN SAMPLE ✓"}
              </button>
            </div>

            <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <h3 className="font-display text-2xl text-ink">Estimated Grade</h3>
              {gradeResult ? (
                <div className="mt-4 space-y-3 font-mono text-xs">
                  <div className="grid grid-cols-2 gap-3 border-y border-[var(--hairline)] py-3">
                    <div>
                      <p className="text-[10px] uppercase text-slate">ESTIMATED CUP SCORE</p>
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
                    Method: {gradeResult.calibration.model} ·{" "}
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
              RECORDS FROM THIS DESK (LAST {outbox.length})
            </h3>
            <div className="mt-3 divide-y divide-[var(--hairline)] font-mono text-xs">
              {outbox.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-ink">
                    {m.entityType.replaceAll("_", " ").toUpperCase()} · {m.summary}
                  </span>
                  <span className={m.status === "synced" ? "inline-flex items-center gap-1 text-[var(--status-verified)]" : "text-[var(--status-review)]"}>
                    {m.status === "synced" && <CheckCircle2 className="h-3.5 w-3.5" />} {STATUS_TEXT[m.status]} · {new Date(m.createdAtIso).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
        {registerAlerts.length > 0 && (
          <section className="mt-6 border border-[var(--status-review)] bg-burlap-card p-5 font-mono text-xs">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--status-review)]">
              PLOT OVERLAP ALERTS ({registerAlerts.length})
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
