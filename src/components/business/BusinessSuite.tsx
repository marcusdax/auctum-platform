/**
 * BUSINESS SUITE — sell, fulfil, invoice and win customers inside AUCTUM, for every persona.
 *
 *  ProductsManager   products with photos, price, stock and a Market gate (coffee needs a
 *                    verified lot); sample SKUs (is_sample) are claimable at $0 by Cupper Pro
 *                    certified cuppers; promote a product to the Feed       (Mercur vendor panel)
 *  SalesOrders       the seller's orders: confirm → ship → deliver → complete, stock on
 *                    confirm, numbered invoices and payments, customer emails (Invoice Ninja / Crater)
 *  BuyerOrders       what the member has ordered from others, with invoices  (Spree account)
 *  NetworkCatalog    every published product on the network: order, claim a sample or contact the seller
 *  VendorsTool       a shop's roasters and suppliers: contacts, reorders, purchase history
 *                    (InvenTree supplier parts)
 *  FeedForSale       promoted products in the Feed with Order / Contact seller (Chatwoot-style lead capture)
 *
 * Everything is the member's own data under row-level rules; prices are set by the database.
 */
import { BACKGROUND_PRESET, IMAGE_ACCEPT, extFor, resizeImage } from "@/lib/imageResize";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { isRowId, supabase } from "@/lib/supabase";
import { digitalLink, isGtin } from "@/lib/gs1";

/** "LOT 26-007 · Vương Family Java Arabica" → "26-007" (the code printed on bags) */
const lotCodeOfName = (name?: string | null) => name?.match(/\b(\d{2}-\d{3}[A-Z]?)\b/)?.[1] ?? null;
import { useAuth } from "@/lib/auth";
import { downloadText } from "@/lib/zip";
import PayButton from "@/components/payments/PayButton";
import { Btn, Cap, Err, In, Lbl, Receipt, Sel, Table, fmtDate } from "@/components/oss/kit";

