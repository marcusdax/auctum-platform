/**
 * Primitives group — the final three functional tool surfaces.
 *
 * ARCHITECTURE CONTRACT: this file owns the MISC_TOOLS registry, keyed by
 * tool slug. The lead wires it into Biz.tsx at merge — do not edit Biz.tsx.
 * Components take no props; accents come from --c-roaster / --c-shop as
 * text, borders and small chips only (never large fills).
 *
 * Every tool reads its real Supabase table(s), degrades to the bundled
 * fallback constants, and every write is optimistic with a mono
 * "LOCAL ONLY — WILL SYNC" note on failure. All numbers in IBM Plex Mono,
 * 2px corners, hairline borders, no emoji, no outbound links (in-app links only).
 */
import ToolEmpty from "@/components/app/ToolEmpty";
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { insertRow } from "@/lib/store";
import { MarketingStudio } from "@/components/oss/MarketingStudio";
import type { InventoryMove, PosSale } from "@/lib/oss-seeds";
import {
  FALLBACK_LOTS,
  FALLBACK_TRUST_BADGES,
  FALLBACK_CUPPING_SCORES,
  FALLBACK_LISTINGS,
} from "@/lib/fallback-data";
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
import { verifyChain, expectedHash, expectedPrev } from "@/components/primitives/chain";
import type { ChainRow } from "@/components/primitives/chain";
import { LocationLink } from "@/components/map/Location";

const ROASTER = "var(--c-roaster)";
const SHOP = "var(--c-shop)";

/* ================================================================== */
/* Shared: guarded fetch, captions, downloads                          */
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

