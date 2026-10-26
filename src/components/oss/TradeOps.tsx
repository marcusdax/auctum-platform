/**
 * ROASTER / MARKET · trade-operations extensions
 *
 *  QualityInspection (ERPNext Quality Inspection doctype): intake readings
 *     checked against acceptance criteria → accepted / hold / rejected; an
 *     accepted inspection is the evidence behind the "quality attested" badge.
 *  RfqBoard (ERPNext Request for Quotation → Supplier Quotation): publish a
 *     spec, collect quotes, compare landed value vs. verified badges, award.
 *  PriceLists (Medusa price lists / customer groups): per-group discounts
 *     with minimum quantities, applied live to the roaster catalog.
 *  OrderCycles (Open Food Network order cycles + Foodsoft shared ledger):
 *     upcoming → open → closed → finalized windows over listings; on
 *     finalize, every commitment becomes a ledger charge and balances settle.
 */
import ToolEmpty from "@/components/app/ToolEmpty";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { NO_BUSINESS, useBusinessId } from "@/lib/owner";
import { useTable } from "@/lib/store";
import {
  ROASTER_ID,
  SEED_CYCLE_LEDGER,
  SEED_ORDER_CYCLES,
  SEED_PRICE_LISTS,
  SEED_QUALITY_INSPECTIONS,
  SEED_RFQ_QUOTES,
  SEED_RFQS,
  type CycleLedgerEntry,
  type OrderCycle,
  type PriceList,
  type QualityInspection,
  type Rfq,
  type RfqQuote,
} from "@/lib/oss-seeds";
import { Link } from "react-router-dom";
import { Btn, Cap, Err, In, Lbl, ModeNote, Receipt, Sel, Table, fmtDate, fmtUsd } from "@/components/oss/kit";
import { MOISTURE_BAND } from "@/lib/education/policy";
import { checkGate, storedLocale, type ReadinessAction } from "@/lib/education/api";
import { CustomerGroups } from "@/components/oss/Commerce";
import { CycleCommitBox } from "@/components/oss/CycleOps";
import { useAuth } from "@/lib/auth";

const ROASTER = "var(--c-roaster)";

interface LotLite {
  id: string;
  name: string;
}
interface ListingLite {
  id: string;
  title: string;
  listing_type: string;
  price_per_kg: number | null;
  quantity_kg: number | null;
  min_commit_kg: number | null;
}

const FALLBACK_LOTS: LotLite[] = [
  { id: "9011aaf1-c859-48cc-880c-0b04d31b294b", name: "LOT 26-014 · Cold-Front Anaerobic Honey" },
  { id: "368caa63-f24f-46dd-8431-f06d23e2d4ad", name: "LOT 26-007 · Vương Family Java Arabica" },
  { id: "19605ade-aae9-46b1-b619-f51d5f7ef86c", name: "LOT 26-021 · 96B Liberica Revival" },
  { id: "10e3a60e-bb93-4324-8f72-5868e81b6c8e", name: "LOT 26-003 · Luna Láctea" },
];
/** Lots intake can receive — shared with the green-inventory tab. */
export const INTAKE_LOTS = FALLBACK_LOTS;
const FALLBACK_LISTINGS: ListingLite[] = [
  { id: "0b0c29cc-de8f-4f99-ba4f-47af9f38b279", title: "Fine Robusta · Cold-Front Anaerobic Honey", listing_type: "lot", price_per_kg: 12.56, quantity_kg: 1200, min_commit_kg: 60 },
  { id: "67f71687-99ad-4213-9898-edc35b597005", title: "Java Arabica · Lạc Dương Washed", listing_type: "lot", price_per_kg: 17.6, quantity_kg: 900, min_commit_kg: 60 },
  { id: "2358a49f-5ce4-4758-b343-57652552928b", title: "Cooperative Purchase · Liberica Revival 300 kg", listing_type: "group_buy", price_per_kg: 15.4, quantity_kg: 300, min_commit_kg: 300 },
  { id: "5413a392-2611-49ac-a215-917d38fc5486", title: "Cherry Bulk Buy · Đắk Lắk Harvest Pool", listing_type: "cherry_bulk", price_per_kg: 3.2, quantity_kg: 4000, min_commit_kg: 4000 },
];

function useLiveList<T>(table: string, cols: string, fallback: T[], reloadKey = 0): T[] {
  const [rows, setRows] = useState<T[]>(fallback);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase.from(table).select(cols);
        if (!cancelled && !error && data?.length) setRows(data as T[]);
      } catch {
        /* fallback */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [table, cols, reloadKey]);
  return rows;
}

/* ================================================================== */
/* QUALITY INSPECTION                                                   */
/* ================================================================== */

/** SCA green-grading style acceptance criteria. Moisture is the Revenue Share Exhibit A band, owned by the education policy module. */
export const QC_CRITERIA = {
  moisture: [MOISTURE_BAND.min, MOISTURE_BAND.max] as const, // %
  waterActivity: 0.7, // max aw
  cat1Max: 0, // Specialty Grade: zero Category-1 defects
  cat2Max: 5, // ≤ 5 Category-2 defects per 350 g
  screenMin: 15,
  cupMin: 80,
};

