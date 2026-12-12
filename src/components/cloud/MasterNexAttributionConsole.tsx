import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  GitBranch,
  Lock,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

interface ShapleyActor {
  id: string;
  label: string;
  engineSource: string;
  evidenceScore: number;
  shapleySharePct: number;
  usdPerLb: number;
  isProducerLayer: boolean;
}

interface AttributionOutcome {
  runId: string;
  lotCode: string;
  retailPricePerLbUsd: number;
  proposedFarmGateUsdPerLb: number;
  producerTotalUsdPerLb: number;
  floorEnforced: boolean;
  floorAdjustmentUsd: number;
  actors: ShapleyActor[];
  intentGraph: {
    nodes: Array<{ id: string; role: string; pageRank: number; reachabilityShapley: number }>;
    edges: Array<{
      from: string;
      to: string;
      feeSharePct: number;
      attested: boolean;
      merkleEdgeProof: string;
    }>;
    collusionScan: {
      nadeAnomalyScore: number;
      status: "CLEAN" | "WATCH" | "FLAGGED";
      flags: Array<{ code: string; severity: "WARNING" | "CRITICAL"; detail: string }>;
    };
  };
  ledger: {
    seq: number;
    prevHash: string;
    leafHash: string;
    promptDigest: string;
    responseDigest: string;
    merkleBatchId: number | null;
    signerKeyId: string;
    externalForwarded: boolean;
  };
}

interface MasterNexOverview {
  version: string;
  capabilities: Record<string, boolean | string>;
  signerKeyId: string;
  verification: {
    chainValid: boolean;
    totalRecords: number;
    totalBatches: number;
    unbatchedCount: number;
    brokenAtSeq: number | null;
    latestLeafHash: string;
  };
  recentRecords: Array<{
    id: number;
    runId: string;
    recordType: string;
    lotCode: string;
    toolSlug: string;
    farmerShareUsdPerLb: number;
    collusionRiskScore: number;
    leafHash: string;
    merkleBatchId: number | null;
    createdAt: string;
  }>;
  recentBatches: Array<{
    id: number;
    batchCode: string;
    fromSeq: number;
    toSeq: number;
    recordCount: number;
    merkleRoot: string;
    signatureHex: string;
    createdAt: string;
  }>;
}

interface HopSpec {
  from: string;
  to: string;
  role: "producer" | "mill" | "exporter" | "broker" | "roaster" | "cafe";
  feeSharePct: number;
  attested: boolean;
}

const SCENARIOS: Array<{
  label: string;
  lotCode: string;
  retailPricePerLbUsd: number;
  proposedFarmGateUsdPerLb: number;
  scores: {
    farmerHarvest: number;
    wetMillKDense: number;
    sentinelCanopy: number;
    coldChainCustody: number;
    roasteryProfile: number;
    cafeExtraction: number;
  };
  hops?: HopSpec[];
}> = [
  {
    label: "Direct-Trade Huila → EU/CH (Clean)",
    lotCode: "COL-HUI-2601",
    retailPricePerLbUsd: 20.0,
    proposedFarmGateUsdPerLb: 4.85,
    scores: {
      farmerHarvest: 0.92,
      wetMillKDense: 0.89,
      sentinelCanopy: 0.94,
      coldChainCustody: 0.88,
      roasteryProfile: 0.86,
      cafeExtraction: 0.84,
    },
  },
  {
    label: "Floor-Bypass Stress Test ($2.15/lb)",
    lotCode: "BRA-SUL-2612",
    retailPricePerLbUsd: 14.5,
    proposedFarmGateUsdPerLb: 2.15,
    scores: {
      farmerHarvest: 0.62,
      wetMillKDense: 0.58,
      sentinelCanopy: 0.64,
      coldChainCustody: 0.85,
      roasteryProfile: 0.91,
      cafeExtraction: 0.89,
    },
  },
  {
    label: "GAP-3 Collusion & Broker Loop Test",
    lotCode: "VNM-DLT-2609",
    retailPricePerLbUsd: 18.0,
    proposedFarmGateUsdPerLb: 2.65,
    scores: {
      farmerHarvest: 0.82,
      wetMillKDense: 0.78,
      sentinelCanopy: 0.71,
      coldChainCustody: 0.52,
      roasteryProfile: 0.84,
      cafeExtraction: 0.81,
    },
    hops: [
      { from: "FARM_PLOT", to: "BROKER_A", role: "producer", feeSharePct: 16, attested: true },
      { from: "BROKER_A", to: "BROKER_B", role: "broker", feeSharePct: 45, attested: false },
      { from: "BROKER_B", to: "BROKER_A", role: "broker", feeSharePct: 12, attested: false },
      { from: "BROKER_B", to: "ROASTERY_INTAKE", role: "roaster", feeSharePct: 15, attested: true },
      { from: "ROASTERY_INTAKE", to: "RETAIL_CUP", role: "cafe", feeSharePct: 12, attested: true },
    ],
  },
];