type Persona = "farmer" | "roaster" | "shop";
const errText = (e: { message?: string } | null) => e?.message?.replace(/^.*?:\s*/, "") ?? "unreachable";
const money = (n: number | string, cur = "USD") => `${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;

export interface Product {
  id: string; account_id: string; seller_profile_id: string | null; persona: string; kind: string; name: string; description_md: string;
  unit: string; price: number; currency: string; stock_qty: number | null; min_order_qty: number; lot_id: string | null;
  image_urls: string[]; status: "draft" | "published" | "archived"; created_at: string;
  /** retail barcode (GTIN-8/12/13/14) — printed QR codes become GS1 Digital Links */
  gtin?: string | null;
  /** sample SKU — Cupper Pro members (certified cuppers) claim one at $0; the seller funds it as marketing */
  is_sample?: boolean;
}
interface OrderLine { product_id?: string; name: string; unit: string; qty: number; unit_price: number; amount: number }
export interface SalesOrder {
  id: string; seller_account_id: string; buyer_account_id: string | null; customer_id: string | null; order_no: number; status: string; payment_status: string;
  channel: string; lines: OrderLine[]; total: number; currency: string; seller_name: string; buyer_name: string; buyer_email: string | null; buyer_phone: string | null;
  ship_to: string; notes: string; history: { status: string; at: string; by: string; note?: string }[]; created_at: string;
}
interface Invoice { id: string; order_id: string; invoice_no: number; status: string; seller_name: string; buyer_name: string; buyer_email: string | null; lines: OrderLine[]; total: number; currency: string; notes: string; issued_at: string; due_date: string; paid_at: string | null; payment_method: string | null; payment_ref: string | null }

const KINDS: Record<Persona, [string, string][]> = {
  farmer: [["cherry", "Cherry"], ["parchment", "Parchment"], ["green_lot", "Green lot"], ["service", "Service (drying, milling, tours)"]],
  roaster: [["roasted", "Roasted coffee"], ["green_lot", "Green coffee (resale)"], ["merch", "Merch"], ["equipment", "Equipment"], ["service", "Service (training, toll roasting)"]],
  shop: [["retail", "Retail bag"], ["roasted", "Roasted coffee"], ["merch", "Merch"], ["equipment", "Equipment"], ["service", "Gift card / class / service"]],
};
const COFFEE = new Set(["cherry", "parchment", "green_lot", "roasted"]);
const UNITS = ["kg", "lb", "bag", "box", "each", "hour"];

function SignInFirst({ what }: { what: string }) {
  return (
    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
      <Link to={`/account?next=${encodeURIComponent(location.pathname + location.search)}`} className="underline">SIGN IN</Link> TO {what}. THIS IS YOUR LIVE BUSINESS DATA — THERE IS NO DEMO COPY.
    </p>
  );
}

const STATUS_COLOR: Record<string, string> = {
  requested: "var(--status-review)", confirmed: "var(--c-roaster)", shipped: "var(--c-shop)", delivered: "var(--status-verified)",
  completed: "var(--status-verified)", cancelled: "var(--oxblood)", unpaid: "var(--status-review)", invoiced: "var(--c-shop)", paid: "var(--status-verified)",
  draft: "var(--slate)", published: "var(--status-verified)", archived: "var(--slate)", open: "var(--status-review)", void: "var(--oxblood)",
};
const Pill = ({ s }: { s: string }) => <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: STATUS_COLOR[s] ?? "var(--slate)" }}>{s}</span>;

/* ================================================================== */
/* Products                                                            */
/* ================================================================== */

interface LotOption { id: string; name: string; verified: boolean }

function useLots(persona: Persona) {
  const [lots, setLots] = useState<LotOption[]>([]);
  useEffect(() => {
    void (async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data: acct } = u.user ? await supabase.from("accounts").select("profile_id").eq("user_id", u.user.id).maybeSingle() : { data: null };
      let q = supabase.from("lots").select("id,name").limit(200);
      if (persona === "farmer" && acct?.profile_id) q = q.eq("owner_id", acct.profile_id);
      const [{ data: ls }, { data: bs }] = await Promise.all([q, supabase.from("trust_badges").select("entity_id").eq("entity_type", "lot").eq("status", "verified")]);
      const verified = new Set(((bs as { entity_id: string }[]) ?? []).map((b) => b.entity_id));
      setLots(((ls as { id: string; name: string }[]) ?? []).map((l) => ({ ...l, verified: verified.has(l.id) })));
    })();
  }, [persona]);
  return lots;
}

const blank = (persona: Persona) => ({ id: "", kind: KINDS[persona][0][0], name: "", description_md: "", unit: persona === "shop" ? "each" : "kg", price: "", currency: "USD", stock_qty: "", min_order_qty: "1", lot_id: "", gtin: "", image_urls: [] as string[], status: "draft" as Product["status"], is_sample: false });

export function ProductsManager({ persona, accent }: { persona: Persona; accent: string }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Product[]>([]);
  const [claims, setClaims] = useState<Record<string, number>>({});
  // ?kind=cherry&name=… (from Market → Cherry Bulk → Offer cherry) starts a pre-filled listing
  const [f, setF] = useState(() => {
    const q = typeof window === "undefined" ? null : new URLSearchParams(window.location.search);
    const kind = q?.get("kind");
    const b = blank(persona);
    return kind && KINDS[persona].some(([k]) => k === kind) ? { ...b, kind, name: (q?.get("name") ?? "").slice(0, 120), unit: "kg" } : b;
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const lots = useLots(persona);
  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from("products").select("*").eq("account_id", user.id).order("created_at", { ascending: false });
    const ps = (data as Product[]) ?? [];
    setRows(ps);
    // claim counts on my sample listings (seller-side read of the sample_claims ledger)
    const ids = ps.filter((p) => p.is_sample).map((p) => p.id);
    if (!ids.length) return setClaims({});
    const { data: cs } = await supabase.from("sample_claims").select("product_id").in("product_id", ids).neq("status", "cancelled");
    const counts: Record<string, number> = {};
    for (const c of (cs as { product_id: string }[]) ?? []) counts[c.product_id] = (counts[c.product_id] ?? 0) + 1;
    setClaims(counts);
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);
  if (!user) return <SignInFirst what="LIST AND SELL YOUR PRODUCTS" />;

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr(null);
    setBusy(true);
    const urls = [...f.image_urls];
    for (const file of [...files].slice(0, 8 - urls.length)) {
      let blob: Blob;
      try { blob = await resizeImage(file, BACKGROUND_PRESET); } catch (e) { setErr((e as Error).message); continue; }
      const path = `${user.id}/${crypto.randomUUID()}.${extFor(blob)}`;
      const up = await supabase.storage.from("product-images").upload(path, blob, { contentType: blob.type });
      if (up.error) setErr(`UPLOAD FAILED — ${up.error.message.toUpperCase()}`);
      else urls.push(supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl);
    }
    setF({ ...f, image_urls: urls });
    setBusy(false);
  };

  const save = async (status: Product["status"]) => {
    setErr(null);
    setMsg(null);
    const price = Number(f.price);
    if (f.name.trim().length < 2 || !(price >= 0) || f.price === "") return setErr("A NAME AND A PRICE ARE REQUIRED.");
    const gtin = f.gtin.replace(/\s|-/g, "");
    if (gtin && !isGtin(gtin)) return setErr("THAT BARCODE IS NOT A VALID GTIN — CHECK THE DIGITS (8, 12, 13 OR 14, WITH ITS CHECK DIGIT).");
    const row = {
      kind: f.kind, name: f.name.trim(), description_md: f.description_md, unit: f.unit, price, currency: f.currency.toUpperCase(),
      stock_qty: f.stock_qty === "" ? null : Number(f.stock_qty), min_order_qty: Number(f.min_order_qty) || 1, lot_id: f.lot_id || null, gtin: gtin || null, image_urls: f.image_urls, status,
      is_sample: f.is_sample,
    };
    setBusy(true);
    const { error } = f.id ? await supabase.from("products").update(row).eq("id", f.id) : await supabase.from("products").insert(row);
    setBusy(false);
    if (error) return setErr(errText(error).toUpperCase());
    setMsg(status === "published" ? `${row.name.toUpperCase()} IS LIVE — IN THE MARKET, YOUR PROFILE SHOPFRONT AND READY TO PROMOTE` : `${row.name.toUpperCase()} SAVED AS ${status.toUpperCase()}`);
    setF(blank(persona));
    void load();
  };
  const edit = (p: Product) => setF({ id: p.id, kind: p.kind, name: p.name, description_md: p.description_md, unit: p.unit, price: String(p.price), currency: p.currency, stock_qty: p.stock_qty == null ? "" : String(p.stock_qty), min_order_qty: String(p.min_order_qty), lot_id: p.lot_id ?? "", gtin: p.gtin ?? "", image_urls: p.image_urls, status: p.status, is_sample: p.is_sample ?? false });
  const promote = async (p: Product) => {
    const text = window.prompt(`Post about ${p.name} in the Feed (who it's for, what makes it special):`, "");
    if (!text) return;
    const { error } = await supabase.rpc("promote_product", { p_product: p.id, p_text: text });
    if (error) return setErr(errText(error).toUpperCase());
    setMsg(`${p.name.toUpperCase()} IS IN THE FEED — BUYERS CAN ORDER OR CONTACT YOU FROM THE POST`);
  };
  const needsLot = COFFEE.has(f.kind);

  return (
    <div className="space-y-5">
      <section>
        <Cap>{f.id ? "EDIT PRODUCT" : "NEW PRODUCT"}</Cap>
        <div className="mt-2 grid gap-2 md:grid-cols-3">
          <Lbl label="TYPE">
            <Sel value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{KINDS[persona].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Sel>
          </Lbl>
          <Lbl label="NAME"><In value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={persona === "farmer" ? "e.g. Ea Tam honey Robusta, 2026 harvest" : "e.g. House espresso 1 kg"} /></Lbl>
          <Lbl label="PRICE">
            <div className="flex gap-1">
              <In type="number" min={0} step="0.01" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
              <In value={f.currency} maxLength={3} onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() })} className="w-16" aria-label="Currency" />
              <Sel value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} aria-label="Per unit">{UNITS.map((u) => <option key={u} value={u}>/{u}</option>)}</Sel>
            </div>
          </Lbl>
          <Lbl label="IN STOCK (BLANK = NOT TRACKED)"><In type="number" min={0} value={f.stock_qty} onChange={(e) => setF({ ...f, stock_qty: e.target.value })} /></Lbl>
          <Lbl label="MINIMUM ORDER"><In type="number" min={0} step="0.1" value={f.min_order_qty} onChange={(e) => setF({ ...f, min_order_qty: e.target.value })} /></Lbl>
          <Lbl label="BARCODE (GTIN / EAN-13) — OPTIONAL">
            <In value={f.gtin} onChange={(e) => setF({ ...f, gtin: e.target.value })} inputMode="numeric" placeholder="e.g. 8935049500018" />
          </Lbl>
          <Lbl label={needsLot ? "LOT (NEEDS A VERIFIED BADGE TO GO LIVE)" : "LOT (OPTIONAL)"}>
            <Sel value={f.lot_id} onChange={(e) => setF({ ...f, lot_id: e.target.value })}>
              <option value="">— none —</option>
              {lots.map((l) => <option key={l.id} value={l.id}>{l.name}{l.verified ? " ✓ verified" : " — not verified yet"}</option>)}
            </Sel>
          </Lbl>
        </div>
        <label className="mt-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
          <input type="checkbox" checked={f.is_sample} onChange={(e) => setF({ ...f, is_sample: e.target.checked })} aria-label="List as a sample SKU" />
          SAMPLE SKU — CUPPER PRO MEMBERS (CERTIFIED CUPPERS) CLAIM ONE AT $0 · YOU FUND IT AS MARKETING
        </label>
        {isGtin(f.gtin.replace(/\s|-/g, "")) && (
          <p className="mt-2 break-all font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
            GS1 DIGITAL LINK — {digitalLink(window.location.origin, f.gtin.replace(/\s|-/g, ""), lotCodeOfName(lots.find((l) => l.id === f.lot_id)?.name))}
            {" · "}RETAIL SCANNERS READ THE BARCODE AND LOT; PHONES OPEN THE LOT'S STORY.
          </p>
        )}
        <textarea value={f.description_md} onChange={(e) => setF({ ...f, description_md: e.target.value })} rows={3} placeholder="Description — process, cup notes, packaging, delivery terms (markdown, no HTML)" className="mt-2 w-full border border-[var(--hairline)] bg-transparent p-2 text-sm text-ink" aria-label="Description" />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {f.image_urls.map((u) => (
            <span key={u} className="relative">
              <img src={u} alt="" className="h-14 w-14 border border-[var(--hairline)] object-cover" />
              <button type="button" onClick={() => setF({ ...f, image_urls: f.image_urls.filter((x) => x !== u) })} className="absolute -right-1 -top-1 bg-[var(--parchment)] px-1 font-mono text-[10px]" aria-label="Remove photo">×</button>
            </span>
          ))}
          {f.image_urls.length < 8 && (
            <label className="cursor-pointer border border-dashed border-[var(--hairline)] px-3 py-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              + PHOTOS <input type="file" accept={IMAGE_ACCEPT} multiple className="hidden" onChange={(e) => void upload(e.target.files)} />
            </label>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn accent={accent} solid disabled={busy} onClick={() => void save("published")}>PUBLISH</Btn>
          <Btn accent={accent} disabled={busy} onClick={() => void save("draft")}>SAVE DRAFT</Btn>
          {f.id && <Btn accent="var(--slate)" disabled={busy} onClick={() => void save("archived")}>ARCHIVE</Btn>}
          {f.id && <button type="button" className="font-mono text-[10px] uppercase underline text-slate" onClick={() => setF(blank(persona))}>CANCEL EDIT</button>}
        </div>
        <Receipt msg={msg} accent={accent} />
        <Err msg={err} />
      </section>
      <section>
        <Cap>YOUR PRODUCTS — {rows.filter((r) => r.status === "published").length} LIVE · {rows.length} TOTAL</Cap>
        <Table
          head={["", "PRODUCT", "PRICE", "STOCK", "STATUS", ""]}
          rows={rows.map((p) => [
            p.image_urls[0] ? <img key="i" src={p.image_urls[0]} alt="" className="h-9 w-9 object-cover" /> : "—",
            <span key="n">{p.name}<span className="block font-mono text-[9px] uppercase text-slate">{p.kind.replace("_", " ")}</span>{p.is_sample ? <span className="block font-mono text-[9px] uppercase" style={{ color: accent }}>SAMPLE SKU · {claims[p.id] ?? 0} CLAIMED</span> : null}</span>,
            `${money(p.price, p.currency)}/${p.unit}`,
            p.stock_qty == null ? "—" : `${p.stock_qty} ${p.unit}`,
            <Pill key="s" s={p.status} />,
            <span key="a" className="flex gap-2 font-mono text-[10px] uppercase">
              <button type="button" className="underline" onClick={() => edit(p)}>EDIT</button>
              {p.status === "published" && <button type="button" className="underline" style={{ color: accent }} onClick={() => void promote(p)}>PROMOTE TO FEED</button>}
            </span>,
          ])}
          empty="NO PRODUCTS YET — ADD YOUR FIRST ABOVE."
        />
      </section>
      <Cap>MARKET GATE: COFFEE GOES LIVE ONLY ON A LOT WITH A VERIFIED BADGE</Cap>
    </div>
  );
}

