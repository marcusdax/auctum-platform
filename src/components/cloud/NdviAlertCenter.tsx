import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bell, BellRing, CheckCircle2, RefreshCw, Satellite, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth";
import {
  getSavedFcmToken,
  mirrorNdviAlertToFirestore,
  registerNdviPushAlerts,
  triggerLocalBrowserNdviNotification,
  type NdviAlertPayload,
} from "@/lib/fcmAlerts";
import { recordOfflineAudit } from "@/lib/backgroundAuditWorker";

interface MonitoredPlot {
  plotCode: string;
  farmName: string;
  corridor: string;
  cultivar: string;
  hectares: number;
  baselineNdvi: number;
  currentNdvi: number;
  currentNdwi: number;
}

const DEFAULT_PLOTS: MonitoredPlot[] = [
  {
    plotCode: "COL-HUI-P01",
    farmName: "Finca El Mirador · Huila",
    corridor: "COL → EU/CH",
    cultivar: "Pink Bourbon",
    hectares: 2.8,
    baselineNdvi: 0.79,
    currentNdvi: 0.76,
    currentNdwi: 0.31,
  },
  {
    plotCode: "VNM-DLT-P04",
    farmName: "Cau Dat Highland · Da Lat",
    corridor: "VNM → EU/DE",
    cultivar: "Catimor / Typica",
    hectares: 4.1,
    baselineNdvi: 0.75,
    currentNdvi: 0.61,
    currentNdwi: 0.14,
  },
  {
    plotCode: "BRA-SUL-P07",
    farmName: "Fazenda Serra Alta · Minas",
    corridor: "BRA → US/IT",
    cultivar: "Yellow Bourbon",
    hectares: 6.4,
    baselineNdvi: 0.74,
    currentNdvi: 0.71,
    currentNdwi: 0.27,
  },
  {
    plotCode: "ETH-YRG-P02",
    farmName: "Worka Sakaro · Gedeb",
    corridor: "ETH → EU/US",
    cultivar: "Heirloom 74110",
    hectares: 1.9,
    baselineNdvi: 0.81,
    currentNdvi: 0.64,
    currentNdwi: 0.18,
  },
];