export function qcVerdict(q: { moisture_pct: number; water_activity: number; defects_cat1: number; defects_cat2: number; screen_size: number; cup_score: number | null }) {
  const fails: string[] = [];
  if (q.moisture_pct < QC_CRITERIA.moisture[0] || q.moisture_pct > QC_CRITERIA.moisture[1]) fails.push(`MOISTURE ${q.moisture_pct}% OUTSIDE ${QC_CRITERIA.moisture[0]}–${QC_CRITERIA.moisture[1]}%`);
  if (q.water_activity > QC_CRITERIA.waterActivity) fails.push(`aw ${q.water_activity} > 0.70`);
  if (q.defects_cat1 > QC_CRITERIA.cat1Max) fails.push(`${q.defects_cat1} CAT-1 DEFECTS`);
  if (q.defects_cat2 > QC_CRITERIA.cat2Max) fails.push(`${q.defects_cat2} CAT-2 DEFECTS > 5`);
  if (q.screen_size < QC_CRITERIA.screenMin) fails.push(`SCREEN ${q.screen_size} < 15`);
  if (q.cup_score == null) return { verdict: "hold" as const, fails: [...fails, "AWAITING CUP SCORE"] };
  if (q.cup_score < QC_CRITERIA.cupMin) fails.push(`CUP ${q.cup_score} < 80`);
  return { verdict: fails.length ? ("rejected" as const) : ("accepted" as const), fails };
}

const CUP_ACTION = "cupping.independent_standard_check";

/** Recording a cup score needs CUPPER_TIER_2 (curriculum spec §11, QC module). Checked server-side by edu_can. */
function useCupGate() {
  const { user } = useAuth();
  const [gate, setGate] = useState<ReadinessAction | null | "unavailable">(null);
  useEffect(() => {
    let cancelled = false;
    void checkGate(CUP_ACTION, storedLocale() ?? "en").then((g) => !cancelled && setGate(g ?? "unavailable"));
    return () => {
      cancelled = true;
    };
  }, [user]);
  return gate;
}

function CupGateNote({ gate }: { gate: ReadinessAction | null | "unavailable" }) {
  if (gate === null) return <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">CHECKING CUPPER_TIER_2…</p>;
  if (gate === "unavailable")
    return (
      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        CREDENTIAL CHECK UNAVAILABLE (EDUCATION MIGRATION PENDING) — CUP SCORES ARE RECORDED WITHOUT A CUPPER_TIER_2 CHECK UNTIL IT IS APPLIED.
      </p>
    );
  if (gate.mode === "ok") return <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--status-verified)" }}>CUPPER_TIER_2 ✓ — YOU MAY RECORD A CUP SCORE</p>;
  if (gate.mode === "signed_out")
    return (
      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-oxblood">
        A CUP SCORE NEEDS A SIGNED-IN CUPPER HOLDING CUPPER_TIER_2.{" "}
        <Link to="/account?next=%2Fapp%2Fbiz%3Ftier%3Droaster%26tool%3Dlot-verify%26tab%3Dintake-qc" className="underline">SIGN IN →</Link>
      </p>
    );
  const color = gate.mode === "block" ? "var(--oxblood)" : "var(--status-review)";
  return (
    <div className="border-l-2 py-1 pl-3" style={{ borderColor: color }}>
      <p className="text-sm text-ink">{gate.sentence}</p>
      {gate.remedy && (
        <Link to={`/app/learn?module=${gate.remedy.module}`} className="mt-1 inline-block font-mono text-[9px] uppercase tracking-[0.12em] underline" style={{ color }}>
          OPEN {gate.remedy.module} NOW ({gate.remedy.minutes} MIN) →
        </Link>
      )}
    </div>
  );
}

