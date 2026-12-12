/**
 * Commerce extensions (supabase/migrations/20261027000000_commerce.sql)
 *
 *  CustomerGroups   (medusajs/medusa)  the seller puts buyers into customer groups by email;
 *                   price lists apply to those groups at checkout, priced by the database.
 *  SupplierRfqs     (frappe/erpnext)   supplier portal: open RFQs from buyers, quote as yourself;
 *                   verified badges are counted from your lots in the ledger.
 *  GreenInventory   (frappe/erpnext)   green-bean ledger per lot: receipts from accepted intake
 *                   inspections, roasts and adjustments; never below zero, never edited.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useTable } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { Btn, Cap, Err, In, Lbl, ModeNote, Receipt, Sel, Table, fmtDate, fmtUsd } from "@/components/oss/kit";
import ToolEmpty from "@/components/app/ToolEmpty";
import GuideLink from "@/components/app/GuideLink";

const ROASTER = "var(--c-roaster)";

/* ================================================================== */
/* Medusa — checkout price for a listing                                */
/* ================================================================== */

export interface PriceQuote {
  basePerKg: number | null;
  unitPerKg: number | null;
  discountPct: number;
  priceList: string | null;
  group: string | null;
}

/** The price the database will charge this buyer for `qty` kg (best price list for their groups). */
export function useListingQuote(listingId: string | null, qty: number) {
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  useEffect(() => {
    if (!listingId || !(qty > 0)) return setQuote(null);
    let cancelled = false;
    const t = setTimeout(() => {
      void supabase.rpc("quote_price", { p_listing: listingId, p_qty: qty }).then(({ data, error }) => {
        if (!cancelled) setQuote(error ? null : (data as PriceQuote));
      });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [listingId, qty]);
  return quote;
}

/* ================================================================== */
/* Medusa — customer groups                                             */
/* ================================================================== */

interface GroupMember {
  id: string;
  customer_group: string;
  member_id: string;
  member_label: string;
  created_at: string;
}

export function CustomerGroups({ groups }: { groups: string[] }) {
  const { user } = useAuth();
  const members = useTable<GroupMember>("customer_group_members", [], { column: "created_at" });
  const [f, setF] = useState({ group: groups[0] ?? "wholesale", email: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const live = !!user && members.mode === "LIVE";

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const { data, error } = await supabase.rpc("add_group_member", { p_group: f.group, p_email: f.email });
    if (error) return setErr(error.message.toUpperCase());
    const r = data as { status: string; member?: string; group?: string };
    if (r.status === "no_account") return setErr("NO AUCTUM ACCOUNT WITH THAT EMAIL — ASK THEM TO SIGN UP FIRST.");
    if (r.status === "self") return setErr("YOU CANNOT JOIN YOUR OWN CUSTOMER GROUP.");
    setF({ ...f, email: "" });
    await members.reload();
    setMsg(`${r.member?.toUpperCase()} → ${r.group?.toUpperCase()} — THEIR NEXT ORDER IS PRICED FROM THIS GROUP'S LISTS`);
  };

  return (
    <div className="mt-6 border-t border-[var(--hairline)] pt-4">
      <Cap>CUSTOMER GROUPS — WHO EACH PRICE LIST APPLIES TO AT CHECKOUT</Cap>
      {!live ? (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SIGN IN ON ROASTER PRO TO ASSIGN BUYERS — CHECKOUT PRICING THEN HAPPENS ON THE SERVER.</p>
      ) : (
        <>
          <Table
            head={["BUYER", "GROUP", "SINCE", ""]}
            rows={members.rows.map((m) => [
              m.member_label,
              m.customer_group.toUpperCase(),
              fmtDate(m.created_at),
              <Btn key="r" accent="var(--oxblood)" onClick={() => void members.remove(m.id)}>
                REMOVE
              </Btn>,
            ])}
            empty="NO BUYERS IN A GROUP YET — PRICE LISTS APPLY ONLY TO MEMBERS."
          />
          <form onSubmit={add} className="mt-3 flex flex-wrap items-end gap-2">
            <Lbl label="GROUP">
              <In list="cg-groups" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} className="w-40" />
              <datalist id="cg-groups">
                {groups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </Lbl>
            <Lbl label="BUYER'S AUCTUM EMAIL">
              <In type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className="w-64" />
            </Lbl>
            <Btn type="submit" accent={ROASTER} disabled={!f.email.trim() || !f.group.trim()}>
              ADD TO GROUP
            </Btn>
          </form>
        </>
      )}
      <Receipt msg={msg} accent={ROASTER} />
      <Err msg={err} />
    </div>
  );
}

/* ================================================================== */
/* ERPNext — supplier portal                                            */
/* ================================================================== */

interface OpenRfq {
  id: string;
  title: string;
  spec: string;
  qty_kg: number;
  needed_by: string;
  status: string;
  account_id: string | null;
  created_at: string;
}
interface MyQuote {
  id: string;
  rfq_id: string;
  price_per_kg: number;
  lead_days: number;
  verified_badges: number;
  created_at: string;
}

export function SupplierRfqs({ accent }: { accent: string }) {
  const { user } = useAuth();
  const [rfqs, setRfqs] = useState<OpenRfq[]>([]);
  const [mine, setMine] = useState<MyQuote[]>([]);
  const [f, setF] = useState<Record<string, { price: string; lead: string; cup: string }>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const [r, q] = await Promise.all([
      supabase.from("rfqs").select("id,title,spec,qty_kg,needed_by,status,account_id,created_at").eq("status", "open").neq("account_id", user.id).order("needed_by"),
      supabase.from("rfq_quotes").select("id,rfq_id,price_per_kg,lead_days,verified_badges,created_at").eq("supplier_id", user.id),
    ]);
    setRfqs(((r.data as OpenRfq[]) ?? []).filter((x) => x.account_id));
    setMine((q.data as MyQuote[]) ?? []);
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);

  if (!user)
    return (
      <p className="border border-[var(--hairline)] p-4 font-mono text-[11px] uppercase tracking-[0.12em] text-slate">
        BUYERS POST REQUESTS FOR QUOTATION HERE. <Link to="/account?next=%2Fapp%2Fmarket%3Ftab%3Drfq" className="underline" style={{ color: accent }}>SIGN IN</Link> TO QUOTE AS A SUPPLIER — FREE.
      </p>
    );

  const quote = async (r: OpenRfq) => {
    setErr(null);
    setMsg(null);
    const v = f[r.id] ?? { price: "", lead: "", cup: "" };
    const price = Number(v.price);
    const lead = Number(v.lead);
    if (!(price > 0) || !(lead > 0)) return setErr("PRICE PER KG AND LEAD DAYS ARE REQUIRED.");
    const { data, error } = await supabase
      .from("rfq_quotes")
      .insert({ rfq_id: r.id, supplier_label: "", supplier_id: user.id, price_per_kg: price, lead_days: lead, cup_score: v.cup === "" ? null : Number(v.cup), verified_badges: 0 })
      .select("verified_badges")
      .single();
    if (error) return setErr(error.message.toUpperCase());
    await load();
    setMsg(`QUOTED ${fmtUsd(price)}/KG ON "${r.title.toUpperCase()}" · ${(data as { verified_badges: number }).verified_badges} VERIFIED BADGES FROM YOUR LOTS`);
  };

  return (
    <div>
      {rfqs.length === 0 && <ToolEmpty what="Requests for green coffee from roasters and shops land here. Quote a price per kg, lead time and cup score; your verified badges count for you." action="List a lot so buyers find you" to="/app/biz" extra={<GuideLink guide="farmer" />} />}
      <Cap>BUYER REQUESTS — QUOTE AS YOURSELF. YOUR VERIFIED BADGES ARE COUNTED FROM YOUR LOTS ON THE LEDGER; UNVERIFIED SUPPLIERS CANNOT BE AWARDED.</Cap>
      <Table
        head={["REQUEST", "QTY", "NEEDED BY", "YOUR QUOTE"]}
        rows={rfqs.map((r) => {
          const q = mine.find((x) => x.rfq_id === r.id);
          const v = f[r.id] ?? { price: "", lead: "", cup: "" };
          return [
            <span key="t">
              <span className="block font-semibold">{r.title}</span>
              <span className="text-[10px] text-slate">{r.spec}</span>
            </span>,
            `${r.qty_kg} KG`,
            fmtDate(r.needed_by),
            q ? (
              <span key="q" style={{ color: "var(--status-verified)" }}>
                {fmtUsd(q.price_per_kg)}/KG · {q.lead_days} D · {q.verified_badges} BADGES ✓
              </span>
            ) : (
              <span key="f" className="flex flex-wrap gap-1">
                <In value={v.price} onChange={(e) => setF({ ...f, [r.id]: { ...v, price: e.target.value } })} placeholder="$/kg" className="w-20" />
                <In value={v.lead} onChange={(e) => setF({ ...f, [r.id]: { ...v, lead: e.target.value } })} placeholder="lead d" className="w-20" />
                <In value={v.cup} onChange={(e) => setF({ ...f, [r.id]: { ...v, cup: e.target.value } })} placeholder="cup" className="w-16" />
                <Btn accent={accent} onClick={() => void quote(r)}>
                  QUOTE
                </Btn>
              </span>
            ),
          ];
        })}
        empty="NO OPEN REQUESTS FROM OTHER BUYERS RIGHT NOW."
      />
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
    </div>
  );
}

/* ================================================================== */
/* ERPNext — green-bean inventory                                       */
/* ================================================================== */

interface GreenMove {
  id: string;
  lot_id: string;
  batch: string;
  kind: "receipt" | "roast" | "adjust" | "sale";
  kg: number;
  source: "inspection" | "manual" | "order";
  note: string | null;
  created_at: string;
}

export function GreenInventory({ lots }: { lots: { id: string; name: string }[] }) {
  const moves = useTable<GreenMove>("green_inventory", [], { column: "created_at" });
  const { user } = useAuth();
  const [f, setF] = useState({ lot: "", kind: "roast" as GreenMove["kind"], kg: "", note: "" });
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const live = !!user && moves.mode === "LIVE";
  const lotName = (id: string) => lots.find((l) => l.id === id)?.name ?? id.slice(0, 8);

  const onHand = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of moves.rows) m.set(x.lot_id, (m.get(x.lot_id) ?? 0) + Number(x.kg));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [moves.rows]);

  const record = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const kg = Number(f.kg);
    const lot = f.lot || onHand[0]?.[0];
    if (!lot || !(Math.abs(kg) > 0)) return setErr("PICK A LOT AND ENTER KILOS.");
    const signed = f.kind === "adjust" ? kg : -Math.abs(kg);
    const { error } = await supabase.from("green_inventory").insert({ lot_id: lot, kind: f.kind, kg: signed, note: f.note.trim() || null, source: "manual" });
    if (error) return setErr(error.message.toUpperCase());
    await moves.reload();
    setF({ ...f, kg: "", note: "" });
    setMsg(`${f.kind.toUpperCase()} ${signed > 0 ? "+" : ""}${signed} KG · ${lotName(lot).toUpperCase()}`);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>GREEN-BEAN INVENTORY — RECEIPTS COME FROM ACCEPTED INTAKE INSPECTIONS</Cap>
        <ModeNote mode={moves.mode} table="green_inventory" />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {onHand.map(([lot, kg]) => (
          <div key={lot} className="border border-[var(--hairline)] p-3">
            <Cap>{lotName(lot)}</Cap>
            <p className="mt-1 font-mono text-2xl text-ink">{kg.toLocaleString()} KG</p>
          </div>
        ))}
        {onHand.length === 0 && <Cap>NOTHING ON HAND — FILE AN ACCEPTED INTAKE INSPECTION WITH RECEIVED KILOS.</Cap>}
      </div>
      {live && onHand.length > 0 && (
        <form onSubmit={record} className="mt-4 flex flex-wrap items-end gap-2 border border-[var(--hairline)] p-3">
          <Lbl label="LOT">
            <Sel value={f.lot || onHand[0][0]} onChange={(e) => setF({ ...f, lot: e.target.value })}>
              {onHand.map(([lot]) => (
                <option key={lot} value={lot}>
                  {lotName(lot)}
                </option>
              ))}
            </Sel>
          </Lbl>
          <Lbl label="MOVE">
            <Sel value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as GreenMove["kind"] })}>
              <option value="roast">ROAST (OUT)</option>
              <option value="sale">SALE OF GREEN (OUT)</option>
              <option value="adjust">ADJUST (±)</option>
            </Sel>
          </Lbl>
          <Lbl label="KG">
            <In value={f.kg} onChange={(e) => setF({ ...f, kg: e.target.value })} className="w-24" />
          </Lbl>
          <Lbl label="NOTE">
            <In value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="batch / reason" />
          </Lbl>
          <Btn type="submit" accent={ROASTER}>
            RECORD MOVE
          </Btn>
        </form>
      )}
      <Receipt msg={msg} accent={ROASTER} />
      <Err msg={err} />
      <div className="mt-4">
        <Table
          head={["DATE", "LOT", "MOVE", "KG", "FROM", "NOTE"]}
          rows={[...moves.rows]
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .map((m) => [fmtDate(m.created_at), lotName(m.lot_id), m.kind.toUpperCase(), `${Number(m.kg) > 0 ? "+" : ""}${m.kg}`, m.source.toUpperCase(), m.note ?? "—"])}
          empty={live ? "NO MOVES YET." : "SIGN IN ON ROASTER PRO — THE LEDGER IS KEPT ON THE SERVER."}
        />
      </div>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        STOCK LEDGER — MOVES ARE APPEND-ONLY AND STOCK NEVER GOES NEGATIVE
      </p>
    </div>
  );
}
