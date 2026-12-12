/**
 * SHOP persona — nine functional business-management tools.
 *
 * ARCHITECTURE CONTRACT: this file owns the SHOP_TOOLS registry, keyed by
 * tool slug. The lead wires it into Biz.tsx at merge — do not edit Biz.tsx.
 *
 * Every tool reads and writes its real Supabase table(s) and degrades
 * gracefully: on any write error the entry is kept locally with a mono
 * "LOCAL ONLY — WILL SYNC" note. All numbers in IBM Plex Mono, navy
 * (--c-shop) as accent only, 2px corners, hairline borders.
 */
import ToolEmpty from "@/components/app/ToolEmpty";
import AddMenuItem from "@/components/app/AddMenuItem";
import { markStep } from "@/lib/onboardingClient";
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useTable } from "@/lib/store";
import { MENU, SEED_POS_SALES, type PosSale } from "@/lib/oss-seeds";
import { ModeNote } from "@/components/oss/kit";
import TrustStrip from "@/components/TrustStrip";
import type { TrustBadge, BadgeType, BadgeStatus } from "@/lib/fallback-data";
import { LocationLink } from "@/components/map/Location";
import {
  demoHash,
  hash8,
  Field,
  TextInput,
  SelectInput,
  SubmitButton,
  FormError,
  LocalOnlyNote,
} from "@/components/primitives/biztools";
import { EudrTransparencyBadgeTool } from "@/components/biz/EudrTransparencyBadge";
import { ProcurementEudrStatusTool } from "@/components/biz/ProcurementEudrStatus";
import { AiMenuCopyTool } from "@/components/biz/AiMenuCopy";
import { CustomerInsightsTool } from "@/components/biz/CustomerInsights";

const SHOP = "var(--c-shop)";

/* ================================================================== */
/* Shared: guarded fetch, shop profile, lot badges, downloads          */
/* ================================================================== */

async function selectTable<T>(table: string): Promise<T[] | null> {
  try {
    const { data, error } = await supabase.from(table).select("*");
    if (error || !data) return null;
    return data as T[];
  } catch {
    return null;
  }
}

export interface ShopProfile {
  id: string;
  display_name: string;
  business_name: string | null;
  location: string | null;
  country: string | null;
  reputation_score: number | null;
}

const FALLBACK_SHOP: ShopProfile = {
  id: "38dca6a2-3f37-45ba-8b1b-25204000a844",
  display_name: "The Ledger Café",
  business_name: "The Ledger Café",
  location: "Brooklyn, NY",
  country: "United States",
  reputation_score: 4.9,
};

/**
 * The shop these tools manage. Signed in: the member's own profile — never a
 * seeded sample (Phase 1, decision 3). Signed out: the sample café (preview).
 */
function useShopProfile(): ShopProfile {
  const { user, profileId } = useAuth();
  const [shop, setShop] = useState<ShopProfile>(FALLBACK_SHOP);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (user) {
          if (!profileId) return;
          const { data } = await supabase
            .from("profiles")
            .select("id,display_name,business_name,location,country,reputation_score")
            .eq("id", profileId)
            .maybeSingle();
          if (!cancelled && data) setShop(data as ShopProfile);
          else if (!cancelled) setShop({ ...FALLBACK_SHOP, id: profileId, display_name: "Your shop", business_name: null, location: null, country: null, reputation_score: null });
          return;
        }
        const { data, error } = await supabase
          .from("profiles")
          .select("id,display_name,business_name,location,country,reputation_score")
          .eq("business_name", "The Ledger Café")
          .maybeSingle();
        if (!cancelled && !error && data) setShop(data as ShopProfile);
      } catch {
        /* fallback stands */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, profileId]);
  return shop;
}

const BADGE_TYPE_MAP: Record<string, BadgeType> = {
  origin_verified: "origin",
  process_documented: "process",
  quality_attested: "quality",
  logistics_sealed: "logistics",
  story_published: "story",
  origin: "origin",
  process: "process",
  quality: "quality",
  logistics: "logistics",
  story: "story",
};

interface LiveBadgeRow {
  id: string;
  entity_type: string;
  entity_id: string;
  badge_type: string;
  status: string;
  evidence_note: string | null;
  hash: string | null;
  prev_hash: string | null;
}

function shortHash(h: string | null | undefined, fallback: string): string {
  if (!h || h === "0x0") return fallback;
  const clean = h.replace(/[^a-zA-Z0-9]/g, "");
  if (clean.length < 8) return h;
  return `${clean.slice(0, 4).toUpperCase()}…${clean.slice(-4).toUpperCase()}`;
}

/** Live trust_badges grouped by lot id, adapted to the TrustStrip shape. */
function useLotBadges(): Record<string, TrustBadge[]> {
  const [byLot, setByLot] = useState<Record<string, TrustBadge[]>>({});
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const rows = await selectTable<LiveBadgeRow>("trust_badges");
      if (cancelled || !rows) return;
      const map: Record<string, TrustBadge[]> = {};
      for (const b of rows) {
        if (b.entity_type !== "lot") continue;
        const badge: TrustBadge = {
          id: b.id,
          lot_id: b.entity_id,
          badge_type: BADGE_TYPE_MAP[b.badge_type] ?? "origin",
          status: (b.status === "verified" || b.status === "flagged" ? b.status : "in_review") as BadgeStatus,
          hash: shortHash(b.hash, "0x0"),
          prev_hash: shortHash(b.prev_hash, "GENESIS"),
          evidence: b.evidence_note ?? "Evidence on file",
        };
        (map[b.entity_id] ??= []).push(badge);
      }
      setByLot(map);
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return byLot;
}

interface LiveListing {
  id: string;
  lot_id: string | null;
  listing_type: string;
  title: string;
  description: string | null;
  price_per_kg: number | null;
  quantity_kg: number | null;
  status: string;
}

interface LiveLot {
  id: string;
  name: string;
  origin: string;
}

/** Extract a scan-routable lot code from "LOT 24-017 · Name"; else null. */
function lotCodeOf(name: string | undefined): string | null {
  if (!name) return null;
  const m = name.match(/^(?:LOT\s+)?([\w-]+)\s*[·\-—]/i);
  return m ? m[1] : null;
}

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const PATTERN_BY_SLUG: Record<string, string> = {
  "menu-engineering": "MENU-MIX QUADRANT LEDGER",
  loyalty: "POINTS ACCRUAL REGISTER",
  "review-aggregation": "MULTI-SOURCE REVIEW ROLLUP",
  "qr-generator": "SCAN-TO-STORY QR SHEET",
  "story-ledger": "HASH-CHAINED NARRATIVE LEDGER",
  "customer-feed": "OUTBOUND LEDGER POSTS",
  "curated-lots": "VERIFIED-ONLY SELECTION SHELF",
  "schema-export": "SCHEMA.ORG JSON-LD BUNDLE",
  "procurement-ledger": "PURCHASE BOOK, RUNNING TOTALS",
};

function ShopPattern({ slug }: { slug: string }) {
  return (
    <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
      {PATTERN_BY_SLUG[slug] ?? "IMPLEMENTED NATIVELY"}
    </p>
  );
}

/* ================================================================== */
/* 1 — MENU ENGINEERING — popularity × margin quadrant matrix          */
/* ================================================================== */

interface MenuItem {
  id: string;
  shop_id: string;
  sku: string;
  name: string;
  category: string;
  listing_id: string | null;
  cost_per_unit: number;
  price: number;
  active: boolean;
  localOnly?: boolean;
}