export function QualityInspectionPanel() {
  const gate = useCupGate();
  const cupBlocked = gate !== null && gate !== "unavailable" && !gate.allowed;
  const lots = useLiveList<LotLite>("lots", "id,name", FALLBACK_LOTS);
  const qis = useTable<QualityInspection>("quality_inspections", SEED_QUALITY_INSPECTIONS, { column: "created_at" });
  const [f, setF] = useState({ lot_id: FALLBACK_LOTS[2].id, moisture: "", aw: "", c1: "0", c2: "", screen: "", cup: "", notes: "", received: "" });
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const draft = {
    moisture_pct: Number(f.moisture),
    water_activity: Number(f.aw),
    defects_cat1: Number(f.c1),
    defects_cat2: Number(f.c2),
    screen_size: Number(f.screen),
    cup_score: f.cup === "" ? null : Number(f.cup),
  };
  const filled = f.moisture !== "" && f.aw !== "" && f.c2 !== "" && f.screen !== "";
  const v = filled ? qcVerdict(draft) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    if (!v) return setErr("MOISTURE, WATER ACTIVITY, DEFECTS AND SCREEN ARE REQUIRED.");
    if (draft.moisture_pct <= 0 || draft.moisture_pct > 30 || draft.water_activity <= 0 || draft.water_activity > 1) return setErr("READINGS OUT OF PHYSICAL RANGE — CHECK THE METER.");
    if (draft.cup_score != null && cupBlocked) return setErr("CUP SCORE REFUSED — CUPPER_TIER_2 REQUIRED. LEAVE IT BLANK TO FILE A HOLD.");
    const received = f.received === "" ? null : Number(f.received);
    if (received !== null && !(received > 0)) return setErr("RECEIVED KILOS MUST BE POSITIVE (OR LEAVE IT BLANK).");
    // received kilos on an accepted inspection become the green-inventory receipt (database trigger)
    await qis.insert({ lot_id: f.lot_id, inspector: "Meridian QC", ...draft, verdict: v.verdict, notes: f.notes.trim() || null, received_kg: received, created_at: new Date().toISOString() });
    setMsg(`INSPECTION FILED — ${v.verdict.toUpperCase()}${v.fails.length ? ` · ${v.fails.join(" · ")}` : ""}`);
    setF({ ...f, moisture: "", aw: "", c2: "", screen: "", cup: "", notes: "", received: "" });
  };

  const lotName = (id: string) => lots.find((l) => l.id === id)?.name ?? id.slice(0, 8);

  return (
    <div>
      {(!qis.loaded || qis.rows.length === 0) && <ToolEmpty loading={!qis.loaded} what="Record moisture, water activity and defects for each lot before it ships." action="Log your first inspection" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>GREEN INTAKE INSPECTION — ACCEPTANCE CRITERIA ENFORCED</Cap>
        <ModeNote mode={qis.mode} table="quality_inspections" />
      </div>
      <p className="mt-2 font-mono text-[10px] text-slate">
        CRITERIA — MOISTURE {QC_CRITERIA.moisture[0]}–{QC_CRITERIA.moisture[1]}% (EXHIBIT A) · aw ≤ 0.70 · CAT-1 DEFECTS 0 · CAT-2 ≤ 5 / 350 g · SCREEN ≥ 15 · CUP ≥ 80
      </p>
      <form onSubmit={submit} className="mt-3 grid gap-2 border border-[var(--hairline)] p-4 sm:grid-cols-4">
        <div className="sm:col-span-4">
          <Lbl label="LOT">
            <Sel value={f.lot_id} onChange={(e) => setF({ ...f, lot_id: e.target.value })}>
              {lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Sel>
          </Lbl>
        </div>
        <Lbl label="MOISTURE %">
          <In type="number" step="0.1" value={f.moisture} onChange={(e) => setF({ ...f, moisture: e.target.value })} />
        </Lbl>
        <Lbl label="WATER ACTIVITY aw">
          <In type="number" step="0.01" value={f.aw} onChange={(e) => setF({ ...f, aw: e.target.value })} />
        </Lbl>
        <Lbl label="CAT-1 DEFECTS">
          <In type="number" min="0" value={f.c1} onChange={(e) => setF({ ...f, c1: e.target.value })} />
        </Lbl>
        <Lbl label="CAT-2 DEFECTS">
          <In type="number" min="0" value={f.c2} onChange={(e) => setF({ ...f, c2: e.target.value })} />
        </Lbl>
        <Lbl label="SCREEN SIZE">
          <In type="number" min="10" max="20" value={f.screen} onChange={(e) => setF({ ...f, screen: e.target.value })} />
        </Lbl>
        <Lbl label={cupBlocked ? "CUP SCORE — CUPPER_TIER_2 REQUIRED" : "CUP SCORE (BLANK = HOLD)"}>
          <In type="number" step="0.25" value={f.cup} disabled={cupBlocked} onChange={(e) => setF({ ...f, cup: e.target.value })} />
        </Lbl>
        <Lbl label="RECEIVED KG (→ GREEN INVENTORY)">
          <In type="number" step="0.1" value={f.received} onChange={(e) => setF({ ...f, received: e.target.value })} />
        </Lbl>
        <div className="sm:col-span-1">
          <Lbl label="NOTES">
            <In value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          </Lbl>
        </div>
        <div className="sm:col-span-4">
          <CupGateNote gate={gate} />
        </div>
        <div className="sm:col-span-4">
          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
            PUBLIC PATH (SOCIAL — NOT QC AUTHORITY) —{" "}
            <Link to={`/app/feed?tab=spaces&cup=${f.lot_id}`} className="underline">CUP THIS LOT AT A PUBLIC CUPPING TABLE →</Link>{" "}
            CERTIFIED CUPPERS SCORE IT TOGETHER AND THE PANEL RESULT JOINS THE LOT'S PUBLIC RECORD; THE CUP SCORE ABOVE
            STAYS CUPPER_TIER_2-GATED AND FEEDS THE ACCEPT / HOLD / REJECT VERDICT — THE TWO PATHS NEVER MERGE.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-4">
          {v && (
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: v.verdict === "accepted" ? "var(--status-verified)" : v.verdict === "hold" ? "var(--status-review)" : "var(--status-flagged)" }}>
              LIVE VERDICT — {v.verdict} {v.fails.length ? `· ${v.fails.join(" · ")}` : ""}
            </span>
          )}
          <Btn type="submit" accent={ROASTER}>
            FILE INSPECTION
          </Btn>
        </div>
      </form>
      <Receipt msg={msg} accent={ROASTER} />
      <Err msg={err} />
      <div className="mt-4">
        <Table
          head={["DATE", "LOT", "MOIST", "aw", "DEFECTS 1/2", "SCREEN", "CUP", "VERDICT"]}
          rows={[...qis.rows]
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .map((q) => [
              fmtDate(q.created_at),
              lotName(q.lot_id),
              `${q.moisture_pct}%`,
              q.water_activity,
              `${q.defects_cat1}/${q.defects_cat2}`,
              q.screen_size,
              q.cup_score ?? "—",
              <span key="v" style={{ color: q.verdict === "accepted" ? "var(--status-verified)" : q.verdict === "hold" ? "var(--status-review)" : "var(--status-flagged)" }}>{q.verdict.toUpperCase()}</span>,
            ])}
        />
      </div>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        QUALITY INSPECTION — EACH READING AGAINST ITS CRITERIA → PASS OR FAIL
      </p>
    </div>
  );
}

/* ================================================================== */
/* RFQ BOARD                                                            */
/* ================================================================== */