export default function NdviAlertCenter() {
  const { firebaseUser, getIdToken, signInWithGoogle } = useAuth();
  const [plots, setPlots] = useState<MonitoredPlot[]>(DEFAULT_PLOTS);
  const [threshold, setThreshold] = useState<number>(0.08);
  const [fcmEnabled, setFcmEnabled] = useState<boolean>(() => Boolean(getSavedFcmToken()));
  const [fcmStatusMsg, setFcmStatusMsg] = useState<string | null>(null);
  const [fcmBusy, setFcmBusy] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [scanSummary, setScanSummary] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<NdviAlertPayload[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAlerts = useCallback(async () => {
    setLoadingAlerts(true);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/alerts/ndvi", { headers });
      if (res.ok) {
        const json = (await res.json()) as { alerts?: NdviAlertPayload[] };
        setAlerts(json.alerts ?? []);
      }
    } finally {
      setLoadingAlerts(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/alerts/ndvi", { headers }).catch(() => null);
      if (res?.ok && active) {
        const json = (await res.json()) as { alerts?: NdviAlertPayload[] };
        setAlerts(json.alerts ?? []);
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser, getIdToken]);

  const handleEnableFcm = async () => {
    setFcmBusy(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      const result = await registerNdviPushAlerts({
        idToken,
        ndviDropThreshold: threshold,
      });
      setFcmEnabled(result.enabled);
      setFcmStatusMsg(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to enable FCM push alerts.");
    } finally {
      setFcmBusy(false);
    }
  };

  const evaluatePlots = async (targetPlots: MonitoredPlot[]) => {
    setScanning(true);
    setError(null);
    setScanSummary(null);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch("/api/alerts/ndvi/evaluate", {
        method: "POST",
        headers,
        body: JSON.stringify({
          threshold,
          plots: targetPlots,
        }),
      });
      const json = (await res.json()) as {
        evaluatedPlots?: number;
        triggeredAlerts?: NdviAlertPayload[];
        fcmAttempted?: number;
        fcmDelivered?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "NDVI evaluation failed.");

      const triggered = json.triggeredAlerts ?? [];
      if (triggered.length > 0) {
        setAlerts((prev) => [...triggered, ...prev.filter((p) => !triggered.some((t) => t.id === p.id))]);
        for (const a of triggered) {
          triggerLocalBrowserNdviNotification(a);
          if (firebaseUser?.uid) {
            void mirrorNdviAlertToFirestore(firebaseUser.uid, a);
          }
          recordOfflineAudit({
            toolSlug: "sentinel-ndvi-fcm",
            actionType: `NDVI_ALERT_${a.severity}`,
            summary: `${a.plotCode} (${a.farmName}) NDVI delta ${a.ndviDelta.toFixed(2)} — ${a.diagnosis.slice(0, 140)}`,
            payload: {
              plotCode: a.plotCode,
              baselineNdvi: a.baselineNdvi,
              currentNdvi: a.currentNdvi,
              ndviDelta: a.ndviDelta,
              severity: a.severity,
            },
          });
        }
      }

      setScanSummary(
        `Scanned ${json.evaluatedPlots ?? targetPlots.length} plots at −${threshold.toFixed(2)} threshold · ${triggered.length} drop alert(s) persisted to Cloud SQL` +
          (json.fcmAttempted ? ` · FCM Push: ${json.fcmDelivered ?? 0}/${json.fcmAttempted} delivered` : "")
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sentinel-2 NDVI evaluation failed.");
    } finally {
      setScanning(false);
    }
  };

  const handleSimulateRustDrop = () => {
    const stressed = plots.map((p, idx) =>
      idx === 0
        ? {
            ...p,
            currentNdvi: Number(Math.max(0.41, p.baselineNdvi - 0.17).toFixed(2)),
            currentNdwi: 0.11,
          }
        : p
    );
    setPlots(stressed);
    void evaluatePlots(stressed);
  };

  const handleAcknowledge = async (alertId: number | string) => {
    const token = await getIdToken();
    if (!token) {
      setError("Sign in with Google to acknowledge alerts on your Cloud SQL ledger.");
      return;
    }
    const res = await fetch(`/api/alerts/ndvi/${alertId}/ack`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setAlerts((prev) =>
        prev.map((a) => (String(a.id) === String(alertId) ? { ...a, acknowledged: true } : a))
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & FCM Registration Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hairline)] pb-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            CANOPY WATCH · SENTINEL-2 2019→PRESENT &amp; 31 DEC 2020 CUTOFF
          </p>
          <h2 className="mt-1 font-display text-2xl text-ink">
            Automated NDVI Crop-Health Drop Alert Center
          </h2>
          <p className="mt-1 text-xs text-slate">
            Monitors registered WGS84 coffee parcels against multi-year Sentinel-2 baselines (2019→present) with strict enforcement of the EUDR 31 Dec 2020 deforestation cutoff.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 2σ Seasonal Shade-Pruning Ribbon */}
          <div className="border border-[var(--status-review)] bg-[var(--status-review)]/10 px-3 py-1.5 font-mono text-[10px] text-ink">
            <strong className="uppercase text-[var(--status-review)]">2σ Shade-Pruning Ribbon:</strong> Isolates benign agroforestry maintenance from forest clearing (review queue only — never auto-holds).
          </div>
          <label className="inline-flex items-center gap-2 border border-[var(--hairline)] bg-burlap-card px-2.5 py-1.5 font-mono text-[10px] text-ink">
            <span>DROP THRESHOLD:</span>
            <select
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="bg-burlap-input px-1.5 py-0.5 font-semibold text-oxblood focus:outline-none"
            >
              <option value={0.05}>−0.05 (High Sensitivity)</option>
              <option value={0.08}>−0.08 (Standard)</option>
              <option value={0.12}>−0.12 (Moderate)</option>
              <option value={0.15}>−0.15 (Severe Only)</option>
            </select>
          </label>

          <button
            type="button"
            disabled={fcmBusy}
            onClick={() => void handleEnableFcm()}
            className={`inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] ${
              fcmEnabled
                ? "border-[#1F5B3C] bg-[#1F5B3C]/10 text-[#1F5B3C]"
                : "border-[var(--ink)] bg-fabric-ink text-[var(--parchment)]"
            }`}
          >
            {fcmEnabled ? <BellRing size={12} /> : <Bell size={12} />}
            {fcmBusy ? "REGISTERING…" : fcmEnabled ? "FCM PUSH ARMED" : "ENABLE FCM PUSH ALERTS"}
          </button>
        </div>
      </div>

      {fcmStatusMsg && <p className="font-mono text-[11px] text-[#1F5B3C]">{fcmStatusMsg}</p>}
      {scanSummary && <p className="font-mono text-[11px] text-ink">{scanSummary}</p>}
      {error && <p className="font-mono text-[11px] text-oxblood">{error}</p>}

      {!firebaseUser && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--hairline)] bg-fabric-deep px-4 py-3 text-xs">
          <span className="text-slate">
            Sign in with Google to bind your device FCM push token to your personal Cloud SQL &amp; Firestore farm plots. You can still run live Sentinel-2 evaluations below.
          </span>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="border border-[var(--oxblood)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood"
          >
            SIGN IN WITH GOOGLE
          </button>
        </div>
      )}

      {/* Main Split: Left Registered Plots Telemetry, Right Triggered Alert Ledger */}
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        {/* Registered Plots */}
        <div className="border border-[var(--hairline)] bg-burlap-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
            <div>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                <Satellite size={12} className="text-oxblood" />
                MONITORED PLOTS · SENTINEL-2 NDVI / NDWI TELEMETRY
              </span>
              <p className="font-mono text-[9px] text-slate">
                DEFAULT SAMPLE REFERENCE PARCELS (EXCLUDED FROM PUBLIC LOG · RULE I-4)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={scanning}
                onClick={() => void evaluatePlots(plots)}
                className="inline-flex items-center gap-1 border border-[var(--oxblood)] bg-[var(--oxblood)] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--parchment)] disabled:opacity-45"
              >
                <RefreshCw size={10} className={scanning ? "animate-spin" : ""} />
                {scanning ? "SCANNING…" : "RUN SENTINEL-2 SCAN"}
              </button>
              <button
                type="button"
                disabled={scanning}
                onClick={handleSimulateRustDrop}
                className="inline-flex items-center gap-1 border border-[var(--ink)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:bg-fabric-ink hover:text-[var(--parchment)] disabled:opacity-45"
              >
                <ShieldAlert size={10} /> SIMULATE DROP (−0.17)
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {plots.map((p, idx) => {
              const delta = Number((p.currentNdvi - p.baselineNdvi).toFixed(2));
              const isCritical = delta <= -0.15 || p.currentNdwi < 0.1;
              const isWarning = !isCritical && (delta <= -threshold || p.currentNdwi < 0.15);
              const color = isCritical ? "#8C2F22" : isWarning ? "#8A5A12" : "#1F5B3C";
              const statusLabel = isCritical ? "✖ CRITICAL DROP" : isWarning ? "▲ WATCH" : "● NOMINAL";

              return (
                <div key={p.plotCode} className="border border-[var(--hairline)] bg-fabric-deep p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">
                        {p.plotCode} · {p.corridor}
                      </span>
                      <h3 className="text-sm font-medium text-ink">
                        {p.farmName} <span className="text-xs text-slate">({p.cultivar}, {p.hectares} ha)</span>
                      </h3>
                    </div>
                    <span
                      className="border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.12em]"
                      style={{ borderColor: color, color }}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                    <div>
                      <span className="block text-[9px] text-slate">BASELINE NDVI</span>
                      <strong>{p.baselineNdvi.toFixed(2)}</strong>
                    </div>
                    <div>
                      <span className="block text-[9px] text-slate">CURRENT NDVI (Δ)</span>
                      <strong style={{ color }}>
                        {p.currentNdvi.toFixed(2)} ({delta >= 0 ? `+${delta.toFixed(2)}` : delta.toFixed(2)})
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9px] text-slate">MOISTURE NDWI</span>
                      <strong style={{ color: p.currentNdwi < 0.15 ? "#8C2F22" : "#17231D" }}>
                        {p.currentNdwi.toFixed(2)}
                      </strong>
                    </div>
                  </div>

                  {/* Interactive slider to test live threshold sensitivity */}
                  <label className="mt-2.5 block">
                    <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                      ADJUST CURRENT NDVI READING (LIVE TEST):
                    </span>
                    <input
                      type="range"
                      min={0.35}
                      max={0.85}
                      step={0.01}
                      value={p.currentNdvi}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setPlots((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, currentNdvi: val } : item))
                        );
                      }}
                      className="mt-1 w-full accent-[var(--oxblood)]"
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </div>

        {/* Persisted NDVI Alerts & Agronomy Triage */}
        <div className="border border-[var(--hairline)] bg-fabric-deep p-5">
          <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-3">
            <h3 className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              <AlertTriangle size={12} className="text-oxblood" />
              PERSISTED NDVI DROP ALERTS (CLOUD SQL + FCM)
            </h3>
            <button
              type="button"
              onClick={() => void fetchAlerts()}
              className="font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood underline"
            >
              {loadingAlerts ? "LOADING…" : "REFRESH"}
            </button>
          </div>

          {alerts.length === 0 ? (
            <p className="mt-4 text-xs leading-relaxed text-slate">
              No NDVI drop alerts triggered yet. Click <strong>RUN SENTINEL-2 SCAN</strong> or <strong>SIMULATE DROP</strong> on the left to test Gemini agronomy triage and FCM alert persistence.
            </p>
          ) : (
            <ul className="mt-4 max-h-[520px] space-y-3 overflow-y-auto">
              {alerts.map((a) => {
                const isCrit = a.severity === "CRITICAL";
                return (
                  <li
                    key={`${a.id}-${a.plotCode}`}
                    className="border border-[var(--hairline)] bg-burlap-card p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                      <span
                        className="font-semibold uppercase tracking-[0.12em]"
                        style={{ color: isCrit ? "#8C2F22" : "#8A5A12" }}
                      >
                        {isCrit ? "✖ CRITICAL" : "▲ WARNING"} · {a.plotCode} · Δ {Number(a.ndviDelta).toFixed(2)}
                      </span>
                      <span className="text-slate">
                        {a.fcmDelivered ? "FCM PUSH SENT" : "LEDGER LOGGED"}
                      </span>
                    </div>
                    <p className="mt-1 font-medium text-ink">
                      {a.farmName} · NDVI {Number(a.baselineNdvi).toFixed(2)} → {Number(a.currentNdvi).toFixed(2)} · NDWI{" "}
                      {Number(a.currentNdwi).toFixed(2)}
                    </p>
                    <p className="mt-1.5 leading-relaxed text-slate">{a.diagnosis}</p>
                    <div className="mt-2.5 flex items-center justify-between border-t border-[var(--hairline)] pt-2 font-mono text-[10px]">
                      <span className="text-slate">
                        {a.createdAt ? new Date(a.createdAt).toLocaleString() : "Just now"}
                      </span>
                      {a.acknowledged ? (
                        <span className="inline-flex items-center gap-1 text-[#1F5B3C]">
                          <CheckCircle2 size={11} /> ACKNOWLEDGED
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleAcknowledge(a.id)}
                          className="border border-[var(--ink)] px-2 py-0.5 uppercase tracking-[0.12em] text-ink hover:bg-fabric-ink hover:text-[var(--parchment)]"
                        >
                          ACKNOWLEDGE
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
