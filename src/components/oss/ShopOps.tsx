/**
 * SHOP · operations extensions
 *
 *  RecipeCosting  (restaurant-menu-engineering plate costing): per-drink
 *                 recipe cards → cost per unit → food-cost %; one click
 *                 writes the costed figure to menu_items.cost_per_unit, which
 *                 the menu-engineering matrix reads.
 *  Inventory      (Odoo / OSPOS stock moves): receive / sale / adjust / waste
 *                 moves, on-hand per SKU, reorder points. The POS register
 *                 writes sale moves for retail SKUs automatically.
 *  QrBatch        (nayuki QR + react-qrcode-logo): ECC level L/M/Q/H, branded
 *                 centre seal (forces H), vector SVG per SKU, ZIP + manifest.
 *  GoogleImport   (Google Business Profile → reviews): imports a real GBP
 *                 export (API JSON or CSV), deduped on the Google review id.
 */
import ToolEmpty from "@/components/app/ToolEmpty";
import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabase";
import { NO_BUSINESS, useBusinessId } from "@/lib/owner";
import { useTable } from "@/lib/store";
import { buildZip, downloadBytes, downloadText } from "@/lib/zip";
import {
  MENU,
  SEED_INVENTORY_MOVES,
  SEED_RECIPE_LINES,
  SEED_REVIEW_SOURCES,
  SHOP_ID,
  type InventoryMove,
  type RecipeLine,
  type ReviewSource,
} from "@/lib/oss-seeds";
import { Btn, Cap, Err, In, Lbl, ModeNote, Receipt, Sel, Table, fmtDate, fmtUsd } from "@/components/oss/kit";
import { digitalLink, gtin14, isGtin } from "@/lib/gs1";

const SHOP = "var(--c-shop)";

interface MenuRow {
  id: string;
  shop_id: string;
  sku: string;
  name: string;
  category: string;
  listing_id: string | null;
  cost_per_unit: number;
  price: number;
  active: boolean;
}

const FALLBACK_MENU: MenuRow[] = [
  { id: MENU.ESP, shop_id: SHOP_ID, sku: "ESP-014", name: "Cold-Front Robusta Espresso", category: "espresso", listing_id: "0b0c29cc-de8f-4f99-ba4f-47af9f38b279", cost_per_unit: 0.92, price: 4.5, active: true },
  { id: MENU.FLT, shop_id: SHOP_ID, sku: "FLT-014", name: "Cold-Front Flat White", category: "milk", listing_id: "0b0c29cc-de8f-4f99-ba4f-47af9f38b279", cost_per_unit: 1.14, price: 5.5, active: true },
  { id: MENU.POU, shop_id: SHOP_ID, sku: "POU-007", name: "Lạc Dương Pour-Over", category: "filter", listing_id: "67f71687-99ad-4213-9898-edc35b597005", cost_per_unit: 1.86, price: 7.0, active: true },
  { id: MENU.BAG7, shop_id: SHOP_ID, sku: "BAG-007", name: "Java Arabica 250g Retail Bag", category: "retail", listing_id: "67f71687-99ad-4213-9898-edc35b597005", cost_per_unit: 9.7, price: 24.0, active: true },
  { id: MENU.BAG21, shop_id: SHOP_ID, sku: "BAG-021", name: "96B Liberica 250g Retail Bag", category: "retail", listing_id: "2358a49f-5ce4-4758-b343-57652552928b", cost_per_unit: 8.2, price: 22.0, active: true },
];

function useMenu() {
  const bizId = useBusinessId(SHOP_ID);
  const sample = bizId === SHOP_ID; // signed out: the sample café's menu (labelled preview)
  const [items, setItems] = useState<MenuRow[]>(sample ? FALLBACK_MENU : []);
  const [live, setLive] = useState(false);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!bizId) return;
    void (async () => {
      try {
        const { data, error } = await supabase.from("menu_items").select("*").eq("shop_id", bizId).eq("active", true);
        if (!cancelled && !error && (data?.length || !sample)) {
          setItems((data ?? []) as MenuRow[]);
          setLive(true);
          setLoadedFor(bizId);
        }
      } catch {
        /* fallback menu (signed out) / empty (member) */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bizId, sample]);
  // members never see the sample menu, even before their own has loaded
  return { items: sample || loadedFor === bizId ? items : [], setItems, live };
}