export function RfqBoard() {
  const bizId = useBusinessId(ROASTER_ID);
  const rfqs = useTable<Rfq>("rfqs", SEED_RFQS, { column: "created_at" });
  const quotes = useTable<RfqQuote>("rfq_quotes", SEED_RFQ_QUOTES, { column: "created_at" });
  const [sel, setSel] = useState<string>(SEED_RFQS[0].id);
  // a Flavor Foundry "REQUEST QUOTES" link arrives with ?rfq_title=&rfq_spec=&rfq_qty= prefilled
  const [rf, setRf] = useState(() => {
    const q = typeof window === "undefined" ? null : new URLSearchParams(window.location.search);
    return { title: q?.get("rfq_title") ?? "", spec: q?.get("rfq_spec") ?? "", qty: q?.get("rfq_qty") ?? "", needed: "" };
  });
  const [qf, setQf] = useState({ supplier: "", price: "", lead: "", cup: "", badges: "0" });
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const rfq = rfqs.rows.find((r) => r.id === sel) ?? rfqs.rows[0];
  const qs = quotes.rows.filter((q) => q.rfq_id === rfq?.id);
  // value score: cheaper, faster, better-cupping, more-verified = better (0–100)
  const scored = useMemo(() => {
    if (!qs.length) return [];
    const minP = Math.min(...qs.map((q) => q.price_per_kg));
    const minL = Math.min(...qs.map((q) => q.lead_days));
    return qs
      .map((q) => {
        const score = 40 * (minP / q.price_per_kg) + 20 * (minL / q.lead_days) + 20 * Math.min(1, Math.max(0, ((q.cup_score ?? 80) - 80) / 8)) + 20 * (q.verified_badges / 5);
        return { q, score: Math.round(score) };
      })
      .sort((a, b) => b.score - a.score);
  }, [qs]);

  const createRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const qty = Number(rf.qty);
    if (!rf.title.trim() || !rf.spec.trim() || !(qty > 0) || !rf.needed) return setErr("TITLE, SPEC, QUANTITY AND NEED-BY DATE ARE REQUIRED.");
    if (rf.needed <= new Date().toISOString().slice(0, 10)) return setErr("NEED-BY DATE MUST BE IN THE FUTURE.");
    if (!bizId) return setErr(NO_BUSINESS);
    const row = await rfqs.insert({ buyer_id: bizId, title: rf.title.trim(), spec: rf.spec.trim(), qty_kg: qty, needed_by: rf.needed, status: "open", awarded_quote_id: null, created_at: new Date().toISOString() });
    setSel(row.id);
    setRf({ title: "", spec: "", qty: "", needed: "" });
    setMsg("RFQ PUBLISHED TO VERIFIED SUPPLIERS");
  };

  const addQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!rfq || rfq.status !== "open") return setErr("RFQ IS NOT OPEN.");
    const price = Number(qf.price);
    const lead = Number(qf.lead);
    const badges = Number(qf.badges);
    if (!qf.supplier.trim() || !(price > 0) || !(lead > 0) || !(badges >= 0 && badges <= 5)) return setErr("SUPPLIER, PRICE, LEAD DAYS AND 0–5 BADGES ARE REQUIRED.");
    await quotes.insert({ rfq_id: rfq.id, supplier_label: qf.supplier.trim(), supplier_id: null, price_per_kg: price, lead_days: lead, cup_score: qf.cup === "" ? null : Number(qf.cup), verified_badges: badges, created_at: new Date().toISOString() });
    setQf({ supplier: "", price: "", lead: "", cup: "", badges: "0" });
  };

  const award = async (q: RfqQuote) => {
    if (!rfq) return;
    if (q.verified_badges < 1) return setErr("CANNOT AWARD AN UNVERIFIED SUPPLIER — EVERY LISTING NEEDS A VERIFIED BADGE.");
    if (rfqs.mode === "LIVE") {
      // ERPNext: the award creates the purchase order in the pipeline, in the same transaction
      const { data, error } = await supabase.rpc("award_rfq", { p_rfq: rfq.id, p_quote: q.id });
      if (!error) {
        await rfqs.reload();
        const r = data as { orderId?: string; duplicate?: boolean };
        return setMsg(r.duplicate ? "ALREADY AWARDED" : `AWARDED TO ${q.supplier_label.toUpperCase()} · PURCHASE ORDER ${String(r.orderId).slice(0, 8).toUpperCase()} OPENED IN THE PIPELINE · ${fmtUsd(q.price_per_kg * rfq.qty_kg)}`);
      }
      if (!/sample|policy|42501/i.test(error.message)) return setErr(error.message.toUpperCase());
    }
    await rfqs.update(rfq.id, { status: "awarded", awarded_quote_id: q.id });
    setMsg(`AWARDED TO ${q.supplier_label.toUpperCase()} · ${fmtUsd(q.price_per_kg)}/KG × ${rfq.qty_kg} KG = ${fmtUsd(q.price_per_kg * rfq.qty_kg)} (DEMO — NO ORDER CREATED)`);
  };

  return (
    <div>
      {(!rfqs.loaded || rfqs.rows.length === 0) && <ToolEmpty loading={!rfqs.loaded} what="Requests for quote: post what you need, compare suppliers' quotes side by side." action="Post your first RFQ" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>REQUEST FOR QUOTATION → SUPPLIER QUOTES → AWARD</Cap>
        <ModeNote mode={rfqs.mode} table="rfqs" />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {rfqs.rows.map((r) => (
          <Btn key={r.id} accent={ROASTER} solid={r.id === rfq?.id} onClick={() => setSel(r.id)}>
            {r.title.slice(0, 28)} · {r.status}
          </Btn>
        ))}
      </div>
      {rfq && (
        <div className="mt-3 border border-[var(--hairline)] p-4">
          <p className="font-display text-lg text-ink">{rfq.title}</p>
          <p className="font-mono text-[10px] text-slate">
            {rfq.spec} · {rfq.qty_kg} KG BY {rfq.needed_by} · {rfq.status.toUpperCase()}
          </p>
          <div className="mt-3">
            <Table
              head={["RANK", "SUPPLIER", "$/KG", "LEAD", "CUP", "BADGES", "VALUE", ""]}
              rows={scored.map(({ q, score }, i) => [
                i + 1,
                q.supplier_label,
                fmtUsd(q.price_per_kg),
                `${q.lead_days}d`,
                q.cup_score ?? "—",
                `${q.verified_badges}/5`,
                score,
                rfq.status === "open" ? (
                  <Btn key="a" accent={ROASTER} onClick={() => void award(q)}>
                    AWARD
                  </Btn>
                ) : rfq.awarded_quote_id === q.id ? (
                  <span key="w" style={{ color: "var(--status-verified)" }}>AWARDED</span>
                ) : (
                  "—"
                ),
              ])}
              empty="NO QUOTES YET."
            />
            <Cap className="mt-1">VALUE = 40 PRICE + 20 LEAD TIME + 20 CUP (80→88) + 20 VERIFIED BADGES — RELATIVE TO THE BEST QUOTE</Cap>
          </div>
          {rfq.status === "open" && (
            <form onSubmit={addQuote} className="mt-3 grid gap-2 sm:grid-cols-6">
              <In placeholder="Supplier" value={qf.supplier} onChange={(e) => setQf({ ...qf, supplier: e.target.value })} />
              <In type="number" step="0.01" placeholder="$/kg" value={qf.price} onChange={(e) => setQf({ ...qf, price: e.target.value })} />
              <In type="number" placeholder="Lead days" value={qf.lead} onChange={(e) => setQf({ ...qf, lead: e.target.value })} />
              <In type="number" step="0.25" placeholder="Cup" value={qf.cup} onChange={(e) => setQf({ ...qf, cup: e.target.value })} />
              <In type="number" min="0" max="5" placeholder="Badges" value={qf.badges} onChange={(e) => setQf({ ...qf, badges: e.target.value })} />
              <Btn type="submit" accent={ROASTER}>
                LOG QUOTE
              </Btn>
            </form>
          )}
        </div>
      )}
      <Receipt msg={msg} accent={ROASTER} />
      <Err msg={err} />
      <form onSubmit={createRfq} className="mt-4 grid gap-2 border border-[var(--hairline)] p-4 sm:grid-cols-4">
        <Lbl label="NEW RFQ — TITLE">
          <In value={rf.title} onChange={(e) => setRf({ ...rf, title: e.target.value })} />
        </Lbl>
        <Lbl label="SPEC">
          <In value={rf.spec} onChange={(e) => setRf({ ...rf, spec: e.target.value })} placeholder="Natural · 85+ · ≤11.5% moisture" />
        </Lbl>
        <Lbl label="QTY KG">
          <In type="number" value={rf.qty} onChange={(e) => setRf({ ...rf, qty: e.target.value })} />
        </Lbl>
        <Lbl label="NEED BY">
          <In type="date" value={rf.needed} onChange={(e) => setRf({ ...rf, needed: e.target.value })} />
        </Lbl>
        <div className="sm:col-span-4">
          <Btn type="submit" accent={ROASTER}>
            PUBLISH RFQ
          </Btn>
        </div>
      </form>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        SUPPLIER QUOTES COMPARED SIDE BY SIDE
      </p>
    </div>
  );
}