/* ================================================================== */
/* Orders + invoices (seller)                                           */
/* ================================================================== */

function invoiceHtml(i: Invoice): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const no = `INV-${String(i.invoice_no).padStart(4, "0")}`;
  const rows = i.lines.map((l) => `<tr><td>${esc(l.name)}</td><td>${l.qty} ${esc(l.unit)}</td><td>${l.unit_price}</td><td>${l.amount}</td></tr>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${no} — ${esc(i.seller_name)}</title>
<style>body{font:14px/1.5 Georgia,serif;color:#17231D;max-width:760px;margin:40px auto;padding:0 24px}h1{font-size:28px;margin:0}.m{font:11px ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:#5B6A5F}
table{width:100%;border-collapse:collapse;margin:24px 0}td,th{border-bottom:1px solid #ccd;padding:6px 4px;text-align:left}.t{text-align:right;font-size:18px}@media print{button{display:none}}</style></head><body>
<p class="m">INVOICE ${no} · ${i.status.toUpperCase()}</p><h1>${esc(i.seller_name)}</h1>
<p>Billed to <strong>${esc(i.buyer_name || i.buyer_email || "Customer")}</strong>${i.buyer_email ? ` — ${esc(i.buyer_email)}` : ""}</p>
<p class="m">ISSUED ${i.issued_at.slice(0, 10)} · DUE ${i.due_date}${i.paid_at ? ` · PAID ${i.paid_at.slice(0, 10)} (${esc((i.payment_method ?? "").replace("_", " "))})` : ""}</p>
<table><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
<p class="t">Total ${i.total} ${esc(i.currency)}</p>${i.notes ? `<p>${esc(i.notes)}</p>` : ""}
<p class="m">Issued through AUCTUM · verified-origin coffee trade</p><button onclick="print()">Print / save as PDF</button></body></html>`;
}