/* ================================================================== */
/* RECIPE COSTING                                                      */
/* ================================================================== */

export function RecipeCosting() {
  const { items, setItems, live } = useMenu();
  const lines = useTable<RecipeLine>("recipe_lines", SEED_RECIPE_LINES);
  const [sel, setSel] = useState<string>(MENU.ESP);
  const [lf, setLf] = useState({ ingredient: "", qty: "", unit: "g", unit_cost: "" });
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const costOf = (id: string) => lines.rows.filter((l) => l.menu_item_id === id).reduce((a, l) => a + Number(l.qty) * Number(l.unit_cost), 0);
  const item = items.find((i) => i.id === sel) ?? items[0];
  const mine = lines.rows.filter((l) => l.menu_item_id === item?.id);
  const costed = item ? costOf(item.id) : 0;

  const addLine = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const qty = Number(lf.qty);
    const uc = Number(lf.unit_cost);
    if (!item || !lf.ingredient.trim() || !(qty > 0) || !(uc >= 0) || lf.unit_cost === "") return setErr("INGREDIENT, A POSITIVE QUANTITY AND A UNIT COST ARE REQUIRED.");
    await lines.insert({ menu_item_id: item.id, ingredient: lf.ingredient.trim(), qty, unit: lf.unit, unit_cost: uc });
    setLf({ ingredient: "", qty: "", unit: lf.unit, unit_cost: "" });
  };

  const apply = async () => {
    if (!item || !(costed > 0)) return;
    setErr(null);
    setMsg(null);
    const cost = Math.round(costed * 100) / 100;
    if (cost >= item.price) return setErr(`COSTED ${fmtUsd(cost)} ≥ PRICE ${fmtUsd(item.price)} — RE-PRICE BEFORE APPLYING.`);
    let ok = false;
    try {
      const { error } = await supabase.from("menu_items").update({ cost_per_unit: cost }).eq("id", item.id);
      ok = !error;
    } catch {
      ok = false;
    }
    setItems((is) => is.map((i) => (i.id === item.id ? { ...i, cost_per_unit: cost } : i)));
    if (ok) setMsg(`${item.sku} COST → ${fmtUsd(cost)} — MENU MATRIX RE-DERIVES ON NEXT OPEN`);
    else setErr("MENU WRITE FAILED — COST SHOWN HERE ONLY. RETRY WHEN ONLINE.");
  };

  return (
    <div>
      {(!lines.loaded || lines.rows.length === 0) && <ToolEmpty loading={!lines.loaded} what="Cost every drink from its ingredients so you know each item's margin." action="Add your first recipe line" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>PLATE / CUP COSTING — RECIPE CARD → COST PER UNIT → FOOD COST %</Cap>
        <ModeNote mode={lines.mode} table="recipe_lines" />
      </div>
      <div className="mt-3">
        <Table
          head={["SKU · ITEM", "PRICE", "MENU COST", "RECIPE COST", "FOOD COST %", "Δ"]}
          rows={items.map((i) => {
            const c = costOf(i.id);
            const d = c - i.cost_per_unit;
            return [
              <button key="b" type="button" onClick={() => setSel(i.id)} className="text-left" style={i.id === item?.id ? { color: SHOP, fontWeight: 600 } : undefined}>
                {i.sku} · {i.name}
              </button>,
              fmtUsd(i.price),
              fmtUsd(i.cost_per_unit),
              c > 0 ? fmtUsd(c) : "—",
              c > 0 ? `${((c / i.price) * 100).toFixed(1)}%` : "—",
              c > 0 ? <span key="d" style={{ color: Math.abs(d) < 0.005 ? "var(--slate)" : d > 0 ? "var(--oxblood)" : "var(--status-verified)" }}>{d > 0 ? "+" : ""}{d.toFixed(2)}</span> : "—",
            ];
          })}
        />
      </div>
      {item && (
        <div className="mt-4 border border-[var(--hairline)] p-4">
          <p className="font-display text-lg text-ink">
            {item.name} <span className="font-mono text-xs text-slate">· RECIPE CARD</span>
          </p>
          <Table
            head={["INGREDIENT", "QTY", "UNIT COST", "LINE COST", ""]}
            rows={mine.map((l) => [
              l.ingredient,
              `${l.qty} ${l.unit}`,
              `$${Number(l.unit_cost).toFixed(4)}/${l.unit}`,
              fmtUsd(Number(l.qty) * Number(l.unit_cost)),
              <button key="x" type="button" aria-label={`Remove ${l.ingredient}`} onClick={() => void lines.remove(l.id)} className="font-mono text-xs text-oxblood">
                ×
              </button>,
            ])}
            empty="NO LINES — ADD THE FIRST INGREDIENT."
          />
          <p className="mt-2 font-mono text-sm text-ink">
            COSTED {fmtUsd(costed)} · FOOD COST {item.price > 0 ? ((costed / item.price) * 100).toFixed(1) : "—"}% · CONTRIBUTION {fmtUsd(item.price - costed)}
          </p>
          <form onSubmit={addLine} className="mt-3 grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
            <In placeholder="Ingredient" value={lf.ingredient} onChange={(e) => setLf({ ...lf, ingredient: e.target.value })} />
            <In type="number" step="any" min="0" placeholder="Qty" value={lf.qty} onChange={(e) => setLf({ ...lf, qty: e.target.value })} />
            <Sel aria-label="Unit" value={lf.unit} onChange={(e) => setLf({ ...lf, unit: e.target.value })}>
              {["g", "ml", "ea", "kg", "l"].map((u) => (
                <option key={u}>{u}</option>
              ))}
            </Sel>
            <In type="number" step="any" min="0" placeholder="$ / unit" value={lf.unit_cost} onChange={(e) => setLf({ ...lf, unit_cost: e.target.value })} />
            <Btn type="submit" accent={SHOP}>
              ADD
            </Btn>
          </form>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Btn accent={SHOP} solid onClick={() => void apply()} disabled={!(costed > 0) || !live}>
              APPLY COST TO MENU
            </Btn>
            {!live && <Cap>MENU IS OFFLINE — APPLY NEEDS THE LIVE MENU.</Cap>}
            <Receipt msg={msg} accent={SHOP} />
            <Err msg={err} />
          </div>
        </div>
      )}
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        RECIPE COSTING: COST = Σ(QTY × UNIT COST) · FOOD COST % = COST ÷ PRICE
      </p>
    </div>
  );
}