/* ================================================================== */
/* PRICE LISTS                                                          */
/* ================================================================== */

interface CatalogItem {
  id: string;
  name: string;
  price_per_kg: number;
  status: string;
}
const FALLBACK_CATALOG: CatalogItem[] = [
  { id: "fb-cat-1", name: "Cold-Front Espresso (LOT 26-014)", price_per_kg: 38, status: "active" },
  { id: "fb-cat-2", name: "Lạc Dương Filter (LOT 26-007)", price_per_kg: 52, status: "active" },
];

export function PriceLists() {
  const bizId = useBusinessId(ROASTER_ID);
  const lists = useTable<PriceList>("price_lists", SEED_PRICE_LISTS, { column: "created_at" });
  const catalog = useLiveList<CatalogItem>("roaster_catalog_items", "id,name,price_per_kg,status", FALLBACK_CATALOG);
  const [group, setGroup] = useState("shop");
  const [qty, setQty] = useState("10");
  const [nf, setNf] = useState({ name: "", group: "", pct: "", min: "" });
  const [err, setErr] = useState<string | null>(null);

  const mine = lists.rows.filter((l) => l.owner_id === bizId);
  const kg = Number(qty) || 0;
  /** Medusa rule: the best active list for the customer's group whose minimum is met. */
  const applicable = mine.filter((l) => l.active && l.customer_group === group && kg >= Number(l.min_kg)).sort((a, b) => Number(b.discount_pct) - Number(a.discount_pct))[0];

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const pct = Number(nf.pct);
    const min = Number(nf.min || 0);
    if (!nf.name.trim() || !nf.group.trim() || !(pct >= 0 && pct <= 60) || min < 0) return setErr("NAME, GROUP, A 0–60% DISCOUNT AND A MINIMUM ≥ 0 ARE REQUIRED.");
    if (!bizId) return setErr(NO_BUSINESS);
    await lists.insert({ owner_id: bizId, name: nf.name.trim(), customer_group: nf.group.trim().toLowerCase(), discount_pct: pct, min_kg: min, active: true, created_at: new Date().toISOString() });
    setNf({ name: "", group: "", pct: "", min: "" });
  };

  const groups = [...new Set(mine.map((l) => l.customer_group))];
  const groupsPanel = <CustomerGroups groups={groups} />;

  return (
    <div>
      {(!lists.loaded || lists.rows.length === 0) && <ToolEmpty loading={!lists.loaded} what="Wholesale price lists by customer group, with discounts and minimums." action="Create your first price list" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>PRICE LISTS — CUSTOMER GROUPS · MINIMUMS · BEST LIST WINS</Cap>
        <ModeNote mode={lists.mode} table="price_lists" />
      </div>
      <div className="mt-3">
        <Table
          head={["LIST", "GROUP", "DISCOUNT", "MIN KG", "ACTIVE"]}
          rows={mine.map((l) => [
            l.name,
            l.customer_group.toUpperCase(),
            `${l.discount_pct}%`,
            l.min_kg,
            <button key="t" type="button" onClick={() => void lists.update(l.id, { active: !l.active })} className="font-mono text-[10px] uppercase" style={{ color: l.active ? "var(--status-verified)" : "var(--slate)" }}>
              {l.active ? "ON" : "OFF"}
            </button>,
          ])}
        />
      </div>
      <div className="mt-4 border border-[var(--hairline)] p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Lbl label="PRICE AS GROUP">
            <Sel value={group} onChange={(e) => setGroup(e.target.value)}>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g.toUpperCase()}
                </option>
              ))}
            </Sel>
          </Lbl>
          <Lbl label="ORDER KG">
            <In type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Lbl>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: ROASTER }}>
            {applicable ? `${applicable.name} · −${applicable.discount_pct}%` : "LIST PRICE — NO LIST QUALIFIES"}
          </span>
        </div>
        <Table
          head={["CATALOG ITEM", "LIST $/KG", "YOUR $/KG", `TOTAL × ${kg} KG`]}
          rows={catalog.map((c) => {
            const p = applicable ? c.price_per_kg * (1 - Number(applicable.discount_pct) / 100) : c.price_per_kg;
            return [c.name, fmtUsd(c.price_per_kg), fmtUsd(p), fmtUsd(p * kg)];
          })}
        />
      </div>
      <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-5">
        <In placeholder="List name" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} />
        <In placeholder="Customer group" value={nf.group} onChange={(e) => setNf({ ...nf, group: e.target.value })} />
        <In type="number" placeholder="Discount %" value={nf.pct} onChange={(e) => setNf({ ...nf, pct: e.target.value })} />
        <In type="number" placeholder="Min kg" value={nf.min} onChange={(e) => setNf({ ...nf, min: e.target.value })} />
        <Btn type="submit" accent={ROASTER}>
          ADD LIST
        </Btn>
      </form>
      <Err msg={err} />
      {groupsPanel}
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        PRICE LISTS PER CUSTOMER GROUP
      </p>
    </div>
  );
}