const NEXT: Record<string, [string, string][]> = {
  requested: [["confirmed", "CONFIRM (TAKES STOCK)"], ["cancelled", "DECLINE"]],
  confirmed: [["shipped", "MARK SHIPPED"], ["cancelled", "CANCEL"]],
  shipped: [["delivered", "MARK DELIVERED"], ["cancelled", "CANCEL"]],
  delivered: [["completed", "COMPLETE"]],
};

export function SalesOrders({ accent }: { accent: string }) {
  const { user } = useAuth();
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [filter, setFilter] = useState("open");
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const load = useCallback(async () => {
    if (!user) return;
    const [o, i] = await Promise.all([
      supabase.from("sales_orders").select("*").eq("seller_account_id", user.id).order("created_at", { ascending: false }).limit(200),
      supabase.from("invoices").select("*").eq("seller_account_id", user.id).order("issued_at", { ascending: false }).limit(200),
    ]);
    setOrders((o.data as SalesOrder[]) ?? []);
    setInvoices((i.data as Invoice[]) ?? []);
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);
  if (!user) return <SignInFirst what="MANAGE YOUR ORDERS AND INVOICES" />;

  const shown = orders.filter((o) => (filter === "open" ? !["completed", "cancelled"].includes(o.status) : filter === "all" ? true : o.status === filter));
  const cur = orders.find((o) => o.id === open) ?? null;
  const inv = cur ? invoices.find((i) => i.order_id === cur.id && i.status !== "void") : undefined;
  const call = async (fn: string, args: Record<string, unknown>, ok: string) => {
    setErr(null);
    setMsg(null);
    const { error } = await supabase.rpc(fn, args);
    if (error) return setErr(errText(error).toUpperCase());
    setMsg(ok);
    setNote("");
    void load();
  };
  const unpaid = invoices.filter((i) => i.status === "open");
  const overdue = unpaid.filter((i) => i.due_date < new Date().toISOString().slice(0, 10));

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-4">
        {[
          ["NEW REQUESTS", orders.filter((o) => o.status === "requested").length],
          ["TO SHIP", orders.filter((o) => o.status === "confirmed").length],
          ["UNPAID INVOICES", `${unpaid.length} · ${money(unpaid.reduce((a, i) => a + Number(i.total), 0), unpaid[0]?.currency ?? "USD")}`],
          ["OVERDUE", overdue.length],
        ].map(([k, v]) => (
          <div key={String(k)} className="border border-[var(--hairline)] p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">{k}</p>
            <p className="font-display text-xl text-ink">{v}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Sel value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter orders" className="w-auto">
          {["open", "requested", "confirmed", "shipped", "delivered", "completed", "cancelled", "all"].map((s) => <option key={s} value={s}>{s.toUpperCase()}</option>)}
        </Sel>
        <Btn accent={accent} onClick={() => setCreating((c) => !c)}>{creating ? "CLOSE" : "+ RECORD AN ORDER"}</Btn>
      </div>
      {creating && <NewOrder accent={accent} onDone={() => { setCreating(false); void load(); }} />}
      <Table
        head={["#", "CUSTOMER", "TOTAL", "STATUS", "PAYMENT", "PLACED"]}
        rows={shown.map((o) => [
          <button key="n" type="button" className="underline" onClick={() => setOpen(o.id === open ? null : o.id)}>#{o.order_no}</button>,
          o.buyer_name || o.buyer_email || "—", money(o.total, o.currency), <Pill key="s" s={o.status} />, <Pill key="p" s={o.payment_status} />, fmtDate(o.created_at),
        ])}
        empty="NO ORDERS HERE YET — PUBLISHED PRODUCTS TAKE ORDERS FROM THE MARKET, YOUR PROFILE AND THE FEED."
      />
      {cur && (
        <section className="border p-4" style={{ borderColor: accent }}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-display text-xl text-ink">Order #{cur.order_no} · {cur.buyer_name || "Customer"}</h4>
            <p className="font-mono text-[10px] uppercase text-slate">{cur.channel} · {cur.buyer_email ?? "no email"}{cur.buyer_phone ? ` · ${cur.buyer_phone}` : ""}</p>
          </div>
          <Table head={["ITEM", "QTY", "PRICE", "AMOUNT"]} rows={cur.lines.map((l) => [l.name, `${l.qty} ${l.unit}`, money(l.unit_price, cur.currency), money(l.amount, cur.currency)])} />
          <p className="mt-1 text-right font-display text-lg text-ink">Total {money(cur.total, cur.currency)}</p>
          {(cur.ship_to || cur.notes) && <p className="mt-1 text-sm text-slate">{cur.ship_to && <>Ship to: {cur.ship_to}. </>}{cur.notes}</p>}
          <ol className="mt-2 space-y-0.5 font-mono text-[10px] uppercase text-slate">
            {cur.history.map((h, i) => <li key={i}>{fmtDate(h.at)} · {h.status} · {h.by}{h.note ? ` — ${h.note}` : ""}</li>)}
          </ol>
          {NEXT[cur.status] && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <In value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the customer (tracking no., pickup time…)" className="max-w-sm" aria-label="Note for the customer" />
              {NEXT[cur.status].map(([s, label]) => (
                <Btn key={s} accent={s === "cancelled" ? "var(--oxblood)" : accent} solid={s !== "cancelled"} onClick={() => void call("advance_sales_order", { p_order: cur.id, p_status: s, p_note: note }, `ORDER #${cur.order_no} → ${s.toUpperCase()} · CUSTOMER EMAILED`)}>{label}</Btn>
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--hairline)] pt-3">
            {!inv && cur.status !== "cancelled" && <Btn accent={accent} onClick={() => void call("issue_invoice", { p_order: cur.id, p_due_days: 14 }, `INVOICE ISSUED FOR #${cur.order_no} — EMAILED, DUE IN 14 DAYS`)}>ISSUE INVOICE</Btn>}
            {inv && (
              <>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink">INV-{String(inv.invoice_no).padStart(4, "0")} · <Pill s={inv.status} /> · DUE {inv.due_date}</span>
                <button type="button" className="font-mono text-[10px] uppercase underline" onClick={() => downloadText(`INV-${String(inv.invoice_no).padStart(4, "0")}.html`, invoiceHtml(inv), "text/html")}>DOWNLOAD / PRINT</button>
                {inv.status === "open" && (
                  <Sel defaultValue="" onChange={(e) => e.target.value && void call("mark_invoice_paid", { p_invoice: inv.id, p_method: e.target.value, p_ref: note }, `INV-${String(inv.invoice_no).padStart(4, "0")} PAID — RECEIPT EMAILED`)} aria-label="Mark paid" className="w-auto">
                    <option value="">MARK PAID BY…</option>
                    {["bank_transfer", "cash", "mobile_money", "card", "other"].map((m) => <option key={m} value={m}>{m.replace("_", " ").toUpperCase()}</option>)}
                  </Sel>
                )}
              </>
            )}
          </div>
        </section>
      )}
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
      <Cap>ORDER → INVOICE → PAYMENT · BUYERS PAY ONLINE BY CARD WHEN YOU CONNECT STRIPE (SETTINGS → PAYMENTS) — IT MARKS ITSELF PAID · OTHERWISE BANK, CASH OR MOBILE MONEY, AND YOU MARK IT PAID</Cap>
      <Cap className="mt-1">CARD FEES: STRIPE PROCESSING AND AUCTUM'S MARKETPLACE FEE ARE DEDUCTED FROM YOUR PAYOUT — BUYERS NEVER PAY AUCTUM FEES · RATES IN SETTINGS → PAYMENTS</Cap>
    </div>
  );
}

function NewOrder({ accent, onDone }: { accent: string; onDone: () => void }) {
  const [contacts, setContacts] = useState<{ id: string; name: string }[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customer, setCustomer] = useState("");
  const [lines, setLines] = useState<{ product: string; name: string; price: string; qty: string }[]>([{ product: "", name: "", price: "", qty: "" }]);
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    void (async () => {
      const { data: u } = await supabase.auth.getUser();
      const [c, p] = await Promise.all([
        supabase.from("crm_contacts").select("id,name").eq("account_id", u.user?.id ?? "").order("name"),
        supabase.from("products").select("*").eq("account_id", u.user?.id ?? "").neq("status", "archived"),
      ]);
      setContacts((c.data as { id: string; name: string }[]) ?? []);
      setProducts((p.data as Product[]) ?? []);
    })();
  }, []);
  const save = async () => {
    setErr(null);
    const ls = lines.filter((l) => Number(l.qty) > 0).map((l) => (l.product ? { product_id: l.product, qty: Number(l.qty) } : { name: l.name, unit_price: Number(l.price), qty: Number(l.qty) }));
    const { error } = await supabase.rpc("create_sales_order", { p_customer: customer, p_lines: ls, p_notes: notes });
    if (error) return setErr(errText(error).toUpperCase());
    onDone();
  };
  return (
    <div className="border border-[var(--hairline)] p-3">
      <Cap>RECORD AN ORDER (PHONE, MARKET STALL, WHATSAPP)</Cap>
      <Sel value={customer} onChange={(e) => setCustomer(e.target.value)} className="mt-2" aria-label="Customer">
        <option value="">— customer from your CRM —</option>
        {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Sel>
      {lines.map((l, i) => (
        <div key={i} className="mt-2 grid grid-cols-[1fr_90px] gap-2 sm:grid-cols-[1fr_1fr_90px_90px]">
          <Sel value={l.product} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, product: e.target.value } : x)))} aria-label="Product">
            <option value="">— custom line —</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} · {money(p.price, p.currency)}/{p.unit}</option>)}
          </Sel>
          {!l.product && <In placeholder="Item" value={l.name} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />}
          {!l.product && <In type="number" placeholder="Price" value={l.price} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />}
          <In type="number" placeholder="Qty" value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} />
        </div>
      ))}
      <button type="button" className="mt-1 font-mono text-[10px] uppercase underline text-slate" onClick={() => setLines([...lines, { product: "", name: "", price: "", qty: "" }])}>+ LINE</button>
      <In className="mt-2" placeholder="Notes (delivery, terms)" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="mt-2"><Btn accent={accent} solid disabled={!customer} onClick={() => void save()}>SAVE ORDER</Btn></div>
      {!contacts.length && <p className="mt-1 text-xs text-slate">Add the customer in your CRM first.</p>}
      <Err msg={err} />
    </div>
  );
}