/* ================================================================== */
/* INVENTORY                                                            */
/* ================================================================== */

const REORDER_POINT: Record<string, number> = { ea: 12, kg: 3, l: 10, g: 2000, ml: 5000 };

export function Inventory() {
  const bizId = useBusinessId(SHOP_ID);
  const moves = useTable<InventoryMove>("inventory_moves", SEED_INVENTORY_MOVES, { column: "created_at" });
  const [f, setF] = useState({ sku: "", label: "", kind: "receive" as InventoryMove["kind"], qty: "", unit: "ea", note: "" });
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const mine = moves.rows.filter((m) => m.shop_id === bizId);
  const onHand = useMemo(() => {
    const map = new Map<string, { sku: string; label: string; unit: string; qty: number; received: number; last: string }>();
    for (const m of mine) {
      const cur = map.get(m.sku) ?? { sku: m.sku, label: m.label, unit: m.unit, qty: 0, received: 0, last: m.created_at };
      cur.qty += Number(m.qty);
      if (m.kind === "receive") cur.received += Number(m.qty);
      if (m.created_at > cur.last) cur.last = m.created_at;
      map.set(m.sku, cur);
    }
    return [...map.values()].sort((a, b) => a.sku.localeCompare(b.sku));
  }, [mine]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const q = Number(f.qty);
    const sku = f.sku.trim().toUpperCase();
    if (!sku || !(q > 0)) return setErr("SKU AND A POSITIVE QUANTITY ARE REQUIRED.");
    const known = onHand.find((o) => o.sku === sku);
    const label = f.label.trim() || known?.label || sku;
    const unit = known?.unit ?? f.unit;
    const signed = f.kind === "receive" ? q : f.kind === "adjust" ? q : -q;
    if (f.kind !== "receive" && f.kind !== "adjust" && (known?.qty ?? 0) + signed < 0) return setErr(`ONLY ${known?.qty ?? 0} ${unit.toUpperCase()} ON HAND — A MOVE CANNOT TAKE STOCK NEGATIVE.`);
    if (!bizId) return setErr(NO_BUSINESS);
    await moves.insert({ shop_id: bizId, sku, label, kind: f.kind, qty: signed, unit, note: f.note.trim() || null, created_at: new Date().toISOString() });
    setF({ sku: "", label: "", kind: "receive", qty: "", unit: "ea", note: "" });
    setMsg(`${f.kind.toUpperCase()} ${q} ${unit.toUpperCase()} · ${sku} — POSTED`);
  };

  return (
    <div>
      {(!moves.loaded || moves.rows.length === 0) && <ToolEmpty loading={!moves.loaded} what="Stock in, stock out and waste, so you know what's on the shelf." action="Record your first stock move" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>STOCK — ON HAND = Σ MOVES · POS POSTS RETAIL SALES AUTOMATICALLY</Cap>
        <ModeNote mode={moves.mode} table="inventory_moves" />
      </div>
      <div className="mt-3">
        <Table
          head={["SKU", "ITEM", "ON HAND", "REORDER AT", "STATUS", "LAST MOVE"]}
          rows={onHand.map((o) => {
            const rp = REORDER_POINT[o.unit] ?? 0;
            const low = o.qty <= rp;
            return [
              o.sku,
              o.label,
              `${Math.round(o.qty * 100) / 100} ${o.unit}`,
              `${rp} ${o.unit}`,
              <span key="s" style={{ color: low ? "var(--oxblood)" : "var(--status-verified)" }}>{low ? "REORDER" : "OK"}</span>,
              fmtDate(o.last),
            ];
          })}
        />
      </div>
      <form onSubmit={submit} className="mt-4 grid gap-2 border border-[var(--hairline)] p-4 sm:grid-cols-6">
        <Lbl label="SKU">
          <In list="inv-skus" value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} />
          <datalist id="inv-skus">
            {onHand.map((o) => (
              <option key={o.sku} value={o.sku}>
                {o.label}
              </option>
            ))}
          </datalist>
        </Lbl>
        <Lbl label="LABEL (NEW SKUS)">
          <In value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} />
        </Lbl>
        <Lbl label="MOVE">
          <Sel value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as InventoryMove["kind"] })}>
            <option value="receive">RECEIVE</option>
            <option value="sale">SALE</option>
            <option value="waste">WASTE</option>
            <option value="adjust">ADJUST (+)</option>
          </Sel>
        </Lbl>
        <Lbl label="QTY">
          <In type="number" step="any" min="0" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} />
        </Lbl>
        <Lbl label="UNIT (NEW SKUS)">
          <Sel value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>
            {["ea", "kg", "l", "g", "ml"].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </Sel>
        </Lbl>
        <Lbl label="NOTE">
          <In value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Lbl>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-6">
          <Btn type="submit" accent={SHOP}>
            POST MOVE
          </Btn>
          <Receipt msg={msg} accent={SHOP} />
          <Err msg={err} />
        </div>
      </form>
      <div className="mt-4">
        <Cap>MOVE LEDGER</Cap>
        <Table
          head={["WHEN", "SKU", "MOVE", "QTY", "NOTE"]}
          rows={[...mine]
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, 12)
            .map((m) => [fmtDate(m.created_at), m.sku, m.kind.toUpperCase(), `${m.qty > 0 ? "+" : ""}${m.qty} ${m.unit}`, m.note ?? "—"])}
        />
      </div>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        EVERY STOCK MOVE IS RECORDED
      </p>
    </div>
  );
}

