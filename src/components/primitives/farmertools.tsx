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
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import { FALLBACK_COURSES } from "@/lib/fallback-data";
import type { Course } from "@/lib/fallback-data";
import {
  FALLBACK_FARMER_PAYOUTS,
  FALLBACK_PRICE_BENCHMARKS,
  FARMER_DISPLAY,
  FARMER_ECONOMICS,
} from "@/components/primitives/data";
import type {
  EnrollmentRow,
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
  const [rows, setRows] = useState<PriceBenchmark[]>(FALLBACK_PRICE_BENCHMARKS);
  const [payouts, setPayouts] = useState<FarmerPayout[]>(FALLBACK_FARMER_PAYOUTS);
  const [live, setLive] = useState(false);
  const [stamp, setStamp] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [pb, fp] = await Promise.all([
        selectTable<PriceBenchmark>("price_benchmarks"),
        selectTable<FarmerPayout>("farmer_payouts"),
      ]);
      if (cancelled) return;
      if (pb) {
        setRows(pb);
        setLive(true);
      }
      if (fp) setPayouts(fp);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /* farmer's realized farmgate — floor rows only: amount ÷ lb */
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
  const [payouts, setPayouts] = useState<FarmerPayout[]>(FALLBACK_FARMER_PAYOUTS);
  const [live, setLive] = useState(false);
  const [form, setForm] = useState({ kind: "floor", amount: "", memo: "" });
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    (async () => {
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
  }, []);

  /* the farmer = the ledger identity with the most settled rows */
  const farmerIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of payouts) counts.set(p.farmer_id, (counts.get(p.farmer_id) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }, [payouts]);
  const [farmerIdx, setFarmerIdx] = useState(0);
  const farmerId = farmerIds[Math.min(farmerIdx, farmerIds.length - 1)] ?? "toi-nguyen";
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
    let ok = false;
    try {
      const { error: err } = await supabase.from("farmer_payouts").insert({
        farmer_id: row.farmer_id,
        kind: row.kind,
        amount_usd: row.amount_usd,
        lb: row.lb,
        cup_score: row.cup_score,
        memo: row.memo,
        settled_at: row.settled_at,
      });
      ok = !err;
    } catch {
      ok = false;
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
/* 3 — LEARN CATALOG                                                    */
/* ================================================================== */

const TRACK_NAMES: Record<string, string> = {
  A: "TRACK A — THE LEDGER",
  B: "TRACK B — THE CUP",
  C: "TRACK C — THE ROAST",
  D: "TRACK D — THE FIELD",
  E: "TRACK E — THE MARGIN",
  F: "TRACK F — THE PROOF",
};

function LearnCatalogTool() {
  const [courses, setCourses] = useState<Course[]>(FALLBACK_COURSES);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [note, setNote] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      const [c, e] = await Promise.all([
        selectTable<Course>("courses"),
        selectTable<EnrollmentRow>("enrollments"),
      ]);
      if (!mounted.current) return;
      // live rows carry `module` ("A · Cupper Certification"), not the Course shape —
      // normalise so tracks group correctly and nothing renders "undefined"
      if (c && c.length) {
        setCourses(
          (c as (Course & { module?: string | null })[]).map((row) => {
            const module = (row.module ?? "").trim();
            const track = (row.track ?? module.charAt(0).toUpperCase()) as Course["track"];
            return {
              id: row.id,
              track,
              slug: row.slug ?? row.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
              title: row.title,
              credential: row.credential ?? module.replace(/^[A-F]\s*·\s*/, ""),
              lessons: row.lessons ?? 1,
              pass_mark: row.pass_mark ?? 80,
            };
          })
        );
      }
      if (e) setEnrollments(e);
    })();
    return () => {
      mounted.current = false;
    };
  }, []);

  const enrolledMap = useMemo(() => {
    const m = new Map<string, EnrollmentRow>();
    for (const e of enrollments) {
      const cur = m.get(e.course_id);
      if (!cur || e.progress > cur.progress) m.set(e.course_id, e);
    }
    return m;
  }, [enrollments]);

  const enroll = async (course: Course) => {
    if (pending.has(course.id) || enrolledMap.has(course.id)) return;
    setPending((s) => new Set(s).add(course.id));
    /* optimistic — ENROLLED ✓ at 0% immediately */
    const optimistic: EnrollmentRow = {
      id: `local-${demoHash(course.id + Date.now()).slice(0, 12)}`,
      profile_id: null,
      course_id: course.id,
      progress: 0,
      completed_at: null,
    };
    setEnrollments((es) => [...es, optimistic]);
    let ok = false;
    try {
      const { error } = await supabase
        .from("enrollments")
        .insert({ profile_id: null, course_id: course.id, progress: 0 });
      ok = !error;
    } catch {
      ok = false;
    }
    if (!mounted.current) return;
    setPending((s) => {
      const n = new Set(s);
      n.delete(course.id);
      return n;
    });
    if (!ok) {
      setEnrollments((es) => es.map((e) => (e.id === optimistic.id ? { ...e, localOnly: true } : e)));
      setNote("ENROLLED LOCALLY — WILL SYNC WHEN THE NETWORK RETURNS.");
    } else {
      setNote(`ENROLLED — ${course.title.toUpperCase()} · WRITTEN TO THE LEDGER ✓`);
    }
  };

  const byTrack = useMemo(() => {
    const m = new Map<string, Course[]>();
    for (const c of courses) {
      const arr = m.get(c.track) ?? [];
      arr.push(c);
      m.set(c.track, arr);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [courses]);

  return (
    <div>
      <p className="caption">FREE EDUCATION — {courses.length} COURSES · VIETNAMESE-FIRST</p>

      {byTrack.map(([track, list]) => (
        <section key={track} className="mt-4">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em]" style={{ color: GREEN }}>
            {TRACK_NAMES[track] ?? `TRACK ${track}`}
          </p>
          <ul className="mt-2 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
            {list.map((c) => {
              const enr = enrolledMap.get(c.id);
              const isPending = pending.has(c.id);
              return (
                <li key={c.id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-display text-lg leading-tight text-ink">{c.title}</h4>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                        <span>
                          {c.lessons} LESSON{c.lessons === 1 ? "" : "S"}
                        </span>
                        <span className="border px-1.5 py-0.5" style={{ borderColor: GREEN, color: GREEN }}>
                          FREE
                        </span>
                        <span className="border border-[var(--hairline)] px-1.5 py-0.5">
                          CERTIFIED · PASS ≥{c.pass_mark}%
                        </span>
                      </p>
                      {track === "D" && (
                        <p className="mt-1 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">
                          OFFLINE PACK AVAILABLE — SAVE IT IN THE OFFLINE PACKS TAB
                        </p>
                      )}
                      {enr && (
                        <div className="mt-2">
                          <div className="h-2 w-full bg-[var(--parchment-deep)]">
                            <div
                              className="h-full transition-all duration-700"
                              style={{ width: `${enr.progress}%`, backgroundColor: GREEN, transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
                            />
                          </div>
                          <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                            PROGRESS {enr.progress}% {enr.localOnly && "· LOCAL ONLY — WILL SYNC"}
                          </p>
                        </div>
                      )}
                    </div>
                    {enr ? (
                      <Link
                        to="/app/learn"
                        className="flex min-h-[64px] w-28 shrink-0 flex-col items-center justify-center border px-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]"
                        style={{ borderColor: GREEN, color: GREEN }}
                      >
                        <span>ENROLLED ✓</span>
                        <span className="mt-0.5">CONTINUE →</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => enroll(c)}
                        className="flex min-h-[64px] w-28 shrink-0 items-center justify-center border px-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] disabled:opacity-40"
                        style={{ borderColor: GREEN, color: GREEN }}
                      >
                        {isPending ? "WRITING…" : "ENROLL →"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {note && (
        <p className="mt-3 border border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
          {note}
        </p>
      )}
      <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        GROW MORE, SELL HIGHER, LEARN FREE · CREDENTIAL — {enrolledMap.size} ENROLLMENT{enrolledMap.size === 1 ? "" : "S"} ON YOUR LEDGER
      </p>
      <PatternCaption toolSlug="learn-catalog" className="mt-4" />
    </div>
  );
}

/* ================================================================== */
/* Registry — keyed by tool slug (wired into Biz.tsx at merge)          */
/* ================================================================== */

export const FARMER_TOOLS: Record<string, FC> = {
  "price-benchmark": PriceBenchmarkTool,
  "income-guarantee-tracker": IncomeGuaranteeTool,
  "learn-catalog": LearnCatalogTool,
};