/* ================================================================== */
/* Buyer side                                                          */
/* ================================================================== */

export function BuyerOrders({ accent }: { accent: string }) {
  const { user } = useAuth();
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from("sales_orders").select("*").eq("buyer_account_id", user.id).order("created_at", { ascending: false });
    const os = (data as SalesOrder[]) ?? [];
    setOrders(os);
    if (os.length) {
      const { data: inv } = await supabase.from("invoices").select("*").in("order_id", os.map((o) => o.id));
      setInvoices((inv as Invoice[]) ?? []);
    }
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);
  if (!user) return <SignInFirst what="SEE YOUR ORDERS" />;
  const cancel = async (o: SalesOrder) => {
    const { error } = await supabase.rpc("advance_sales_order", { p_order: o.id, p_status: "cancelled", p_note: "Canceled by the buyer" });
    if (error) return setErr(errText(error).toUpperCase());
    void load();
  };
  return (
    <div>
      <Cap>MY ORDERS — FROM FARMERS, ROASTERS AND SHOPS ON AUCTUM</Cap>
      <Table
        head={["#", "ITEMS", "TOTAL", "STATUS", "PAYMENT", "INVOICE", ""]}
        rows={orders.map((o) => {
          const inv = invoices.find((i) => i.order_id === o.id && i.status !== "void");
          return [
            `#${o.order_no} · ${o.seller_name || "seller"}`,
            o.lines.map((l) => `${l.qty} ${l.unit} ${l.name}`).join(", "),
            money(o.total, o.currency), <Pill key="s" s={o.status} />, <Pill key="p" s={o.payment_status} />,
            inv ? <button key="i" type="button" className="font-mono text-[10px] uppercase underline" onClick={() => downloadText(`INV-${String(inv.invoice_no).padStart(4, "0")}.html`, invoiceHtml(inv), "text/html")}>INV-{String(inv.invoice_no).padStart(4, "0")} · DUE {inv.due_date}</button> : "—",
            <span key="a" className="flex flex-wrap items-center gap-2">
              {inv && inv.status !== "paid" && <PayButton kind="invoice" refId={inv.id} accent={accent} compact onPaid={() => void load()} />}
              {o.status === "requested" && <button type="button" className="font-mono text-[10px] uppercase underline text-oxblood" onClick={() => void cancel(o)}>CANCEL</button>}
            </span>,
          ];
        })}
        empty="NO ORDERS YET — SHOP THE NETWORK TAB."
      />
      <Err msg={err} />
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate" style={{ color: accent }}>PAY ONLINE BY CARD WHERE THE SELLER TAKES CARDS — OR BY THE METHOD ON THE INVOICE (BANK, CASH, MOBILE MONEY). BUYERS NEVER PAY AUCTUM FEES</p>
    </div>
  );
}

