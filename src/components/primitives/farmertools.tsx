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
import { markStep } from "@/lib/onboardingClient";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { FC } from "react";
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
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
  FormError,
  LocalOnlyNote,
} from "@/components/primitives/biztools";
import type { Plot } from "@/components/primitives/biztools";
import CameraCapture from "@/components/camera/CameraCapture";

import { FermentationLab } from "@/components/foundry/FermentationLab";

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
  const [payouts, setPayouts] = useState<FarmerPayout[]>(FALLBACK_FARMER_PAYOUTS);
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
                  <div className="relative mt-1 h-4 w-full bg-[var(--parchment-deep)]">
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
        <p className="mt-2 border border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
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
        <div className="relative mt-2 h-4 w-full bg-[var(--parchment-deep)]">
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
          <p className="border border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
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
    if (!user) {
      setError("SIGN IN TO USE CROP HEALTH.");
      return;
    }
    setPhase("uploading");
    const path = `${user.id}/crop-health/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error: upErr } = await supabase.storage.from("field-photos").upload(path, blob, { contentType: "image/jpeg" });
    if (!mounted.current) return;
    if (upErr) {
      setPhase("idle");
      setError("UPLOAD FAILED — CHECK YOUR CONNECTION AND TRY AGAIN.");
      return;
    }
    setPhase("analyzing");
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setPhase("idle");
        setError("SIGN IN TO USE CROP HEALTH.");
        return;
      }
      const res = await fetch(`${SUPABASE_URL}/functions/v1/crop-health`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` },
        body: JSON.stringify({ photo_path: path, plot_id: plotId || undefined }),
      });
      const j = (await res.json().catch(() => ({}))) as { observation?: CropObservation; error?: string };
      if (!mounted.current) return;
      if (!res.ok) {
        setError(j.error ?? `Crop Health is unavailable (${res.status}).`);
        return;
      }
      if (j.observation) setObservations((os) => [j.observation!, ...os]);
      if (j.error) setError(j.error);
    } catch {
      if (mounted.current) setError("COULD NOT REACH CROP HEALTH — TRY AGAIN.");
    } finally {
      if (mounted.current) setPhase("idle");
    }
  };

  if (!user) {
    return (
      <div>
        <p className="caption">CROP HEALTH — SIGN IN REQUIRED</p>
        <p className="mt-3 font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-slate">
          PHOTO-BASED DISEASE SCREENING WRITES TO YOUR OWN ACCOUNT.{" "}
          <Link to="/account" className="underline" style={{ color: GREEN }}>
            SIGN IN →
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="caption">CROP HEALTH — PHOTOGRAPH A LEAF, AI SCREENS FOR 5 COMMON PROBLEMS</p>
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
      </div>

      {camera ? (
        <CameraCapture title="PHOTOGRAPH THE LEAF" onPhoto={(b) => void onPhoto(b)} onClose={() => setCamera(false)} />
      ) : (
        <button
          type="button"
          onClick={() => setCamera(true)}
          disabled={phase !== "idle"}
          className="mt-4 flex min-h-[64px] w-full items-center justify-center border px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors disabled:opacity-40"
          style={{ borderColor: GREEN, color: GREEN }}
        >
          {phase === "uploading" ? "UPLOADING…" : phase === "analyzing" ? "ANALYZING…" : "PHOTOGRAPH A LEAF →"}
        </button>
      )}
      <FormError msg={error} />

      <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {observations.map((o) => (
          <li key={o.id} className="flex items-start gap-3 py-3">
            {thumbs[o.id] ? (
              <img src={thumbs[o.id]} alt="" className="h-14 w-14 shrink-0 border border-[var(--hairline)] object-cover" />
            ) : (
              <div className="h-14 w-14 shrink-0 border border-[var(--hairline)] bg-[var(--parchment-deep)]" />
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
/* 4 — LEARN CATALOG                                                    */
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
                    <Link to={`/app/learn?module=${m.code}`} className="flex items-center gap-3 py-2 hover:bg-[var(--parchment-deep)]">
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
        <p className="mt-3 border border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">{note}</p>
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
  "learn-catalog": LearnCatalogTool,
};
