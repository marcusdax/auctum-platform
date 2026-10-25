/**
 * Circles phase 2 · House box (supabase/migrations/20261202000000_circles_phase2_house_box.sql).
 *   MemberBox      this month's box in my home circle, my pickup code + QR, optional paid shipping, tracking
 *   OwnerBoxConsole build the monthly box from the owner's menu, confirm pickups by code/QR, add tracking, on-time metric
 * Every write is a security-definer RPC; the browser only asks.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import PayButton from "@/components/payments/PayButton";
import { supabase } from "@/lib/supabase";
import { fmtMoney } from "@/lib/plans";
import {
  BOX_MAX_ITEMS, BOX_ONTIME_TARGET_PCT, isPickupCode, SHIPMENT_LABEL, boxItemsProblem, meetsOntimeTarget, monthKey, normalizePickupCode,
  pickupQrPayload, shipFeeProblem, shipToProblem, type BoxItem, type ShipTo, type ShipmentStatus,
} from "@/lib/circles";

const CameraCapture = lazy(() => import("@/components/camera/CameraCapture"));
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const btn = "border border-[var(--hairline)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-ink hover:border-ink disabled:opacity-40";
const input = "w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-sm text-ink";
const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function OntimeLine({ stats }: { stats: Json }) {
  if (!stats) return null;
  const pct = stats.pct as number | null;
  return (
    <p className="mt-2 text-sm text-ink">
      On-time pickup {pct == null ? "—" : `${pct}%`} <span className="text-slate">(target {stats.target_pct ?? BOX_ONTIME_TARGET_PCT}%)</span> · {stats.on_time ?? 0} on time · {stats.late ?? 0} late · {stats.missed ?? 0} missed
      {pct != null && <span className={`ml-2 font-mono text-[10px] uppercase ${meetsOntimeTarget(pct, stats.target_pct ?? BOX_ONTIME_TARGET_PCT) ? "text-ink" : "text-oxblood"}`}>{meetsOntimeTarget(pct, stats.target_pct ?? BOX_ONTIME_TARGET_PCT) ? "MEETS TARGET" : "BELOW TARGET"}</span>}
    </p>
  );
}

function PickupQr({ code }: { code: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    void QRCode.toString(pickupQrPayload(code), { type: "svg", errorCorrectionLevel: "M", margin: 1 }).then(setSvg);
  }, [code]);
  return <div className="h-32 w-32 bg-white p-1" aria-label={`Pickup QR for code ${code}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/* ---------------------------------------------------------------- member */