export default function MasterNexAttributionConsole() {
  const { getIdToken } = useAuth();
  const [lotCode, setLotCode] = useState(SCENARIOS[0].lotCode);
  const [retailUsd, setRetailUsd] = useState(SCENARIOS[0].retailPricePerLbUsd);
  const [proposedFarmUsd, setProposedFarmUsd] = useState(SCENARIOS[0].proposedFarmGateUsdPerLb);
  const [scores, setScores] = useState(SCENARIOS[0].scores);
  const [customHops, setCustomHops] = useState<HopSpec[] | undefined>(undefined);

  const [running, setRunning] = useState(false);
  const [sealing, setSealing] = useState(false);
  const [outcome, setOutcome] = useState<AttributionOutcome | null>(null);
  const [overview, setOverview] = useState<MasterNexOverview | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Standardized KDenseAnalyticalService.kt live viewer
  const [showKotlin, setShowKotlin] = useState(false);
  const [kotlinSource, setKotlinSource] = useState<string | null>(null);
  const [kotlinMeta, setKotlinMeta] = useState<{ packagePath: string; supportedToolCount: number } | null>(null);
  const [copiedKt, setCopiedKt] = useState(false);

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/masternex/status").catch(() => null);
    if (res?.ok) {
      setOverview((await res.json()) as MasterNexOverview);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await fetch("/api/masternex/status").catch(() => null);
      if (res?.ok && active) {
        setOverview((await res.json()) as MasterNexOverview);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadKotlinService = async () => {
    if (!showKotlin && !kotlinSource) {
      const res = await fetch("/api/kdense/kotlin-service").catch(() => null);
      if (res?.ok) {
        const j = (await res.json()) as {
          source: string;
          packagePath: string;
          supportedToolCount: number;
        };
        setKotlinSource(j.source);
        setKotlinMeta({ packagePath: j.packagePath, supportedToolCount: j.supportedToolCount });
      }
    }
    setShowKotlin((v) => !v);
  };

  const runAttribution = async () => {
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch("/api/masternex/attribution/runs", {
        method: "POST",
        headers,
        body: JSON.stringify({
          lotCode,
          toolSlug: "masternex-attribution",
          retailPricePerLbUsd: retailUsd,
          proposedFarmGateUsdPerLb: proposedFarmUsd,
          evidenceScores: scores,
          hops: customHops,
        }),
      });
      const json = (await res.json()) as AttributionOutcome & { error?: string };
      if (!res.ok) throw new Error(json.error || "MASTERNEX.os attribution run failed.");
      setOutcome(json);
      setNotice(
        `Protocol-first ACP-SQL record #${json.ledger.seq} sealed (SHA-256 ${json.ledger.leafHash.slice(0, 12)}…) · Producer share $${json.producerTotalUsdPerLb.toFixed(2)}/lb.`
      );
      void loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Attribution run failed.");
    } finally {
      setRunning(false);
    }
  };

  const sealMerkleBatch = async () => {
    setSealing(true);
    setError(null);
    setNotice(null);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/masternex/ledger/seal", { method: "POST", headers });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to seal Merkle batch.");
      setNotice(json.message || "Merkle batch sealed.");
      void loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Merkle batch seal failed.");
    } finally {
      setSealing(false);
    }
  };

  const downloadAuditBundle = async () => {
    setError(null);
    try {
      const res = await fetch("/api/masternex/ledger/export");
      if (!res.ok) throw new Error("Failed to export offline audit bundle.");
      const bundle = await res.json();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `masternex-offline-audit-bundle-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice("Exported portable MASTERNEX.os offline audit bundle with Ed25519 public key & Merkle proofs.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    }
  };

  const copyKotlin = async () => {
    if (!kotlinSource) return;
    try {
      await navigator.clipboard.writeText(kotlinSource);
      setCopiedKt(true);
      setTimeout(() => setCopiedKt(false), 1800);
    } catch {
      // ignore
    }
  };

  const downloadKotlin = () => {
    if (!kotlinSource) return;
    const blob = new Blob([kotlinSource], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "KDenseAnalyticalService.kt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hairline)] pb-4">
        <div className="max-w-3xl">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            MASTERNEX.OS (V0.1) · TRIUNE COGNITIVE ATTRIBUTION · DTA SHAPLEY · T1-D INTENT GRAPH · ACP-SQL
          </p>
          <h2 className="mt-1 font-display text-2xl text-ink">
            Cryptographic Value Attribution &amp; Offline-Verifiable Provenance Ledger
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate">
            Computes exact 6-actor coalitional Shapley attribution over KDA/GIE/BNE/DTA supply-chain evidence, scans T1-D intent graphs for GAP-3 collusion or $3.00/lb True Price Floor bypass, seals digests protocol-first into Cloud SQL ACP-SQL, and exports Ed25519-signed Merkle audit bundles.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadKotlinService()}
            className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-[var(--parchment)] px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink hover:bg-[var(--ink)] hover:text-[var(--parchment)]"
          >
            <Code2 size={12} /> {showKotlin ? "HIDE KDENSEANALYTICALSERVICE.KT" : "INSPECT KDENSEANALYTICALSERVICE.KT"}
          </button>
          <button
            type="button"
            onClick={() => void downloadAuditBundle()}
            className="inline-flex items-center gap-1.5 border border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-[var(--ink)]"
          >
            <Download size={12} /> EXPORT AUDIT BUNDLE (.JSON)
          </button>
        </div>
      </div>

      {/* Standardized KDenseAnalyticalService.kt Viewer */}
      {showKotlin && (
        <section className="border border-[var(--ink)] bg-[#17231D] p-4 text-[#F1F2EA]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E8C5B0]">
                {kotlinMeta?.packagePath || "android/app/src/main/java/coffee/auctum/app/kdense/KDenseAnalyticalService.kt"}
              </p>
              <p className="font-mono text-[10px] text-white/70">
                Common KDenseWorkbenchEngine interface · {kotlinMeta?.supportedToolCount ?? 56} persona tools · Grounded Nature.com parameters · MASTERNEX.os @ledger_enabled hook
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void copyKotlin()}
                className="inline-flex items-center gap-1 border border-white/30 px-2.5 py-1 font-mono text-[10px] uppercase hover:bg-white/10"
              >
                {copiedKt ? <Check size={11} /> : <Copy size={11} />}
                {copiedKt ? "COPIED" : "COPY"}
              </button>
              <button
                type="button"
                onClick={downloadKotlin}
                className="inline-flex items-center gap-1 border border-white/30 px-2.5 py-1 font-mono text-[10px] uppercase hover:bg-white/10"
              >
                <Download size={11} /> DOWNLOAD .KT
              </button>
            </div>
          </div>
          <pre className="mt-3 max-h-96 overflow-auto font-mono text-[11px] leading-relaxed">
            {kotlinSource || "Loading KDenseAnalyticalService.kt…"}
          </pre>
        </section>
      )}

      {/* Honest Capability & ACP-SQL Verification Strip */}
      {overview && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 font-mono">
          <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
            <span className="block text-[9px] text-slate">ACP-SQL HASH CHAIN</span>
            <strong
              className="mt-1 block text-xs"
              style={{ color: overview.verification.chainValid ? "#1F5B3C" : "#8C2F22" }}
            >
              {overview.verification.chainValid ? "● CHAIN INTACT (SHA-256)" : "✖ CHAIN BREAK"}
            </strong>
            <span className="text-[9px] text-slate tabular-nums">
              {overview.verification.totalRecords} DIGEST RECORDS
            </span>
          </div>
          <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
            <span className="block text-[9px] text-slate">MERKLE BATCHES</span>
            <strong className="mt-1 block text-base text-ink tabular-nums">
              {overview.verification.totalBatches} SEALED
            </strong>
            <span className="text-[9px] text-slate tabular-nums">
              {overview.verification.unbatchedCount} UNBATCHED PENDING
            </span>
          </div>
          <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
            <span className="block text-[9px] text-slate">ED25519 SIGNER KEY</span>
            <strong className="mt-1 block truncate text-xs text-ink">{overview.signerKeyId}</strong>
            <span className="text-[9px] text-slate">PUBLIC KEY IN BUNDLE</span>
          </div>
          <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
            <span className="block text-[9px] text-slate">AI FLIGHT RECORDER</span>
            <strong className="mt-1 block text-xs text-[#1F5B3C]">● DIGEST-ONLY ACTIVE</strong>
            <span className="text-[9px] text-slate">ZERO RAW SECRETS LOGGED</span>
          </div>
          <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
            <span className="block text-[9px] text-slate">EXTERNAL MASTERNEX NODE</span>
            <strong className="mt-1 block text-xs text-ink">
              {overview.capabilities.externalMasterNexNodeConfigured ? "● BRIDGED" : "○ CLOUD SQL NATIVE"}
            </strong>
            <span className="text-[9px] text-slate">HONEST CAPABILITY REPORT</span>
          </div>
        </div>
      )}

      {/* Scenario Loader — Trust Engine Rule I-4 disclosure */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          ILLUSTRATIVE SAMPLE SCENARIOS (EXCLUDED FROM PUBLIC LOG · RULE I-4):
        </span>
        {SCENARIOS.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => {
              setLotCode(s.lotCode);
              setRetailUsd(s.retailPricePerLbUsd);
              setProposedFarmUsd(s.proposedFarmGateUsdPerLb);
              setScores(s.scores);
              setCustomHops(s.hops);
              setNotice(null);
            }}
            className="border border-[var(--hairline)] bg-[var(--parchment-deep)] px-2.5 py-1 font-mono text-[10px] text-ink hover:border-[var(--oxblood)]"
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Main Split: Left Evidence Controls, Right Shapley + Intent Graph + ACP-SQL Ledger */}
      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left: Cognitive Evidence Inputs */}
        <div className="space-y-4 border border-[var(--hairline)] bg-[var(--parchment)] p-4">
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            <Scale size={12} className="text-oxblood" />
            TRIUNE ENGINE EVIDENCE INPUTS
          </p>

          <label className="block">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">LOT CODE</span>
            <input
              value={lotCode}
              onChange={(e) => setLotCode(e.target.value)}
              className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1 font-mono text-xs text-ink"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">RETAIL ($/LB)</span>
              <input
                type="number"
                step={0.5}
                min={8}
                max={60}
                value={retailUsd}
                onChange={(e) => setRetailUsd(Number(e.target.value))}
                className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1 font-mono text-xs text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">PROPOSED FARM ($/LB)</span>
              <input
                type="number"
                step={0.1}
                min={1}
                max={20}
                value={proposedFarmUsd}
                onChange={(e) => setProposedFarmUsd(Number(e.target.value))}
                className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1 font-mono text-xs text-ink tabular-nums"
              />
            </label>
          </div>

          {(
            [
              ["farmerHarvest", "BNE · FARMER HARVEST & GENETICS"],
              ["wetMillKDense", "KDA · WET-MILL K-DENSE PROCESS"],
              ["sentinelCanopy", "GIE · SENTINEL-2 CANOPY & EUDR"],
              ["coldChainCustody", "ACP · COLD-CHAIN CUSTODY"],
              ["roasteryProfile", "KDA · ROASTERY THERMAL DTR"],
              ["cafeExtraction", "DTA · CAFE EXTRACTION & QR"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="block">
              <div className="flex items-center justify-between font-mono text-[9px]">
                <span className="text-slate">{label}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {Math.round(scores[key] * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.0}
                step={0.02}
                value={scores[key]}
                onChange={(e) => setScores({ ...scores, [key]: Number(e.target.value) })}
                className="mt-1 w-full accent-[var(--oxblood)]"
              />
            </label>
          ))}

          <div className="flex flex-col gap-2 border-t border-[var(--hairline)] pt-3">
            <button
              type="button"
              disabled={running}
              onClick={() => void runAttribution()}
              className="inline-flex items-center justify-center gap-1.5 border border-[var(--oxblood)] bg-[var(--oxblood)] px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--parchment)] disabled:opacity-45"
            >
              <RefreshCw size={11} className={running ? "animate-spin" : ""} />
              {running ? "SEALING ACP-SQL…" : "RUN DTA SHAPLEY & SEAL →"}
            </button>
            <button
              type="button"
              disabled={sealing}
              onClick={() => void sealMerkleBatch()}
              className="inline-flex items-center justify-center gap-1.5 border border-[var(--ink)] bg-[var(--parchment)] px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink hover:bg-[var(--ink)] hover:text-[var(--parchment)] disabled:opacity-45"
            >
              <Lock size={11} />
              {sealing ? "SIGNING MERKLE ROOT…" : "SEAL SIGNED MERKLE BATCH"}
            </button>
          </div>
          {notice && <p className="font-mono text-[10px] text-[#1F5B3C]">{notice}</p>}
          {error && <p className="font-mono text-[10px] text-oxblood">{error}</p>}
        </div>

        {/* Right: Results */}
        <div className="space-y-5">
          {outcome ? (
            <>
              {/* DTA Shapley Value Attribution Breakdown */}
              <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
                  <div>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                      DTA EXACT 6-PLAYER SHAPLEY ATTRIBUTION · {outcome.lotCode}
                    </span>
                    <p className="mt-0.5 text-xs text-slate">
                      Producer Layer Settlement:{" "}
                      <strong className="font-mono text-[#1F5B3C] tabular-nums">
                        ${outcome.producerTotalUsdPerLb.toFixed(2)}/lb USD
                      </strong>{" "}
                      (Floor ≥ $3.00/lb {outcome.floorEnforced ? "● ENFORCED" : "✖ BREACH"}
                      {outcome.floorAdjustmentUsd > 0 ? ` · +$${outcome.floorAdjustmentUsd.toFixed(2)}/lb auto-reallocated` : ""})
                    </p>
                    <p className="mt-0.5 font-mono text-[9px] text-slate">
                      RULE I-3 FEE DISCLOSURE · 2.0% seller-paid on settled card trade · founding members 1.25% · farmers &amp; consumers $0.
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-slate tabular-nums">
                    SEQ #{outcome.ledger.seq} · SHA {outcome.ledger.leafHash.slice(0, 12)}
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  {outcome.actors.map((a) => (
                    <div key={a.id} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="font-semibold text-ink">
                          {a.label}{" "}
                          <span className="font-normal text-slate">· {a.engineSource}</span>
                          {a.isProducerLayer && (
                            <span className="ml-1.5 text-[#1F5B3C]">[PRODUCER FLOOR]</span>
                          )}
                        </span>
                        <span className="tabular-nums text-ink">
                          <strong>{a.shapleySharePct.toFixed(1)}%</strong> · ${a.usdPerLb.toFixed(2)}/lb
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[var(--parchment-deep)]">
                        <div
                          className="h-full"
                          style={{
                            width: `${Math.min(100, a.shapleySharePct * 2.2)}%`,
                            backgroundColor: a.isProducerLayer ? "#1F5B3C" : "#8C2F22",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* T1-D Intent Graph & GAP-3 Collusion Scan */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-4">
                  <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                      <ShieldAlert size={12} className="text-oxblood" />
                      GAP-3 COLLUSION &amp; NADE-2.0 SCAN
                    </span>
                    <span
                      className="font-mono text-[10px] font-semibold tabular-nums"
                      style={{
                        color:
                          outcome.intentGraph.collusionScan.status === "FLAGGED"
                            ? "#8C2F22"
                            : outcome.intentGraph.collusionScan.status === "WATCH"
                            ? "#8A5A12"
                            : "#1F5B3C",
                      }}
                    >
                      {outcome.intentGraph.collusionScan.status === "CLEAN"
                        ? "● CLEAN"
                        : outcome.intentGraph.collusionScan.status === "WATCH"
                        ? "▲ WATCH"
                        : "✖ FLAGGED"}{" "}
                      · NADE {outcome.intentGraph.collusionScan.nadeAnomalyScore.toFixed(2)}
                    </span>
                  </div>

                  {outcome.intentGraph.collusionScan.flags.length === 0 ? (
                    <p className="mt-3 text-xs text-[#1F5B3C]">
                      ● Zero circular wash loops, zero broker margin capture anomalies, all transfer hops cryptographically attested, and $3.00/lb True Price Floor honored.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {outcome.intentGraph.collusionScan.flags.map((f) => (
                        <li
                          key={f.code}
                          className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-2.5 text-xs"
                        >
                          <span
                            className="block font-mono text-[10px] font-semibold"
                            style={{ color: f.severity === "CRITICAL" ? "#8C2F22" : "#8A5A12" }}
                          >
                            {f.severity === "CRITICAL" ? "✖" : "▲"} {f.code}
                          </span>
                          <p className="mt-0.5 text-slate">{f.detail}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-4">
                  <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                      <GitBranch size={12} className="text-oxblood" />
                      T1-D INTENT GRAPH &amp; MERKLE EDGE PROOFS
                    </span>
                    <span className="font-mono text-[9px] text-slate">
                      {outcome.intentGraph.edges.length} EDGES
                    </span>
                  </div>

                  <ul className="mt-3 max-h-48 space-y-1.5 overflow-y-auto font-mono text-[10px]">
                    {outcome.intentGraph.edges.map((e, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between gap-2 border border-[var(--hairline)] bg-[var(--parchment-deep)] px-2.5 py-1.5"
                      >
                        <span className="truncate text-ink">
                          {e.from} → {e.to} ({e.feeSharePct}%)
                        </span>
                        <span style={{ color: e.attested ? "#1F5B3C" : "#8C2F22" }}>
                          {e.attested ? "●" : "✖"} {e.merkleEdgeProof.slice(0, 8)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          ) : (
            <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-5 text-xs leading-relaxed text-slate">
              Select a scenario or adjust the 6 Triune cognitive evidence sliders on the left, then click{" "}
              <strong className="text-ink">RUN DTA SHAPLEY &amp; SEAL</strong> to execute a protocol-first MASTERNEX.os attribution run into Cloud SQL PostgreSQL.
            </div>
          )}

          {/* Recent ACP-SQL Records & Sealed Merkle Batches */}
          {overview && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-4">
                <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                    <ShieldCheck size={12} className="text-[#1F5B3C]" />
                    RECENT ACP-SQL &amp; FLIGHT RECORDER DIGESTS
                  </span>
                  <span className="font-mono text-[9px] text-slate tabular-nums">
                    {overview.recentRecords.length} SHOWN
                  </span>
                </div>
                <ul className="mt-2.5 max-h-56 space-y-1.5 overflow-y-auto font-mono text-[10px]">
                  {overview.recentRecords.length === 0 ? (
                    <li className="text-slate">No ACP-SQL digest records yet — run an attribution above.</li>
                  ) : (
                    overview.recentRecords.map((r) => (
                      <li
                        key={r.id}
                        className="flex items-center justify-between gap-2 border border-[var(--hairline)] bg-[var(--parchment)] px-2.5 py-1.5"
                      >
                        <span className="truncate text-ink">
                          #{r.id} [{r.recordType}] {r.lotCode}
                        </span>
                        <span className="shrink-0 text-slate tabular-nums">
                          {r.leafHash.slice(0, 8)} {r.merkleBatchId ? `· B${r.merkleBatchId}` : "· UNSEALED"}
                        </span>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-4">
                <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                    <Lock size={12} className="text-oxblood" />
                    ED25519 SIGNED MERKLE BATCH ROOTS
                  </span>
                  <span className="font-mono text-[9px] text-slate tabular-nums">
                    {overview.recentBatches.length} BATCHES
                  </span>
                </div>
                <ul className="mt-2.5 max-h-56 space-y-1.5 overflow-y-auto font-mono text-[10px]">
                  {overview.recentBatches.length === 0 ? (
                    <li className="text-slate">
                      No Merkle batches sealed yet. Run an attribution and click SEAL SIGNED MERKLE BATCH.
                    </li>
                  ) : (
                    overview.recentBatches.map((b) => (
                      <li
                        key={b.id}
                        className="border border-[var(--hairline)] bg-[var(--parchment)] px-2.5 py-2"
                      >
                        <div className="flex items-center justify-between text-ink">
                          <strong>{b.batchCode}</strong>
                          <span className="text-[#1F5B3C] tabular-nums">
                            SEQ {b.fromSeq}–{b.toSeq} ({b.recordCount})
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[9px] text-slate">
                          ROOT: {b.merkleRoot}
                        </p>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