/* ================================================================== */
/* QR BATCH                                                             */
/* ================================================================== */

type Ecc = "L" | "M" | "Q" | "H";
interface QrTarget {
  sku: string;
  name: string;
  path: string;
  note: string;
}

function lotCodeOf(name: string | undefined): string | null {
  if (!name) return null;
  const m = name.match(/^(?:LOT\s+)?([\w-]+)\s*[·\-—]/i);
  return m ? m[1] : null;
}

async function sealDataUri(): Promise<string | null> {
  try {
    const res = await fetch("/seal-auctum.svg");
    if (!res.ok) return null;
    const svg = await res.text();
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
  } catch {
    return null;
  }
}

/** Overlay a centre logo on a qrcode-generated SVG (logo ≤ 22% width; ECC H tolerates ~30% loss). */
function withLogo(svg: string, logo: string): string {
  const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  if (!vb) return svg;
  const n = Number(vb[1]);
  const s = Math.round(n * 0.22);
  const o = (n - s) / 2;
  const pad = 0.6;
  const overlay = `<rect x="${o - pad}" y="${o - pad}" width="${s + pad * 2}" height="${s + pad * 2}" fill="#F1F2EA"/><image x="${o}" y="${o}" width="${s}" height="${s}" href="${logo}"/>`;
  return svg.replace("</svg>", `${overlay}</svg>`);
}