function MiscCaption({ label }: { label: string }) {
  return (
    <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
      {label}
    </p>
  );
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

/* ================================================================== */
/* Shared view types — live rows normalized to one shape               */
/* ================================================================== */

/** Extract a lot code from "LOT 26-014 · Name"; else null. */
function lotCodeOf(name: string | null | undefined): string | null {
  if (!name) return null;
  const m = name.match(/^(?:LOT\s+)?([\w-]+)\s*[·\-—]/i);
  return m ? m[1] : null;
}

interface LiveLot {
  id: string;
  owner_id: string | null;
  name: string;
  origin: string | null;
  variety: string | null;
  process: string | null;
  harvest_date: string | null;
  altitude_m: number | null;
  quantity_kg: number | null;
  story: string | null;
}

interface LotView {
  id: string;
  code: string;
  name: string;
  origin: string;
  variety: string | null;
  process: string | null;
  altitude: string | null;
  harvest: string | null;
  story: string | null;
  ownerId: string | null;
}

function toLotView(l: LiveLot): LotView {
  return {
    id: l.id,
    code: lotCodeOf(l.name) ?? l.id.slice(0, 8).toUpperCase(),
    name: l.name,
    origin: l.origin ?? "—",
    variety: l.variety,
    process: l.process,
    altitude: l.altitude_m != null ? `${l.altitude_m} MASL` : null,
    harvest: l.harvest_date,
    story: l.story,
    ownerId: l.owner_id,
  };
}

const FALLBACK_LOT_VIEWS: LotView[] = FALLBACK_LOTS.map((l) => ({
  id: l.id,
  code: l.lot_code,
  name: `SAMPLE LOT ${l.lot_code} · ${l.name}`,
  origin: l.region,
  variety: l.species,
  process: l.process,
  altitude: l.altitude,
  harvest: l.harvest_window,
  story: null,
  ownerId: null,
}));

interface LiveBadgeRow {
  id: string;
  entity_type: string;
  entity_id: string;
  badge_type: string;
  status: string;
  evidence_note: string | null;
  hash: string | null;
  prev_hash: string | null;
  created_at: string | null;
}

function badgeLabel(t: string): string {
  return t.replace(/_/g, " ").toUpperCase();
}

interface LiveCupping {
  id: string;
  lot_id: string;
  panelist_id: string | null;
  fragrance: number | null;
  aroma: number | null;
  flavor: number | null;
  aftertaste: number | null;
  acidity: number | null;
  body: number | null;
  balance: number | null;
  uniformity: number | null;
  clean_cup: number | null;
  sweetness: number | null;
  overall: number | null;
  total_score: number | null;
  notes: string | null;
  created_at: string | null;
}

interface CupView {
  id: string;
  lotId: string;
  panelist: string;
  total: number;
  notes: string | null;
  attrs: [string, number][] | null;
}

function toCupView(c: LiveCupping): CupView | null {
  if (c.total_score == null) return null;
  const attrs: [string, number][] = (
    [
      ["FRAGRANCE", c.fragrance],
      ["AROMA", c.aroma],
      ["FLAVOR", c.flavor],
      ["AFTERTASTE", c.aftertaste],
      ["ACIDITY", c.acidity],
      ["BODY", c.body],
      ["BALANCE", c.balance],
      ["UNIFORMITY", c.uniformity],
      ["CLEAN CUP", c.clean_cup],
      ["SWEETNESS", c.sweetness],
      ["OVERALL", c.overall],
    ] as [string, number | null][]
  ).filter((a): a is [string, number] => a[1] != null);
  return {
    id: c.id,
    lotId: c.lot_id,
    panelist: "Q-PANEL",
    total: c.total_score,
    notes: c.notes,
    attrs: attrs.length ? attrs : null,
  };
}

export const FALLBACK_CUP_VIEWS: CupView[] = FALLBACK_CUPPING_SCORES.map((c) => ({
  id: c.id,
  lotId: c.lot_id,
  panelist: c.panelist,
  total: c.score,
  notes: c.notes,
  attrs: null,
}));

/* ================================================================== */
/* 1 — LOT VERIFY (roaster) — authenticity verification surface        */
/* ================================================================== */

type VerdictKind = "VERIFIED" | "PARTIAL" | "UNVERIFIED";

const VERDICT_COLOR: Record<VerdictKind, string> = {
  VERIFIED: "var(--status-verified)",
  PARTIAL: "var(--status-review)",
  UNVERIFIED: "var(--status-flagged)",
};

const LotVerifyTool: FC = () => {
  const [lots, setLots] = useState<LotView[]>([]);
  const [badgeRows, setBadgeRows] = useState<ChainRow[]>([]);
  const [badgesLive, setBadgesLive] = useState(false);
  const [cups, setCups] = useState<CupView[]>([]);
  const [selId, setSelId] = useState<string>("");
  const [code, setCode] = useState("");
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportErr, setReportErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [liveLots, liveBadges, liveCups] = await Promise.all([
        selectTable<LiveLot>("lots"),
        selectTable<LiveBadgeRow>("trust_badges"),
        selectTable<LiveCupping>("cupping_scores"),
      ]);
      if (cancelled) return;
      if (liveLots && liveLots.length) {
        const views = liveLots.map(toLotView);
        setLots(views);
        setSelId((cur) => (views.some((v) => v.id === cur) ? cur : views[0]?.id ?? ""));
      }
      if (liveBadges && liveBadges.length) {
        const rows: ChainRow[] = liveBadges
          .filter((b) => b.entity_type === "lot")
          .sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""))
          .map((b) => ({
            id: b.id,
            entity_type: b.entity_type,
            entity_id: b.entity_id,
            badge_type: b.badge_type,
            status: b.status,
            hash: b.hash,
            prev_hash: b.prev_hash,
            created_at: b.created_at,
          }));
        setBadgeRows(rows);
        setBadgesLive(true);
      }
      if (liveCups && liveCups.length) {
        const views = liveCups.map(toCupView).filter((c): c is CupView => c != null);
        if (views.length) setCups(views);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const lot = lots.find((l) => l.id === selId) ?? lots[0] ?? null;

  /** Chain rows for the selected lot — live when present, else a
   *  deterministic demo chain synthesized on the same md5 scheme. */
  const chainRows = useMemo<ChainRow[]>(() => {
    if (!lot) return [];
    const live = badgeRows.filter((r) => r.entity_id === lot.id);
    if (live.length) return live;
    const fb = FALLBACK_TRUST_BADGES.filter((b) => b.lot_id === lot.id);
    const order = ["origin", "process", "quality", "logistics", "story"];
    const sorted = [...fb].sort((a, b) => order.indexOf(a.badge_type) - order.indexOf(b.badge_type));
    return sorted.map((b, i) => {
      const n = i + 1;
      const base = { entity_id: lot.id, badge_type: b.badge_type, status: b.status };
      return {
        id: b.id,
        entity_type: "lot",
        entity_id: lot.id,
        badge_type: b.badge_type,
        status: b.status,
        hash: expectedHash(base, n),
        prev_hash: expectedPrev(base, n),
        created_at: null,
      };
    });
  }, [lot, badgeRows]);

  const verdict = useMemo(() => (chainRows.length ? verifyChain(chainRows, badgesLive ? "LIVE" : "FALLBACK") : null), [chainRows, badgesLive]);

  const lotCups = cups.filter((c) => c.lotId === lot?.id);
  const avgCup = lotCups.length ? lotCups.reduce((a, c) => a + c.total, 0) / lotCups.length : null;

  const kind: VerdictKind = useMemo(() => {
    if (!chainRows.length) return "UNVERIFIED";
    const allVerified = chainRows.every((r) => r.status === "verified");
    const chainOk = verdict != null && !verdict.broken;
    if (allVerified && chainOk && chainRows.length >= 5) return "VERIFIED";
    if (chainRows.some((r) => r.status === "verified")) return "PARTIAL";
    return "UNVERIFIED";
  }, [chainRows, verdict]);

  const evidenceFor = (row: ChainRow): string => {
    if (badgesLive) return row.hash ? `HASH ${hash8(row.hash)}` : "EVIDENCE ON FILE";
    const fb = FALLBACK_TRUST_BADGES.find((b) => b.id === row.id);
    return fb?.evidence ?? "EVIDENCE ON FILE";
  };

  const resolveCode = (e: React.FormEvent) => {
    e.preventDefault();
    setCodeMsg(null);
    const q = code.trim().toUpperCase();
    if (!q) {
      setCodeMsg("ENTER A LOT CODE — E.G. 26-014.");
      return;
    }
    const hit = lots.find((l) => l.code.toUpperCase() === q || l.name.toUpperCase().includes(q));
    if (hit) {
      setSelId(hit.id);
      setCode("");
    } else {
      setCodeMsg(`NO LOT ON THE LEDGER MATCHES "${q}".`);
    }
  };

  // ForestGuard-pattern due-diligence summary: the lot's badge chain and cupping record, plus the
  // deforestation-risk status of its farmer's checked plots (plot_risk_checks, RISK_REVIEWER-only
  // writes — see 20261231000000_deforestation_risk_check.sql). Lots aren't tied to one specific
  // plot yet (harvest_volume_ledger is still deferred per docs/eudr-compliance-concept.md §5.3), so
  // this is reported honestly as the farmer's plot record, not a single matched plot.
  const downloadDueDiligence = async (l: LotView) => {
    setReportBusy(true);
    setReportErr(null);
    try {
      let farmerName: string | null = null;
      let plotSummaries: { name: string; areaHa: number | null; captureMethod: string | null; risk: string }[] = [];
      if (l.ownerId) {
        const { data: farmer } = await supabase.from("profiles").select("display_name, business_name").eq("id", l.ownerId).maybeSingle();
        farmerName = (farmer as { display_name: string; business_name: string | null } | null)?.business_name
          ?? (farmer as { display_name: string } | null)?.display_name
          ?? null;
        const { data: plots } = await supabase
          .from("plots")
          .select("id, name, area_ha, boundary, capture_method")
          .eq("owner_id", l.ownerId);
        const rows = (plots ?? []) as { id: string; name: string; area_ha: number | null; boundary: unknown; capture_method: string | null }[];
        const plotIds = rows.map((p) => p.id);
        const { data: checks } = plotIds.length
          ? await supabase.from("plot_risk_checks").select("plot_id, deforestation_flagged, checked_at").in("plot_id", plotIds).order("checked_at", { ascending: false })
          : { data: [] as { plot_id: string; deforestation_flagged: boolean; checked_at: string }[] };
        const latestByPlot = new Map<string, { deforestation_flagged: boolean; checked_at: string }>();
        for (const c of (checks ?? []) as { plot_id: string; deforestation_flagged: boolean; checked_at: string }[]) {
          if (!latestByPlot.has(c.plot_id)) latestByPlot.set(c.plot_id, c);
        }
        plotSummaries = rows.map((p) => {
          const check = latestByPlot.get(p.id);
          const risk = !p.boundary
            ? "no boundary marked"
            : check
              ? `checked ${check.checked_at.slice(0, 10)} — ${check.deforestation_flagged ? "flagged for review" : "no concern noted"}`
              : "boundary marked, not yet checked";
          return { name: p.name, areaHa: p.area_ha, captureMethod: p.capture_method, risk };
        });
      }
      const report = {
        title: "Transparency-record summary (ForestGuard pattern) — not a legal due-diligence determination",
        generated_at: new Date().toISOString(),
        lot: { code: l.code, name: l.name, origin: l.origin, variety: l.variety, harvest_date: l.harvest, farmer: farmerName },
        trust_badges: {
          verdict: kind,
          chain_intact: verdict ? !verdict.broken : null,
          badges: chainRows.map((r) => ({ type: r.badge_type, status: r.status })),
        },
        cupping: { count: lotCups.length, panel_average: avgCup },
        farmer_plot_record: plotSummaries.length
          ? plotSummaries
          : "No plots on file for this lot's farmer.",
        note: "Plot risk checks are read against at least two independent forest-monitoring datasets by a credentialed AUCTUM reviewer — see docs/eudr-compliance-concept.md. A lot is not yet matched to one specific plot (volume reconciliation is still in design), so this lists the farmer's full plot record.",
      };
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `due-diligence-${l.code.toLowerCase()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setReportErr("Could not build the report — try again.");
    } finally {
      setReportBusy(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="caption">LOT AUTHENTICITY — {lots.length} LOTS ON THE LEDGER</p>
        <div className="w-full max-w-[280px]">
          <Field label="LOT">
            <SelectInput value={lot?.id ?? ""} onChange={(e) => setSelId(e.target.value)}>
              {lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} — {l.name.replace(/^LOT\s+[\w-]+\s*[·\-—]\s*/i, "")}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
      </div>

      <form onSubmit={resolveCode} className="mt-3 flex flex-wrap items-end gap-3 border border-[var(--hairline)] p-3">
        <div className="min-w-[220px] flex-1">
          <Field label="VERIFY BY LOT CODE">
            <TextInput placeholder="26-014" value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
        </div>
        <SubmitButton accent={ROASTER}>RESOLVE CODE</SubmitButton>
        <FormError msg={codeMsg} />
      </form>

      {lot && (
        <div className="mt-4">
          {/* lot header + verdict chip */}
          <div className="flex flex-wrap items-baseline justify-between gap-3 border border-[var(--hairline)] p-4">
            <div>
              <h4 className="font-display text-lg text-ink">{lot.name}</h4>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                {lot.origin ? <LocationLink focus={{ kind: "lot", value: lot.id }}>{lot.origin}</LocationLink> : null}
                {lot.variety && ` · ${lot.variety}`}
                {lot.altitude && ` · ${lot.altitude}`}
              </p>
            </div>
            <span
              className="border px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]"
              style={{ borderColor: VERDICT_COLOR[kind], color: VERDICT_COLOR[kind] }}
            >
              {kind}
            </span>
          </div>

          {/* badge ledger */}
          <p className="caption mt-5 mb-2">TRUST BADGES — FIVE-PART LEDGER</p>
          <ul className="divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
            {chainRows.map((r) => {
              const link = verdict?.links.find((l) => l.row.id === r.id);
              const statusColor =
                r.status === "verified"
                  ? "var(--status-verified)"
                  : r.status === "flagged"
                    ? "var(--status-flagged)"
                    : "var(--status-review)";
              return (
                <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
                  <span className="font-mono text-xs font-semibold text-ink">{badgeLabel(r.badge_type)}</span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    {evidenceFor(r)} · PREV {r.prev_hash === "0x0" ? "0X0" : hash8(r.prev_hash)}
                  </span>
                  <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                    <span style={{ color: statusColor }}>{r.status.replace("_", " ").toUpperCase()}</span>
                    {link && (
                      <span style={{ color: link.hashOk && link.prevOk ? "var(--status-verified)" : "var(--status-flagged)" }}>
                        {link.hashOk && link.prevOk ? "✓ LINK HOLDS" : "✕ BROKEN"}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
            {chainRows.length === 0 && (
              <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                NO BADGES ON FILE — THIS LOT IS UNVERIFIED.
              </li>
            )}
          </ul>

          {/* chain integrity */}
          {verdict && (
            <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: verdict.broken ? "var(--status-flagged)" : "var(--status-verified)" }}>
              {verdict.broken
                ? `CHAIN BROKEN AT LINK ${verdict.broken.index} — ${verdict.verified}/${verdict.total} LINKS RECOMPUTED AND HELD`
                : `HASH CHAIN INTACT — ${verdict.verified}/${verdict.total} LINKS RECOMPUTED CLIENT-SIDE (MD5 · ENTITY+TYPE+STATUS+ROW) · SOURCE ${verdict.source}`}
            </p>
          )}

          {/* cupping scores */}
          <p className="caption mt-5 mb-2">
            CUPPING SCORES — {lotCups.length} ON FILE{avgCup != null && ` · PANEL AVG ${avgCup.toFixed(2)}`}
          </p>
          <div className="border border-[var(--hairline)]">
            {lotCups.map((c) => (
              <div key={c.id} className="border-b border-dotted border-[var(--hairline)] p-3 last:border-b-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="font-mono text-[11px] font-semibold text-ink">{c.panelist}</span>
                  <span className="font-mono text-sm font-semibold" style={{ color: ROASTER }}>
                    {c.total.toFixed(2)}
                  </span>
                </div>
                {c.attrs && (
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-slate">
                    {c.attrs.map(([k, v]) => `${k} ${v.toFixed(2)}`).join(" · ")}
                  </p>
                )}
                {c.notes && <p className="mt-1 font-mono text-[10px] italic text-slate">{c.notes}</p>}
              </div>
            ))}
            {lotCups.length === 0 && (
              <p className="p-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                NO CUPPING PANEL ON FILE FOR THIS LOT.
              </p>
            )}
          </div>

          {/* due-diligence summary for a buyer/importer — badges + cupping + the farmer's plot risk-check record */}
          <div className="mt-5 flex flex-wrap items-center gap-3 border border-[var(--hairline)] p-3">
            <button
              type="button"
              onClick={() => void downloadDueDiligence(lot)}
              disabled={reportBusy}
              className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] disabled:opacity-40"
              style={{ borderColor: ROASTER, color: ROASTER }}
            >
              {reportBusy ? "BUILDING…" : "DOWNLOAD DUE-DILIGENCE SUMMARY"}
            </button>
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
              BADGES + CUPPING + THE FARMER'S PLOT RISK-CHECK RECORD, FOR A BUYER OR IMPORTER
            </p>
          </div>
          {reportErr && <p className="mt-2 font-mono text-[10px] uppercase text-oxblood">{reportErr}</p>}
        </div>
      )}
      <MiscCaption label="FIVE-BADGE VERIFICATION LEDGER · MD5 CHAIN RECOMPUTED CLIENT-SIDE" />
    </div>
  );
};

/* ================================================================== */
/* 2 — POS INTEGRATION (shop) — OSPOS register pattern                 */
/* ================================================================== */

interface ShopProfile {
  id: string;
  display_name: string;
  business_name: string | null;
}

const FALLBACK_SHOP: ShopProfile = {
  id: "38dca6a2-3f37-45ba-8b1b-25204000a844",
  display_name: "The Ledger Café",
  business_name: "The Ledger Café",
};

interface PosMenuItem {
  id: string;
  shop_id: string;
  sku: string;
  name: string;
  category: string;
  listing_id: string | null;
  price: number;
  active: boolean;
}

export const FALLBACK_POS_MENU: PosMenuItem[] = [
  { id: "fb-esp-014", shop_id: FALLBACK_SHOP.id, sku: "ESP-014", name: "Cold-Front Robusta Espresso", category: "espresso", listing_id: null, price: 4.5, active: true },
  { id: "fb-flt-014", shop_id: FALLBACK_SHOP.id, sku: "FLT-014", name: "Cold-Front Flat White", category: "milk", listing_id: null, price: 5.5, active: true },
  { id: "fb-pou-007", shop_id: FALLBACK_SHOP.id, sku: "POU-007", name: "Lạc Dương Pour-Over", category: "filter", listing_id: null, price: 7.0, active: true },
  { id: "fb-bag-007", shop_id: FALLBACK_SHOP.id, sku: "BAG-007", name: "Retail Bag · Java Arabica 250g", category: "retail", listing_id: null, price: 24.0, active: true },
  { id: "fb-bag-021", shop_id: FALLBACK_SHOP.id, sku: "BAG-021", name: "Retail Bag · Liberica 96B 250g", category: "retail", listing_id: null, price: 22.0, active: true },
];

const TAX_RATE = 0.0875;

interface SaleRecord {
  id: string;
  lines: { name: string; qty: number; price: number }[];
  subtotal: number;
  tax: number;
  total: number;
  hash: string;
  synced: boolean;
  localOnly?: boolean;
}

const money = (n: number) => `$${n.toFixed(2)}`;

const PosIntegrationTool: FC = () => {
  const { user, profileId } = useAuth();
  const [shop, setShop] = useState<ShopProfile>(FALLBACK_SHOP);
  const [items, setItems] = useState<PosMenuItem[]>([]);
  const [ticket, setTicket] = useState<Record<string, number>>({});
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [charging, setCharging] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // members ring up on their own shop (never the sample café); signed out, the sample (preview)
      if (user && !profileId) return;
      let shopRow: ShopProfile = user && profileId ? { ...FALLBACK_SHOP, id: profileId, display_name: "Your shop", business_name: null } : FALLBACK_SHOP;
      if (user) setItems([]);
      try {
        const q = supabase.from("profiles").select("id,display_name,business_name");
        const { data, error: err } = await (user && profileId ? q.eq("id", profileId) : q.eq("business_name", "The Ledger Café")).maybeSingle();
        if (!err && data) shopRow = data as ShopProfile;
      } catch {
        /* fallback shop stands */
      }
      if (cancelled) return;
      setShop(shopRow);
      try {
        const { data, error: err } = await supabase
          .from("menu_items")
          .select("*")
          .eq("shop_id", shopRow.id)
          .eq("active", true);
        if (!cancelled && !err && data && (data.length || user)) setItems(data as PosMenuItem[]);
      } catch {
        /* fallback menu stands */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, profileId]);

  const lines = useMemo(
    () =>
      Object.entries(ticket)
        .map(([id, qty]) => {
          const item = items.find((i) => i.id === id);
          return item && qty > 0 ? { item, qty } : null;
        })
        .filter((l): l is { item: PosMenuItem; qty: number } => l != null),
    [ticket, items]
  );

  const subtotal = lines.reduce((a, l) => a + l.qty * l.item.price, 0);
  const tax = subtotal * TAX_RATE;
  const total = subtotal + tax;
  const dayTotal = sales.reduce((a, s) => a + s.total, 0);

  const bump = (id: string, delta: number) => {
    setTicket((t) => {
      const next = { ...t, [id]: (t[id] ?? 0) + delta };
      if (next[id] <= 0) delete next[id];
      return next;
    });
  };

  const charge = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!lines.length) {
      setError("TICKET IS EMPTY — AN EMPTY TICKET DOES NOT ENTER THE LEDGER.");
      return;
    }
    setCharging(true);
    const memo = lines.map((l) => `${l.qty}× ${l.item.name} @ ${money(l.item.price)}`).join("; ");
    const hash = demoHash(JSON.stringify({ shop: shop.id, memo, total: total.toFixed(2) }));
    const sale: SaleRecord = {
      id: `sale-${hash.slice(0, 12)}`,
      lines: lines.map((l) => ({ name: l.item.name, qty: l.qty, price: l.item.price })),
      subtotal,
      tax,
      total,
      hash,
      synced: false,
    };
    // A till sale is a POS record, not a wholesale order: it never writes the orders table (whose 'paid'
    // state now means a settled card payment) — see docs/payments/SPRINT-PLAN.md.
    let ok = true;
    // OSPOS/Odoo pattern: one sales line per item (feeds menu engineering)
    // and a stock move for every retail SKU sold (feeds inventory on-hand).
    const soldAt = new Date().toISOString();
    for (const l of lines) {
      const { mode } = await insertRow<PosSale>("pos_sales", { shop_id: shop.id, menu_item_id: l.item.id, qty: l.qty, unit_price: l.item.price, sold_at: soldAt, ticket: sale.id });
      if (mode !== "LIVE") ok = false;
      if (l.item.category === "retail") {
        await insertRow<InventoryMove>("inventory_moves", { shop_id: shop.id, sku: l.item.sku, label: l.item.name, kind: "sale", qty: -l.qty, unit: "ea", note: `POS ${sale.id}`, created_at: soldAt });
      }
    }
    setSales((s) => [{ ...sale, synced: ok, localOnly: !ok }, ...s]);
    setTicket({});
    if (!ok) setError("WRITE FAILED — SALE HELD LOCALLY, WILL SYNC.");
    setCharging(false);
  };

  return (
    <div>
      {items.length === 0 && <ToolEmpty what="The register: ring up menu items and every sale lands in your ledger." action="Add your first menu item" />}
      <p className="caption">
        REGISTER — {shop.business_name ?? shop.display_name} · {items.length} ACTIVE ITEMS · TAX 8.75%
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {/* item grid */}
        <div className="grid grid-cols-2 content-start gap-2">
          {items.map((i) => (
            <button
              key={i.id}
              type="button"
              onClick={() => bump(i.id, 1)}
              className="border border-[var(--hairline)] bg-[var(--parchment)] p-3 text-left transition-colors hover:bg-[var(--parchment-deep)]"
            >
              <span className="block font-mono text-[11px] font-semibold leading-snug text-ink">{i.name}</span>
              <span className="mt-1 flex items-baseline justify-between font-mono text-[10px] text-slate">
                <span className="uppercase tracking-[0.12em]">{i.sku}</span>
                <span className="font-semibold" style={{ color: SHOP }}>
                  {money(i.price)}
                </span>
              </span>
            </button>
          ))}
        </div>

        {/* running ticket */}
        <form onSubmit={charge} className="border border-[var(--hairline)] p-4">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">RUNNING TICKET</p>
          <ul className="mt-2 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
            {lines.map((l) => (
              <li key={l.item.id} className="flex items-center justify-between gap-3 py-2">
                <span className="font-mono text-[11px] text-ink">{l.item.name}</span>
                <span className="flex items-center gap-2">
                  <button type="button" onClick={() => bump(l.item.id, -1)} className="h-6 w-6 border border-[var(--hairline)] font-mono text-xs text-ink">
                    −
                  </button>
                  <span className="w-6 text-center font-mono text-xs font-semibold text-ink">{l.qty}</span>
                  <button type="button" onClick={() => bump(l.item.id, 1)} className="h-6 w-6 border border-[var(--hairline)] font-mono text-xs text-ink">
                    +
                  </button>
                  <span className="w-16 text-right font-mono text-xs text-ink">{money(l.qty * l.item.price)}</span>
                </span>
              </li>
            ))}
            {lines.length === 0 && (
              <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                TAP AN ITEM TO OPEN THE TICKET.
              </li>
            )}
          </ul>
          <dl className="mt-3 space-y-1">
            {(
              [
                ["SUBTOTAL", money(subtotal)],
                [`TAX — ${(TAX_RATE * 100).toFixed(2)}%`, money(tax)],
                ["TOTAL", money(total)],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between">
                <dt className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">{k}</dt>
                <dd className={`font-mono text-ink ${k === "TOTAL" ? "text-sm font-semibold" : "text-xs"}`}>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <SubmitButton accent={SHOP} disabled={charging || !lines.length}>
              {charging ? "CHARGING…" : "CHARGE"}
            </SubmitButton>
            <FormError msg={error} />
          </div>
        </form>
      </div>

      {/* today's sales ledger */}
      <div className="mt-5">
        <div className="flex items-baseline justify-between">
          <p className="caption">TODAY'S SALES — {sales.length} TICKETS</p>
          <p className="font-mono text-xs font-semibold text-ink">DAY TOTAL {money(dayTotal)}</p>
        </div>
        <ul className="mt-2 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
          {sales.map((s) => (
            <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
              <span className="font-mono text-[11px] text-ink">
                {s.lines.map((l) => `${l.qty}× ${l.name}`).join(" · ")}
              </span>
              <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                <span className="font-semibold" style={{ color: SHOP }}>
                  {money(s.total)}
                </span>
                <span className="text-slate">{hash8(s.hash)}</span>
                <span style={{ color: s.synced ? SHOP : "var(--oxblood)" }}>{s.synced ? "SYNCED ✓" : "QUEUED"}</span>
                {s.localOnly && <LocalOnlyNote />}
              </span>
            </li>
          ))}
          {sales.length === 0 && (
            <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
              NO SALES YET TODAY — THE DRAWER IS OPEN.
            </li>
          )}
        </ul>
      </div>
      <MiscCaption label="REGISTER" />
    </div>
  );
};

/* ================================================================== */
/* 3 — SEO PAGES (shop) — per-listing page preview + JSON-LD export    */
/* ================================================================== */

interface LiveListingRow {
  id: string;
  lot_id: string | null;
  listing_type: string;
  title: string;
  description: string | null;
  price_per_kg: number | null;
  quantity_kg: number | null;
  status: string;
}

interface SeoEntry {
  listingId: string;
  pageTitle: string;
  metaDescription: string;
  jsonLd: Record<string, unknown>;
  hasRating: boolean;
}

function clamp160(s: string): string {
  if (s.length <= 160) return s;
  return s.slice(0, 157).replace(/[\s,;·-]+$/, "") + "…";
}

const SeoPagesTool: FC = () => {
  const [listings, setListings] = useState<LiveListingRow[]>([]);
  const [lots, setLots] = useState<LotView[]>([]);
  const [cups, setCups] = useState<CupView[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [liveListings, liveLots, liveCups] = await Promise.all([
        selectTable<LiveListingRow>("listings"),
        selectTable<LiveLot>("lots"),
        selectTable<LiveCupping>("cupping_scores"),
      ]);
      if (cancelled) return;
      let lotViews = FALLBACK_LOT_VIEWS;
      if (liveLots && liveLots.length) {
        lotViews = liveLots.map(toLotView);
        setLots(lotViews);
      }
      if (liveListings && liveListings.length) {
        setListings(liveListings);
      } else {
        setListings(
          FALLBACK_LISTINGS.map((l) => ({
            id: l.id,
            lot_id: l.lot_id,
            listing_type: l.kind,
            title: l.title,
            description: null,
            price_per_kg: l.price_per_lb,
            quantity_kg: l.quantity_lb,
            status: l.status,
          }))
        );
      }
      if (liveCups && liveCups.length) {
        const views = liveCups.map(toCupView).filter((c): c is CupView => c != null);
        if (views.length) setCups(views);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const entries = useMemo<SeoEntry[]>(() => {
    return listings.map((li) => {
      const lot = li.lot_id ? lots.find((l) => l.id === li.lot_id) ?? null : null;
      const lotCups = lot ? cups.filter((c) => c.lotId === lot.id) : [];
      const avg = lotCups.length ? lotCups.reduce((a, c) => a + c.total, 0) / lotCups.length : null;

      const pageTitle = lot
        ? `${li.title} — ${lot.origin} | AUCTUM.COFFEE`
        : `${li.title} | AUCTUM.COFFEE`;
      const descParts = [
        lot?.process ?? null,
        lot?.altitude ? `Grown at ${lot.altitude.toLowerCase()}` : null,
        lot ? `Origin: ${lot.origin}` : null,
        avg != null ? `Cup score ${avg.toFixed(2)} from ${lotCups.length} panel score${lotCups.length > 1 ? "s" : ""}` : null,
        li.price_per_kg != null ? `$${li.price_per_kg.toFixed(2)}/kg on the open ledger` : null,
      ].filter((p): p is string => p != null);
      const metaDescription = clamp160(descParts.join(" · ") || li.title);

      const additionalProperty: Record<string, unknown>[] = [];
      if (lot?.origin) additionalProperty.push({ "@type": "PropertyValue", name: "Origin", value: lot.origin });
      if (lot?.variety) additionalProperty.push({ "@type": "PropertyValue", name: "Variety", value: lot.variety });
      if (lot?.process) additionalProperty.push({ "@type": "PropertyValue", name: "Process", value: lot.process });
      if (lot?.altitude) additionalProperty.push({ "@type": "PropertyValue", name: "Altitude", value: lot.altitude });
      if (lot?.harvest) additionalProperty.push({ "@type": "PropertyValue", name: "Harvest", value: lot.harvest });

      const jsonLd: Record<string, unknown> = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: li.title,
        description: metaDescription,
        ...(li.description && { additionalInfo: li.description }),
        category: lot?.variety ?? "Specialty Coffee",
        ...(additionalProperty.length && { additionalProperty }),
        ...(avg != null && {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: avg.toFixed(2),
            reviewCount: lotCups.length,
            bestRating: 100,
          },
        }),
        ...(li.price_per_kg != null && {
          offers: {
            "@type": "Offer",
            price: li.price_per_kg.toFixed(2),
            priceCurrency: "USD",
            availability: li.status === "open" ? "https://schema.org/InStock" : "https://schema.org/LimitedAvailability",
            ...(li.quantity_kg != null && {
              priceSpecification: {
                "@type": "UnitPriceSpecification",
                price: li.price_per_kg.toFixed(2),
                priceCurrency: "USD",
                unitCode: "KGM",
              },
            }),
          },
        }),
      };
      return { listingId: li.id, pageTitle, metaDescription, jsonLd, hasRating: avg != null };
    });
  }, [listings, lots, cups]);

  return (
    <div>
      <p className="caption">
        SEO PAGE PREVIEWS — {entries.length} LISTINGS · RATING ONLY WHERE REAL CUPPING SCORES EXIST
      </p>
      <div className="mt-4 space-y-4">
        {entries.map((en) => {
          const json = JSON.stringify(en.jsonLd, null, 2);
          const slug = en.pageTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
          return (
            <section key={en.listingId} className="border border-[var(--hairline)] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h4 className="font-mono text-xs font-semibold text-ink">{en.pageTitle}</h4>
                <span
                  className="border px-2 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
                  style={{
                    borderColor: en.hasRating ? "var(--status-verified)" : "var(--hairline)",
                    color: en.hasRating ? "var(--status-verified)" : "var(--slate)",
                  }}
                >
                  {en.hasRating ? "AGGREGATERATING ✓" : "NO RATING — NO PANEL DATA"}
                </span>
              </div>
              <div className="mt-2 border-y border-[var(--hairline)]">
                <div className="flex items-baseline justify-between gap-3 border-b border-dotted border-[var(--hairline)] py-1.5">
                  <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">TITLE</span>
                  <span className="text-right font-mono text-[11px] text-ink">{en.pageTitle}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3 py-1.5">
                  <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">
                    META — {en.metaDescription.length}/160
                  </span>
                  <span className="text-right font-mono text-[11px] text-ink">{en.metaDescription}</span>
                </div>
              </div>
              <pre tabIndex={0} className="mt-2 max-h-[240px] overflow-auto border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3 font-mono text-[10px] leading-relaxed text-ink">
                {json}
              </pre>
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void copyText(json).then((ok) => setCopiedId(ok ? en.listingId : null))}
                  className="border px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                  style={{ borderColor: SHOP, color: SHOP }}
                >
                  {copiedId === en.listingId ? "COPIED ✓" : "COPY JSON-LD"}
                </button>
                <button
                  type="button"
                  onClick={() => download(`${slug || "listing"}.jsonld`, json, "application/ld+json")}
                  className="border border-[var(--hairline)] px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink"
                >
                  DOWNLOAD .JSONLD ↓
                </button>
              </div>
            </section>
          );
        })}
        {entries.length === 0 && (
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">NO LISTINGS ON THE LEDGER.</p>
        )}
      </div>
      <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        EVERY VALUE DERIVES FROM LOADED LEDGER DATA — NOTHING INVENTED.
      </p>
      <MiscCaption label="SCHEMA.ORG JSON-LD PER LISTING" />
    </div>
  );
};

/* ================================================================== */
/* Registry — keyed by tool slug; wired into Biz.tsx at merge          */
/* ================================================================== */

/** Cupper Pro Circle — entry card into /app/circle (the owner console lives there). */
function CircleEntry({ accent }: { accent: string }) {
  return (
    <div className="border border-[var(--hairline)] p-5">
      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
        CUPPER PRO CIRCLES
      </p>
      <p className="mt-2 text-sm text-ink">
        Run a cupping circle for your regulars and staff: one shareable link, certified cuppers score, everyone else tastes.
        Members who join through your link and go Cupper Pro earn you bill credit.
      </p>
      <Link
        to="/app/circle"
        className="mt-4 inline-block font-mono text-[11px] font-medium uppercase tracking-[0.14em] underline"
        style={{ color: accent }}
      >
        OPEN MY CIRCLE →
      </Link>
    </div>
  );
}
const RoasterCircleTool: FC = () => <CircleEntry accent={ROASTER} />;
const ShopCircleTool: FC = () => <CircleEntry accent={SHOP} />;

export const MISC_TOOLS: Record<string, FC> = {
  "roaster-circle": RoasterCircleTool,
  "shop-circle": ShopCircleTool,
  "lot-verify": LotVerifyTool,
  "pos-integration": PosIntegrationTool,
  "seo-pages": SeoPagesTool,
  "marketing-studio": MarketingStudio,
};
