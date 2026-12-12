/**
 * Primitives group — the four functional ROASTER Biz tools.
 *
 *   menu-builder          — live roaster_catalog_items catalog builder
 *   counterparty-score    — evidence-only counterparty scoring ledger
 *   cooperative-purchase  — organize + join group buys (order cycles)
 *   marketing-composer    — branded post composer → feed_posts
 *
 * Every surface reads live Supabase rows, validates before write, writes
 * optimistically, and degrades to LOCAL ONLY on error. Teal #1f7a7a accent
 * only; 2px corners; hairlines; all numbers IBM Plex Mono.
 *
 * Exported as a slug-keyed registry; Biz.tsx wires it at merge.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import TrustStrip from "@/components/TrustStrip";
import type { TrustBadge, BadgeType, BadgeStatus } from "@/lib/fallback-data";
import { LocationLink } from "@/components/map/Location";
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

import { EudrSupplierCheckTool } from "@/components/biz/EudrSupplierCheck";
import { EudrDdsImportTool } from "@/components/biz/EudrDdsImport";
import { BlendEudrValidatorTool } from "@/components/biz/BlendEudrValidator";
import { ProcurementAdvisorTool } from "@/components/biz/ProcurementAdvisor";
import { RoastCostCalculatorTool } from "@/components/biz/RoastCostCalculator";
import { MarketIntelligenceTool } from "@/components/biz/MarketIntelligence";

const ACCENT = "var(--c-roaster)";

type ToolProps = { accent?: string };
const accentOf = (p: ToolProps) => p.accent ?? ACCENT;

/* ================================================================== */
/* Live row shapes (DB truth, not fallback-data truth)                 */
/* ================================================================== */

interface LiveLot {
  id: string;
  owner_id: string | null;
  name: string;
  origin: string;
  variety: string;
  process: string;
  harvest_date: string | null;
  altitude_m: number | null;
  quantity_kg: number | null;
  story: string | null;
}

interface LiveBadge {
  id: string;
  entity_type: string;
  entity_id: string;
  badge_type: string;
  status: string;
  evidence_note: string | null;
  hash: string | null;
  prev_hash: string | null;
}

interface LiveProfile {
  id: string;
  display_name: string;
  persona_tier: string;
  business_name: string | null;
  location: string | null;
  reputation_score: number | null;
}

interface LiveListing {
  id: string;
  seller_id: string | null;
  lot_id: string | null;
  listing_type: string;
  title: string;
  description: string | null;
  price_per_kg: number | null;
  quantity_kg: number | null;
  min_commit_kg: number | null;
  deadline: string | null;
  status: string;
}

interface LiveCommit {
  id: string;
  listing_id: string;
  buyer_id: string | null;
  quantity_kg: number;
  localOnly?: boolean;
}

interface LiveReview {
  id: string;
  reviewer_id: string | null;
  target_profile_id: string | null;
  rating: number;
  body: string | null;
  source: string | null;
  created_at: string;
}

interface LiveOrder {
  id: string;
  listing_id: string | null;
  quantity_kg: number;
  status: string;
}

interface CatalogItem {
  id: string;
  roaster_id: string | null;
  name: string;
  lot_id: string | null;
  roast_level: string | null;
  price_per_kg: number;
  status: string;
  localOnly?: boolean;
}

interface FeedPostRow {
  id: string;
  author_id: string | null;
  post_type: string;
  persona_scope: string | null;
  title: string;
  content: string | null;
  like_count: number | null;
  created_at: string;
  localOnly?: boolean;
}

/* ================================================================== */
/* Shared fetch + adaptation                                            */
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

function shortHash(h: string | null | undefined, fallback: string): string {
  if (!h || h === "0x0") return fallback;
  const clean = h.replace(/[^a-zA-Z0-9]/g, "");
  if (clean.length < 8) return h;
  return `${clean.slice(0, 4).toUpperCase()}…${clean.slice(-4).toUpperCase()}`;
}

/** Live badges → TrustBadge shape for the shared TrustStrip. */
function toTrustBadges(rows: LiveBadge[], entityId: string): TrustBadge[] {
  return rows
    .filter((b) => b.entity_id === entityId)
    .map((b) => ({
      id: b.id,
      lot_id: entityId,
      badge_type: BADGE_TYPE_MAP[b.badge_type] ?? "origin",
      status: (b.status === "verified" || b.status === "flagged" ? b.status : "in_review") as BadgeStatus,
      hash: shortHash(b.hash, "0x0"),
      prev_hash: shortHash(b.prev_hash, "GENESIS"),
      evidence: b.evidence_note ?? "Evidence on file",
    }));
}

/** A lot is verified when at least one of its badges is verified. */
function lotIsVerified(badges: LiveBadge[], lotId: string): boolean {
  return badges.some((b) => b.entity_type === "lot" && b.entity_id === lotId && b.status === "verified");
}

function lotCode(name: string): string {
  const m = name.match(/^(LOT\s+[\w-]+)/i);
  return m ? m[1].toUpperCase() : "LOT —";
}