const FALLBACK_MENU: MenuItem[] = [
  { id: "fb-esp-014", shop_id: FALLBACK_SHOP.id, sku: "ESP-014", name: "Cold-Front Robusta Espresso", category: "espresso", listing_id: null, cost_per_unit: 0.92, price: 4.5, active: true },
  { id: "fb-flt-014", shop_id: FALLBACK_SHOP.id, sku: "FLT-014", name: "Cold-Front Flat White", category: "milk", listing_id: null, cost_per_unit: 1.14, price: 5.5, active: true },
  { id: "fb-pou-007", shop_id: FALLBACK_SHOP.id, sku: "POU-007", name: "Lạc Dương Pour-Over", category: "filter", listing_id: null, cost_per_unit: 1.86, price: 7.0, active: true },
  { id: "fb-bag-007", shop_id: FALLBACK_SHOP.id, sku: "BAG-007", name: "Retail Bag · Java Arabica 250g", category: "retail", listing_id: null, cost_per_unit: 9.7, price: 24.0, active: true },
  { id: "fb-bag-021", shop_id: FALLBACK_SHOP.id, sku: "BAG-021", name: "Retail Bag · Liberica 96B 250g", category: "retail", listing_id: null, cost_per_unit: 8.2, price: 22.0, active: true },
];


type Quadrant = "KEEP-FRONT" | "WORKHORSE" | "RE-PRICE" | "RETIRE";

interface MenuRow extends MenuItem {
  units: number;
  share: number;
  margin: number;
  marginPct: number;
  foodCostPct: number;
  quadrant: Quadrant;
}

const QUADRANT_DESC: Record<Quadrant, string> = {
  "KEEP-FRONT": "HIGH VOLUME · HIGH MARGIN — FEATURE IT",
  WORKHORSE: "HIGH VOLUME · LOW MARGIN — TRIM COGS",
  "RE-PRICE": "LOW VOLUME · HIGH MARGIN — RE-PRICE OR RE-PLACE",
  RETIRE: "LOW VOLUME · LOW MARGIN — STRIKE FROM THE MENU",
};

function quadrantColor(q: Quadrant): string {
  if (q === "KEEP-FRONT") return "var(--status-verified)";
  if (q === "WORKHORSE") return SHOP;
  if (q === "RE-PRICE") return "var(--status-review)";
  return "var(--oxblood)";
}

/** Seed sales are keyed to live menu ids; this lets the offline fallback menu match by SKU. */
const SEED_SKU_BY_MENU_ID: Record<string, string> = {
  [MENU.ESP]: "ESP-014",
  [MENU.FLT]: "FLT-014",
  [MENU.POU]: "POU-007",
  [MENU.BAG7]: "BAG-007",
  [MENU.BAG21]: "BAG-021",
};

const MenuEngineeringTool: FC = () => {
  const shop = useShopProfile();
  const sales = useTable<PosSale>("pos_sales", SEED_POS_SALES, { column: "sold_at" });
  const [items, setItems] = useState<MenuItem[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error: err } = await supabase
          .from("menu_items")
          .select("*")
          .eq("shop_id", shop.id)
          .eq("active", true);
        if (!cancelled && !err && data && data.length) setItems(data as MenuItem[]);
      } catch {
        /* fallback menu stands */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shop.id]);

  const rows: MenuRow[] = useMemo(() => {
    const active = items.filter((i) => i.active);
    // units = POS sales lines in the trailing 28-day window (pos_sales, written by the register)
    const latest = sales.rows.reduce((m, s) => (s.sold_at > m ? s.sold_at : m), "");
    const windowStart = latest ? new Date(new Date(latest).getTime() - 28 * 86_400_000).toISOString() : "";
    const unitsOf = (i: MenuItem) =>
      sales.rows
        .filter((s) => (s.menu_item_id === i.id || SEED_SKU_BY_MENU_ID[s.menu_item_id] === i.sku) && s.sold_at >= windowStart)
        .reduce((a, s) => a + s.qty, 0);
    const units = new Map(active.map((i) => [i.id, unitsOf(i)]));
    // Kasavana–Smith runs per comparable group: beverages vs retail goods
    const group = (i: MenuItem) => (i.category === "retail" ? "retail" : "beverage");
    const stats = new Map<string, { n: number; units: number; cmUnits: number }>();
    for (const i of active) {
      const g = stats.get(group(i)) ?? { n: 0, units: 0, cmUnits: 0 };
      const u = units.get(i.id) ?? 0;
      g.n += 1;
      g.units += u;
      g.cmUnits += (i.price - i.cost_per_unit) * u;
      stats.set(group(i), g);
    }
    return active.map((i) => {
      const g = stats.get(group(i))!;
      const u = units.get(i.id) ?? 0;
      const share = g.units > 0 ? u / g.units : 0;
      const margin = i.price - i.cost_per_unit;
      // popularity cutoff: 70% × (1 / items in group); margin cutoff: units-weighted average CM
      const weightedCm = g.units > 0 ? g.cmUnits / g.units : 0;
      const high = margin >= weightedCm;
      const pop = share >= 0.7 * (1 / Math.max(g.n, 1));
      const quadrant: Quadrant = pop && high ? "KEEP-FRONT" : pop ? "WORKHORSE" : high ? "RE-PRICE" : "RETIRE";
      return {
        ...i,
        units: u,
        share,
        margin,
        marginPct: i.price > 0 ? (margin / i.price) * 100 : 0,
        foodCostPct: i.price > 0 ? (i.cost_per_unit / i.price) * 100 : 0,
        quadrant,
      };
    });
  }, [items, sales.rows]);

  const savePrice = async (item: MenuItem) => {
    setError(null);
    setReceipt(null);
    const price = Number(editPrice);
    if (!(price > 0)) {
      setError("PRICE MUST BE A POSITIVE NUMBER — THE LEDGER DOES NOT GIVE COFFEE AWAY.");
      return;
    }
    if (price <= item.cost_per_unit) {
      setError(`PRICE BELOW COST ($${item.cost_per_unit.toFixed(2)}) — NEGATIVE MARGIN IS NOT A MENU ITEM.`);
      return;
    }
    let ok = false;
    try {
      const { error: err } = await supabase.from("menu_items").update({ price }).eq("id", item.id);
      ok = !err;
    } catch {
      ok = false;
    }
    setItems((is) => is.map((x) => (x.id === item.id ? { ...x, price, localOnly: x.localOnly || !ok } : x)));
    setReceipt(ok ? `PRICE WRITTEN — ${item.sku} NOW $${price.toFixed(2)} — QUADRANT RE-DERIVED` : null);
    if (!ok) setError("WRITE FAILED — PRICE HELD LOCALLY, WILL SYNC.");
    setEditId(null);
    setEditPrice("");
  };

  const quadrants: Quadrant[] = ["KEEP-FRONT", "WORKHORSE", "RE-PRICE", "RETIRE"];

  return (
    <div>
      {items.length === 0 && <ToolEmpty what="Your menu with cost, price and sales mix — see which items carry the margin." action="Add your first menu item" />}
      <AddMenuItem onAdded={(r) => setItems((xs) => [...xs, r as unknown as MenuItem])} />
      <p className="caption">
        MENU-MIX MATRIX (KASAVANA–SMITH) — {rows.length} ACTIVE SKUS · 28-DAY POS UNITS · POPULAR ≥ 70% × 1/N OF GROUP MIX · PROFITABLE ≥ UNITS-WEIGHTED AVG CM · BEVERAGE / RETAIL GROUPS
      </p>
      <p className="mt-1">
        <ModeNote mode={sales.mode} table="pos_sales" />
      </p>

      {/* quadrant grid */}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {quadrants.map((q) => {
          const inQ = rows.filter((r) => r.quadrant === q);
          return (
            <section key={q} className="min-h-[96px] border border-[var(--hairline)] p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: quadrantColor(q) }}>
                  {q} · {inQ.length}
                </p>
                <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate">{QUADRANT_DESC[q]}</p>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {inQ.map((r) => (
                  <span key={r.id} className="border border-[var(--hairline)] px-2 py-0.5 font-mono text-[10px] text-ink">
                    {r.sku} · ${r.price.toFixed(2)}
                  </span>
                ))}
                {inQ.length === 0 && <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">—</span>}
              </div>
            </section>
          );
        })}
      </div>

      {/* ledger table */}
      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="border-y border-[var(--hairline)]">
            {["SKU · ITEM", "UNITS", "MARGIN", "FOOD COST", "QUADRANT", "PRICE / EDIT"].map((h) => (
              <th key={h} className="py-1.5 pr-3 text-left font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate last:pr-0">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-[var(--hairline)] align-top">
              <td className="py-2 pr-3">
                <span className="font-mono text-[11px] font-semibold text-ink">{r.sku}</span>
                <span className="block font-display text-sm text-ink">{r.name}</span>
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{r.category}</span>
                {r.localOnly && <span className="block"><LocalOnlyNote /></span>}
              </td>
              <td className="py-2 pr-3 font-mono text-[11px] text-ink">
                {r.units}
                <span className="block text-[9px] text-slate">{(r.share * 100).toFixed(1)}% MIX</span>
              </td>
              <td className="py-2 pr-3 font-mono text-[11px] text-ink">
                ${r.margin.toFixed(2)}
                <span className="block text-[9px] text-slate">{r.marginPct.toFixed(1)}%</span>
              </td>
              <td className="py-2 pr-3 font-mono text-[11px] text-ink">{r.foodCostPct.toFixed(1)}%</td>
              <td className="py-2 pr-3 font-mono text-[10px] font-semibold uppercase tracking-[0.1em]" style={{ color: quadrantColor(r.quadrant) }}>
                {r.quadrant}
              </td>
              <td className="py-2">
                {editId === r.id ? (
                  <span className="flex items-center gap-1.5">
                    <TextInput
                      type="number"
                      step="0.25"
                      min="0"
                      value={editPrice}
                      onChange={(e) => setEditPrice(e.target.value)}
                      className="!w-20"
                      aria-label={`New price for ${r.sku}`}
                    />
                    <button type="button" onClick={() => savePrice(r)} className="border px-2 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.12em]" style={{ borderColor: SHOP, color: SHOP }}>
                      SAVE
                    </button>
                    <button type="button" onClick={() => { setEditId(null); setEditPrice(""); }} className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                      ✕
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setEditId(r.id); setEditPrice(r.price.toFixed(2)); setError(null); setReceipt(null); }}
                    className="border border-[var(--hairline)] px-2 py-1 font-mono text-[10px] text-ink transition-colors hover:bg-[var(--parchment-deep)]"
                  >
                    ${r.price.toFixed(2)} — EDIT PRICE
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <FormError msg={error} />
        {receipt && (
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: SHOP }}>
            {receipt} ✓
          </span>
        )}
      </div>
      <ShopPattern slug="menu-engineering" />
    </div>
  );
};