export function ContactSeller({ productId, profileId, accent, label = "CONTACT SELLER" }: { productId?: string; profileId?: string; accent: string; label?: string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<string | null>(null);
  if (!user) return <Link to={`/account?next=${encodeURIComponent(location.pathname + location.search)}`} className="font-mono text-[10px] uppercase underline" style={{ color: accent }}>SIGN IN TO CONTACT</Link>;
  const send = async () => {
    const { error } = await supabase.rpc("contact_seller", { p_message: text, p_product: productId ?? null, p_profile: profileId ?? null });
    setState(error ? errText(error).toUpperCase() : "SENT — THE SELLER GETS YOUR MESSAGE AND YOUR CONTACT DETAILS");
    if (!error) setText("");
  };
  return (
    <span className="inline-block">
      <button type="button" className="font-mono text-[10px] font-semibold uppercase underline" style={{ color: accent }} onClick={() => setOpen((o) => !o)}>{label}</button>
      {open && (
        <span className="mt-1 flex gap-1">
          <In value={text} onChange={(e) => setText(e.target.value)} placeholder="Volume, delivery, questions…" aria-label="Message to the seller" />
          <Btn accent={accent} disabled={text.trim().length < 5} onClick={() => void send()}>SEND</Btn>
        </span>
      )}
      {state && <span className="block font-mono text-[9px] uppercase text-slate">{state}</span>}
    </span>
  );
}

interface SampleAllowance { signed_in: boolean; subscribed: boolean; certified: boolean; month: string; used: number; remaining: number }

/** Cupper Pro sample claim on a sample SKU: eligible certified cuppers claim at $0 (3 per calendar
 *  month); everyone else sees why not — sign in, earn the credential, or subscribe. */
function ClaimBox({ p, accent }: { p: Product; accent: string }) {
  const { user } = useAuth();
  const [allow, setAllow] = useState<SampleAllowance | null>(null);
  const [state, setState] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    void supabase.rpc("my_sample_allowance").then(({ data }) => setAllow((data as SampleAllowance) ?? null));
  }, [user]);
  if (!user) return <Link to={`/account?next=${encodeURIComponent(location.pathname + location.search)}`} className="font-mono text-[10px] uppercase underline" style={{ color: accent }}>SIGN IN TO CLAIM A SAMPLE</Link>;
  if (user.id === p.account_id || !allow) return null;
  const claim = async () => {
    const { data, error } = await supabase.rpc("claim_sample", { p_product: p.id });
    if (error) return setState(errText(error).toUpperCase());
    const d = data as { already: boolean; remaining: number };
    setState(d.already ? "ALREADY CLAIMED THIS MONTH" : `SAMPLE CLAIMED — ${d.remaining} OF 3 LEFT THIS MONTH`);
    setAllow({ ...allow, used: allow.used + (d.already ? 0 : 1), remaining: d.remaining });
  };
  if (!allow.certified) return <span className="font-mono text-[9px] uppercase text-slate">SAMPLE CLAIMS ARE FOR CERTIFIED CUPPERS — EARN A CUPPER CREDENTIAL IN LEARN</span>;
  if (!allow.subscribed) return <Link to="/account?mode=signup&persona=consumer&plan=cupper_pro" className="font-mono text-[10px] uppercase underline" style={{ color: accent }}>CUPPER PRO $19/MO — CLAIM 3 SAMPLES A MONTH →</Link>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Btn accent={accent} solid disabled={allow.remaining < 1 || !!state} onClick={() => void claim()}>CLAIM SAMPLE · {allow.remaining} OF 3 LEFT</Btn>
      {state && <span className="w-full font-mono text-[9px] uppercase text-slate">{state}</span>}
    </span>
  );
}

function OrderBox({ p, accent, channel }: { p: Product; accent: string; channel: "market" | "feed" | "storefront" }) {
  const { user } = useAuth();
  const [qty, setQty] = useState(String(p.min_order_qty));
  const [state, setState] = useState<string | null>(null);
  if (!user) return <Link to={`/account?next=${encodeURIComponent(location.pathname + location.search)}`} className="font-mono text-[10px] uppercase underline" style={{ color: accent }}>SIGN IN TO ORDER</Link>;
  if (user.id === p.account_id) return <span className="font-mono text-[9px] uppercase text-slate">YOUR PRODUCT</span>;
  const order = async () => {
    const { data, error } = await supabase.rpc("place_order", { p_lines: [{ product_id: p.id, qty: Number(qty) }], p_channel: channel });
    setState(error ? errText(error).toUpperCase() : `ORDER #${(data as SalesOrder).order_no} SENT — THE SELLER CONFIRMS IT AND INVOICES YOU`);
  };
  return (
    <span className="flex flex-wrap items-center gap-1">
      <In type="number" min={p.min_order_qty} step="0.1" value={qty} onChange={(e) => setQty(e.target.value)} className="w-20" aria-label="Quantity" />
      <span className="font-mono text-[10px] uppercase text-slate">{p.unit}</span>
      <Btn accent={accent} solid disabled={!(Number(qty) > 0)} onClick={() => void order()}>ORDER</Btn>
      {state && <span className="w-full font-mono text-[9px] uppercase text-slate">{state}</span>}
    </span>
  );
}

