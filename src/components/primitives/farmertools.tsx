/**
 * Farmer tools (exp-farmer) — the three functional farmer Biz surfaces:
 * price-benchmark, income-guarantee-tracker, learn-catalog.
 *
 * All read live Supabase rows and degrade gracefully to bundled ledger
 * fallbacks; writes are optimistic and fall back to LOCAL ONLY. Farmer
 * surfaces are mobile-first: one-thumb layout, 64px touch targets on the
 * primary actions, IBM Plex Mono for every number, farmer green as an
 * accent only (strips, hairlines, small text — never a fill), 2px corners.
 */
import { deskFetch } from "@/lib/deskServer";
import { markStep } from "@/lib/onboardingClient";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { recordOfflineAudit } from "@/lib/backgroundAuditWorker";
import { useBusinessId } from "@/lib/owner";
import { FARMER_HIEU } from "@/lib/oss-seeds";
import { storedLocale, useEducation } from "@/lib/education/api";
import type { LocaleCode } from "@/lib/education/i18n";
import {
  FALLBACK_FARMER_PAYOUTS,
  FALLBACK_PRICE_BENCHMARKS,
  FARMER_DISPLAY,
  FARMER_ECONOMICS,
} from "@/components/primitives/data";
import type {
  FarmerPayout,
  PriceBenchmark,
} from "@/components/primitives/data";
import {
  PatternCaption,
  demoHash,
  hash8,
  Field,
  TextInput,
  SelectInput,
  SubmitButton,
  FormError,
  LocalOnlyNote,
} from "@/components/primitives/biztools";
import type { Plot } from "@/components/primitives/biztools";
import CameraCapture from "@/components/camera/CameraCapture";
import { fetchWeather, fetchSoilProfile, fetchNdviCached, runNdviCheck, ndviLabel, type WeatherResult, type SoilProfile, type NdviReading } from "@/lib/fieldIntelligence";
import FieldWeatherChart from "@/components/farmer/FieldWeatherChart";

import { FermentationLab } from "@/components/foundry/FermentationLab";
import { LotProvenanceShareTool } from "@/components/biz/LotProvenanceShare";

const GREEN = "var(--c-farmer)";
const FLOOR = FARMER_ECONOMICS.floorPerLb;

async function selectTable<T>(table: string): Promise<T[] | null> {
  try {
    const { data, error } = await supabase.from(table).select("*");
    if (error || !data || data.length === 0) return null;
    return data as T[];
  } catch {
    return null;
  }
}

const fmtUsd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const fmtDate = (iso: string) => iso.slice(0, 10);

/* ================================================================== */
/* 1 — PRICE BENCHMARK                                                  */
/* ================================================================== */

const SCALE_MAX = 5; // $/lb