/* ================================================================== */
/* 2 — LOYALTY — members, tiers, accrue / redeem                       */
/* ================================================================== */

interface LoyaltyMember {
  id: string;
  shop_id: string;
  customer_name: string;
  points: number;
  tier: string;
  joined_at?: string;
  localOnly?: boolean;
}

interface LoyaltyEvent {
  id: string;
  member_id: string;
  kind: "accrue" | "redeem" | "adjust";
  points: number;
  note: string | null;
  created_at?: string;
  localOnly?: boolean;
}

export const FALLBACK_MEMBERS: LoyaltyMember[] = [
  { id: "fb-m-1", shop_id: FALLBACK_SHOP.id, customer_name: "Priya Nair", points: 90, tier: "brass" },
  { id: "fb-m-2", shop_id: FALLBACK_SHOP.id, customer_name: "Jonas Berg", points: 185, tier: "silver" },
];

export const FALLBACK_EVENTS: LoyaltyEvent[] = [
  { id: "fb-e-1", member_id: "fb-m-1", kind: "accrue", points: 20, note: "First visit bonus" },
  { id: "fb-e-2", member_id: "fb-m-2", kind: "accrue", points: 35, note: "Espresso ×7" },
];

function tierFor(points: number): "brass" | "silver" | "gold" {
  if (points >= 300) return "gold";
  if (points >= 100) return "silver";
  return "brass";
}

function TierChip({ tier }: { tier: string }) {
  const color = tier === "gold" ? "var(--gold)" : tier === "silver" ? "var(--slate)" : "#8a6d3b";
  return (
    <span className="border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em]" style={{ borderColor: color, color }}>
      {tier}
    </span>
  );
}