export function QrBatch() {
  const { items } = useMenu();
  const [targets, setTargets] = useState<QrTarget[]>([]);
  const [ecc, setEcc] = useState<Ecc>("Q");
  const [logo, setLogo] = useState(false);
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const seal = useRef<string | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const effEcc: Ecc = logo ? "H" : ecc;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let listings: { id: string; lot_id: string | null }[] = [];
      let lots: { id: string; name: string }[] = [];
      try {
        const [l, t] = await Promise.all([supabase.from("listings").select("id,lot_id"), supabase.from("lots").select("id,name")]);
        listings = (l.data ?? []) as typeof listings;
        lots = (t.data ?? []) as typeof lots;
      } catch {
        /* offline — items still resolve to market */
      }
      if (cancelled) return;
      const ts = items.map((i) => {
        const lot = lots.find((x) => x.id === listings.find((l) => l.id === i.listing_id)?.lot_id);
        const code = lotCodeOf(lot?.name);
        // a retail barcode (GTIN) makes the code a GS1 Digital Link: retail scanners read GTIN + lot, phones open the story
        const bc = (i as { barcode?: string | null }).barcode?.replace(/\s|-/g, "");
        if (bc && isGtin(bc)) {
          const path = new URL(digitalLink("https://x", bc, code)).pathname;
          return { sku: i.sku, name: i.name, path, note: code ? `GS1 · GTIN ${gtin14(bc)} · LOT ${code}` : `GS1 · GTIN ${gtin14(bc)}` };
        }
        return code ? { sku: i.sku, name: i.name, path: `/scan/${code}`, note: `LOT ${code}` } : { sku: i.sku, name: i.name, path: "/app/market", note: "NO LOT — MARKET" };
      });
      setTargets(ts);
      setSelected(Object.fromEntries(ts.map((t) => [t.sku, true])));
    })();
    return () => {
      cancelled = true;
    };
  }, [items]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (logo && !seal.current) seal.current = await sealDataUri();
      const out: Record<string, string> = {};
      for (const t of targets) {
        const raw = await QRCode.toString(`${origin}${t.path}`, { type: "svg", errorCorrectionLevel: effEcc, margin: 4, color: { dark: "#17231D", light: "#F1F2EA" } });
        out[t.sku] = logo && seal.current ? withLogo(raw, seal.current) : raw;
      }
      if (!cancelled) setSvgs(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [targets, effEcc, logo, origin]);

  const chosen = targets.filter((t) => selected[t.sku]);

  const exportZip = () => {
    setErr(null);
    setMsg(null);
    if (!chosen.length) return setErr("SELECT AT LEAST ONE SKU.");
    const manifest = ["sku,name,url,ecc,logo,file", ...chosen.map((t) => [t.sku, `"${t.name.replace(/"/g, '""')}"`, `${origin}${t.path}`, effEcc, logo ? "yes" : "no", `qr/${t.sku}.svg`].join(","))].join("\n");
    const zip = buildZip([...chosen.map((t) => ({ name: `qr/${t.sku}.svg`, data: svgs[t.sku] ?? "" })), { name: "manifest.csv", data: manifest }]);
    downloadBytes(`auctum-qr-batch-${new Date().toISOString().slice(0, 10)}.zip`, zip, "application/zip");
    setMsg(`${chosen.length} VECTOR QRS + MANIFEST.CSV ZIPPED · ECC ${effEcc}`);
  };

  return (
    <div>
      <Cap>PRINT BATCH — VECTOR SVG PER SKU · ERROR CORRECTION · BRANDED SEAL · ZIP + MANIFEST</Cap>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Lbl label="ERROR CORRECTION">
          <Sel value={effEcc} onChange={(e) => setEcc(e.target.value as Ecc)} disabled={logo}>
            <option value="L">L — 7% (SCREENS)</option>
            <option value="M">M — 15%</option>
            <option value="Q">Q — 25% (PRINT, RECOMMENDED)</option>
            <option value="H">H — 30% (LOGO / SCUFFS)</option>
          </Sel>
        </Lbl>
        <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
          <input type="checkbox" checked={logo} onChange={(e) => setLogo(e.target.checked)} />
          AUCTUM SEAL IN CENTRE (FORCES ECC H)
        </label>
        <Btn accent={SHOP} solid onClick={exportZip}>
          DOWNLOAD ZIP ({chosen.length})
        </Btn>
      </div>
      <Err msg={err} />
      <Receipt msg={msg} accent={SHOP} />
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {targets.map((t) => (
          <figure key={t.sku} className="border border-[var(--hairline)] p-2">
            <label className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-ink">
              <input type="checkbox" checked={!!selected[t.sku]} onChange={(e) => setSelected({ ...selected, [t.sku]: e.target.checked })} />
              {t.sku}
            </label>
            <div className="mt-1 aspect-square" dangerouslySetInnerHTML={{ __html: svgs[t.sku] ?? "" }} />
            <figcaption className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-slate">
              {t.note} ·{" "}
              <button type="button" className="underline" onClick={() => downloadText(`${t.sku}.svg`, svgs[t.sku] ?? "", "image/svg+xml")}>
                SVG
              </button>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        ERROR CORRECTION L / M / Q / H · LOGO MODE ALWAYS USES H
      </p>
    </div>
  );
}

/* ================================================================== */
/* GOOGLE BUSINESS PROFILE IMPORT                                      */
/* ================================================================== */

interface ParsedReview {
  sourceId: string;
  author: string;
  rating: number;
  text: string;
  at: string;
}

const STAR_WORD: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        f += '"';
        i++;
      } else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(f);
      f = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(f);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      f = "";
    } else f += c;
  }
  row.push(f);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