function PriceBenchmarkTool() {
  // the "YOU — $X.XX/LB" readout below must be THIS farmer's own realized price, never the
  // platform's — benchmarks stay market-wide, but payouts are fetched scoped once signed in.
  const { user, profileId } = useAuth();
  const [rows, setRows] = useState<PriceBenchmark[]>(FALLBACK_PRICE_BENCHMARKS);
  const [payouts, setPayouts] = useState<FarmerPayout[]>(user ? [] : FALLBACK_FARMER_PAYOUTS);
  const [live, setLive] = useState(false);
  const [stamp, setStamp] = useState<string | null>(null);
  useEffect(() => { void markStep("price_check"); }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pb = await selectTable<PriceBenchmark>("price_benchmarks");
      if (cancelled) return;
      if (pb) {
        setRows(pb);
        setLive(true);
      }
      if (user) {
        if (!profileId) {
          setPayouts([]);
          return;
        }
        const { data, error: err } = await supabase.from("farmer_payouts").select("*").eq("farmer_id", profileId);
        if (!cancelled && !err) setPayouts((data as FarmerPayout[] | null) ?? []);
        return;
      }
      const fp = await selectTable<FarmerPayout>("farmer_payouts");
      if (!cancelled && fp) setPayouts(fp);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, profileId]);

  /* this farmer's realized farmgate — floor rows only: amount ÷ lb */
  const realized = useMemo(() => {
    const floors = payouts.filter((p) => p.kind === "floor" && p.lb && p.lb > 0);
    const usd = floors.reduce((a, p) => a + Number(p.amount_usd), 0);
    const lb = floors.reduce((a, p) => a + Number(p.lb ?? 0), 0);
    return lb > 0 ? usd / lb : null;
  }, [payouts]);

  const byOrigin = useMemo(() => {
    const m = new Map<string, PriceBenchmark[]>();
    for (const r of rows) {
      const arr = m.get(r.origin) ?? [];
      arr.push(r);
      m.set(r.origin, arr);
    }
    return [...m.entries()].map(([origin, list]) => [
      origin,
      list.sort((a, b) => b.price_per_lb - a.price_per_lb),
    ]) as [string, PriceBenchmark[]][];
  }, [rows]);

  const refresh = () => {
    const now = new Date().toISOString();
    const row: PriceBenchmark = {
      id: `local-${demoHash(now).slice(0, 12)}`,
      origin: "SNAPSHOT",
      grade: "LOCAL RE-STAMP",
      price_per_lb: realized ?? FLOOR,
      source: "ledger",
      hash: demoHash(`snapshot|${now}|${realized ?? FLOOR}`),
      captured_at: now,
      localOnly: true,
    };
    setRows((rs) => [row, ...rs]);
    setStamp(now);
  };

  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / SCALE_MAX) * 100))}%`;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="caption">BENCHMARK BOARD — $/LB · {live ? "LIVE LEDGER" : "BUNDLED LEDGER"}</p>
        {realized != null && (
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: GREEN }}>
            YOU — ${realized.toFixed(2)}/LB
          </p>
        )}
      </div>

      {/* the scale — floor hairline at $3.00, every grade plotted */}
      <div className="mt-4 border border-[var(--hairline)] p-3">
        <div className="flex items-baseline justify-between font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
          <span>$0/LB</span>
          <span className="text-oxblood">FLOOR $3.00/LB</span>
          <span>${SCALE_MAX}/LB+</span>
        </div>
        <div className="mt-2 space-y-3">
          {byOrigin.map(([origin, list]) => (
            <div key={origin}>
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink">{origin}</p>
              {list.map((r) => (
                <div key={r.id} className="mt-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate">{r.grade}</span>
                    <span className="font-mono text-base font-semibold text-ink">
                      ${r.price_per_lb.toFixed(2)}/LB
                    </span>
                  </div>
                  <div className="relative mt-1 h-4 w-full bg-fabric-deep">
                    <div
                      className="absolute inset-y-0 w-0.5 bg-[var(--oxblood)]"
                      style={{ left: pct(FLOOR) }}
                      role="img"
                      aria-label="Floor $3.00/lb"
                    />
                    <div
                      className="absolute top-1/2 h-2 w-2 -translate-y-1/2"
                      style={{ left: `calc(${pct(r.price_per_lb)} - 4px)`, backgroundColor: r.source === "ledger" ? GREEN : "var(--sage)" }}
                    />
                    {realized != null && (
                      <div
                        className="absolute -top-0.5 h-5 w-0.5"
                        style={{ left: pct(realized), backgroundColor: GREEN }}
                        role="img"
                      aria-label={`Your realized $${realized.toFixed(2)}/lb`}
                      />
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="flex items-center gap-2">
                      <span
                        className="border px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
                        style={
                          r.source === "ledger"
                            ? { borderColor: GREEN, color: GREEN }
                            : { borderColor: "var(--sage)", color: "var(--slate)" }
                        }
                      >
                        {r.source === "ledger" ? "LEDGER ✓ VERIFIED" : r.source}
                      </span>
                      {r.localOnly && <LocalOnlyNote />}
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                      {fmtDate(r.captured_at)} · ANCHORED — {hash8(r.hash)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={refresh}
        className="mt-4 flex min-h-[64px] w-full items-center justify-center border px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors"
        style={{ borderColor: GREEN, color: GREEN }}
      >
        REFRESH SNAPSHOT →
      </button>
      {stamp && (
        <p className="mt-2 border border-[var(--hairline)] bg-fabric-deep px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
          SNAPSHOT RE-STAMPED — {stamp.slice(0, 16).replace("T", " ")} UTC ✓
        </p>
      )}
      <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        BENCHMARKS RENDER FROM LEDGERED ENTRIES ONLY · NUMBERS BEFORE ADJECTIVES
      </p>
      <PatternCaption toolSlug="price-benchmark" className="mt-4" />
    </div>
  );
}

/* ================================================================== */
/* 2 — INCOME GUARANTEE TRACKER                                         */
/* ================================================================== */

const KINDS = ["floor", "share", "tip"] as const;

function IncomeGuaranteeTool() {
  // signed in: this is always YOUR OWN ledger — never a guess at "whichever farmer has the most
  // rows". The farmer switcher only exists for the signed-out public preview, browsing samples.
  const { user, profileId } = useAuth();
  const [payouts, setPayouts] = useState<FarmerPayout[]>([]);
  const [live, setLive] = useState(false);
  const [form, setForm] = useState({ kind: "floor", amount: "", memo: "" });
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      if (user) {
        if (!profileId) return;
        const { data, error: err } = await supabase.from("farmer_payouts").select("*").eq("farmer_id", profileId);
        if (!mounted.current) return;
        if (!err && data) {
          setPayouts(data as FarmerPayout[]);
          setLive(true);
        }
        return;
      }
      const fp = await selectTable<FarmerPayout>("farmer_payouts");
      if (!mounted.current) return;
      if (fp) {
        setPayouts(fp);
        setLive(true);
      }
    })();
    return () => {
      mounted.current = false;
    };
  }, [user, profileId]);

  /* signed out (public preview): cycle through whichever sample farmers have settled rows */
  const farmerIds = useMemo(() => {
    if (user) return profileId ? [profileId] : [];
    const counts = new Map<string, number>();
    for (const p of payouts) counts.set(p.farmer_id, (counts.get(p.farmer_id) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }, [payouts, user, profileId]);
  const [farmerIdx, setFarmerIdx] = useState(0);
  const farmerId = user ? (profileId ?? "") : (farmerIds[Math.min(farmerIdx, farmerIds.length - 1)] ?? "toi-nguyen");
  const farmerName = FARMER_DISPLAY[farmerId] ?? farmerId.toUpperCase();
  const mine = useMemo(
    () =>
      payouts
        .filter((p) => p.farmer_id === farmerId)
        .sort((a, b) => b.settled_at.localeCompare(a.settled_at)),
    [payouts, farmerId]
  );

  const year = new Date().getFullYear();
  const ytd = useMemo(() => {
    const rows = mine.filter((p) => p.settled_at.slice(0, 4) === String(year));
    const by = { floor: 0, share: 0, tip: 0 };
    let lb = 0;
    for (const p of rows) {
      by[p.kind] += Number(p.amount_usd);
      if (p.kind !== "tip" && p.lb) lb += Number(p.lb);
    }
    const realized = lb > 0 ? (by.floor + by.share) / lb : null;
    return { by, lb, realized, count: rows.length };
  }, [mine, year]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    const amount = Number(form.amount);
    if (!(amount > 0)) {
      setError("A POSITIVE USD AMOUNT IS REQUIRED — THE LEDGER DOES NOT RECORD ZERO.");
      return;
    }
    const kind = form.kind as FarmerPayout["kind"];
    const now = new Date().toISOString();
    const hash = demoHash(`payout|${farmerId}|${kind}|${amount}|${now}`);
    const row: FarmerPayout = {
      id: `local-${hash.slice(0, 12)}`,
      farmer_id: farmerId,
      kind,
      amount_usd: amount,
      lb: kind === "floor" ? Math.round((amount / FLOOR) * 100) / 100 : null,
      cup_score: null,
      memo: form.memo || null,
      settled_at: now,
    };
    // payouts are written through record_farmer_payout: the farmer records their own (never plan-gated —
    // creed), and the server derives floor pounds at the floor price
    let ok = false;
    let denied: string | null = null;
    try {
      const { data: auth } = await supabase.auth.getUser();
      const me = auth.user ? (await supabase.from("accounts").select("profile_id").eq("user_id", auth.user.id).maybeSingle()).data?.profile_id : null;
      if (!me) {
        denied = "SIGN IN AS THE FARMER TO RECORD YOUR OWN PAYOUTS — BUYERS AND CO-OPS SHARE RECEIPTS, THE FARMER LEDGERS THEM.";
      } else {
        const { data, error: err } = await supabase.rpc("record_farmer_payout", { p_farmer: me, p_kind: kind, p_amount_usd: amount, p_memo: form.memo || "" });
        ok = !err;
        if (err) denied = err.message.toUpperCase();
        else {
          row.id = (data as { payoutId: string }).payoutId;
          row.farmer_id = me;
          row.lb = (data as { lb: number | null }).lb;
        }
      }
    } catch {
      ok = false;
    }
    if (denied && !ok) {
      if (!mounted.current) return;
      setError(denied);
      return;
    }
    if (!mounted.current) return;
    setPayouts((ps) => [...ps, ok ? row : { ...row, localOnly: true }]);
    setReceipt(ok ? `ADVANCE WRITTEN TO LEDGER — ${hash8(hash)}` : null);
    if (!ok) setError("WRITE FAILED — ADVANCE HELD LOCALLY, WILL SYNC.");
    setForm((f) => ({ ...f, amount: "", memo: "" }));
  };

  const barPct = ytd.realized != null ? Math.min(100, (ytd.realized / 5) * 100) : 0;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="caption">SUBSISTENCE FLOOR — LIVE {live ? "LEDGER" : "LEDGER (BUNDLED)"}</p>
        {farmerIds.length > 1 && (
          <button
            type="button"
            onClick={() => setFarmerIdx((i) => (i + 1) % farmerIds.length)}
            className="border border-[var(--hairline)] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate"
          >
            {farmerName} ⇄
          </button>
        )}
      </div>

      {/* YTD totals by kind */}
      <div className="mt-4 grid grid-cols-3 gap-2">
        {KINDS.map((k) => (
          <div key={k} className="border border-[var(--hairline)] px-3 py-3">
            <p className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">
              {k === "floor" ? "FLOOR" : k === "share" ? "SHARE" : "TIP"} — YTD
            </p>
            <p
              className="mt-1 font-mono text-xl font-semibold md:text-2xl"
              style={{ color: k === "floor" ? GREEN : "var(--ink)" }}
            >
              {fmtUsd(ytd.by[k])}
            </p>
          </div>
        ))}
      </div>

      {/* realized $/lb vs the floor */}
      <div className="mt-4 border border-[var(--hairline)] p-4">
        <div className="flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
          <span style={{ color: GREEN }} className="font-semibold">
            REALIZED {ytd.realized != null ? `$${ytd.realized.toFixed(2)}/LB` : "—"}
          </span>
          <span className="text-oxblood">FLOOR $3.00/LB</span>
        </div>
        <div className="relative mt-2 h-4 w-full bg-fabric-deep">
          <div
            className="absolute inset-y-0 left-0 transition-all duration-700"
            style={{ width: `${barPct}%`, backgroundColor: GREEN, transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
          />
          <div className="absolute inset-y-0 w-0.5 bg-[var(--oxblood)]" style={{ left: `${(FLOOR / 5) * 100}%` }} />
        </div>
        <p className="mt-2 font-display text-lg italic text-ink">
          When the market falls, the floor does not.
        </p>
        <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
          NEVER CLAWED BACK EXCEPT CONFIRMED FRAUD
        </p>
      </div>

      {/* five-pillar breakdown of the current floor */}
      <div className="mt-4 border border-[var(--hairline)] p-4">
        <p className="caption">THE $3.00 FLOOR — FIVE PILLARS</p>
        <div className="mt-3 flex h-5 w-full border border-[var(--hairline)]">
          {FARMER_ECONOMICS.floorPillars.map((p, i) => (
            <div
              key={p.label}
              className="h-full border-r border-[var(--parchment)] last:border-r-0"
              style={{
                width: `${(p.amount / FLOOR) * 100}%`,
                backgroundColor: i % 2 === 0 ? `color-mix(in srgb, ${GREEN} ${85 - i * 12}%, var(--parchment-deep))` : "var(--sage)",
              }}
              title={`${p.label} $${p.amount.toFixed(2)}`}
            />
          ))}
        </div>
        <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
          {FARMER_ECONOMICS.floorPillars.map((p) => (
            <li key={p.label} className="flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.12em]">
              <span className="text-slate">{p.label}</span>
              <span className="font-semibold text-ink">${p.amount.toFixed(2)}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* payout ledger */}
      <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {mine.map((p) => (
          <li key={p.id} className="py-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-mono text-sm font-semibold text-ink">{fmtUsd(Number(p.amount_usd))}</span>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: p.kind === "floor" ? GREEN : "var(--slate)" }}>
                {p.kind.toUpperCase()}
                {p.kind === "floor" && " · SLA ≤3 BD — TIER A ✓"}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                {fmtDate(p.settled_at)}
                {p.lb != null && ` · ${p.lb} LB`}
                {p.cup_score != null && ` · ${p.cup_score} PTS`}
                {p.memo && ` · ${p.memo}`}
              </span>
              {p.localOnly && <LocalOnlyNote />}
            </div>
          </li>
        ))}
        {mine.length === 0 && (
          <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            NO PAYOUTS ON FILE — IF YOU DID NOT WRITE IT DOWN, IT DID NOT HAPPEN.
          </li>
        )}
      </ul>
      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        SLA — FLOOR ADVANCES SETTLE ≤3 BUSINESS DAYS (TIER A) · SHARES ≤15 BD
      </p>

      {/* simulated record-advance form */}
      <form onSubmit={onSubmit} className="mt-4 grid gap-3 border border-[var(--hairline)] p-4">
        <p className="caption">RECORD ADVANCE — SIMULATED</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="KIND">
            <SelectInput value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>
              <option value="floor">FLOOR</option>
              <option value="share">SHARE</option>
              <option value="tip">TIP</option>
            </SelectInput>
          </Field>
          <Field label="AMOUNT — USD">
            <TextInput type="number" step="0.01" min="0" placeholder="500.00" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
          </Field>
        </div>
        <Field label="MEMO">
          <TextInput placeholder="Advance against 2,000 lb cherry intake" value={form.memo} onChange={(e) => setForm((f) => ({ ...f, memo: e.target.value }))} />
        </Field>
        <button
          type="submit"
          className="flex min-h-[64px] w-full items-center justify-center border px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors"
          style={{ borderColor: GREEN, color: GREEN }}
        >
          RECORD ADVANCE →
        </button>
        <FormError msg={error} />
        {receipt && (
          <p className="border border-[var(--hairline)] bg-fabric-deep px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            {receipt} ✓
          </p>
        )}
      </form>
      <PatternCaption toolSlug="income-guarantee-tracker" className="mt-4" />
    </div>
  );
}

/* ================================================================== */
/* 3 — CROP HEALTH (HealthyCropping pattern — vision model, not TFLite)  */
/* ================================================================== */

interface CropObservation {
  id: string;
  plot_id: string | null;
  photo_path: string;
  status: "pending" | "analyzed" | "error";
  class: string | null;
  severity: string | null;
  confidence: number | null;
  notes: string | null;
  created_at: string;
}

const CROP_CLASS_LABEL: Record<string, string> = {
  healthy: "HEALTHY",
  leaf_rust: "LEAF RUST",
  leaf_miner: "LEAF MINER",
  cercospora: "CERCOSPORA (BROWN EYE SPOT)",
  brown_leaf_spot: "BROWN LEAF SPOT",
  red_spider_mite: "RED SPIDER MITE",
  other_unclear: "UNCLEAR — RETAKE PHOTO",
};

const CROP_SEVERITY_COLOR: Record<string, string> = {
  none: "var(--status-verified)",
  low: "var(--sage)",
  moderate: "var(--status-review)",
  high: "var(--oxblood)",
  severe: "var(--oxblood)",
};

function CropHealthTool() {
  const { user } = useAuth();
  const bizId = useBusinessId(FARMER_HIEU);
  const sample = bizId === FARMER_HIEU;
  const [plots, setPlots] = useState<Plot[]>([]);
  const [observations, setObservations] = useState<CropObservation[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [plotId, setPlotId] = useState("");
  const [camera, setCamera] = useState(false);
  const [phase, setPhase] = useState<"idle" | "uploading" | "analyzing">("idle");
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // photos and observations attach to this account only — the sample preview has nothing of its own
  useEffect(() => {
    if (!user || !bizId || sample) {
      setPlots([]);
      setObservations([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const [{ data: p }, { data: o }] = await Promise.all([
        supabase.from("plots").select("*").eq("owner_id", bizId),
        supabase.from("crop_observations").select("*").eq("owner_id", bizId).order("created_at", { ascending: false }),
      ]);
      if (cancelled) return;
      if (p) setPlots(p as Plot[]);
      if (o) setObservations(o as CropObservation[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, bizId, sample]);

  // lazily sign thumbnails — field-photos is a private bucket, no public URL exists
  useEffect(() => {
    const missing = observations.filter((o) => !thumbs[o.id]).slice(0, 12);
    if (!missing.length) return;
    let cancelled = false;
    (async () => {
      for (const o of missing) {
        const { data } = await supabase.storage.from("field-photos").createSignedUrl(o.photo_path, 3600);
        if (cancelled) return;
        if (data?.signedUrl) setThumbs((t) => ({ ...t, [o.id]: data.signedUrl }));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [observations]);

  const onPhoto = async (blob: Blob) => {
    setCamera(false);
    setError(null);
    setPhase("analyzing");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read leaf image."));
        reader.readAsDataURL(blob);
      });
      const base64Data = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      const mimeType = blob.type || "image/jpeg";
      const plotName = plots.find((p) => p.id === plotId)?.name;

      const res = await deskFetch("/api/ai/crop-health", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base64Data, mimeType, plotName }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        class?: string;
        severity?: string;
        confidence?: number;
        notes?: string;
        ipmAction?: string;
        citation?: string;
        error?: string;
      };
      if (!mounted.current) return;
      if (!res.ok) {
        setError(j.error ?? `Crop Health analysis unavailable (${res.status}).`);
        return;
      }

      const id = `obs_${Date.now()}`;
      const combinedNotes = [j.notes, j.ipmAction ? `IPM: ${j.ipmAction}` : "", j.citation ? `Source: ${j.citation}` : ""]
        .filter(Boolean)
        .join(" · ");
      const obs: CropObservation = {
        id,
        plot_id: plotId || null,
        photo_path: id,
        status: "analyzed",
        class: j.class ?? "Analyzed",
        severity: j.severity ?? "moderate",
        confidence: j.confidence ?? 0.8,
        notes: combinedNotes,
        created_at: new Date().toISOString(),
      };
      setThumbs((t) => ({ ...t, [id]: dataUrl }));
      setObservations((os) => [obs, ...os]);
      recordOfflineAudit({
        toolSlug: "crop-health",
        actionType: "LEAF_PATHOLOGY_SCREEN",
        summary: `${obs.class} (${obs.severity}, ${Math.round((obs.confidence ?? 0) * 100)}%) — ${plotName ?? "Field leaf"}`,
        payload: { class: obs.class, severity: obs.severity, confidence: obs.confidence, plotName: plotName ?? null },
      });
    } catch {
      if (mounted.current) setError("COULD NOT REACH GEMINI CROP HEALTH — TRY AGAIN.");
    } finally {
      if (mounted.current) setPhase("idle");
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="caption">CROP HEALTH — GEMINI VISION · HUGGING FACE 7-CLASS LEAF PATHOLOGY</p>
        <div className="flex flex-wrap items-center gap-2">
          {plots.length > 0 && (
            <SelectInput aria-label="Plot" value={plotId} onChange={(e) => setPlotId(e.target.value)}>
              <option value="">NO PLOT TAGGED</option>
              {plots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </SelectInput>
          )}
          <Link
            to="/cloud?tab=ndvi"
            className="border border-[var(--hairline)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood hover:border-[var(--oxblood)]"
          >
            SENTINEL-2 NDVI ALERTS →
          </Link>
        </div>
      </div>

      {camera ? (
        <CameraCapture title="PHOTOGRAPH THE LEAF" onPhoto={(b) => void onPhoto(b)} onClose={() => setCamera(false)} />
      ) : (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setCamera(true)}
            disabled={phase !== "idle"}
            className="flex min-h-[64px] w-full items-center justify-center border px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors disabled:opacity-40"
            style={{ borderColor: GREEN, color: GREEN }}
          >
            {phase === "analyzing" ? "ANALYZING LEAF…" : "PHOTOGRAPH A LEAF →"}
          </button>
          <label
            className="flex min-h-[64px] cursor-pointer items-center justify-center border border-[var(--hairline)] bg-fabric-deep px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-ink hover:border-[var(--ink)]"
          >
            <span>UPLOAD LEAF PHOTO</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={phase !== "idle"}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onPhoto(file);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      )}
      <FormError msg={error} />

      <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {observations.map((o) => (
          <li key={o.id} className="flex items-start gap-3 py-3">
            {thumbs[o.id] ? (
              <img src={thumbs[o.id]} alt="" className="h-14 w-14 shrink-0 border border-[var(--hairline)] object-cover" />
            ) : (
              <div className="h-14 w-14 shrink-0 border border-[var(--hairline)] bg-fabric-deep" />
            )}
            <div className="min-w-0 flex-1">
              {o.status === "pending" && <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">ANALYZING…</p>}
              {o.status === "error" && (
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood">COULD NOT ANALYZE — RETAKE THE PHOTO</p>
              )}
              {o.status === "analyzed" && (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="font-display text-base text-ink">{CROP_CLASS_LABEL[o.class ?? ""] ?? (o.class ?? "—")}</span>
                    {o.severity && (
                      <span
                        className="border px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
                        style={{ borderColor: CROP_SEVERITY_COLOR[o.severity] ?? "var(--slate)", color: CROP_SEVERITY_COLOR[o.severity] ?? "var(--slate)" }}
                      >
                        {o.severity} · {o.confidence != null ? `${Math.round(o.confidence * 100)}%` : "—"}
                      </span>
                    )}
                  </div>
                  {o.notes && <p className="mt-1 font-mono text-[10px] uppercase leading-relaxed tracking-[0.1em] text-slate">{o.notes}</p>}
                </>
              )}
              <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                {fmtDate(o.created_at)}
                {o.plot_id && ` · ${plots.find((p) => p.id === o.plot_id)?.name ?? "PLOT"}`}
              </p>
            </div>
          </li>
        ))}
        {observations.length === 0 && (
          <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">NO LEAF PHOTOS YET — PHOTOGRAPH ONE ABOVE.</li>
        )}
      </ul>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        SCREENS FOR LEAF RUST, LEAF MINER, CERCOSPORA, BROWN LEAF SPOT AND RED SPIDER MITE · ADVISORY, NOT A LAB DIAGNOSIS
      </p>
      <PatternCaption toolSlug="crop-health" className="mt-4" />
    </div>
  );
}

/* ================================================================== */
/* 4 — FIELD INTELLIGENCE (OpenFarm pattern — live weather + soil only;  */
/* Sentinel-2 NDVI needs a provider key nobody has supplied, not built)  */
/* ================================================================== */

function FieldIntelligenceTool() {
  const bizId = useBusinessId(FARMER_HIEU);
  const sample = bizId === FARMER_HIEU;
  const [plots, setPlots] = useState<Plot[]>([]);
  const [plotId, setPlotId] = useState("");
  const [weather, setWeather] = useState<WeatherResult | null>(null);
  const [soil, setSoil] = useState<SoilProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [weatherAt, setWeatherAt] = useState<string | null>(null);
  const [ndvi, setNdvi] = useState<NdviReading | null>(null);
  const [ndviChecking, setNdviChecking] = useState(false);
  const [ndviErr, setNdviErr] = useState<string | null>(null);

  useEffect(() => {
    if (!bizId) {
      setPlots([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const rows = await selectTable<Plot>("plots");
      if (cancelled || !rows) return;
      const mine = sample ? rows : rows.filter((p) => p.owner_id === bizId);
      setPlots(mine);
      setPlotId((cur) => cur || mine[0]?.id || "");
    })();
    return () => {
      cancelled = true;
    };
  }, [bizId, sample]);

  const plot = plots.find((p) => p.id === plotId) ?? null;

  // weather and soil are live reads keyed by the plot's own coordinates — nothing is stored
  useEffect(() => {
    if (!plot) {
      setWeather(null);
      setSoil(null);
      setWeatherAt(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErr(null);
    (async () => {
      const [w, s] = await Promise.all([fetchWeather(plot.geo_lat, plot.geo_lng), fetchSoilProfile(plot.geo_lat, plot.geo_lng)]);
      if (cancelled) return;
      setWeather(w);
      setSoil(s);
      // genuine retrieval time of this live read (no fabricated timestamps — recorded at fetch completion)
      setWeatherAt(w || s ? new Date().toISOString() : null);
      if (!w && !s) setErr("WEATHER AND SOIL DATA ARE UNREACHABLE RIGHT NOW — TRY AGAIN SHORTLY.");
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [plot]);

  const [ndviStoredDays, setNdviStoredDays] = useState<number | null>(null);
  // the last stored satellite reading, if any — free; a fresh check is the farmer's own action (runNdviCheck)
  useEffect(() => {
    setNdviErr(null);
    if (!plot) {
      setNdvi(null);
      setNdviStoredDays(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const cached = await fetchNdviCached(plot.id);
      if (!cancelled) {
        setNdvi(cached);
        setNdviStoredDays(
          cached?.created_at
            ? Math.floor((Date.now() - new Date(cached.created_at).getTime()) / 86_400_000)
            : null
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [plot]);

  const checkSatellite = async () => {
    if (!plot) return;
    setNdviChecking(true);
    setNdviErr(null);
    const { reading, error } = await runNdviCheck(plot.id);
    if (reading) {
      setNdvi(reading);
      setNdviStoredDays(
        reading.created_at
          ? Math.floor((Date.now() - new Date(reading.created_at).getTime()) / 86_400_000)
          : 0
      );
    }
    if (error) setNdviErr(error);
    setNdviChecking(false);
  };

  if (!plots.length) {
    return (
      <div>
        <p className="caption">FIELD INTELLIGENCE</p>
        <p className="mt-3 font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-slate">
          MARK A PLOT IN PLOT MAP FIRST — WEATHER AND SOIL READ FROM A PLOT'S COORDINATES.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="caption">FIELD INTELLIGENCE — LIVE WEATHER + SOIL, BY PLOT</p>
        <SelectInput aria-label="Plot" value={plotId} onChange={(e) => setPlotId(e.target.value)}>
          {plots.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectInput>
      </div>
      {loading && <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">READING LIVE DATA…</p>}
      <FormError msg={err} />

      {weather && (
        <section className="mt-4 border border-[var(--hairline)] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="caption">7-DAY FORECAST — OPEN-METEO</p>
            {weatherAt && (
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                READ LIVE {weatherAt.slice(0, 16).replace("T", " ")} UTC · NOT STORED
              </p>
            )}
          </div>
          <FieldWeatherChart days={weather.days} />
          <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">GROWING DEGREE DAYS</p>
              <p className="font-mono text-xl font-semibold text-ink">{weather.gddSum}</p>
              <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate">BASE 10°C, 7-DAY SUM</p>
            </div>
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">RAIN — 7 DAYS</p>
              <p className="font-mono text-xl font-semibold text-ink">{weather.totalPrecipitationMm} MM</p>
            </div>
          </div>
          <ul className="mt-3 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
            {weather.days.map((d) => (
              <li key={d.date} className="flex items-baseline justify-between gap-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em]">
                <span className="text-slate">{d.date}</span>
                <span className="text-ink">
                  {d.tempMinC.toFixed(0)}–{d.tempMaxC.toFixed(0)}°C
                </span>
                <span className="text-slate">{d.precipitationMm.toFixed(0)} MM</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {soil && (
        <section className="mt-4 border border-[var(--hairline)] p-4">
          <p className="caption">SOIL PROFILE — SOILGRIDS, 0–5CM</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 md:grid-cols-3">
            {[
              ["PH (H2O)", soil.phH2o != null ? soil.phH2o.toFixed(1) : "—"],
              ["ORGANIC CARBON", soil.organicCarbon != null ? `${soil.organicCarbon} G/KG` : "—"],
              ["NITROGEN", soil.nitrogen != null ? `${soil.nitrogen} G/KG` : "—"],
              ["CLAY", soil.clayPct != null ? `${soil.clayPct}%` : "—"],
              ["SAND", soil.sandPct != null ? `${soil.sandPct}%` : "—"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">{k}</dt>
                <dd className="font-mono text-sm font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className="mt-4 border border-[var(--hairline)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="caption">SATELLITE VIEW — SENTINEL-2</p>
          <button
            type="button"
            onClick={() => void checkSatellite()}
            disabled={ndviChecking || !plot}
            className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] transition-colors disabled:cursor-not-allowed disabled:opacity-40"
            style={{ borderColor: GREEN, color: GREEN }}
          >
            {ndviChecking ? "CHECKING…" : "CHECK NOW"}
          </button>
        </div>
        {ndvi ? (
          <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">VEGETATION</p>
              <p className="font-mono text-xl font-semibold text-ink">{ndvi.ndvi_mean.toFixed(2)}</p>
              <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate">{ndviLabel(ndvi.ndvi_mean)}</p>
            </div>
            {ndvi.scene_date && (
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">SATELLITE PASS</p>
                <p className="font-mono text-sm font-semibold text-ink">{ndvi.scene_date}</p>
              </div>
            )}
            {ndvi.cloud_pct != null && (
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">CLOUD COVER</p>
                <p className="font-mono text-sm font-semibold text-ink">{ndvi.cloud_pct}%</p>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            NO READING YET FOR THIS PLOT — PRESS CHECK NOW.
          </p>
        )}
        {ndvi?.created_at && (
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
            STORED {fmtDate(ndvi.created_at)}
            {ndviStoredDays != null && ndviStoredDays > 10
              ? ` — ${ndviStoredDays} DAYS OLD, PRESS CHECK NOW FOR A FRESH PASS`
              : " — SENTINEL-2 PASSES ROUGHLY EVERY 5 DAYS"}
          </p>
        )}
        <FormError msg={ndviErr} />
      </section>
      <PatternCaption toolSlug="field-intelligence" className="mt-4" />
    </div>
  );
}

/* ================================================================== */
/* 5 — FARM ACTIVITIES (LiteFarm/Tania pattern — planning + an organic   */
/* certification readiness checklist, both for the farmer's own records) */
/* ================================================================== */

interface FarmActivity {
  id: string;
  plot_id: string | null;
  title: string;
  category: string;
  due_date: string | null;
  completed_at: string | null;
  notes: string | null;
  created_at: string;
}

const ACTIVITY_CATEGORIES = ["planting", "pruning", "fertilizing", "pest_control", "harvest", "irrigation", "other"] as const;

const CERT_ITEMS: { key: string; label: string }[] = [
  { key: "no_prohibited_inputs", label: "No prohibited inputs used for 36 months" },
  { key: "buffer_zone", label: "Buffer zone from conventional farms documented" },
  { key: "soil_fertility_plan", label: "Soil fertility plan on file" },
  { key: "input_records", label: "Input purchase records kept" },
  { key: "pest_plan", label: "Non-synthetic pest management plan on file" },
  { key: "water_source", label: "Water source documented" },
  { key: "storage_separation", label: "Harvest and storage kept separate from conventional lots" },
  { key: "inspection_ready", label: "Records ready for an on-farm inspection" },
];

function FarmManagementTool() {
  const bizId = useBusinessId(FARMER_HIEU);
  const sample = bizId === FARMER_HIEU;
  const [activities, setActivities] = useState<FarmActivity[]>([]);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState({ title: "", category: "other", due: "" });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bizId || sample) {
      setActivities([]);
      setChecks({});
      return;
    }
    let cancelled = false;
    (async () => {
      const [{ data: a }, { data: c }] = await Promise.all([
        supabase.from("farm_activities").select("*").eq("owner_id", bizId).order("created_at", { ascending: false }),
        supabase.from("farm_cert_checks").select("item_key, done").eq("owner_id", bizId),
      ]);
      if (cancelled) return;
      if (a) setActivities(a as FarmActivity[]);
      if (c) setChecks(Object.fromEntries((c as { item_key: string; done: boolean }[]).map((r) => [r.item_key, r.done])));
    })();
    return () => {
      cancelled = true;
    };
  }, [bizId, sample]);

  const addActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.title.trim()) {
      setError("NAME THE TASK.");
      return;
    }
    if (!bizId || sample) {
      setError("SIGN IN TO TRACK YOUR OWN ACTIVITIES.");
      return;
    }
    const row = { owner_id: bizId, title: form.title.trim(), category: form.category, due_date: form.due || null };
    const { data, error: err } = await supabase.from("farm_activities").insert(row).select("*").single();
    if (err || !data) {
      setError("WRITE FAILED — TRY AGAIN.");
      return;
    }
    setActivities((as) => [data as FarmActivity, ...as]);
    setForm({ title: "", category: "other", due: "" });
  };

  const toggleDone = async (a: FarmActivity) => {
    const done = a.completed_at ? null : new Date().toISOString();
    setActivities((as) => as.map((x) => (x.id === a.id ? { ...x, completed_at: done } : x)));
    await supabase.from("farm_activities").update({ completed_at: done }).eq("id", a.id);
  };

  const toggleCheck = async (key: string) => {
    if (!bizId || sample) return;
    const next = !checks[key];
    setChecks((c) => ({ ...c, [key]: next }));
    await supabase.from("farm_cert_checks").upsert({ owner_id: bizId, item_key: key, done: next, done_at: next ? new Date().toISOString() : null });
  };

  const readinessPct = Math.round((CERT_ITEMS.filter((i) => checks[i.key]).length / CERT_ITEMS.length) * 100);
  const open = activities.filter((a) => !a.completed_at);
  const done = activities.filter((a) => a.completed_at);

  if (!bizId || sample) {
    return (
      <div>
        <p className="caption">FARM ACTIVITIES — SIGN IN REQUIRED</p>
        <p className="mt-3 font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-slate">
          TASK PLANNING AND YOUR CERTIFICATION CHECKLIST WRITE TO YOUR OWN ACCOUNT.{" "}
          <Link to="/account" className="underline" style={{ color: GREEN }}>
            SIGN IN →
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="caption">FARM ACTIVITIES — PLANNING AND RECORD-KEEPING</p>
      <form onSubmit={addActivity} className="mt-3 grid grid-cols-3 gap-3 border border-[var(--hairline)] p-4">
        <div className="col-span-3 sm:col-span-1">
          <Field label="TASK">
            <TextInput placeholder="Prune row 3" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          </Field>
        </div>
        <Field label="CATEGORY">
          <SelectInput value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
            {ACTIVITY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replace("_", " ").toUpperCase()}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="DUE">
          <TextInput type="date" value={form.due} onChange={(e) => setForm((f) => ({ ...f, due: e.target.value }))} />
        </Field>
        <div className="col-span-3">
          <SubmitButton accent={GREEN}>ADD TASK</SubmitButton>
          <FormError msg={error} />
        </div>
      </form>

      <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {open.map((a) => (
          <li key={a.id} className="flex items-baseline justify-between gap-3 py-2">
            <button type="button" onClick={() => void toggleDone(a)} className="flex items-center gap-2 text-left">
              <span className="h-3.5 w-3.5 shrink-0 border border-[var(--hairline)]" aria-hidden="true" />
              <span className="font-mono text-xs text-ink">{a.title}</span>
            </button>
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
              {a.category.replace("_", " ")}
              {a.due_date && ` · DUE ${a.due_date}`}
            </span>
          </li>
        ))}
        {open.length === 0 && (
          <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">NO OPEN TASKS — ADD ONE ABOVE.</li>
        )}
      </ul>
      {done.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer font-mono text-[9px] uppercase tracking-[0.14em] text-slate">{done.length} DONE</summary>
          <ul className="mt-2 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
            {done.map((a) => (
              <li key={a.id} className="flex items-baseline justify-between gap-3 py-2">
                <button type="button" onClick={() => void toggleDone(a)} className="flex items-center gap-2 text-left">
                  <span
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center border text-[9px]"
                    style={{ borderColor: GREEN, color: GREEN }}
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  <span className="font-mono text-xs text-slate line-through">{a.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <section className="mt-5 border border-[var(--hairline)] p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="caption">ORGANIC CERTIFICATION READINESS</p>
          <p className="font-mono text-sm font-semibold" style={{ color: GREEN }}>
            {readinessPct}%
          </p>
        </div>
        <div className="mt-2 h-2 w-full bg-fabric-deep">
          <div className="h-full transition-all duration-700" style={{ width: `${readinessPct}%`, backgroundColor: GREEN }} />
        </div>
        <ul className="mt-3 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
          {CERT_ITEMS.map((i) => (
            <li key={i.key}>
              <button type="button" onClick={() => void toggleCheck(i.key)} className="flex w-full items-center gap-2 py-2 text-left">
                <span
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center border text-[9px]"
                  style={checks[i.key] ? { borderColor: GREEN, color: GREEN } : { borderColor: "var(--hairline)" }}
                >
                  {checks[i.key] ? "✓" : ""}
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink">{i.label}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
          A WORKING CHECKLIST FOR YOUR OWN RECORDS — NOT A CERTIFYING BODY'S STANDARD.
        </p>
      </section>
      <PatternCaption toolSlug="farm-management" className="mt-4" />
    </div>
  );
}

/* ================================================================== */
/* 6 — SENSOR READINGS (ersha-os pattern — manual entry today; a device- */
/* ingest token for real hardware is a natural next step, not built)     */
/* ================================================================== */

interface SensorReading {
  id: string;
  plot_id: string | null;
  sensor_type: string;
  value: number;
  unit: string;
  note: string | null;
  recorded_at: string;
}

const SENSOR_TYPES: { type: string; label: string; unit: string; low?: number; lowMsg?: string }[] = [
  { type: "soil_moisture", label: "SOIL MOISTURE", unit: "%", low: 20, lowMsg: "LOW — CONSIDER IRRIGATION" },
  { type: "soil_temp", label: "SOIL TEMP", unit: "°C" },
  { type: "air_temp", label: "AIR TEMP", unit: "°C" },
  { type: "humidity", label: "HUMIDITY", unit: "%" },
  { type: "rainfall", label: "RAINFALL", unit: "MM" },
];

function SensorMonitorTool() {
  const bizId = useBusinessId(FARMER_HIEU);
  const sample = bizId === FARMER_HIEU;
  const [plots, setPlots] = useState<Plot[]>([]);
  const [readings, setReadings] = useState<SensorReading[]>([]);
  const [form, setForm] = useState({ plotId: "", type: "soil_moisture", value: "", note: "" });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bizId || sample) {
      setPlots([]);
      setReadings([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const [{ data: p }, { data: r }] = await Promise.all([
        supabase.from("plots").select("*").eq("owner_id", bizId),
        supabase.from("sensor_readings").select("*").eq("owner_id", bizId).order("recorded_at", { ascending: false }).limit(100),
      ]);
      if (cancelled) return;
      if (p) setPlots(p as Plot[]);
      if (r) setReadings(r as SensorReading[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [bizId, sample]);

  const latest = (type: string) => readings.find((r) => r.sensor_type === type) ?? null;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const value = Number(form.value);
    if (form.value.trim() === "" || Number.isNaN(value)) {
      setError("ENTER A READING.");
      return;
    }
    if (!bizId || sample) {
      setError("SIGN IN TO LOG YOUR OWN READINGS.");
      return;
    }
    const spec = SENSOR_TYPES.find((s) => s.type === form.type)!;
    const row = { owner_id: bizId, plot_id: form.plotId || null, sensor_type: form.type, value, unit: spec.unit, note: form.note || null };
    const { data, error: err } = await supabase.from("sensor_readings").insert(row).select("*").single();
    if (err || !data) {
      setError("WRITE FAILED — TRY AGAIN.");
      return;
    }
    setReadings((rs) => [data as SensorReading, ...rs]);
    setForm((f) => ({ ...f, value: "", note: "" }));
  };

  if (!bizId || sample) {
    return (
      <div>
        <p className="caption">SENSOR READINGS — SIGN IN REQUIRED</p>
        <p className="mt-3 font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-slate">
          LOGGED READINGS WRITE TO YOUR OWN ACCOUNT.{" "}
          <Link to="/account" className="underline" style={{ color: GREEN }}>
            SIGN IN →
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="caption">SENSOR READINGS — SOIL AND WEATHER, LOGGED BY HAND OR DEVICE</p>
      <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3">
        {SENSOR_TYPES.map((s) => {
          const r = latest(s.type);
          const low = !!(r && s.low != null && r.value < s.low);
          return (
            <div key={s.type} className="border border-[var(--hairline)] px-3 py-3">
              <p className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">{s.label}</p>
              <p className="mt-1 font-mono text-xl font-semibold text-ink">{r ? `${r.value}${s.unit}` : "—"}</p>
              {low && <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-oxblood">{s.lowMsg}</p>}
              {r && <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-slate">{fmtDate(r.recorded_at)}</p>}
            </div>
          );
        })}
      </div>

      <form onSubmit={onSubmit} className="mt-4 grid grid-cols-2 gap-3 border border-[var(--hairline)] p-4 md:grid-cols-4">
        <Field label="TYPE">
          <SelectInput value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
            {SENSOR_TYPES.map((s) => (
              <option key={s.type} value={s.type}>
                {s.label}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="READING">
          <TextInput type="number" step="0.1" placeholder="18.5" value={form.value} onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))} />
        </Field>
        <Field label="PLOT">
          <SelectInput value={form.plotId} onChange={(e) => setForm((f) => ({ ...f, plotId: e.target.value }))}>
            <option value="">NO PLOT TAGGED</option>
            {plots.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="NOTE">
          <TextInput placeholder="Optional" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
        </Field>
        <div className="col-span-2 md:col-span-4">
          <SubmitButton accent={GREEN}>LOG READING</SubmitButton>
          <FormError msg={error} />
        </div>
      </form>

      <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {readings.slice(0, 20).map((r) => (
          <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
            <span className="font-mono text-xs font-semibold text-ink">
              {r.value}
              {r.unit} · {SENSOR_TYPES.find((s) => s.type === r.sensor_type)?.label ?? r.sensor_type}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              {fmtDate(r.recorded_at)}
              {r.plot_id && ` · ${plots.find((p) => p.id === r.plot_id)?.name ?? "PLOT"}`}
              {r.note && ` · ${r.note}`}
            </span>
          </li>
        ))}
        {readings.length === 0 && (
          <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">NO READINGS YET — LOG ONE ABOVE.</li>
        )}
      </ul>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        MANUAL ENTRY TODAY — A DEVICE-INGEST TOKEN FOR REAL SENSORS IS A NATURAL NEXT STEP.
      </p>
      <PatternCaption toolSlug="sensor-monitor" className="mt-4" />
    </div>
  );
}

/* ================================================================== */
/* 7 — EXPORT READINESS ("eudr-compliance" slug — never the acronym in   */
/* farmer-facing copy, per docs/eudr-compliance-concept.md §1. Reuses    */
/* the plots table's existing boundary/capture_method from Plot Map's    */
/* walk-the-edge flow; risk screening stays unconfigured — no fabricated */
/* deforestation data without a real forest-monitoring source.)          */
/* ================================================================== */

function ExportReadinessTool() {
  const bizId = useBusinessId(FARMER_HIEU);
  const sample = bizId === FARMER_HIEU;
  const [plots, setPlots] = useState<Plot[]>([]);
  const [profile, setProfile] = useState<{ display_name: string; business_name: string | null; location: string | null; country: string | null } | null>(
    null
  );
  const [riskChecks, setRiskChecks] = useState<Record<string, { deforestation_flagged: boolean; checked_at: string }>>({});

  useEffect(() => {
    if (!bizId) {
      setPlots([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const rows = await selectTable<Plot>("plots");
      if (cancelled) return;
      const mine = sample ? (rows ?? []) : (rows ?? []).filter((p) => p.owner_id === bizId);
      setPlots(mine);
    })();
    return () => {
      cancelled = true;
    };
  }, [bizId, sample]);

  useEffect(() => {
    if (!bizId || sample) {
      setProfile(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("profiles").select("display_name, business_name, location, country").eq("id", bizId).maybeSingle();
      if (!cancelled && data) setProfile(data as NonNullable<typeof profile>);
    })();
    return () => {
      cancelled = true;
    };
  }, [bizId, sample]);

  // plot_risk_checks is publicly readable (demo-parity RLS) — only completed, reviewer-submitted
  // checks appear here; nothing is computed on the farmer's own device
  useEffect(() => {
    if (!plots.length) {
      setRiskChecks({});
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("plot_risk_checks")
        .select("plot_id, deforestation_flagged, checked_at")
        .in("plot_id", plots.map((p) => p.id))
        .order("checked_at", { ascending: false });
      if (cancelled || !data) return;
      const byPlot: Record<string, { deforestation_flagged: boolean; checked_at: string }> = {};
      for (const row of data as { plot_id: string; deforestation_flagged: boolean; checked_at: string }[]) {
        if (!byPlot[row.plot_id]) byPlot[row.plot_id] = { deforestation_flagged: row.deforestation_flagged, checked_at: row.checked_at };
      }
      setRiskChecks(byPlot);
    })();
    return () => {
      cancelled = true;
    };
  }, [plots]);

  const ready = plots.filter((p) => p.boundary);
  const needsHelp = plots.filter((p) => !p.boundary);
  const pct = plots.length ? Math.round((ready.length / plots.length) * 100) : 0;

  const downloadRecord = (plot: Plot) => {
    const check = riskChecks[plot.id];
    const record = {
      generated_at: new Date().toISOString(),
      producer: profile?.business_name || profile?.display_name || "—",
      location: [profile?.location, profile?.country].filter(Boolean).join(", ") || "—",
      plot: {
        name: plot.name,
        variety: plot.variety,
        area_ha: plot.area_ha,
        geolocation: plot.boundary ?? { type: "Point", coordinates: [plot.geo_lng, plot.geo_lat] },
        capture_method: plot.capture_method ?? "point",
      },
      risk_screening: check
        ? `Checked ${check.checked_at.slice(0, 10)} — ${check.deforestation_flagged ? "flagged for review by the exporter" : "no concern noted"}`
        : "NOT YET CHECKED — this plot is in the review queue",
    };
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `export-record-${plot.name.toLowerCase().replace(/\s+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!plots.length) {
    return (
      <div>
        <p className="caption">EXPORT READINESS</p>
        <p className="mt-3 font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-slate">
          MARK A PLOT IN PLOT MAP FIRST — BUYERS NEED TO KNOW WHERE YOUR COFFEE GROWS.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="caption">
          EXPORT READINESS — {ready.length}/{plots.length} PLOTS READY
        </p>
        <p className="font-mono text-sm font-semibold" style={{ color: GREEN }}>
          {pct}%
        </p>
      </div>
      <div className="mt-2 h-2 w-full bg-fabric-deep">
        <div className="h-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: GREEN }} />
      </div>

      <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {plots.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <div>
              <p className="font-display text-base text-ink">{p.name}</p>
              <p
                className="font-mono text-[10px] uppercase tracking-[0.12em]"
                style={{ color: !p.boundary ? "var(--oxblood)" : riskChecks[p.id] ? GREEN : "var(--status-review)" }}
              >
                {!p.boundary ? "NEEDS YOUR HELP — WALK THE EDGE IN PLOT MAP" : riskChecks[p.id] ? "READY ✓" : "BEING CHECKED"}
              </p>
            </div>
            {p.boundary && (
              <button
                type="button"
                onClick={() => downloadRecord(p)}
                className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                style={{ borderColor: GREEN, color: GREEN }}
              >
                DOWNLOAD RECORD →
              </button>
            )}
          </li>
        ))}
      </ul>
      {needsHelp.length > 0 && (
        <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-oxblood">
          {needsHelp.length} PLOT{needsHelp.length > 1 ? "S" : ""} STILL NEED{needsHelp.length > 1 ? "" : "S"} THEIR EDGES MARKED.
        </p>
      )}
      <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-[0.14em] text-slate">
        THE RECORD HAS YOUR PLOT'S LOCATION, AREA AND HOW IT WAS MARKED — WHAT A BUYER'S EXPORT PAPERWORK NEEDS. "BEING CHECKED" MEANS AUCTUM
        STAFF ARE LOOKING AT IT — THIS NEVER HOLDS UP YOUR PAYMENT AT THE FLOOR PRICE.
      </p>
      <PatternCaption toolSlug="eudr-compliance" className="mt-4" />
    </div>
  );
}