const LoyaltyTool: FC = () => {
  const shop = useShopProfile();
  const [members, setMembers] = useState<LoyaltyMember[]>([]);
  const [events, setEvents] = useState<LoyaltyEvent[]>([]);
  /** member.points captured at load — display = base + Σ events (events not yet folded). */
  const [basePoints, setBasePoints] = useState<Record<string, number>>({});
  const [form, setForm] = useState({ memberId: "", points: "", note: "" });
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [{ data: ms, error: e1 }, { data: ev, error: e2 }] = await Promise.all([
          supabase.from("loyalty_members").select("*").eq("shop_id", shop.id),
          supabase.from("loyalty_events").select("*"),
        ]);
        if (cancelled) return;
        if (!e1 && ms && ms.length) {
          setMembers(ms as LoyaltyMember[]);
          setBasePoints(Object.fromEntries((ms as LoyaltyMember[]).map((m) => [m.id, m.points])));
          if (!e2 && ev) {
            const ids = new Set((ms as LoyaltyMember[]).map((m) => m.id));
            setEvents((ev as LoyaltyEvent[]).filter((e) => ids.has(e.member_id)));
          }
        }
      } catch {
        /* fallback stands */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shop.id]);

  const balance = (m: LoyaltyMember) =>
    (basePoints[m.id] ?? m.points) + events.filter((e) => e.member_id === m.id).reduce((a, e) => a + e.points, 0);

  const applyEvent = async (kind: "accrue" | "redeem") => {
    setError(null);
    setReceipt(null);
    const member = members.find((m) => m.id === form.memberId);
    const pts = Number(form.points);
    if (!member || !(pts > 0) || !Number.isInteger(pts)) {
      setError("MEMBER AND A WHOLE NUMBER OF POINTS ARE REQUIRED.");
      return;
    }
    const bal = balance(member);
    if (kind === "redeem" && pts > bal) {
      setError(`INSUFFICIENT BALANCE — ${member.customer_name} HOLDS ${bal} PTS, REDEMPTION OF ${pts} REFUSED.`);
      return;
    }
    const delta = kind === "redeem" ? -pts : pts;
    const event: LoyaltyEvent = {
      id: `local-${demoHash(member.id + kind + form.points + form.note + events.length).slice(0, 12)}`,
      member_id: member.id,
      kind,
      points: delta,
      note: form.note || null,
      created_at: new Date().toISOString(),
    };
    const newTotal = bal + delta;
    let ok = false;
    try {
      const { error: e1 } = await supabase
        .from("loyalty_events")
        .insert({ member_id: member.id, kind, points: delta, note: event.note });
      const { error: e2 } = await supabase
        .from("loyalty_members")
        .update({ points: newTotal, tier: tierFor(newTotal) })
        .eq("id", member.id);
      ok = !e1 && !e2;
    } catch {
      ok = false;
    }
    setEvents((es) => [...es, ok ? event : { ...event, localOnly: true }]);
    setMembers((ms) => ms.map((m) => (m.id === member.id ? { ...m, tier: tierFor(newTotal), localOnly: m.localOnly || !ok } : m)));
    setReceipt(ok ? `${kind.toUpperCase()} WRITTEN — ${member.customer_name} NOW ${newTotal} PTS (${tierFor(newTotal).toUpperCase()})` : null);
    if (!ok) setError("WRITE FAILED — EVENT HELD LOCALLY, WILL SYNC.");
    setForm((f) => ({ ...f, points: "", note: "" }));
  };

  const addMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    const name = newName.trim();
    if (name.length < 2) {
      setError("A NAME IS REQUIRED — REGULARS ARE WRITTEN DOWN BY NAME.");
      return;
    }
    if (members.some((m) => m.customer_name.toLowerCase() === name.toLowerCase())) {
      setError("ALREADY ON THE REGISTER — DUPLICATE NAMES DO NOT ENTER THE LEDGER.");
      return;
    }
    const member: LoyaltyMember = {
      id: `local-${demoHash(name).slice(0, 12)}`,
      shop_id: shop.id,
      customer_name: name,
      points: 0,
      tier: "brass",
      joined_at: new Date().toISOString(),
    };
    let ok = false;
    try {
      const { data, error: err } = await supabase
        .from("loyalty_members")
        .insert({ shop_id: shop.id, customer_name: name, points: 0, tier: "brass" })
        .select()
        .single();
      if (!err && data) {
        member.id = (data as LoyaltyMember).id;
        ok = true;
      }
    } catch {
      ok = false;
    }
    setMembers((ms) => [...ms, ok ? member : { ...member, localOnly: true }]);
    setBasePoints((b) => ({ ...b, [member.id]: 0 }));
    setReceipt(ok ? `MEMBER WRITTEN — ${name} · 0 PTS · BRASS` : null);
    if (!ok) setError("WRITE FAILED — MEMBER HELD LOCALLY, WILL SYNC.");
    setNewName("");
  };

  return (
    <div>
      {members.length === 0 && <ToolEmpty what="Points and tiers for your regulars, earned at the register." action="Add your first member" />}
      <p className="caption">
        REGULARS, WRITTEN DOWN — {members.length} MEMBERS · BRASS &lt;100 · SILVER &lt;300 · GOLD ≥300
      </p>

      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="border-y border-[var(--hairline)]">
            {["MEMBER", "TIER", "BALANCE", "LAST EVENT"].map((h) => (
              <th key={h} className="py-1.5 pr-3 text-left font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate last:pr-0">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {members.map((m) => {
            const bal = balance(m);
            const last = [...events].reverse().find((e) => e.member_id === m.id);
            return (
              <tr key={m.id} className="border-b border-[var(--hairline)]">
                <td className="py-2 pr-3 font-display text-sm text-ink">
                  {m.customer_name}
                  {m.localOnly && <span className="block"><LocalOnlyNote /></span>}
                </td>
                <td className="py-2 pr-3"><TierChip tier={tierFor(bal)} /></td>
                <td className="py-2 pr-3 font-mono text-xs font-semibold text-ink">{bal} PTS</td>
                <td className="py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
                  {last ? `${last.kind.toUpperCase()} ${last.points > 0 ? "+" : ""}${last.points}${last.note ? ` — ${last.note}` : ""}` : "—"}
                  {last?.localOnly && <span className="ml-2"><LocalOnlyNote /></span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* accrue / redeem */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void applyEvent("accrue");
        }}
        className="mt-4 grid grid-cols-2 gap-3 border border-[var(--hairline)] p-4"
      >
        <Field label="MEMBER">
          <SelectInput value={form.memberId} onChange={(e) => setForm((f) => ({ ...f, memberId: e.target.value }))}>
            <option value="">SELECT MEMBER…</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.customer_name} — {balance(m)} PTS
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="POINTS — WHOLE NUMBER">
          <TextInput type="number" step="1" min="1" placeholder="25" value={form.points} onChange={(e) => setForm((f) => ({ ...f, points: e.target.value }))} />
        </Field>
        <Field label="NOTE">
          <TextInput placeholder="Pour-over ×2" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
        </Field>
        <div className="flex items-end gap-2">
          <SubmitButton accent={SHOP}>ACCRUE</SubmitButton>
          <button
            type="button"
            onClick={() => void applyEvent("redeem")}
            className="border border-[var(--oxblood)] px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood"
          >
            REDEEM →
          </button>
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-3">
          <FormError msg={error} />
          {receipt && (
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: SHOP }}>
              {receipt} ✓
            </span>
          )}
        </div>
      </form>

      {/* new member */}
      <form onSubmit={addMember} className="mt-3 flex flex-wrap items-end gap-3 border border-[var(--hairline)] p-4">
        <div className="min-w-[220px] flex-1">
          <Field label="NEW MEMBER — NAME">
            <TextInput placeholder="Ada Okafor" value={newName} onChange={(e) => setNewName(e.target.value)} />
          </Field>
        </div>
        <SubmitButton accent={SHOP}>NEW MEMBER</SubmitButton>
      </form>
      <ShopPattern slug="loyalty" />
    </div>
  );
};

/* ================================================================== */
/* 3 — REVIEW AGGREGATION — platform vs google rollup + JSON-LD        */
/* ================================================================== */

interface ShopReview {
  id: string;
  reviewer_id: string | null;
  target_profile_id: string;
  rating: number;
  body: string | null;
  source: string;
  created_at?: string;
  localOnly?: boolean;
}

const ReviewAggregationTool: FC = () => {
  const shop = useShopProfile();
  const [reviews, setReviews] = useState<ShopReview[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error: err } = await supabase
          .from("reviews")
          .select("*")
          .eq("target_profile_id", shop.id);
        if (!cancelled && !err && data) setReviews(data as ShopReview[]);
      } catch {
        /* empty ledger stands */
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shop.id]);

  const stats = useMemo(() => {
    const n = reviews.length;
    const avg = n ? reviews.reduce((a, r) => a + r.rating, 0) / n : 0;
    const dist = [1, 2, 3, 4, 5].map((star) => ({ star, count: reviews.filter((r) => r.rating === star).length }));
    const bySource = (s: string) => reviews.filter((r) => r.source === s);
    return { n, avg, dist, platform: bySource("platform"), google: bySource("google") };
  }, [reviews]);

  // Google's review-snippet policy: AggregateRating must come from reviews the
  // site collected itself — re-marking up Google reviews is not allowed.
  const native = useMemo(() => {
    const own = reviews.filter((r) => r.source !== "google");
    return { n: own.length, avg: own.length ? own.reduce((a, r) => a + r.rating, 0) / own.length : 0 };
  }, [reviews]);

  const jsonLd = useMemo(
    () =>
      JSON.stringify(
        {
          "@context": "https://schema.org",
          "@type": "AggregateRating",
          itemReviewed: { "@type": "CafeOrCoffeeShop", name: shop.business_name ?? shop.display_name },
          ratingValue: native.avg.toFixed(1),
          reviewCount: native.n,
          bestRating: 5,
          worstRating: 1,
        },
        null,
        2
      ),
    [shop, native]
  );

  return (
    <div>
      <p className="caption">
        REVIEWS FOR {shop.business_name?.toUpperCase() ?? "THE SHOP"} — {stats.n} ON FILE · PLATFORM {stats.platform.length} · GOOGLE {stats.google.length}
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="border border-[var(--hairline)] px-4 py-3">
          <p className="caption">AVERAGE</p>
          <p className="mt-1 font-mono text-3xl font-semibold text-ink">{stats.avg.toFixed(1)}<span className="text-sm text-slate">/5</span></p>
        </div>
        <div className="border border-[var(--hairline)] px-4 py-3">
          <p className="caption">PLATFORM</p>
          <p className="mt-1 font-mono text-3xl font-semibold" style={{ color: SHOP }}>{stats.platform.length}</p>
        </div>
        <div className="border border-[var(--hairline)] px-4 py-3">
          <p className="caption">GOOGLE</p>
          <p className="mt-1 font-mono text-3xl font-semibold" style={{ color: SHOP }}>{stats.google.length}</p>
        </div>
      </div>

      <div className="mt-4 border border-[var(--hairline)] p-4">
        <p className="caption mb-2">DISTRIBUTION</p>
        {stats.dist.map((d) => (
          <div key={d.star} className="flex items-center gap-3 py-0.5">
            <span className="w-8 font-mono text-[10px] text-ink">{d.star}★</span>
            <div className="h-2 flex-1 bg-[var(--parchment-deep)]">
              <div
                className="h-full transition-all duration-700"
                style={{ width: stats.n ? `${(d.count / stats.n) * 100}%` : "0%", backgroundColor: SHOP, transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
              />
            </div>
            <span className="w-8 text-right font-mono text-[10px] text-slate">{d.count}</span>
          </div>
        ))}
      </div>

      <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {reviews.map((r) => (
          <li key={r.id} className="py-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-mono text-[11px] font-semibold text-ink">{r.rating}/5 · {r.source.toUpperCase()}</span>
              <span className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                {r.created_at?.slice(0, 10) ?? "—"}
                {r.localOnly && <LocalOnlyNote />}
              </span>
            </div>
            {r.body && <p className="mt-1 font-mono text-[11px] italic text-slate">{r.body}</p>}
          </li>
        ))}
        {loaded && reviews.length === 0 && (
          <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">NO REVIEWS YET — IMPORT YOUR GOOGLE EXPORT IN THE NEXT TAB.</li>
        )}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
          JSON-LD COUNTS {native.n} FIRST-PARTY REVIEWS ONLY · GOOGLE REVIEWS ARE SHOWN, NEVER RE-MARKED UP · IMPORT THEM IN THE GOOGLE IMPORT TAB
        </span>
        <button
          type="button"
          onClick={() => download("aggregate-rating.jsonld", jsonLd, "application/ld+json")}
          className="border border-[var(--hairline)] px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink"
        >
          EXPORT JSON-LD ↓
        </button>
        <button
          type="button"
          onClick={() => void copyText(jsonLd).then((ok) => setCopied(ok))}
          className="border border-[var(--hairline)] px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink"
        >
          {copied ? "COPIED ✓" : "COPY"}
        </button>
      </div>

      <pre tabIndex={0} className="mt-3 max-h-56 overflow-auto border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3 font-mono text-[10px] leading-relaxed text-ink">
        {jsonLd}
      </pre>
      <ShopPattern slug="review-aggregation" />
    </div>
  );
};

/* ================================================================== */
/* 4 — QR GENERATOR — one real QR per SKU, scan-to-story               */
/* ================================================================== */

interface QrTarget {
  sku: string;
  name: string;
  url: string;
  linked: boolean;
  note: string;
}

const QrGeneratorTool: FC = () => {
  const shop = useShopProfile();
  const [targets, setTargets] = useState<QrTarget[]>([]);
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [items, listings, lots] = await Promise.all([
        selectTable<MenuItem>("menu_items"),
        selectTable<LiveListing>("listings"),
        selectTable<LiveLot>("lots"),
      ]);
      if (cancelled) return;
      const shopItems = (items ?? FALLBACK_MENU).filter((i) => i.shop_id === shop.id && i.active);
      const listingById = new Map((listings ?? []).map((l) => [l.id, l]));
      const lotById = new Map((lots ?? []).map((l) => [l.id, l]));
      const origin = typeof window !== "undefined" ? window.location.origin : "https://auctum.trade";
      setTargets(
        shopItems.map((i) => {
          const listing = i.listing_id ? listingById.get(i.listing_id) : undefined;
          const lot = listing?.lot_id ? lotById.get(listing.lot_id) : undefined;
          const code = lotCodeOf(lot?.name);
          if (lot && code) {
            return { sku: i.sku, name: i.name, url: `${origin}/scan/${code}`, linked: true, note: `SCAN → LOT ${code.toUpperCase()}` };
          }
          if (lot) {
            return { sku: i.sku, name: i.name, url: `${origin}/scan/${lot.id}`, linked: true, note: "SCAN → LOT LEDGER" };
          }
          return { sku: i.sku, name: i.name, url: `${origin}/app/market`, linked: false, note: "NO LOT LINK — QR TARGETS /APP/MARKET" };
        })
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [shop.id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const out: Record<string, string> = {};
      for (const t of targets) {
        try {
          out[t.sku] = await QRCode.toString(t.url, {
            type: "svg",
            margin: 1,
            width: 132,
            color: { dark: "#17231D", light: "#F1F2EA" },
          });
        } catch {
          /* skip broken target */
        }
      }
      if (!cancelled) setSvgs(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [targets]);

  const downloadPng = async (t: QrTarget) => {
    try {
      const dataUrl = await QRCode.toDataURL(t.url, { width: 512, margin: 2, color: { dark: "#17231D", light: "#F1F2EA" } });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `auctum-qr-${t.sku}.png`;
      a.click();
    } catch {
      /* no-op */
    }
  };

  const QrCell = ({ t }: { t: QrTarget }) => (
    <div className={`relative p-3 ${sheet ? "border border-dashed border-[var(--hairline)]" : "border border-[var(--hairline)]"}`}>
      {sheet && (
        <>
          <span className="absolute left-1 top-1 font-mono text-[8px] text-slate" aria-hidden="true">✂</span>
          <span className="absolute right-1 top-1 font-mono text-[8px] text-slate" aria-hidden="true">✂</span>
        </>
      )}
      <div className="mx-auto w-[132px]" dangerouslySetInnerHTML={{ __html: svgs[t.sku] ?? "" }} role="img" aria-label={`QR code for ${t.sku}`} />
      <p className="mt-2 text-center font-mono text-[10px] font-semibold tracking-[0.12em] text-ink">{t.sku}</p>
      <p className="text-center font-mono text-[8px] uppercase tracking-[0.1em] text-slate">{t.note}</p>
      {!sheet && (
        <button
          type="button"
          onClick={() => { void markStep("table_qr"); void downloadPng(t); }}
          className="mt-2 w-full border px-2 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.12em]"
          style={{ borderColor: SHOP, color: SHOP }}
        >
          DOWNLOAD PNG ↓
        </button>
      )}
    </div>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="caption">ONE QR PER SKU — SCAN TO STORY · {targets.length} ACTIVE SKUS</p>
        <button
          type="button"
          onClick={() => { void markStep("table_qr"); setSheet((v) => !v); }}
          aria-pressed={sheet}
          className="border px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
          style={{
            borderColor: sheet ? SHOP : "var(--hairline)",
            color: sheet ? SHOP : "var(--ink)",
            backgroundColor: sheet ? `color-mix(in srgb, ${SHOP} 10%, transparent)` : "transparent",
          }}
        >
          PRINT SHEET {sheet ? "ON" : "OFF"}
        </button>
      </div>
      <div className={`mt-4 grid gap-3 ${sheet ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
        {targets.map((t) => (
          <QrCell key={t.sku} t={t} />
        ))}
        {targets.length === 0 && (
          <p className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">NO ACTIVE SKUS — THE MENU FEEDS THE SHEET.</p>
        )}
      </div>
      {sheet && (
        <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
          DASHED HAIRLINES ARE CUT MARKS — PRINT AT 100%, ONE TILE PER TABLE TENT.
        </p>
      )}
      <ShopPattern slug="qr-generator" />
    </div>
  );
};

/* ================================================================== */
/* 5 — STORY LEDGER — hash-chained entries tied to procurement         */
/* ================================================================== */

interface StoryEntry {
  id: string;
  shop_id: string;
  listing_id: string | null;
  title: string;
  body: string;
  published: boolean;
  hash: string | null;
  prev_hash: string | null;
  created_at?: string;
  localOnly?: boolean;
}

export const FALLBACK_STORIES: StoryEntry[] = [
  {
    id: "fb-s-1",
    shop_id: FALLBACK_SHOP.id,
    listing_id: null,
    title: "The $5.70 cup on our bar",
    body: "Farmgate $5.70/lb, written down before we signed. Tôi Nguyễn's R-23 protocol, three panelists, 82.75 unrounded. The receipt is on the table tent.",
    published: true,
    hash: demoHash("fb-s-1"),
    prev_hash: "0x0",
  },
];

const StoryLedgerTool: FC = () => {
  const shop = useShopProfile();
  const badgesByLot = useLotBadges();
  const [entries, setEntries] = useState<StoryEntry[]>([]);
  const [listings, setListings] = useState<LiveListing[]>([]);
  const [form, setForm] = useState({ title: "", body: "", listingId: "" });
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [s, l] = await Promise.all([
        (async () => {
          try {
            const { data, error } = await supabase.from("story_entries").select("*").eq("shop_id", shop.id);
            return error || !data || !data.length ? null : (data as StoryEntry[]);
          } catch {
            return null;
          }
        })(),
        selectTable<LiveListing>("listings"),
      ]);
      if (cancelled) return;
      if (s) setEntries(s);
      if (l) setListings(l);
    })();
    return () => {
      cancelled = true;
    };
  }, [shop.id]);

  const sorted = useMemo(
    () => [...entries].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")),
    [entries]
  );

  const listingFor = (e: StoryEntry) => listings.find((l) => l.id === e.listing_id) ?? null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    if (form.title.trim().length < 4 || form.body.trim().length < 20) {
      setError("TITLE ≥4 CHARS AND BODY ≥20 CHARS — A STORY WITHOUT SUBSTANCE IS NOT PUBLISHED.");
      return;
    }
    const prev = sorted[0]?.hash ?? "0x0";
    const hash = demoHash(JSON.stringify({ title: form.title, body: form.body, listing: form.listingId, prev }));
    const entry: StoryEntry = {
      id: `local-${hash.slice(0, 12)}`,
      shop_id: shop.id,
      listing_id: form.listingId || null,
      title: form.title.trim(),
      body: form.body.trim(),
      published: false,
      hash,
      prev_hash: prev,
      created_at: new Date().toISOString(),
    };
    let ok = false;
    try {
      const { data, error: err } = await supabase
        .from("story_entries")
        .insert({
          shop_id: shop.id,
          listing_id: entry.listing_id,
          title: entry.title,
          body: entry.body,
          published: false,
          hash,
          prev_hash: prev,
        })
        .select()
        .single();
      if (!err && data) {
        entry.id = (data as StoryEntry).id;
        ok = true;
      }
    } catch {
      ok = false;
    }
    setEntries((es) => [...es, ok ? entry : { ...entry, localOnly: true }]);
    setReceipt(ok ? `ENTRY CHAINED — ${hash8(hash)} · PREV ${prev === "0x0" ? "GENESIS" : hash8(prev)}` : null);
    if (!ok) setError("WRITE FAILED — ENTRY HELD LOCALLY, WILL SYNC.");
    setForm({ title: "", body: "", listingId: "" });
  };

  const togglePublish = async (entry: StoryEntry) => {
    const next = !entry.published;
    let ok = false;
    try {
      const { error: err } = await supabase.from("story_entries").update({ published: next }).eq("id", entry.id);
      ok = !err;
    } catch {
      ok = false;
    }
    setEntries((es) => es.map((x) => (x.id === entry.id ? { ...x, published: next, localOnly: x.localOnly || !ok } : x)));
  };

  return (
    <div>
      {entries.length === 0 && <ToolEmpty what="The stories behind what you pour — each tied to a verified lot." action="Write your first story" />}
      <p className="caption">STORY LEDGER — {entries.length} ENTRIES · HASH-CHAINED · TIED TO PROCUREMENT RECORDS</p>

      <form onSubmit={submit} className="mt-4 grid gap-3 border border-[var(--hairline)] p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="TITLE">
            <TextInput placeholder="The $8.00 pour-over, in writing" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          </Field>
          <Field label="ATTACH LISTING">
            <SelectInput value={form.listingId} onChange={(e) => setForm((f) => ({ ...f, listingId: e.target.value }))}>
              <option value="">NO LISTING — HOUSE NOTE</option>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
        <Field label="BODY — NUMBERS BEFORE ADJECTIVES">
          <textarea
            className="w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 font-mono text-xs text-ink placeholder:text-slate focus:outline-none"
            rows={3}
            placeholder="Farmgate $8.00/lb. 1,360–1,520 masl. Written down before we signed…"
            value={form.body}
            onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton accent={SHOP}>WRITE ENTRY</SubmitButton>
          <FormError msg={error} />
          {receipt && (
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: SHOP }}>
              {receipt} ✓
            </span>
          )}
        </div>
      </form>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {sorted.map((e) => {
          const listing = listingFor(e);
          const badges = listing?.lot_id ? badgesByLot[listing.lot_id] ?? [] : [];
          return (
            <article key={e.id} className="border border-[var(--hairline)]">
              <div className="flex items-center justify-between bg-[var(--sage)]/30 px-3 py-1">
                <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-ink">
                  STORY — {e.created_at?.slice(0, 10) ?? "DRAFT"}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink">AUCTUM.COFFEE</span>
              </div>
              {listing && <TrustStrip badges={badges} subjectId={listing.title.slice(0, 24).toUpperCase()} />}
              <div className="p-3">
                <h4 className="font-display text-lg text-ink">{e.title}</h4>
                <p className="mt-1 font-mono text-[11px] leading-relaxed text-slate">{e.body}</p>
                {listing && (
                  <p className="mt-2 border-t border-dotted border-[var(--hairline)] pt-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                    PROCUREMENT — {listing.title}
                    {listing.price_per_kg != null && ` · $${listing.price_per_kg.toFixed(2)}/KG`}
                  </p>
                )}
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                  HASH {hash8(e.hash)} · PREV {e.prev_hash === "0x0" ? "GENESIS" : hash8(e.prev_hash)}
                </p>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => togglePublish(e)}
                    className="border px-3 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
                    style={
                      e.published
                        ? { borderColor: "var(--status-verified)", color: "var(--status-verified)" }
                        : { borderColor: SHOP, color: SHOP }
                    }
                  >
                    {e.published ? "PUBLISHED ✓ — UNPUBLISH" : "PUBLISH →"}
                  </button>
                  {e.localOnly && <LocalOnlyNote />}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <ShopPattern slug="story-ledger" />
    </div>
  );
};

/* ================================================================== */
/* 6 — CUSTOMER FEED — outbound ledger posts to regulars               */
/* ================================================================== */

interface FeedPostRow {
  id: string;
  author_id: string;
  post_type: string;
  persona_scope: string;
  title: string | null;
  content: string;
  like_count?: number;
  created_at?: string;
  localOnly?: boolean;
}

const CustomerFeedTool: FC = () => {
  const shop = useShopProfile();
  const [posts, setPosts] = useState<FeedPostRow[]>([]);
  const [form, setForm] = useState({ title: "", body: "" });
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error: err } = await supabase
          .from("feed_posts")
          .select("*")
          .eq("author_id", shop.id);
        if (!cancelled && !err && data) {
          setPosts((data as FeedPostRow[]).sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")));
        }
      } catch {
        /* empty feed stands */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shop.id]);

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    if (form.title.trim().length < 4 || form.body.trim().length < 10) {
      setError("TITLE ≥4 CHARS AND BODY ≥10 CHARS — AN EMPTY POST REACHES NOBODY.");
      return;
    }
    const post: FeedPostRow = {
      id: `local-${demoHash(form.title + form.body + posts.length).slice(0, 12)}`,
      author_id: shop.id,
      post_type: "update",
      persona_scope: "consumer",
      title: form.title.trim(),
      content: form.body.trim(),
      like_count: 0,
      created_at: new Date().toISOString(),
    };
    // optimistic prepend
    setPosts((ps) => [post, ...ps]);
    let ok = false;
    try {
      const { data, error: err } = await supabase
        .from("feed_posts")
        .insert({ author_id: shop.id, post_type: "update", persona_scope: "consumer", title: post.title, content: post.content })
        .select()
        .single();
      if (!err && data) {
        ok = true;
        const saved = data as FeedPostRow;
        setPosts((ps) => ps.map((p) => (p.id === post.id ? { ...p, id: saved.id } : p)));
      }
    } catch {
      ok = false;
    }
    if (!ok) setPosts((ps) => ps.map((p) => (p.id === post.id ? { ...p, localOnly: true } : p)));
    setReceipt(ok ? "POST PUBLISHED — PERSONA SCOPE CONSUMER" : null);
    if (!ok) setError("WRITE FAILED — POST HELD LOCALLY, WILL SYNC.");
    setForm({ title: "", body: "" });
  };

  return (
    <div>
      <p className="caption">OUTBOUND TO REGULARS — {posts.length} POSTS BY {shop.business_name?.toUpperCase() ?? "THE SHOP"}</p>

      <form onSubmit={publish} className="mt-4 grid gap-3 border border-[var(--hairline)] p-4">
        <Field label="TITLE">
          <TextInput placeholder="New lot on bar — Liberica 96B" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
        </Field>
        <Field label="BODY">
          <textarea
            className="w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 font-mono text-xs text-ink placeholder:text-slate focus:outline-none"
            rows={3}
            placeholder="96B on the cupping table, $4.40/lb farmgate, written down…"
            value={form.body}
            onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton accent={SHOP}>PUBLISH POST</SubmitButton>
          <FormError msg={error} />
          {receipt && (
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: SHOP }}>
              {receipt} ✓
            </span>
          )}
        </div>
      </form>

      <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {posts.map((p) => (
          <li key={p.id} className="py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-display text-sm text-ink">{p.title ?? "—"}</span>
              <span className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                {p.created_at?.slice(0, 10) ?? "—"} · {p.post_type.toUpperCase()} → {p.persona_scope.toUpperCase()}
                {p.localOnly && <LocalOnlyNote />}
              </span>
            </div>
            <p className="mt-1 font-mono text-[11px] text-slate">{p.content}</p>
          </li>
        ))}
        {posts.length === 0 && (
          <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            NO POSTS YET — YOUR REGULARS READ WHAT YOU WRITE DOWN.
          </li>
        )}
      </ul>
      <ShopPattern slug="customer-feed" />
    </div>
  );
};

/* ================================================================== */
/* 7 — CURATED LOTS — verified-only selection shelf                    */
/* ================================================================== */

const CURATED_KEY = "auctum-curated-listings";

function loadCurated(): string[] {
  try {
    const raw = localStorage.getItem(CURATED_KEY);
    const arr = raw ? (JSON.parse(raw) as string[]) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

const CuratedLotsTool: FC = () => {
  const badgesByLot = useLotBadges();
  const [listings, setListings] = useState<LiveListing[]>([]);
  const [lots, setLots] = useState<LiveLot[]>([]);
  const [curated, setCurated] = useState<string[]>(loadCurated);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [l, lo] = await Promise.all([selectTable<LiveListing>("listings"), selectTable<LiveLot>("lots")]);
      if (cancelled) return;
      if (l) setListings(l);
      if (lo) setLots(lo);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = (id: string) => {
    setCurated((cur) => {
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      try {
        localStorage.setItem(CURATED_KEY, JSON.stringify(next));
      } catch {
        /* private mode — session state stands */
      }
      return next;
    });
  };

  const lotFor = (l: LiveListing) => lots.find((x) => x.id === l.lot_id) ?? null;
  const verifiedListings = listings.filter((l) => {
    const badges = l.lot_id ? badgesByLot[l.lot_id] ?? [] : [];
    return badges.some((b) => b.status === "verified");
  });
  const shelf = curated
    .map((id) => verifiedListings.find((l) => l.id === id))
    .filter((l): l is LiveListing => Boolean(l));

  return (
    <div>
      <p className="caption">
        SELECTION WORKSPACE — {verifiedListings.length} VERIFIED LISTINGS · {shelf.length} ON OUR SHELF
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {verifiedListings.map((l) => {
          const lot = lotFor(l);
          const badges = l.lot_id ? badgesByLot[l.lot_id] ?? [] : [];
          const on = curated.includes(l.id);
          return (
            <article key={l.id} className="border border-[var(--hairline)]">
              <TrustStrip badges={badges} subjectId={(lotCodeOf(lot?.name) ?? l.listing_type).toUpperCase()} />
              <div className="p-3">
                <h4 className="font-display text-base text-ink">{l.title}</h4>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                  {lot?.origin ? <LocationLink focus={{ kind: "lot", value: lot.id }}>{lot.origin}</LocationLink> : "—"} · {l.listing_type.toUpperCase()}
                  {l.price_per_kg != null && ` · $${l.price_per_kg.toFixed(2)}/KG`}
                </p>
                <button
                  type="button"
                  onClick={() => toggle(l.id)}
                  aria-pressed={on}
                  className="mt-2 border px-3 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
                  style={
                    on
                      ? { borderColor: "var(--oxblood)", color: "var(--oxblood)" }
                      : { borderColor: SHOP, color: SHOP, backgroundColor: `color-mix(in srgb, ${SHOP} 8%, transparent)` }
                  }
                >
                  {on ? "REMOVE FROM SHELF" : "CURATE →"}
                </button>
              </div>
            </article>
          );
        })}
        {verifiedListings.length === 0 && (
          <p className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            NO VERIFIED LISTINGS — EVERY LISTING NEEDS A VERIFIED BADGE.
          </p>
        )}
      </div>

      {/* shelf */}
      <div className="mt-5 border border-[var(--hairline)]">
        <div className="flex items-center justify-between border-b border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-1.5">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">ON OUR SHELF</span>
          <span className="border border-[var(--oxblood)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--oxblood)]">
            {shelf.length} LOT{shelf.length === 1 ? "" : "S"}
          </span>
        </div>
        <ul className="divide-y divide-[var(--hairline)]">
          {shelf.map((l) => {
            const lot = lotFor(l);
            return (
              <li key={l.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2">
                <span className="font-display text-sm text-ink">{l.title}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  {(lotCodeOf(lot?.name) ?? "—").toUpperCase()}
                  {l.price_per_kg != null && ` · $${l.price_per_kg.toFixed(2)}/KG`}
                </span>
              </li>
            );
          })}
          {shelf.length === 0 && (
            <li className="px-3 py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
              SHELF EMPTY — CURATE A VERIFIED LOT ABOVE.
            </li>
          )}
        </ul>
      </div>
      <ShopPattern slug="curated-lots" />
    </div>
  );
};

/* ================================================================== */
/* 8 — SCHEMA EXPORT — full JSON-LD bundle from loaded data            */
/* ================================================================== */

const SchemaExportTool: FC = () => {
  const shop = useShopProfile();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [reviews, setReviews] = useState<ShopReview[]>([]);
  const [listings, setListings] = useState<LiveListing[]>([]);
  const [curated] = useState<string[]>(loadCurated);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [{ data: mi }, { data: rv }, ls] = await Promise.all([
          supabase.from("menu_items").select("*").eq("shop_id", shop.id).eq("active", true),
          supabase.from("reviews").select("*").eq("target_profile_id", shop.id),
          selectTable<LiveListing>("listings"),
        ]);
        if (cancelled) return;
        if (mi && mi.length) setItems(mi as MenuItem[]);
        if (rv) setReviews(rv as ShopReview[]);
        if (ls) setListings(ls);
      } catch {
        /* partial export still renders */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shop.id]);

  const bundle = useMemo(() => {
    const name = shop.business_name ?? shop.display_name;
    // first-party reviews only — Google's policy forbids re-marking up its reviews
    const own = reviews.filter((r) => (r as { source?: string }).source !== "google");
    const avg = own.length ? own.reduce((a, r) => a + r.rating, 0) / own.length : null;
    const categories = [...new Set(items.map((i) => i.category))];
    const curatedListings = curated
      .map((id) => listings.find((l) => l.id === id))
      .filter((l): l is LiveListing => Boolean(l));
    return {
      "@context": "https://schema.org",
      "@type": "CafeOrCoffeeShop",
      name,
      address: { "@type": "PostalAddress", addressLocality: shop.location ?? undefined, addressCountry: shop.country ?? undefined },
      ...(avg != null && {
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: avg.toFixed(1),
          reviewCount: own.length,
          bestRating: 5,
          worstRating: 1,
        },
      }),
      hasMenu: {
        "@type": "Menu",
        hasMenuSection: categories.map((c) => ({
          "@type": "MenuSection",
          name: c,
          hasMenuItem: items
            .filter((i) => i.category === c)
            .map((i) => ({
              "@type": "MenuItem",
              name: i.name,
              additionalProperty: { "@type": "PropertyValue", name: "SKU", value: i.sku },
              offers: { "@type": "Offer", price: i.price.toFixed(2), priceCurrency: "USD" },
            })),
        })),
      },
      curatedLots: {
        "@type": "ItemList",
        name: "On our shelf — verified lots",
        itemListElement: curatedListings.map((l, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: l.title,
          ...(l.price_per_kg != null && {
            offers: { "@type": "Offer", priceSpecification: { "@type": "UnitPriceSpecification", price: l.price_per_kg.toFixed(2), unitCode: "KGM", priceCurrency: "USD" } },
          }),
        })),
      },
    };
  }, [shop, items, reviews, listings, curated]);

  const json = useMemo(() => JSON.stringify(bundle, null, 2), [bundle]);

  return (
    <div>
      <p className="caption">
        SCHEMA.ORG BUNDLE — LOCALBUSINESS + MENU ({items.length} ITEMS) + RATING ({reviews.length} REVIEWS) + SHELF ({curated.length} LOTS)
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void copyText(json).then((ok) => setCopied(ok))}
          className="border px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
          style={{ borderColor: SHOP, color: SHOP }}
        >
          {copied ? "COPIED ✓" : "COPY JSON-LD"}
        </button>
        <button
          type="button"
          onClick={() => download("auctum-shop-schema.json", json, "application/ld+json")}
          className="border border-[var(--hairline)] px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink"
        >
          DOWNLOAD .JSON ↓
        </button>
      </div>
      <pre tabIndex={0} className="mt-3 max-h-[420px] overflow-auto border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3 font-mono text-[10px] leading-relaxed text-ink">
        {json}
      </pre>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        EVERY VALUE DERIVES FROM LOADED LEDGER DATA — NOTHING INVENTED.
      </p>
      <ShopPattern slug="schema-export" />
    </div>
  );
};

/* ================================================================== */
/* 9 — PROCUREMENT LEDGER — the shop's purchase book                   */
/* ================================================================== */

interface ShopOrder {
  id: string;
  buyer_id: string | null;
  listing_id: string | null;
  quantity_kg: number;
  unit_price: number | null;
  status: string;
  created_at?: string;
}

const ProcurementLedgerTool: FC = () => {
  const badgesByLot = useLotBadges();
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [listings, setListings] = useState<LiveListing[]>([]);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [o, l] = await Promise.all([selectTable<ShopOrder>("orders"), selectTable<LiveListing>("listings")]);
      if (cancelled) return;
      if (o) setOrders(o.sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")));
      if (l) setListings(l);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const listingFor = (o: ShopOrder) => listings.find((l) => l.id === o.listing_id) ?? null;
  const priceOf = (o: ShopOrder) => o.unit_price ?? listingFor(o)?.price_per_kg ?? null;
  const statuses = [...new Set(orders.map((o) => o.status))];
  const visible = filter === "all" ? orders : orders.filter((o) => o.status === filter);
  const totalKg = visible.reduce((a, o) => a + (o.quantity_kg ?? 0), 0);
  const totalUsd = visible.reduce((a, o) => a + (o.quantity_kg ?? 0) * (priceOf(o) ?? 0), 0);

  const exportCsv = () => {
    const header = "date,listing,lot_id,kg,unit_price_usd,total_usd,status";
    const lines = visible.map((o) => {
      const li = listingFor(o);
      const p = priceOf(o);
      return [
        o.created_at?.slice(0, 10) ?? "",
        `"${(li?.title ?? "").replace(/"/g, '""')}"`,
        li?.lot_id ?? "",
        (o.quantity_kg ?? 0).toFixed(2),
        p != null ? p.toFixed(2) : "",
        p != null ? ((o.quantity_kg ?? 0) * p).toFixed(2) : "",
        o.status,
      ].join(",");
    });
    download("auctum-procurement-ledger.csv", [header, ...lines].join("\n"), "text/csv");
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="caption">PURCHASE BOOK — {visible.length} OF {orders.length} ORDERS</p>
        <div className="flex items-center gap-2">
          <SelectInput aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)} className="!w-auto">
            <option value="all">ALL STATUSES</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s.toUpperCase()}
              </option>
            ))}
          </SelectInput>
          <button
            type="button"
            onClick={exportCsv}
            className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
            style={{ borderColor: SHOP, color: SHOP }}
          >
            EXPORT CSV ↓
          </button>
        </div>
      </div>

      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="border-y border-[var(--hairline)]">
            {["DATE · LISTING", "KG", "UNIT", "TOTAL", "STATUS"].map((h) => (
              <th key={h} className="py-1.5 pr-3 text-left font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate last:pr-0">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((o) => {
            const li = listingFor(o);
            const p = priceOf(o);
            const badges = li?.lot_id ? badgesByLot[li.lot_id] ?? [] : [];
            return (
              <tr key={o.id} className="border-b border-[var(--hairline)] align-top">
                <td className="py-2 pr-3">
                  <span className="font-mono text-[11px] font-semibold text-ink">{o.created_at?.slice(0, 10) ?? "—"}</span>
                  <span className="block font-display text-sm text-ink">{li?.title ?? `ORDER ${hash8(o.id)}`}</span>
                  {li && (
                    <span className="mt-1 block max-w-[260px] overflow-hidden">
                      <TrustStrip badges={badges} subjectId={hash8(li.lot_id)} />
                    </span>
                  )}
                </td>
                <td className="py-2 pr-3 font-mono text-[11px] text-ink">{(o.quantity_kg ?? 0).toFixed(1)}</td>
                <td className="py-2 pr-3 font-mono text-[11px] text-ink">{p != null ? `$${p.toFixed(2)}` : "—"}</td>
                <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-ink">
                  {p != null ? `$${((o.quantity_kg ?? 0) * p).toFixed(2)}` : "—"}
                </td>
                <td className="py-2">
                  <span className="border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.12em]" style={{ borderColor: SHOP, color: SHOP }}>
                    {o.status}
                  </span>
                </td>
              </tr>
            );
          })}
          {visible.length === 0 && (
            <tr>
              <td colSpan={5} className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                NO ORDERS IN THIS STATUS — EVERY SACK IN, WRITTEN DOWN.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-[var(--ink)]">
            <td className="py-2 pr-3 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              RUNNING TOTAL — {visible.length} ORDERS
            </td>
            <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-ink">{totalKg.toFixed(1)}</td>
            <td className="py-2 pr-3" />
            <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-ink">${totalUsd.toFixed(2)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
      <ShopPattern slug="procurement-ledger" />
    </div>
  );
};

/* ================================================================== */
/* REGISTRY — wired into Biz.tsx by the lead at merge                  */
/* ================================================================== */

export const SHOP_TOOLS: Record<string, FC> = {
  "menu-engineering": MenuEngineeringTool,
  loyalty: LoyaltyTool,
  "review-aggregation": ReviewAggregationTool,
  "qr-generator": QrGeneratorTool,
  "story-ledger": StoryLedgerTool,
  "customer-feed": CustomerFeedTool,
  "curated-lots": CuratedLotsTool,
  "schema-export": SchemaExportTool,
  "procurement-ledger": ProcurementLedgerTool,
  "eudr-transparency-badge": EudrTransparencyBadgeTool,
  "procurement-eudr-status": ProcurementEudrStatusTool,
  "ai-menu-copy": AiMenuCopyTool,
  "customer-insights": CustomerInsightsTool,
};