/** Accepts the Business Profile API `accounts.locations.reviews.list` JSON, or CSV (review_id,author,rating,text,date). */
export function parseGoogleExport(text: string): ParsedReview[] {
  const t = text.trim();
  if (t.startsWith("{") || t.startsWith("[")) {
    const j = JSON.parse(t) as { reviews?: unknown[] } | unknown[];
    const arr = (Array.isArray(j) ? j : (j.reviews ?? [])) as Record<string, unknown>[];
    return arr.map((r) => {
      const rating = typeof r.starRating === "string" ? STAR_WORD[r.starRating] : Number(r.starRating ?? r.rating);
      return {
        sourceId: String(r.reviewId ?? r.name ?? ""),
        author: String((r.reviewer as { displayName?: string } | undefined)?.displayName ?? r.author ?? "Google user"),
        rating,
        text: String(r.comment ?? r.text ?? ""),
        at: String(r.createTime ?? r.date ?? new Date().toISOString()),
      };
    });
  }
  const rows = parseCsv(t);
  const head = rows.shift()?.map((h) => h.trim().toLowerCase()) ?? [];
  const col = (k: string) => head.indexOf(k);
  if (col("review_id") < 0 || col("rating") < 0) throw new Error("CSV needs a header with review_id, author, rating, text, date");
  return rows.map((r) => ({
    sourceId: r[col("review_id")]?.trim() ?? "",
    author: r[col("author")]?.trim() || "Google user",
    rating: Number(r[col("rating")]),
    text: r[col("text")] ?? "",
    at: r[col("date")]?.trim() || new Date().toISOString(),
  }));
}