/* ================================================================== */
/* ORDER CYCLES + SHARED LEDGER                                         */
/* ================================================================== */

const CYCLE_STATES: OrderCycle["status"][] = ["upcoming", "open", "closed", "finalized"];

interface Commit {
  id: string;
  listing_id: string;
  buyer_id: string | null;
  quantity_kg: number;
  created_at: string;
  cycle_id?: string | null;
  member_id?: string | null;
  allocated_kg?: number | null;
}

export function OrderCycles({ accent = ROASTER }: { accent?: string }) {
  const cycles = useTable<OrderCycle>("order_cycles", SEED_ORDER_CYCLES, { column: "opens_at" });
  const ledger = useTable<CycleLedgerEntry>("cycle_ledger", SEED_CYCLE_LEDGER, { column: "created_at" });
  const listings = useLiveList<ListingLite>("listings", "id,title,listing_type,price_per_kg,quantity_kg,min_commit_kg", FALLBACK_LISTINGS);
  const [tick, setTick] = useState(0);
  const commits = useLiveList<Commit>("group_buy_commits", "id,listing_id,buyer_id,quantity_kg,created_at,cycle_id,member_id,allocated_kg", [], tick);
  const { user } = useAuth();
  const profiles = useLiveList<{ id: string; display_name: string }>("profiles", "id,display_name", []);
  const [sel, setSel] = useState<string>(SEED_ORDER_CYCLES[0].id);
  const [pay, setPay] = useState({ member: "", amount: "" });
  const [nf, setNf] = useState({ name: "", opens: "", closes: "", listing: FALLBACK_LISTINGS[2].id, feePct: "", feeFlat: "" });
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const now = new Date().toISOString();

  const cyc = cycles.rows.find((c) => c.id === sel) ?? cycles.rows[0];
  // the window, not a flag, decides openness (OFN): upcoming/open follow the clock
  const effective = (c: OrderCycle): OrderCycle["status"] => (c.status === "closed" || c.status === "finalized" ? c.status : now < c.opens_at ? "upcoming" : now <= c.closes_at ? "open" : "closed");

  // a commitment made through cycle_commit names its cycle; legacy card commits count by window
  const cycleCommits = (c: OrderCycle) => commits.filter((x) => (x.cycle_id ? x.cycle_id === c.id : c.listing_ids.includes(x.listing_id) && x.created_at >= c.opens_at && x.created_at <= c.closes_at));
  // the server owns settlement when the cycle is a live row this account coordinates
  const serverOwned = (c: OrderCycle) => cycles.mode === "LIVE" && !!user && c.account_id === user.id;
  const entries = ledger.rows.filter((l) => l.cycle_id === cyc?.id);
  const balances = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) m.set(e.member_label, (m.get(e.member_label) ?? 0) + Number(e.amount_usd));
    return [...m.entries()].map(([member, bal]) => ({ member, bal: Math.round(bal * 100) / 100 }));
  }, [entries]);

  const name = (id: string | null) => profiles.find((p) => p.id === id)?.display_name ?? (id ? `Member ${id.slice(0, 6)}` : "Unattributed");

  const advance = async () => {
    if (!cyc) return;
    setErr(null);
    setMsg(null);
    const st = effective(cyc);
    if (st === "upcoming") return setErr("CYCLE HAS NOT OPENED — IT OPENS ON ITS OWN AT THE WINDOW START.");
    if (st === "open") {
      await cycles.update(cyc.id, { status: "closed" });
      return setMsg("CYCLE CLOSED EARLY — NO FURTHER COMMITMENTS");
    }
    if (st === "closed" && serverOwned(cyc)) {
      if (cyc.status !== "closed") await cycles.update(cyc.id, { status: "closed" });
      const { data, error } = await supabase.rpc("cycle_finalize", { p_cycle: cyc.id });
      if (error) return setErr(error.message.toUpperCase());
      const r = data as { members: number; draftOrders: number; chargedUsd: number; proRata: number };
      await Promise.all([cycles.reload(), ledger.reload()]);
      setTick((n) => n + 1);
      return setMsg(`FINALIZED — ${r.members} MEMBERS CHARGED ${fmtUsd(Number(r.chargedUsd))} · ${r.draftOrders} DRAFT ORDERS${r.proRata ? ` · ${r.proRata} CUT PRO-RATA (OVER-SUBSCRIBED)` : ""}`);
    }
    if (st === "closed") {
      // Foodsoft settlement: each member is charged for their committed kg
      const cs = cycleCommits(cyc);
      for (const c of cs) {
        const l = listings.find((x) => x.id === c.listing_id);
        const amount = Math.round(Number(c.quantity_kg) * Number(l?.price_per_kg ?? 0) * 100) / 100;
        await ledger.insert({ cycle_id: cyc.id, member_label: name(c.buyer_id), kind: "charge", amount_usd: amount, memo: `${c.quantity_kg} kg × ${fmtUsd(Number(l?.price_per_kg ?? 0))} · ${l?.title ?? "listing"}`, created_at: new Date().toISOString() });
      }
      await cycles.update(cyc.id, { status: "finalized" });
      return setMsg(`FINALIZED — ${cs.length} COMMITMENTS POSTED AS CHARGES TO THE SHARED LEDGER`);
    }
    setErr("CYCLE IS FINALIZED — THE LEDGER IS CLOSED TO CHARGES.");
  };

  const recordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const amt = Number(pay.amount);
    if (!cyc || !pay.member || !(amt > 0)) return setErr("MEMBER AND A POSITIVE AMOUNT ARE REQUIRED.");
    const owed = balances.find((b) => b.member === pay.member)?.bal ?? 0;
    if (amt > owed + 0.005) return setErr(`MEMBER OWES ${fmtUsd(owed)} — OVERPAYMENTS ARE NOT LEDGERED.`);
    const memberId = entries.find((x) => x.member_label === pay.member && x.member_id)?.member_id;
    if (serverOwned(cyc) && memberId) {
      const { error } = await supabase.rpc("cycle_record_payment", { p_cycle: cyc.id, p_member: memberId, p_amount: amt });
      if (error) return setErr(error.message.toUpperCase());
      await ledger.reload();
      setPay({ member: "", amount: "" });
      return setMsg(`PAYMENT ${fmtUsd(amt)} FROM ${pay.member.toUpperCase()} LEDGERED`);
    }
    await ledger.insert({ cycle_id: cyc.id, member_label: pay.member, kind: "payment", amount_usd: -amt, memo: "Payment received", created_at: new Date().toISOString() });
    setPay({ member: "", amount: "" });
    setMsg(`PAYMENT ${fmtUsd(amt)} FROM ${pay.member.toUpperCase()} LEDGERED`);
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!nf.name.trim() || !nf.opens || !nf.closes) return setErr("NAME, OPEN AND CLOSE DATES ARE REQUIRED.");
    if (nf.closes <= nf.opens) return setErr("THE WINDOW MUST CLOSE AFTER IT OPENS.");
    const row = await cycles.insert({ name: nf.name.trim(), coordinator_label: "Meridian Roast Works", listing_ids: [nf.listing], opens_at: new Date(nf.opens).toISOString(), closes_at: new Date(`${nf.closes}T23:59:00`).toISOString(), status: "upcoming", created_at: new Date().toISOString(), fee_pct: Number(nf.feePct) || 0, fee_flat_usd: Number(nf.feeFlat) || 0 });
    setSel(row.id);
    setNf({ ...nf, name: "", opens: "", closes: "", feePct: "", feeFlat: "" });
  };

  return (
    <div>
      {(!cycles.loaded || cycles.rows.length === 0) && <ToolEmpty loading={!cycles.loaded} what="Order cycles collect commitments from buyers on a schedule, then close and fulfil together." action="Open your first order cycle" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>ORDER CYCLES — WINDOWED AGGREGATION · SHARED-LEDGER SETTLEMENT</Cap>
        <ModeNote mode={cycles.mode} table="order_cycles" />
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-3">
        {cycles.rows.map((c) => {
          const st = effective(c);
          const kg = cycleCommits(c).reduce((a, x) => a + Number(x.quantity_kg), 0);
          return (
            <button key={c.id} type="button" onClick={() => setSel(c.id)} className="border p-3 text-left" style={{ borderColor: c.id === cyc?.id ? accent : "var(--hairline)" }}>
              <span className="block font-display text-base text-ink">{c.name}</span>
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                {fmtDate(c.opens_at)} → {fmtDate(c.closes_at)} · {c.coordinator_label}
              </span>
              <span className="mt-1 flex justify-between font-mono text-[10px] uppercase">
                <span style={{ color: st === "open" ? "var(--status-verified)" : st === "finalized" ? accent : "var(--slate)" }}>{st}</span>
                <span className="text-ink">{kg} KG COMMITTED</span>
              </span>
            </button>
          );
        })}
      </div>

      {cyc && (
        <div className="mt-4 border border-[var(--hairline)] p-4">
          <div className="flex flex-wrap items-center gap-2">
            {CYCLE_STATES.map((s, i) => (
              <span key={s} className="font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: CYCLE_STATES.indexOf(effective(cyc)) >= i ? accent : "var(--slate)" }}>
                {i > 0 && "→ "}
                {s}
              </span>
            ))}
            <span className="ml-auto">
              <Btn accent={accent} solid onClick={() => void advance()} disabled={effective(cyc) === "finalized" || effective(cyc) === "upcoming"}>
                {effective(cyc) === "open" ? "CLOSE EARLY" : effective(cyc) === "closed" ? "FINALIZE & SETTLE" : effective(cyc) === "upcoming" ? "OPENS AT WINDOW START" : "FINALIZED"}
              </Btn>
            </span>
          </div>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div>
              <Cap>LISTINGS IN THIS CYCLE</Cap>
              <Table
                head={["LISTING", "$/KG", "COMMITTED / TARGET"]}
                rows={cyc.listing_ids.map((id) => {
                  const l = listings.find((x) => x.id === id);
                  const kg = cycleCommits(cyc).filter((x) => x.listing_id === id).reduce((a, x) => a + Number(x.quantity_kg), 0);
                  return [l?.title ?? id.slice(0, 8), l?.price_per_kg != null ? fmtUsd(Number(l.price_per_kg)) : "—", `${kg} / ${l?.min_commit_kg ?? l?.quantity_kg ?? "—"} KG`];
                })}
              />
              <Cap className="mt-2">
                {Number(cyc.fee_pct ?? 0) || Number(cyc.fee_flat_usd ?? 0) ? `CYCLE FEE ${cyc.fee_pct ?? 0}% + ${fmtUsd(Number(cyc.fee_flat_usd ?? 0))} PER MEMBER · ` : ""}OVER-SUBSCRIBED LISTINGS ARE ALLOCATED PRO-RATA ON FINALIZE.
              </Cap>
              {effective(cyc) === "open" && cycles.mode === "LIVE" && (
                <CycleCommitBox
                  cycleId={cyc.id}
                  accent={accent}
                  listings={cyc.listing_ids.map((id) => ({ id, title: listings.find((x) => x.id === id)?.title ?? id.slice(0, 8), min_commit_kg: listings.find((x) => x.id === id)?.min_commit_kg }))}
                  onDone={() => setTick((n) => n + 1)}
                />
              )}
            </div>
            <div>
              <Cap>SHARED LEDGER — MEMBER BALANCES</Cap>
              <Table head={["MEMBER", "BALANCE"]} rows={balances.map((b) => [b.member, <span key="b" style={{ color: b.bal > 0 ? "var(--oxblood)" : "var(--status-verified)" }}>{b.bal > 0 ? `OWES ${fmtUsd(b.bal)}` : "SETTLED"}</span>])} empty="NO ENTRIES — POSTS ON FINALIZE." />
              {balances.some((b) => b.bal > 0) && (
                <form onSubmit={recordPayment} className="mt-2 grid grid-cols-[1fr_100px_auto] gap-2">
                  <Sel value={pay.member} onChange={(e) => setPay({ ...pay, member: e.target.value })}>
                    <option value="">— member —</option>
                    {balances.filter((b) => b.bal > 0).map((b) => (
                      <option key={b.member} value={b.member}>
                        {b.member}
                      </option>
                    ))}
                  </Sel>
                  <In type="number" step="0.01" placeholder="$" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
                  <Btn type="submit" accent={accent}>
                    RECORD PAYMENT
                  </Btn>
                </form>
              )}
            </div>
          </div>
          <div className="mt-3">
            <Table head={["DATE", "MEMBER", "KIND", "AMOUNT", "MEMO"]} rows={entries.map((e) => [fmtDate(e.created_at), e.member_label, e.kind.toUpperCase(), fmtUsd(Number(e.amount_usd)), e.memo])} empty="LEDGER EMPTY." />
          </div>
        </div>
      )}
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
      <form onSubmit={create} className="mt-4 grid gap-2 sm:grid-cols-7">
        <In placeholder="Cycle name" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} />
        <In type="number" step="0.5" min={0} max={20} placeholder="Fee %" aria-label="Fee percent" value={nf.feePct} onChange={(e) => setNf({ ...nf, feePct: e.target.value })} />
        <In type="number" step="0.5" min={0} placeholder="Fee $" aria-label="Flat fee per member" value={nf.feeFlat} onChange={(e) => setNf({ ...nf, feeFlat: e.target.value })} />
        <In type="date" aria-label="Opens" value={nf.opens} onChange={(e) => setNf({ ...nf, opens: e.target.value })} />
        <In type="date" aria-label="Closes" value={nf.closes} onChange={(e) => setNf({ ...nf, closes: e.target.value })} />
        <Sel aria-label="Listing the cycle buys" value={nf.listing} onChange={(e) => setNf({ ...nf, listing: e.target.value })}>
          {listings.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
            </option>
          ))}
        </Sel>
        <Btn type="submit" accent={accent}>
          SCHEDULE CYCLE
        </Btn>
      </form>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        ORDER CYCLES + MEMBER LEDGER
      </p>
    </div>
  );
}