function useSellerNames(products: Product[]) {
  const [names, setNames] = useState<Record<string, string>>({});
  const ids = useMemo(() => [...new Set(products.map((p) => p.seller_profile_id).filter(Boolean))] as string[], [products]);
  useEffect(() => {
    if (!ids.length) return;
    void supabase.from("profiles").select("id,display_name,business_name").in("id", ids).then(({ data }) =>
      setNames(Object.fromEntries(((data as { id: string; display_name: string; business_name: string | null }[]) ?? []).map((r) => [r.id, r.business_name || r.display_name]))));
  }, [ids]);
  return names;
}

export function ProductCard({ p, seller, accent, channel }: { p: Product; seller?: string; accent: string; channel: "market" | "feed" | "storefront" }) {
  return (
    <article className="flex flex-col border border-[var(--hairline)]">
      {p.image_urls[0] ? <img src={p.image_urls[0]} alt="" loading="lazy" className="h-40 w-full object-cover" /> : <div className="h-2" style={{ background: accent }} />}
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{p.kind.replace("_", " ")} · {p.persona}{seller ? ` · ${seller}` : ""}{p.lot_id ? " · ✓ VERIFIED LOT" : ""}{p.is_sample ? " · SAMPLE" : ""}</p>
        <h4 className="font-display text-lg leading-tight text-ink">{p.name}</h4>
        {p.description_md && <p className="line-clamp-3 text-sm text-slate">{p.description_md}</p>}
        <p className="font-mono text-sm font-semibold text-ink">{money(p.price, p.currency)} / {p.unit}{p.stock_qty != null ? <span className="ml-2 text-[10px] font-normal text-slate">{p.stock_qty} {p.unit} AVAILABLE</span> : null}</p>
        <div className="mt-auto space-y-1 pt-2">
          {p.is_sample && <ClaimBox p={p} accent={accent} />}
          <OrderBox p={p} accent={accent} channel={channel} />
          <ContactSeller productId={p.id} accent={accent} />
        </div>
      </div>
    </article>
  );
}