export function GoogleImport() {
  const bizId = useBusinessId(SHOP_ID);
  const sources = useTable<ReviewSource>("review_sources", SEED_REVIEW_SOURCES);
  const [raw, setRaw] = useState("");
  const [parsed, setParsed] = useState<ParsedReview[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const preview = (text: string) => {
    setErr(null);
    setMsg(null);
    try {
      const rows = parseGoogleExport(text);
      const bad = rows.filter((r) => !r.sourceId || !(r.rating >= 1 && r.rating <= 5));
      if (bad.length) throw new Error(`${bad.length} row(s) missing a review id or a 1–5 rating`);
      setParsed(rows);
    } catch (e) {
      setParsed(null);
      setErr(`CANNOT READ EXPORT — ${(e as Error).message.toUpperCase()}`);
    }
  };

  const known = new Set(sources.rows.map((s) => s.source_id));
  const fresh = (parsed ?? []).filter((r) => !known.has(r.sourceId));

  const importAll = async () => {
    setBusy(true);
    setErr(null);
    let done = 0;
    let failed = 0;
    if (!bizId) {
      setBusy(false);
      return setErr(NO_BUSINESS);
    }
    for (const r of fresh) {
      try {
        const { data, error } = await supabase
          .from("reviews")
          .insert({ reviewer_id: bizId, target_profile_id: bizId, rating: r.rating, body: `${r.text}${r.text ? " " : ""}— ${r.author} (Google)`, source: "google", created_at: r.at })
          .select("id")
          .maybeSingle();
        if (error || !data) throw new Error(error?.message ?? "no row");
        await sources.insert({ review_id: (data as { id: string }).id, source: "google", source_id: r.sourceId, author: r.author, imported_at: new Date().toISOString() });
        done++;
      } catch {
        failed++;
      }
    }
    setBusy(false);
    setParsed(null);
    setRaw("");
    setMsg(`${done} GOOGLE REVIEWS IMPORTED · ${(parsed?.length ?? 0) - fresh.length} DUPLICATES SKIPPED`);
    if (failed) setErr(`${failed} ROW(S) FAILED TO WRITE — NOTHING WAS FABRICATED; RETRY THOSE ROWS.`);
  };

  return (
    <div>
      {(!sources.loaded || sources.rows.length === 0) && <ToolEmpty loading={!sources.loaded} what="Bring in your Google reviews so they sit next to your verified lots." action="Import your first reviews" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>IMPORT YOUR GOOGLE BUSINESS PROFILE REVIEWS — DEDUPED ON GOOGLE'S REVIEW ID</Cap>
        <ModeNote mode={sources.mode} table="review_sources" />
      </div>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-slate">
        ACCEPTS THE BUSINESS PROFILE API RESPONSE (accounts.locations.reviews.list → {"{"}"reviews": [{"{"}"reviewId", "reviewer": {"{"}"displayName"{"}"}, "starRating": "FIVE", "comment", "createTime"{"}"}]{"}"}) OR A CSV WITH HEADER review_id,author,rating,text,date. IMPORTED REVIEWS ARE DISPLAYED AS GOOGLE AND EXCLUDED FROM YOUR AGGREGATERATING MARKUP.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input ref={fileRef} type="file" accept=".json,.csv,text/csv,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then((t) => { setRaw(t); preview(t); }); }} />
        <Btn accent={SHOP} onClick={() => fileRef.current?.click()}>
          CHOOSE EXPORT FILE
        </Btn>
      </div>
      <textarea
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        placeholder={"review_id,author,rating,text,date\nAbC123,Linh P.,5,\"Scanned the bag, read the farm.\",2026-10-12"}
        className="mt-3 min-h-[110px] w-full border border-[var(--hairline)] bg-transparent p-2 font-mono text-[11px] text-ink"
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Btn accent={SHOP} onClick={() => preview(raw)} disabled={!raw.trim()}>
          PREVIEW
        </Btn>
        {parsed && (
          <Btn accent={SHOP} solid onClick={() => void importAll()} disabled={busy || !fresh.length}>
            IMPORT {fresh.length} NEW
          </Btn>
        )}
        <Receipt msg={msg} accent={SHOP} />
        <Err msg={err} />
      </div>
      {parsed && (
        <div className="mt-3">
          <Table
            head={["GOOGLE ID", "AUTHOR", "★", "TEXT", "STATUS"]}
            rows={parsed.map((r) => [r.sourceId.slice(0, 14), r.author, r.rating, <span key="t" className="text-[10px]">{r.text.slice(0, 80)}</span>, known.has(r.sourceId) ? "DUPLICATE — SKIP" : "NEW"])}
          />
        </div>
      )}
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        EACH GOOGLE REVIEW IS IMPORTED ONCE
      </p>
    </div>
  );
}