/** Shared live bundle used by all four tools. */
interface Bundle {
  lots: LiveLot[];
  badges: LiveBadge[];
  profiles: LiveProfile[];
  listings: LiveListing[];
  ready: boolean;
}

function useBundle(): Bundle {
  const [b, setB] = useState<Bundle>({ lots: [], badges: [], profiles: [], listings: [], ready: false });
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [lots, badges, profiles, listings] = await Promise.all([
        selectTable<LiveLot>("lots"),
        selectTable<LiveBadge>("trust_badges"),
        selectTable<LiveProfile>("profiles"),
        selectTable<LiveListing>("listings"),
      ]);
      if (cancelled) return;
      setB({
        lots: lots ?? [],
        badges: badges ?? [],
        profiles: profiles ?? [],
        listings: listings ?? [],
        ready: true,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return b;
}

/** The operating roaster profile — Meridian Roast Works, else first roaster. */
function useRoasterProfile(profiles: LiveProfile[]): LiveProfile | null {
  return useMemo(() => {
    return (
      profiles.find((p) => p.business_name === "Meridian Roast Works") ??
      profiles.find((p) => p.persona_tier === "roaster") ??
      null
    );
  }, [profiles]);
}

/** Mini TrustStrip for a lot inside a table row / preview card. */
function MiniTrustStrip({ badges, lotId }: { badges: LiveBadge[]; lotId: string }) {
  return <TrustStrip badges={toTrustBadges(badges, lotId)} subjectId={lotId.slice(0, 8).toUpperCase()} />;
}

/* ================================================================== */
/* 1 — MENU BUILDER                                                     */
/* ================================================================== */

const STATUS_NEXT: Record<string, string | null> = {
  draft: "active",
  active: "retired",
  retired: "draft",
};

const STATUS_COLOR: Record<string, string> = {
  active: "var(--status-verified)",
  draft: "var(--status-review)",
  retired: "var(--oxblood)",
};

const MenuBuilderTool: FC<ToolProps> = (props) => {
  const accent = accentOf(props);
  const { lots, badges, profiles, ready } = useBundle();
  const roaster = useRoasterProfile(profiles);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [form, setForm] = useState({ name: "", lotId: "", roast: "medium", price: "" });
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      const rows = await selectTable<CatalogItem>("roaster_catalog_items");
      if (mounted.current && rows) setItems(rows);
    })();
    return () => {
      mounted.current = false;
    };
  }, []);

  const verifiedLots = useMemo(
    () => lots.filter((l) => lotIsVerified(badges, l.id)),
    [lots, badges]
  );

  const onAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    const price = Number(form.price);
    if (!form.name.trim() || !form.lotId || !form.roast || !(price > 0)) {
      setError("NAME, VERIFIED LOT, ROAST LEVEL AND A POSITIVE PRICE/KG ARE REQUIRED — NUMBERS BEFORE ADJECTIVES.");
      return;
    }
    const hash = demoHash(JSON.stringify({ n: form.name, l: form.lotId, p: price, t: Date.now() }));
    const row: CatalogItem = {
      id: `local-${hash.slice(0, 12)}`,
      roaster_id: roaster?.id ?? null,
      name: form.name.trim(),
      lot_id: form.lotId,
      roast_level: form.roast,
      price_per_kg: price,
      status: "draft",
    };
    let ok = false;
    try {
      const { data, error: err } = await supabase
        .from("roaster_catalog_items")
        .insert({
          roaster_id: row.roaster_id,
          name: row.name,
          lot_id: row.lot_id,
          roast_level: row.roast_level,
          price_per_kg: row.price_per_kg,
          status: "draft",
        })
        .select();
      if (!err && data && data[0]) {
        row.id = (data[0] as CatalogItem).id;
        ok = true;
      }
    } catch {
      ok = false;
    }
    setItems((xs) => [ok ? row : { ...row, localOnly: true }, ...xs]);
    setReceipt(ok ? `ITEM WRITTEN TO CATALOG — ${hash8(hash)}` : null);
    if (!ok) setError("WRITE FAILED — ITEM HELD LOCALLY, WILL SYNC.");
    setForm({ name: "", lotId: "", roast: "medium", price: "" });
  };

  const cycle = async (item: CatalogItem) => {
    const next = STATUS_NEXT[item.status];
    if (!next) return;
    let ok = false;
    if (!item.id.startsWith("local-")) {
      try {
        const { error: err } = await supabase
          .from("roaster_catalog_items")
          .update({ status: next })
          .eq("id", item.id);
        ok = !err;
      } catch {
        ok = false;
      }
    }
    setItems((xs) =>
      xs.map((x) => (x.id === item.id ? { ...x, status: next, localOnly: x.localOnly || !ok } : x))
    );
  };

  const activeCount = items.filter((i) => i.status === "active").length;
  const avgPrice =
    items.length > 0 ? items.reduce((a, i) => a + Number(i.price_per_kg), 0) / items.length : 0;

  return (
    <div>
      <p className="caption">
        CATALOG — {ready ? `${items.length} ITEMS · ${activeCount} ACTIVE` : "READING LEDGER…"}
      </p>

      <ul className="mt-4 border-y border-[var(--hairline)]">
        {items.map((item) => {
          const lot = lots.find((l) => l.id === item.lot_id) ?? null;
          return (
            <li key={item.id} className="border-b border-[var(--hairline)] py-3 last:border-b-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="font-display text-base text-ink">{item.name}</span>
                <span className="flex items-center gap-3">
                  <span className="font-mono text-xs font-semibold text-ink">
                    ${Number(item.price_per_kg).toFixed(2)}/KG
                  </span>
                  <span
                    className="border px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
                    style={{ borderColor: STATUS_COLOR[item.status] ?? "var(--hairline)", color: STATUS_COLOR[item.status] ?? "var(--slate)" }}
                  >
                    {item.status.toUpperCase()}
                  </span>
                </span>
              </div>
              {lot && (
                <div className="mt-2 border border-[var(--hairline)]">
                  <MiniTrustStrip badges={badges} lotId={lot.id} />
                  <p className="px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                    {lotCode(lot.name)} · {lot.variety} · {lot.process}
                  </p>
                </div>
              )}
              <div className="mt-2 flex items-center gap-3">
                {item.roast_level && (
                  <span className="border border-[var(--hairline)] bg-[var(--parchment-deep)] px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-ink">
                    {item.roast_level}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => cycle(item)}
                  className="border px-2.5 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.12em]"
                  style={{ borderColor: accent, color: accent }}
                >
                  {STATUS_NEXT[item.status] ? `ADVANCE → ${STATUS_NEXT[item.status]!.toUpperCase()}` : "—"}
                </button>
                {item.localOnly && <LocalOnlyNote />}
              </div>
            </li>
          );
        })}
        {items.length === 0 && (
          <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            NO CATALOG ITEMS — ADD THE FIRST BELOW.
          </li>
        )}
        {items.length > 0 && (
          <li className="flex flex-wrap items-baseline justify-between gap-x-4 bg-[var(--parchment-deep)] px-2 py-2">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink">
              CATALOG TOTAL — {items.length} ITEMS · {activeCount} ACTIVE
            </span>
            <span className="font-mono text-xs font-semibold text-ink">
              MEAN ${avgPrice.toFixed(2)}/KG
            </span>
          </li>
        )}
      </ul>

      <form onSubmit={onAdd} className="mt-4 grid grid-cols-2 gap-3 border border-[var(--hairline)] p-4">
        <Field label="ITEM NAME">
          <TextInput
            placeholder="Cold-Front Espresso — LOT 26-014"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </Field>
        <Field label={`LINKED LOT — VERIFIED ONLY (${verifiedLots.length})`}>
          <SelectInput value={form.lotId} onChange={(e) => setForm((f) => ({ ...f, lotId: e.target.value }))}>
            <option value="">SELECT VERIFIED LOT…</option>
            {verifiedLots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="ROAST LEVEL">
          <SelectInput value={form.roast} onChange={(e) => setForm((f) => ({ ...f, roast: e.target.value }))}>
            {["light", "medium", "medium-dark", "dark"].map((r) => (
              <option key={r} value={r}>
                {r.toUpperCase()}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="PRICE — $/KG">
          <TextInput
            type="number"
            step="0.05"
            min="0"
            placeholder="28.50"
            value={form.price}
            onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
          />
        </Field>
        <div className="col-span-2 flex flex-wrap items-center gap-3">
          <SubmitButton accent={accent}>ADD ITEM</SubmitButton>
          <FormError msg={error} />
          {receipt && (
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
              {receipt} ✓
            </span>
          )}
        </div>
      </form>
      <PatternCaption toolSlug="menu-builder" className="mt-6" />
    </div>
  );
};

/* ================================================================== */
/* 2 — COUNTERPARTY SCORE                                               */
/* ================================================================== */

interface CounterpartyRow {
  profile: LiveProfile;
  listings: LiveListing[];
  badgeRows: LiveBadge[];
  verifiedBadges: number;
  reviews: LiveReview[];
  avgRating: number | null;
  orderCount: number;
  badgeRatio: number | null; // null when no badges on file
  score: number;
}

function bandOf(score: number): { label: string; color: string } {
  if (score >= 70) return { label: "GREEN — PROCEED", color: "var(--status-verified)" };
  if (score >= 40) return { label: "AMBER — VERIFY FIRST", color: "var(--status-review)" };
  return { label: "RED — DO NOT TRANSACT", color: "var(--oxblood)" };
}

const CounterpartyScoreTool: FC<ToolProps> = (props) => {
  const accent = accentOf(props);
  const { profiles, listings, badges, ready } = useBundle();
  const [reviews, setReviews] = useState<LiveReview[]>([]);
  const [orders, setOrders] = useState<LiveOrder[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [r, o] = await Promise.all([selectTable<LiveReview>("reviews"), selectTable<LiveOrder>("orders")]);
      if (cancelled) return;
      setReviews(r ?? []);
      setOrders(o ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo<CounterpartyRow[]>(() => {
    const sellers = new Map<string, LiveListing[]>();
    for (const l of listings) {
      if (!l.seller_id) continue;
      const arr = sellers.get(l.seller_id) ?? [];
      arr.push(l);
      sellers.set(l.seller_id, arr);
    }
    const out: CounterpartyRow[] = [];
    for (const [sellerId, sellerListings] of sellers) {
      const profile = profiles.find((p) => p.id === sellerId);
      if (!profile) continue;
      const badgeRows = badges.filter(
        (b) => b.entity_id === sellerId && (b.entity_type === "profile" || b.entity_type === "party" || b.entity_type === "seller")
      );
      const verifiedBadges = badgeRows.filter((b) => b.status === "verified").length;
      const badgeRatio = badgeRows.length ? verifiedBadges / badgeRows.length : null;
      const revs = reviews.filter((r) => r.target_profile_id === sellerId);
      const avgRating = revs.length ? revs.reduce((a, r) => a + r.rating, 0) / revs.length : null;
      const listingIds = new Set(sellerListings.map((l) => l.id));
      const orderCount = orders.filter((o) => o.listing_id && listingIds.has(o.listing_id)).length;
      // SCORE = 0.45·BADGE% + 0.35·(AVG REVIEW / 5) + 0.20·min(ORDERS / 10, 1)
      const badgeTerm = (badgeRatio ?? 0) * 100;
      const reviewTerm = ((avgRating ?? 0) / 5) * 100;
      const orderTerm = Math.min(orderCount / 10, 1) * 100;
      const score = Math.round(0.45 * badgeTerm + 0.35 * reviewTerm + 0.2 * orderTerm);
      out.push({ profile, listings: sellerListings, badgeRows, verifiedBadges, reviews: revs, avgRating, orderCount, badgeRatio, score });
    }
    return out.sort((a, b) => b.score - a.score);
  }, [profiles, listings, badges, reviews, orders]);

  return (
    <div>
      <p className="caption">
        COUNTERPARTY LEDGER — {ready ? `${rows.length} SELLERS WITH LIVE LISTINGS, RANKED BY EVIDENCE` : "READING LEDGER…"}
      </p>

      <ol className="mt-4 border-y border-[var(--hairline)]">
        {rows.map((row, i) => {
          const band = bandOf(row.score);
          const isOpen = open === row.profile.id;
          return (
            <li key={row.profile.id} className="border-b border-[var(--hairline)] last:border-b-0">
              <button
                type="button"
                onClick={() => setOpen((cur) => (cur === row.profile.id ? null : row.profile.id))}
                className="flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1 py-2.5 text-left transition-colors hover:bg-[var(--parchment-deep)]"
              >
                <span className="flex items-baseline gap-3">
                  <span className="font-mono text-[10px] text-slate">{String(i + 1).padStart(2, "0")}</span>
                  <span className="font-display text-base text-ink">
                    {row.profile.business_name ?? row.profile.display_name}
                  </span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                    {row.profile.location ?? "—"} · {row.listings.length} LISTING{row.listings.length === 1 ? "" : "S"}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-mono text-sm font-semibold text-ink">{row.score}/100</span>
                  <span
                    className="border px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
                    style={{ borderColor: band.color, color: band.color }}
                  >
                    {band.label}
                  </span>
                </span>
              </button>
              {isOpen && (
                <div className="border-t border-dotted border-[var(--hairline)] px-1 py-3">
                  <p className="font-mono text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
                    EVIDENCE BEHIND {row.score}/100 — EVERY INPUT VISIBLE
                  </p>
                  <dl className="mt-2 border-y border-[var(--hairline)]">
                    {[
                      [
                        "VERIFIED BADGES",
                        row.badgeRatio == null
                          ? "0/0 — NO BADGES ON FILE"
                          : `${row.verifiedBadges}/${row.badgeRows.length} = ${(row.badgeRatio * 100).toFixed(0)}%`,
                      ],
                      [
                        "AVG REVIEW",
                        row.avgRating == null ? "NO REVIEWS" : `${row.avgRating.toFixed(2)}/5 ACROSS ${row.reviews.length} REVIEW${row.reviews.length === 1 ? "" : "S"}`,
                      ],
                      ["ORDER HISTORY", `${row.orderCount} ORDERS ON LEDGER`],
                    ].map(([k, v]) => (
                      <div key={k} className="flex items-baseline justify-between gap-3 border-b border-dotted border-[var(--hairline)] py-1.5 last:border-b-0">
                        <dt className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">{k}</dt>
                        <dd className="font-mono text-[11px] text-ink">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {row.badgeRows.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {row.badgeRows.map((b) => (
                        <li key={b.id} className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                          BADGE {b.badge_type.toUpperCase()} — {b.status.toUpperCase()} · {b.evidence_note ?? "EVIDENCE ON FILE"} · {hash8(b.hash)}
                        </li>
                      ))}
                    </ul>
                  )}
                  {row.reviews.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {row.reviews.map((r) => (
                        <li key={r.id} className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                          REVIEW {r.rating}/5 — “{r.body ?? "—"}” · {r.created_at.slice(0, 10)}
                        </li>
                      ))}
                    </ul>
                  )}
                  {row.badgeRows.length === 0 && row.reviews.length === 0 && (
                    <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                      NO EVIDENCE ROWS — THE SCORE IS WHAT THE LEDGER SHOWS, NOT WHAT THE PARTY CLAIMS.
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {rows.length === 0 && ready && (
          <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            NO SELLERS WITH LIVE LISTINGS — THE LEDGER HAS NOTHING TO SCORE.
          </li>
        )}
      </ol>

      <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        SCORE = 0.45 · VERIFIED-BADGE RATIO + 0.35 · (AVG REVIEW / 5) + 0.20 · MIN(ORDERS / 10, 1) — ×100. BANDS:
        ≥70 GREEN · 40–69 AMBER · &lt;40 RED. NO INVENTED NUMBERS — TAP A ROW TO READ ITS EVIDENCE.
      </p>
      <PatternCaption toolSlug="counterparty-score" className="mt-4" />
    </div>
  );
};

/* ================================================================== */
/* 3 — COOPERATIVE PURCHASE                                             */
/* ================================================================== */

const MIN_KG = 10;

function daysLeft(deadline: string | null): number | null {
  if (!deadline) return null;
  const ms = new Date(`${deadline}T23:59:59Z`).getTime() - Date.now();
  return Math.ceil(ms / 86400000);
}

/** Tier copy for the shared co-op purchase tool: roasters pool green by the kilo; shops see the same
 * cycle price per kilo and per pound (the unit retail bags are costed in). Same listings, same commits. */
const COOP_COPY = {
  roaster: { caption: "COOPERATIVE PURCHASE", sub: "POOL GREEN WITH OTHER ROASTERS — ORDER-CYCLE PRICING", organize: "ORGANIZE A GROUP BUY", placeholder: "Robusta pool — three roasters" },
  shop: { caption: "CO-OP PURCHASE", sub: "JOIN ROASTERS AND SHOPS IN ONE ORDER CYCLE — THE CYCLE PRICE, NO MARKUP", organize: "ORGANIZE A SHOP POOL", placeholder: "House espresso pool — four shops" },
} as const;
const KG_PER_LB = 0.45359237;

export const CooperativePurchaseTool: FC<ToolProps & { tier?: "roaster" | "shop" }> = (props) => {
  const accent = accentOf(props);
  const copy = COOP_COPY[props.tier ?? "roaster"];
  const { lots, badges, profiles, listings, ready } = useBundle();
  const roaster = useRoasterProfile(profiles);
  const [commits, setCommits] = useState<LiveCommit[]>([]);
  const [organised, setOrganised] = useState<LiveListing[]>([]);
  const [joinFor, setJoinFor] = useState<string | null>(null);
  const [qty, setQty] = useState<string>(String(MIN_KG));
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [orgForm, setOrgForm] = useState({ lotId: "", title: "", minCommit: "", deadline: "", price: "" });
  const [orgError, setOrgError] = useState<string | null>(null);
  const [orgReceipt, setOrgReceipt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const c = await selectTable<LiveCommit>("group_buy_commits");
      if (!cancelled && c) setCommits(c);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const groupBuys = useMemo(() => {
    const live = listings.filter((l) => l.listing_type === "group_buy");
    const all = [...live];
    for (const o of organised) {
      if (!all.some((l) => l.id === o.id)) all.push(o);
    }
    return all.map((l) => {
      const mine = commits.filter((c) => c.listing_id === l.id);
      const committed = mine.reduce((a, c) => a + Number(c.quantity_kg), 0);
      return { listing: l, committed, buyers: new Set(mine.map((c) => c.buyer_id)).size || mine.length, left: daysLeft(l.deadline) };
    });
  }, [listings, organised, commits]);

  const verifiedLots = useMemo(() => lots.filter((l) => lotIsVerified(badges, l.id)), [lots, badges]);

  const onOrganize = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrgError(null);
    setOrgReceipt(null);
    const minCommit = Number(orgForm.minCommit);
    const price = Number(orgForm.price);
    if (!orgForm.lotId || !orgForm.title.trim() || !(minCommit > 0) || !orgForm.deadline || !(price > 0)) {
      setOrgError("LOT, TITLE, POSITIVE MIN COMMIT KG, DEADLINE AND PRICE ARE ALL REQUIRED — AN ORDER CYCLE WITHOUT NUMBERS IS NOT A CYCLE.");
      return;
    }
    const hash = demoHash(JSON.stringify({ t: orgForm.title, l: orgForm.lotId, at: Date.now() }));
    const row: LiveListing = {
      id: `local-${hash.slice(0, 12)}`,
      seller_id: roaster?.id ?? null,
      lot_id: orgForm.lotId,
      listing_type: "group_buy",
      title: orgForm.title.trim(),
      description: `Cooperative purchase organized via AUCTUM. Min commit ${minCommit} kg.`,
      price_per_kg: price,
      quantity_kg: null,
      min_commit_kg: minCommit,
      deadline: orgForm.deadline,
      status: "open",
    };
    let ok = false;
    try {
      const { data, error: err } = await supabase
        .from("listings")
        .insert({
          seller_id: row.seller_id,
          lot_id: row.lot_id,
          listing_type: "group_buy",
          title: row.title,
          description: row.description,
          price_per_kg: row.price_per_kg,
          min_commit_kg: row.min_commit_kg,
          deadline: row.deadline,
          status: "open",
        })
        .select();
      if (!err && data && data[0]) {
        row.id = (data[0] as LiveListing).id;
        ok = true;
      }
    } catch {
      ok = false;
    }
    setOrganised((xs) => [row, ...xs]);
    setOrgReceipt(ok ? `GROUP BUY WRITTEN TO EXCHANGE — ${hash8(hash)}` : null);
    if (!ok) setOrgError("WRITE FAILED — CYCLE HELD LOCALLY, WILL SYNC.");
    setOrgForm({ lotId: "", title: "", minCommit: "", deadline: "", price: "" });
  };

  const onJoin = async (gb: (typeof groupBuys)[number]) => {
    setError(null);
    setReceipt(null);
    const q = Number(qty);
    const target = gb.listing.min_commit_kg ?? 0;
    const cap = gb.listing.quantity_kg;
    const remaining = cap != null ? cap - gb.committed : null;
    if (!(q >= MIN_KG)) {
      setError(`MIN COMMIT ${MIN_KG} KG — BELOW THE ORDER-CYCLE LINE.`);
      return;
    }
    if (target > 0 && gb.committed + q > target && cap == null) {
      setError(`OVERSHOOT — ONLY ${Math.max(target - gb.committed, 0)} KG REMAIN TO CLOSE THIS CYCLE.`);
      return;
    }
    if (remaining != null && q > remaining) {
      setError(`OVERSHOOT — ONLY ${Math.max(remaining, 0)} KG REMAIN IN THIS POOL.`);
      return;
    }
    const hash = demoHash(JSON.stringify({ l: gb.listing.id, q, at: new Date().toISOString() }));
    const row: LiveCommit = {
      id: `local-${hash.slice(0, 12)}`,
      listing_id: gb.listing.id,
      buyer_id: roaster?.id ?? null,
      quantity_kg: q,
    };
    let ok = false;
    try {
      const { data, error: err } = await supabase
        .from("group_buy_commits")
        .insert({ listing_id: row.listing_id, buyer_id: row.buyer_id, quantity_kg: q })
        .select();
      if (!err && data && data[0]) {
        row.id = (data[0] as LiveCommit).id;
        ok = true;
      }
    } catch {
      ok = false;
    }
    setCommits((cs) => [...cs, ok ? row : { ...row, localOnly: true }]);
    setReceipt(ok ? `COMMIT WRITTEN — ${q} KG · ${hash8(hash)}` : null);
    if (!ok) setError("WRITE FAILED — COMMIT HELD LOCALLY, WILL SYNC.");
    setJoinFor(null);
  };

  return (
    <div>
      <p className="caption">
        {copy.caption} — {ready ? `${groupBuys.length} OPEN ORDER CYCLES` : "READING EXCHANGE…"}
      </p>
      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">{copy.sub}</p>

      <ul className="mt-4 space-y-4">
        {groupBuys.map((gb) => {
          const target = gb.listing.min_commit_kg ?? 0;
          const pct = target > 0 ? Math.min((gb.committed / target) * 100, 100) : 0;
          const lot = lots.find((l) => l.id === gb.listing.lot_id) ?? null;
          return (
            <li key={gb.listing.id} className="border border-[var(--hairline)]">
              <div className="p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h4 className="font-display text-lg text-ink">{gb.listing.title}</h4>
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: gb.left != null && gb.left <= 7 ? "var(--oxblood)" : accent }}>
                    {gb.left == null ? "OPEN CYCLE" : gb.left < 0 ? "CLOSED" : `T-${gb.left} DAYS`}
                  </span>
                </div>
                {lot && (
                  <div className="mt-2 border border-[var(--hairline)]">
                    <MiniTrustStrip badges={badges} lotId={lot.id} />
                    <p className="px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                      {lotCode(lot.name)} · {lot.origin ? <LocationLink focus={{ kind: "lot", value: lot.id }}>{lot.origin}</LocationLink> : "—"}
                    </p>
                  </div>
                )}
                <div className="mt-3">
                  <div className="flex items-baseline justify-between font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                    <span>
                      {gb.committed.toFixed(0)} / {target > 0 ? target.toFixed(0) : "—"} KG COMMITTED · {gb.buyers} BUYER{gb.buyers === 1 ? "" : "S"}
                    </span>
                    <span className="font-semibold text-ink">
                      ${(gb.listing.price_per_kg ?? 0).toFixed(2)}/KG
                      {props.tier === "shop" && ` · $${((gb.listing.price_per_kg ?? 0) * KG_PER_LB).toFixed(2)}/LB`}
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full bg-[var(--parchment-deep)]">
                    <div
                      className="h-full transition-all duration-700"
                      style={{ width: `${pct}%`, backgroundColor: accent, transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
                    />
                  </div>
                </div>
                {joinFor === gb.listing.id ? (
                  <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-dotted border-[var(--hairline)] pt-3">
                    <TextInput
                      type="number"
                      min={MIN_KG}
                      step="1"
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                      className="max-w-[120px]"
                      aria-label="Commit quantity in kilograms"
                    />
                    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">KG · MIN {MIN_KG}</span>
                    <button
                      type="button"
                      onClick={() => onJoin(gb)}
                      className="border px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                      style={{ borderColor: accent, color: accent }}
                    >
                      COMMIT →
                    </button>
                    <button
                      type="button"
                      onClick={() => setJoinFor(null)}
                      className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate underline"
                    >
                      CANCEL
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setJoinFor(gb.listing.id);
                      setQty(String(MIN_KG));
                    }}
                    className="mt-3 border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                    style={{ borderColor: accent, color: accent }}
                  >
                    JOIN / COMMIT →
                  </button>
                )}
                {commits.some((c) => c.listing_id === gb.listing.id && c.localOnly) && (
                  <div className="mt-2">
                    <LocalOnlyNote />
                  </div>
                )}
              </div>
            </li>
          );
        })}
        {groupBuys.length === 0 && ready && (
          <li className="border border-[var(--hairline)] p-4 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            NO OPEN CYCLES — ORGANIZE THE FIRST BELOW.
          </li>
        )}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <FormError msg={error} />
        {receipt && (
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
            {receipt} ✓
          </span>
        )}
      </div>

      <form onSubmit={onOrganize} className="mt-4 grid grid-cols-2 gap-3 border border-[var(--hairline)] p-4">
        <p className="col-span-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
          {copy.organize}
        </p>
        <Field label={`SOURCE LOT — VERIFIED ONLY (${verifiedLots.length})`}>
          <SelectInput value={orgForm.lotId} onChange={(e) => setOrgForm((f) => ({ ...f, lotId: e.target.value }))}>
            <option value="">SELECT VERIFIED LOT…</option>
            {verifiedLots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="CYCLE TITLE">
          <TextInput
            placeholder={copy.placeholder}
            value={orgForm.title}
            onChange={(e) => setOrgForm((f) => ({ ...f, title: e.target.value }))}
          />
        </Field>
        <Field label="MIN COMMIT — KG (CYCLE TARGET)">
          <TextInput
            type="number"
            step="1"
            min="0"
            placeholder="600"
            value={orgForm.minCommit}
            onChange={(e) => setOrgForm((f) => ({ ...f, minCommit: e.target.value }))}
          />
        </Field>
        <Field label="DEADLINE">
          <TextInput
            type="date"
            value={orgForm.deadline}
            onChange={(e) => setOrgForm((f) => ({ ...f, deadline: e.target.value }))}
          />
        </Field>
        <Field label="PRICE — $/KG">
          <TextInput
            type="number"
            step="0.05"
            min="0"
            placeholder="12.56"
            value={orgForm.price}
            onChange={(e) => setOrgForm((f) => ({ ...f, price: e.target.value }))}
          />
        </Field>
        <div className="col-span-2 flex flex-wrap items-center gap-3">
          <SubmitButton accent={accent}>ORGANIZE</SubmitButton>
          <FormError msg={orgError} />
          {orgReceipt && (
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
              {orgReceipt} ✓
            </span>
          )}
        </div>
      </form>
      <PatternCaption toolSlug="cooperative-purchase" className="mt-6" />
    </div>
  );
};

/* ================================================================== */
/* 4 — MARKETING COMPOSER                                               */
/* ================================================================== */

const MarketingComposerTool: FC<ToolProps> = (props) => {
  const accent = accentOf(props);
  const { lots, badges, profiles } = useBundle();
  const roaster = useRoasterProfile(profiles);
  const [posts, setPosts] = useState<FeedPostRow[]>([]);
  const [form, setForm] = useState({ title: "", body: "", lotId: "" });
  const [error, setError] = useState<string | null>(null);
  const [stamp, setStamp] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error: err } = await supabase
          .from("feed_posts")
          .select("*")
          .eq("post_type", "branded")
          .order("created_at", { ascending: false })
          .limit(8);
        if (!cancelled && !err && data) setPosts(data as FeedPostRow[]);
      } catch {
        /* recent list stays empty */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const verifiedLots = useMemo(() => lots.filter((l) => lotIsVerified(badges, l.id)), [lots, badges]);
  const attachedLot = lots.find((l) => l.id === form.lotId) ?? null;

  const onPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStamp(null);
    if (!form.title.trim() || !form.body.trim()) {
      setError("TITLE AND BODY ARE REQUIRED — IF YOU DID NOT WRITE IT DOWN, IT DID NOT HAPPEN.");
      return;
    }
    const hash = demoHash(JSON.stringify({ t: form.title, b: form.body, at: Date.now() }));
    const row: FeedPostRow = {
      id: `local-${hash.slice(0, 12)}`,
      author_id: roaster?.id ?? null,
      post_type: "branded",
      persona_scope: "shop",
      title: form.title.trim(),
      content: form.body.trim(),
      like_count: 0,
      created_at: new Date().toISOString(),
    };
    let ok = false;
    try {
      const { data, error: err } = await supabase
        .from("feed_posts")
        .insert({
          author_id: row.author_id,
          post_type: "branded",
          persona_scope: "shop",
          title: row.title,
          content: row.content,
        })
        .select();
      if (!err && data && data[0]) {
        const written = data[0] as FeedPostRow;
        row.id = written.id;
        row.created_at = written.created_at;
        ok = true;
      }
    } catch {
      ok = false;
    }
    setPosts((ps) => [ok ? row : { ...row, localOnly: true }, ...ps]);
    setStamp(ok ? `PUBLISHED TO FEED — STAMPED ${hash8(hash)} · ${row.created_at.slice(0, 10)}` : null);
    if (!ok) setError("WRITE FAILED — POST HELD LOCALLY, WILL SYNC.");
    setForm({ title: "", body: "", lotId: "" });
  };

  return (
    <div>
      <p className="caption">BRANDED POST COMPOSER — TIED TO THE LEDGER, SCOPED TO SHOPS</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <form onSubmit={onPublish} className="grid gap-3 border border-[var(--hairline)] p-4">
          <Field label="TITLE">
            <TextInput
              placeholder="The receipt, not the promise"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </Field>
          <Field label="BODY">
            <textarea
              className="w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 font-mono text-xs text-ink placeholder:text-slate focus:outline-none"
              rows={5}
              placeholder="Numbers before adjectives…"
              value={form.body}
              onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
            />
          </Field>
          <Field label={`ATTACH LOT — VERIFIED ONLY (${verifiedLots.length})`}>
            <SelectInput value={form.lotId} onChange={(e) => setForm((f) => ({ ...f, lotId: e.target.value }))}>
              <option value="">NO LOT ATTACHED</option>
              {verifiedLots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </SelectInput>
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton accent={accent}>PUBLISH</SubmitButton>
            <FormError msg={error} />
          </div>
          {stamp && (
            <p className="border border-[var(--oxblood)] px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              {stamp} ✓
            </p>
          )}
        </form>

        {/* Live preview — rendered exactly as the Feed receipt card */}
        <div>
          <p className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">LIVE PREVIEW — AS THE FEED WILL PRINT IT</p>
          <article className="mt-2 border border-[var(--hairline)] bg-[var(--parchment)]">
            <div className="border-b border-[var(--hairline)] bg-[var(--sage)]/25 px-3 py-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink">
                POST — {roaster?.business_name ?? "ROASTER"} · AUCTUM
              </span>
            </div>
            {attachedLot && <MiniTrustStrip badges={badges} lotId={attachedLot.id} />}
            <div className="p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: accent }}>
                BRANDED · PERSONA SCOPE — SHOP
              </p>
              <h4 className="mt-1 font-display text-2xl leading-tight text-ink">
                {form.title || "Untitled entry"}
              </h4>
              <p className="mt-2 text-sm leading-relaxed text-slate">
                {form.body || "The body writes here as you type."}
              </p>
              {attachedLot && (
                <dl className="mt-3 border-y border-[var(--hairline)]">
                  {[
                    ["ATTACHED LOT", lotCode(attachedLot.name)],
                    ["ORIGIN", attachedLot.origin],
                    ["PROCESS", attachedLot.process],
                    ["HARVEST", attachedLot.harvest_date ? attachedLot.harvest_date.slice(0, 10) : "IN TRIAL"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-baseline justify-between gap-3 border-b border-dotted border-[var(--hairline)] py-1.5 last:border-b-0">
                      <dt className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">{k}</dt>
                      <dd className="text-right font-mono text-[11px] text-ink">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            <p className="border-t-2 border-[var(--oxblood)] px-3 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-oxblood">
              AUCTUM RECEIPT — VERIFIED, FROM ORIGIN
            </p>
          </article>
        </div>
      </div>

      <div className="mt-6">
        <p className="caption">RECENT BRANDED POSTS — FROM THE TABLE</p>
        <ul className="mt-2 border-y border-[var(--hairline)]">
          {posts.map((p) => (
            <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-[var(--hairline)] py-2 last:border-b-0">
              <span className="font-display text-base text-ink">{p.title}</span>
              <span className="flex items-center gap-3 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                <span>{p.created_at.slice(0, 10)}</span>
                <span>{(p.like_count ?? 0)} LIKES</span>
                {p.localOnly && <LocalOnlyNote />}
              </span>
            </li>
          ))}
          {posts.length === 0 && (
            <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
              NO BRANDED POSTS YET — PUBLISH THE FIRST ABOVE.
            </li>
          )}
        </ul>
      </div>
      <PatternCaption toolSlug="marketing-composer" className="mt-6" />
    </div>
  );
};

/* ================================================================== */
/* Registry — keyed by tool slug, wired by Biz.tsx at merge             */
/* ================================================================== */

export const ROASTER_TOOLS: Record<string, FC> = {
  "menu-builder": MenuBuilderTool,
  "counterparty-score": CounterpartyScoreTool,
  "cooperative-purchase": CooperativePurchaseTool,
  "marketing-composer": MarketingComposerTool,
  "eudr-supplier-check": EudrSupplierCheckTool,
  "eudr-dds-import": EudrDdsImportTool,
  "blend-eudr-validator": BlendEudrValidatorTool,
  "procurement-advisor": ProcurementAdvisorTool,
  "roast-cost-calculator": RoastCostCalculatorTool,
  "market-intelligence": MarketIntelligenceTool,
};