export function NetworkCatalog({ accent }: { accent: string }) {
  const [rows, setRows] = useState<Product[]>([]);
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [gtinOnly, setGtinOnly] = useState(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("gtin")));
  useEffect(() => {
    let query = supabase.from("products").select("*").eq("status", "published").order("created_at", { ascending: false }).limit(120);
    if (kind) query = query.eq("kind", kind);
    void query.then(({ data }) => setRows((data as Product[]) ?? []));
  }, [kind]);
  const names = useSellerNames(rows);
  const shown = rows.filter((p) => (!gtinOnly || (p.gtin && p.gtin.padStart(14, "0") === gtinOnly.padStart(14, "0")))
    && (!q || `${p.name} ${p.description_md} ${names[p.seller_profile_id ?? ""] ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <In value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products and sellers" className="max-w-xs" aria-label="Search products" />
        {gtinOnly && (
          <span className="inline-flex items-center gap-2 border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ borderColor: accent, color: accent }}>
            BARCODE {gtinOnly} <button type="button" onClick={() => setGtinOnly(null)} className="underline" aria-label="Show all products">×</button>
          </span>
        )}
        <Sel value={kind} onChange={(e) => setKind(e.target.value)} className="w-auto" aria-label="Product type">
          <option value="">ALL TYPES</option>
          {["cherry", "parchment", "green_lot", "roasted", "retail", "merch", "equipment", "service"].map((k) => <option key={k} value={k}>{k.replace("_", " ").toUpperCase()}</option>)}
        </Sel>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((p) => <ProductCard key={p.id} p={p} seller={names[p.seller_profile_id ?? ""]} accent={accent} channel="market" />)}
      </div>
      {!shown.length && <p className="mt-4 text-sm text-slate">Nothing listed yet{kind ? " in this type" : ""}. Farmers, roasters and shops list products from their desk (Biz).</p>}
    </div>
  );
}

/** Promoted products in the Feed: order or contact the seller from the post. */
export function FeedForSale({ accent }: { accent: string }) {
  const [items, setItems] = useState<{ post: { id: string; content: string; created_at: string }; product: Product }[]>([]);
  useEffect(() => {
    void (async () => {
      const { data: posts } = await supabase.from("feed_posts").select("id,content,created_at,product_id").not("product_id", "is", null).order("created_at", { ascending: false }).limit(12);
      const ps = (posts as { id: string; content: string; created_at: string; product_id: string }[]) ?? [];
      if (!ps.length) return;
      const { data: prods } = await supabase.from("products").select("*").in("id", ps.map((x) => x.product_id)).eq("status", "published");
      const byId = new Map(((prods as Product[]) ?? []).map((p) => [p.id, p]));
      setItems(ps.filter((x) => byId.has(x.product_id)).map((x) => ({ post: x, product: byId.get(x.product_id)! })));
    })();
  }, []);
  const names = useSellerNames(items.map((i) => i.product));
  if (!items.length) return null;
  return (
    <section aria-label="For sale on the network" className="mt-10">
      <p className="kicker" style={{ color: accent }}>FOR SALE ON THE NETWORK — FROM POSTS BY MEMBERS</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.slice(0, 6).map(({ post, product }) => (
          <div key={post.id}>
            <p className="mb-1 text-sm text-ink">“{post.content.slice(0, 160)}{post.content.length > 160 ? "…" : ""}” <span className="font-mono text-[9px] uppercase text-slate">{fmtDate(post.created_at)}</span></p>
            <ProductCard p={product} seller={names[product.seller_profile_id ?? ""]} accent={accent} channel="feed" />
          </div>
        ))}
      </div>
    </section>
  );
}

/** A seller's live products on their public profile. */
export function SellerProducts({ profileId, accent }: { profileId: string | null | undefined; accent: string }) {
  const [rows, setRows] = useState<Product[]>([]);
  useEffect(() => {
    if (!isRowId(profileId)) return;
    void supabase.from("products").select("*").eq("seller_profile_id", profileId).eq("status", "published").order("created_at", { ascending: false }).then(({ data }) => setRows((data as Product[]) ?? []));
  }, [profileId]);
  if (!rows.length) return null;
  return (
    <section id="products" className="border-b border-[var(--hairline)]" aria-label="Products">
      <div className="mx-auto max-w-[1296px] px-4 py-16 md:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="kicker" style={{ color: accent }}>PRODUCTS — ORDER DIRECT</p>
          <ContactSeller profileId={profileId ?? undefined} accent={accent} label="CONTACT THIS SELLER" />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((p) => <ProductCard key={p.id} p={p} accent={accent} channel="storefront" />)}
        </div>
      </div>
    </section>
  );
}

/* ================================================================== */
/* Vendors (shops)                                                     */
/* ================================================================== */

export function VendorsTool({ accent }: { accent: string }) {
  const { user } = useAuth();
  const [vendors, setVendors] = useState<{ id: string; name: string; email: string | null; phone: string | null; company: string | null; auctum_account_id: string | null; last_activity_at: string }[]>([]);
  const [bought, setBought] = useState<SalesOrder[]>([]);
  const [nf, setNf] = useState({ name: "", email: "", phone: "", company: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!user) return;
    const [v, o] = await Promise.all([
      supabase.from("crm_contacts").select("id,name,email,phone,company,auctum_account_id,last_activity_at").eq("account_id", user.id).in("kind", ["vendor", "both"]).order("name"),
      supabase.from("sales_orders").select("*").eq("buyer_account_id", user.id).order("created_at", { ascending: false }).limit(200),
    ]);
    setVendors((v.data as typeof vendors) ?? []);
    setBought((o.data as SalesOrder[]) ?? []);
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);
  if (!user) return <SignInFirst what="MANAGE YOUR VENDORS" />;

  const add = async () => {
    setErr(null);
    if (nf.name.trim().length < 2 || (!nf.email && !nf.phone)) return setErr("A NAME AND AN EMAIL OR PHONE.");
    const { error } = await supabase.from("crm_contacts").insert({ shop_id: user.id, name: nf.name.trim(), email: nf.email || null, phone: nf.phone || null, company: nf.company || null, stage: "regular", kind: "vendor", last_activity_at: new Date().toISOString() });
    if (error) return setErr(errText(error).toUpperCase());
    setNf({ name: "", email: "", phone: "", company: "" });
    void load();
  };
  const reorder = async (o: SalesOrder) => {
    setErr(null);
    const lines = o.lines.filter((l) => l.product_id).map((l) => ({ product_id: l.product_id, qty: l.qty }));
    if (!lines.length) return setErr("THAT ORDER HAD NO CATALOG PRODUCTS TO REORDER.");
    const { data, error } = await supabase.rpc("place_order", { p_lines: lines, p_channel: "market", p_notes: `Reorder of #${o.order_no}` });
    if (error) return setErr(errText(error).toUpperCase());
    setMsg(`REORDER SENT AS #${(data as SalesOrder).order_no} — AT TODAY'S PRICES`);
    void load();
  };
  const bySeller = new Map<string, { orders: number; spend: number; currency: string; last: SalesOrder }>();
  for (const o of bought) {
    const s = bySeller.get(o.seller_account_id) ?? { orders: 0, spend: 0, currency: o.currency, last: o };
    s.orders += 1;
    if (o.status !== "cancelled") s.spend += Number(o.total);
    bySeller.set(o.seller_account_id, s);
  }

  return (
    <div className="space-y-5">
      <section>
        <Cap>SUPPLIERS YOU BUY FROM ON AUCTUM</Cap>
        <Table
          head={["SUPPLIER · LAST ORDER", "ORDERS", "SPEND", "ITEMS", ""]}
          rows={[...bySeller.values()].map((s) => [
            `${s.last.seller_name || "Seller"} · #${s.last.order_no} · ${fmtDate(s.last.created_at)} · ${s.last.status}`, s.orders, money(s.spend, s.currency), s.last.lines.map((l) => l.name).join(", "),
            <button key="r" type="button" className="font-mono text-[10px] uppercase underline" style={{ color: accent }} onClick={() => void reorder(s.last)}>REORDER</button>,
          ])}
          empty="NO PURCHASES THROUGH AUCTUM YET — SHOP THE NETWORK IN THE MARKET."
        />
        <Link to="/app/market?tab=products" className="mt-2 inline-block font-mono text-[10px] uppercase underline" style={{ color: accent }}>SHOP THE NETWORK →</Link>
      </section>
      <section>
        <Cap>VENDOR CONTACTS — {vendors.length}</Cap>
        <Table head={["VENDOR", "COMPANY", "EMAIL", "PHONE", "LAST TOUCH"]} rows={vendors.map((v) => [v.name, v.company ?? "—", v.email ?? "—", v.phone ?? "—", fmtDate(v.last_activity_at)])} empty="NO VENDOR CONTACTS YET." />
        <div className="mt-2 grid gap-2 sm:grid-cols-5">
          <In placeholder="Vendor name" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} />
          <In placeholder="Company" value={nf.company} onChange={(e) => setNf({ ...nf, company: e.target.value })} />
          <In placeholder="Email" value={nf.email} onChange={(e) => setNf({ ...nf, email: e.target.value })} />
          <In placeholder="Phone" value={nf.phone} onChange={(e) => setNf({ ...nf, phone: e.target.value })} />
          <Btn accent={accent} onClick={() => void add()}>ADD VENDOR</Btn>
        </div>
      </section>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
      <Cap>SUPPLIERS & PURCHASE HISTORY · VENDOR CONTACTS LIVE IN YOUR CRM (KIND = VENDOR)</Cap>
    </div>
  );
}