export function MemberBox() {
  const [d, setD] = useState<Json | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ship, setShip] = useState<Partial<ShipTo> | null>(null);
  const load = useCallback(() => {
    void supabase.rpc("box_mine").then(({ data, error }) => (error ? setErr(error.message) : setD(data)));
  }, []);
  useEffect(load, [load]);
  if (!d?.box) return null;
  const { box, slot } = d;
  const status = slot?.status as ShipmentStatus | undefined;
  const requestShip = async (to: Partial<ShipTo> | null) => {
    if (to) { const p = shipToProblem(to); if (p) return setErr(p); }
    const { error } = await supabase.rpc("box_request_shipping", { p_shipment: slot.id, p_ship_to: to });
    if (error) return setErr(error.message);
    setErr(null); setShip(null); load();
  };
  return (
    <section className="mt-6 border border-[var(--hairline)] p-5">
      <p className="kicker">THIS MONTH'S HOUSE BOX · {d.circle?.name}</p>
      <p className="mt-2 text-ink">{box.title}</p>
      <ul className="mt-1 text-sm text-slate">{(box.items ?? []).map((i: Json, n: number) => <li key={n}>{i.name}{i.grams ? ` · ${i.grams} g` : ""}</li>)}</ul>
      {box.notes && <p className="mt-1 text-sm text-slate">{box.notes}</p>}
      {slot && <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink">{SHIPMENT_LABEL[status!] ?? status}</p>}
      {slot && status === "pickup_ready" && (
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <PickupQr code={slot.pickup_code} />
          <div>
            <p className="font-mono text-2xl tracking-[0.3em] text-ink">{slot.pickup_code}</p>
            <p className="mt-1 text-sm text-slate">Show this at the counter between {fmtDay(box.pickup_opens_on)} and {fmtDay(box.pickup_due_on)}. The box is on the house.</p>
            {box.ship_fee_cents != null && box.status === "published" && !ship && (
              <button className={`${btn} mt-2`} onClick={() => setShip({ country: "US" })}>SHIP IT INSTEAD · {fmtMoney(box.ship_fee_cents)}</button>
            )}
          </div>
        </div>
      )}
      {ship && (
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {(["name", "line1", "line2", "city", "region", "postal"] as const).map((k) => (
            <input key={k} className={input} placeholder={{ name: "Name", line1: "Street", line2: "Apt / suite", city: "City", region: "State", postal: "ZIP" }[k]}
              value={ship[k] ?? ""} onChange={(e) => setShip({ ...ship, [k]: e.target.value })} />
          ))}
          <div className="flex gap-2"><button className={btn} onClick={() => void requestShip(ship)}>CONTINUE TO PAYMENT</button><button className={btn} onClick={() => setShip(null)}>KEEP PICKUP</button></div>
        </div>
      )}
      {slot && status === "ship_requested" && (
        <div className="mt-3">
          <p className="text-sm text-slate">Shipping {fmtMoney(slot.ship_fee_cents ?? 0)} to {slot.ship_to?.city}. You pay shipping only; the coffee is on the house.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <PayButton kind="shipment" refId={slot.id} accent="var(--ink)" onPaid={load} compact />
            <button className={btn} onClick={() => void requestShip(null)}>SWITCH BACK TO PICKUP</button>
          </div>
        </div>
      )}
      {slot && (status === "shipped" || status === "delivered") && slot.tracking_number && (
        <p className="mt-2 text-sm text-ink">{slot.carrier ? `${slot.carrier} · ` : ""}{slot.tracking_url ? <a className="underline" href={slot.tracking_url} target="_blank" rel="noreferrer">{slot.tracking_number}</a> : slot.tracking_number}</p>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-oxblood">{err}</p>}
    </section>
  );
}

/* ---------------------------------------------------------------- owner / staff */
export function OwnerBoxConsole({ circle }: { circle: Json }) {
  const [board, setBoard] = useState<Json | null>(null);
  const [menu, setMenu] = useState<Json | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [draft, setDraft] = useState({ month: monthKey(new Date()), title: "", notes: "", ship: "" });
  const [items, setItems] = useState<BoxItem[]>([]);
  const [custom, setCustom] = useState("");
  const [track, setTrack] = useState<Record<string, { carrier: string; number: string; url: string }>>({});
  const load = useCallback(() => {
    void supabase.rpc("box_owner_board", { p_circle: circle.id }).then(({ data, error }) => (error ? setErr(error.message) : setBoard(data)));
    void supabase.rpc("box_menu_options", { p_circle: circle.id }).then(({ data }) => setMenu(data));
  }, [circle.id]);
  useEffect(load, [load]);
  const run = async (fn: string, args: Record<string, unknown>, ok?: (d: Json) => string | null) => {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) { setErr(error.message); return null; }
    setErr(null); setMsg(ok ? ok(data) : null); load(); return data;
  };
  const options: BoxItem[] = [...(menu?.products ?? []), ...(menu?.menu_items ?? []), ...(menu?.recipes ?? [])];
  const add = (it: BoxItem) => items.length < BOX_MAX_ITEMS && setItems([...items, { ...it, grams: 100 }]);
  const save = async (publish: boolean) => {
    const fee = draft.ship.trim() ? Math.round(Number(draft.ship) * 100) : null;
    const p = boxItemsProblem(items) ?? shipFeeProblem(fee) ?? (draft.title.trim().length < 3 ? "Give the box a title." : null);
    if (p) return setErr(p);
    const b = await run("box_save", { p_circle: circle.id, p_month: draft.month, p_title: draft.title, p_items: items, p_notes: draft.notes, p_ship_fee_cents: fee });
    if (b && publish) await run("box_publish", { p_box: b.id }, (r) => `Published · ${r.slots} member slots`);
    if (b) setItems([]);
  };
  const confirm = (raw = code) => {
    const c = normalizePickupCode(raw);
    void run("box_confirm_pickup", { p_circle: circle.id, p_code: c }, (r) =>
      r.ok ? `Picked up · ${r.member}` : r.reason === "already_picked_up" ? `Already picked up by ${r.member}` : `${r.member} chose shipping`);
    setCode("");
  };
  const boxes = (board?.boxes ?? []) as Json[];
  const hasDraft = boxes.find((b) => b.status === "draft");
  return (
    <div className="mt-5 border-t border-[var(--hairline)] pt-4">
      <p className="kicker">HOUSE BOX</p>
      <OntimeLine stats={board?.stats} />
      <div className="mt-3 flex flex-wrap gap-2">
        <input className={`${input} max-w-[200px] font-mono uppercase`} placeholder="Pickup code or QR text" value={code} onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && code.trim() && confirm()} />
        <button className={btn} disabled={!code.trim()} onClick={() => confirm()}>CONFIRM PICKUP</button>
        <button className={btn} onClick={() => { setMsg(null); setScanning(true); }}>SCAN QR</button>
      </div>
      {scanning && (
        <Suspense fallback={<p className="mt-2 text-sm text-slate">Opening camera…</p>}>
          <CameraCapture title="SCAN MEMBER PICKUP QR" onClose={() => setScanning(false)}
            onCode={(raw) => { setScanning(false); const c = normalizePickupCode(raw); if (isPickupCode(c)) confirm(c); else setErr("That QR is not an AUCTUM pickup code."); }} />
        </Suspense>
      )}
      {msg && <p className="mt-2 text-sm text-ink">{msg}</p>}

      <div className="mt-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-slate">{hasDraft ? "EDIT DRAFT" : "NEW MONTHLY BOX"} · YOU COVER THE COFFEE</p>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          <input className={input} type="month" value={draft.month.slice(0, 7)} onChange={(e) => setDraft({ ...draft, month: `${e.target.value}-01` })} />
          <input className={input} placeholder="Box title (e.g. November house box)" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <input className={input} placeholder="Note for members (optional)" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
          <input className={input} inputMode="decimal" placeholder="Shipping fee members pay, USD (blank = pickup only)" value={draft.ship} onChange={(e) => setDraft({ ...draft, ship: e.target.value })} />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <select className={`${input} max-w-xs`} value="" onChange={(e) => { const o = options[Number(e.target.value)]; if (o) add(o); }}>
            <option value="">Add from your menu, products or recipes…</option>
            {options.map((o, i) => <option key={`${o.source}-${o.ref_id}`} value={i}>{o.name} · {o.source.replace("_", " ")}</option>)}
          </select>
          <input className={`${input} max-w-xs`} placeholder="…or type a coffee" value={custom} onChange={(e) => setCustom(e.target.value)} />
          <button className={btn} disabled={custom.trim().length < 2} onClick={() => { add({ source: "custom", name: custom.trim() }); setCustom(""); }}>ADD</button>
        </div>
        {items.length > 0 && (
          <ul className="mt-2 text-sm text-ink">{items.map((i, n) => (
            <li key={n} className="flex items-center gap-2">{i.name} <span className="text-slate">· {i.source.replace("_", " ")}</span>
              <button className="text-xs underline" onClick={() => setItems(items.filter((_, k) => k !== n))}>remove</button></li>
          ))}</ul>
        )}
        <div className="mt-2 flex gap-2">
          <button className={btn} disabled={!items.length} onClick={() => void save(false)}>SAVE DRAFT</button>
          <button className={btn} disabled={!items.length} onClick={() => void save(true)}>PUBLISH TO MEMBERS</button>
        </div>
      </div>

      {boxes.map((b) => (
        <div key={b.id} className="mt-4 border-t border-[var(--hairline)] pt-3">
          <p className="text-sm text-ink">{b.month.slice(0, 7)} · {b.title} · <span className="font-mono text-[10px] uppercase">{b.status}</span> · due {fmtDay(b.pickup_due_on)}{b.ship_fee_cents != null ? ` · shipping ${fmtMoney(b.ship_fee_cents)}` : " · pickup only"}</p>
          <OntimeLine stats={b.stats} />
          <div className="mt-1 flex gap-2">
            {b.status === "draft" && <button className={btn} onClick={() => void run("box_publish", { p_box: b.id }, (r) => `Published · ${r.slots} member slots`)}>PUBLISH</button>}
            {b.status === "published" && <button className={btn} onClick={() => void run("box_close", { p_box: b.id }, () => "Closed; unpicked boxes marked missed")}>CLOSE MONTH</button>}
          </div>
          <ul className="mt-2">
            {(b.slots ?? []).map((s: Json) => (
              <li key={s.id} className="border-t border-[var(--hairline)] py-1 text-sm">
                <span className="text-ink">{s.member}</span> · <span className="text-slate">{SHIPMENT_LABEL[s.status as ShipmentStatus] ?? s.status}</span>
                {s.method === "ship" && s.ship_to && <span className="text-slate"> · {[s.ship_to.name, s.ship_to.line1, s.ship_to.line2, s.ship_to.city, s.ship_to.region, s.ship_to.postal].filter(Boolean).join(", ")}</span>}
                {s.tracking_number && <span className="text-slate"> · {s.carrier} {s.tracking_number}</span>}
                {s.status === "ship_paid" && (
                  <span className="mt-1 flex flex-wrap gap-2">
                    {(["carrier", "number", "url"] as const).map((k) => (
                      <input key={k} className={`${input} max-w-[160px]`} placeholder={{ carrier: "Carrier", number: "Tracking #", url: "https://tracking link" }[k]}
                        value={track[s.id]?.[k] ?? ""} onChange={(e) => setTrack({ ...track, [s.id]: { ...(track[s.id] ?? { carrier: "", number: "", url: "" }), [k]: e.target.value } })} />
                    ))}
                    <button className={btn} onClick={() => void run("box_mark_shipped", { p_shipment: s.id, p_carrier: track[s.id]?.carrier ?? "", p_tracking: track[s.id]?.number ?? "", p_tracking_url: track[s.id]?.url || null }, () => "Tracking saved")}>MARK SHIPPED</button>
                  </span>
                )}
                {s.status === "shipped" && <button className={`${btn} ml-2`} onClick={() => void run("box_mark_delivered", { p_shipment: s.id })}>DELIVERED</button>}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {err && <p role="alert" className="mt-2 text-sm text-oxblood">{err}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- admin */
export function AdminBoxes({ data }: { data: Json }) {
  if (!data) return null;
  return (
    <>
      <OntimeLine stats={data.stats} />
      <ul className="mt-3">
        {(data.boxes ?? []).map((b: Json) => (
          <li key={b.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--hairline)] py-2 text-sm">
            <span>/c/{b.circle_slug} · {String(b.month).slice(0, 7)} · {b.title} · {b.status}</span>
            <span className="font-mono text-[10px] uppercase text-slate">{b.slots} SLOTS · {b.shipping} SHIPPING · ON TIME {b.stats?.pct == null ? "—" : `${b.stats.pct}%`}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