/* ================================================================== */
/* 8 — LEARN CATALOG                                                    */
/* The same curriculum the Learn page teaches (src/lib/education):      */
/* six tracks, their real modules, server-recorded progress. Enrollment  */
/* goes through edu_enroll; each module opens on the Learn page.        */
/* ================================================================== */

function LearnCatalogTool() {
  const { user } = useAuth();
  const [locale] = useState<LocaleCode>(() => storedLocale() ?? "vi");
  const edu = useEducation(locale, !!user);
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const r = edu.readiness;

  const enroll = async (courseId: string, title: string) => {
    setPending(courseId);
    const { error } = await supabase.rpc("edu_enroll", { p_course: courseId });
    setPending(null);
    if (error) setNote(`NOT ENROLLED — ${error.message.toUpperCase()}`);
    else {
      setNote(`ENROLLED — ${title.toUpperCase()} · WRITTEN TO YOUR TRANSCRIPT`);
      edu.refresh();
    }
  };

  return (
    <div>
      <p className="caption">
        FREE EDUCATION — {edu.catalog.length} TRACKS · {edu.catalog.reduce((n, c) => n + c.modules.length, 0)} MODULES · VIETNAMESE-FIRST FOR TRACK D
      </p>
      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        {edu.mode === "live" ? "LIVE — PROGRESS AND GRADES FROM THE SERVER" : "BUNDLED CATALOG — ENROLLMENT OPENS SOON"}
      </p>
      {edu.catalog.map((c) => {
        const lessons = c.modules.flatMap((m) => m.lessons);
        const done = lessons.filter((l) => r.completedLessons.includes(l.id)).length;
        const pct = lessons.length ? Math.round((done / lessons.length) * 100) : 0;
        const enrolled = r.enrolledCourses.includes(c.id);
        return (
          <section key={c.id} className="mt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em]" style={{ color: GREEN }}>
                TRACK {c.track} — {c.title}
                {c.credentialType ? ` · ${c.credentialType}${c.isGating ? "" : " (ADVISORY)"}` : " · NO CREDENTIAL"}
              </p>
              {enrolled ? (
                <Link to={`/app/learn?module=${c.modules[0].code}`} className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: GREEN }}>
                  ENROLLED ✓ · {pct}% · CONTINUE →
                </Link>
              ) : user && edu.mode === "live" ? (
                <button
                  type="button"
                  disabled={pending === c.id}
                  onClick={() => void enroll(c.id, c.title)}
                  className="border px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] disabled:opacity-40"
                  style={{ borderColor: GREEN, color: GREEN }}
                >
                  {pending === c.id ? "WRITING…" : "ENROLL →"}
                </button>
              ) : (
                <Link to={user ? `/app/learn?module=${c.modules[0].code}` : "/account?next=%2Fapp%2Fbiz%3Ftool%3Dlearn-catalog"} className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] underline" style={{ color: GREEN }}>
                  {user ? "OPEN →" : "SIGN IN TO ENROLL →"}
                </Link>
              )}
            </div>
            <ul className="mt-2 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
              {c.modules.map((m) => {
                const moduleDone = m.lessons.every((l) => r.completedLessons.includes(l.id));
                const minutes = m.lessons.reduce((n, l) => n + l.estMinutes, 0);
                return (
                  <li key={m.id}>
                    <Link to={`/app/learn?module=${m.code}`} className="flex items-center gap-3 py-2 hover:bg-fabric-deep">
                      <span className="w-8 shrink-0 font-mono text-[10px] text-slate">{m.code}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{m.title}</span>
                      <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                        {moduleDone ? "DONE ✓" : `${minutes} MIN`}
                        {m.assessments.length ? ` · ${m.assessments.map((a) => a.kind.replace("_", " ")).join(" + ")}` : ""}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {note && (
        <p className="mt-3 border border-[var(--hairline)] bg-fabric-deep px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">{note}</p>
      )}
      <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        GROW MORE, SELL HIGHER, LEARN FREE · NO CREDENTIAL EVER GATES A FLOOR PAYMENT
      </p>
      <PatternCaption toolSlug="learn-catalog" className="mt-4" />
    </div>
  );
}

/* ================================================================== */
/* Registry — keyed by tool slug (wired into Biz.tsx at merge)          */
/* ================================================================== */

export const FARMER_TOOLS: Record<string, FC> = {
  "fermentation-lab": FermentationLab,
  "price-benchmark": PriceBenchmarkTool,
  "income-guarantee-tracker": IncomeGuaranteeTool,
  "crop-health": CropHealthTool,
  "field-intelligence": FieldIntelligenceTool,
  "farm-management": FarmManagementTool,
  "sensor-monitor": SensorMonitorTool,
  "eudr-compliance": ExportReadinessTool,
  "learn-catalog": LearnCatalogTool,
  "lot-provenance-share": LotProvenanceShareTool,
};
