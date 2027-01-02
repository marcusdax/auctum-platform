/**
 * FOLIO 08 — THE EXCHANGE. `/app/market`
 * Four trading modes behind the Gate: verified lot listings, group buys,
 * cherry bulk buy, the Flavor Foundry 7-gate wizard — plus the Brave Few.
 * "Every listing needs a verified badge — the moat."
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PUBLIC_MARKET_TABS, signupHref } from "@/lib/gate";
import AppSurface, { Drawer, Modal } from "@/components/primitives/chrome";
import {
  BRAVE_FEW,
  TIER_COLOR,
  useMarketData,
  usePersona,
} from "@/components/primitives/data";
import type { GroupBuy, MarketLot } from "@/components/primitives/data";
import type { Lot, PersonaTier } from "@/lib/fallback-data";
import ReceiptLotCard from "@/components/ReceiptLotCard";
import TrustStrip from "@/components/TrustStrip";
import HashChainBlock from "@/components/HashChainBlock";
import WaxSeal from "@/components/WaxSeal";
import GhostButton from "@/components/GhostButton";
import { OrderCycles } from "@/components/oss/TradeOps";
import { SupplierRfqs, useListingQuote } from "@/components/oss/Commerce";
import { BuyerOrders, NetworkCatalog } from "@/components/business/BusinessSuite";
import { MemberMap } from "@/pages/MapPage";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { hasStoredSession } from "@/lib/openBox";
import { TIERS } from "@/lib/foundry";
import { LocationLink } from "@/components/map/Location";
import PayButton from "@/components/payments/PayButton";
import { CommunityCompositions } from "@/components/foundry/CommunityCompositions";
import { CustomLotPipeline, GroupSellBoard } from "@/components/foundry/CustomLots";
import CommissionsTab from "@/components/patron/Commissions";
import LotRequestBoard from "@/components/foundry/LotRequests";
import RelationshipsBoard from "@/components/foundry/Relationships";
import OpportunityBoard from "@/components/foundry/Opportunities";
import PayeeSetup from "@/components/foundry/PayeeSetup";
import LotJourneyPathMap from "@/components/map/LotJourneyPathMap";
import {
  DEMO_VESSEL_TARGETS,
  buildMaritimeProviderLinks,
  resolveLotShippingJourney,
} from "../../packages/domain/src/index.ts";

type TabKey = "lots" | "products" | "group" | "cherry" | "foundry" | "community" | "groupsell" | "requests" | "commissions" | "opportunities" | "partners" | "payouts" | "brave" | "rfq" | "orders" | "map";

const TABS: [TabKey, string][] = [
  ["lots", "LOTS"],
  ["products", "SHOP THE NETWORK"],
  ["group", "GROUP BUYS"],
  ["cherry", "CHERRY BULK"],
  ["foundry", "FLAVOR FOUNDRY"],
  ["community", "COMMUNITY COMPOSITIONS"],
  ["groupsell", "CUSTOM LOT SALES"],
  ["commissions", "COMMISSIONS"],
  ["requests", "LOT REQUESTS"],
  ["opportunities", "OPPORTUNITIES"],
  ["partners", "RELATIONSHIPS"],
  ["payouts", "GET PAID"],
  ["brave", "BRAVE FEW"],
  ["rfq", "BUYER REQUESTS"],
  ["orders", "MY ORDERS"],
  ["map", "MAP"],
];

type TabCategoryId = "buy" | "craft" | "network" | "account";

const TAB_CATEGORIES: readonly { id: TabCategoryId; label: string; keys: readonly TabKey[] }[] = [
  { id: "buy", label: "Buy & Source", keys: ["lots", "products", "group", "cherry"] },
  { id: "craft", label: "Craft & Custom", keys: ["foundry", "community", "groupsell", "commissions"] },
  { id: "network", label: "Requests & Network", keys: ["requests", "rfq", "opportunities", "partners"] },
  { id: "account", label: "Orders, Pay & Map", keys: ["orders", "payouts", "brave", "map"] },
];

/** adapt the page-local MarketLot to the shared ReceiptLotCard shape */
function toCardLot(l: MarketLot): Lot {
  return {
    id: l.id,
    lot_code: l.code,
    name: l.name,
    producer: l.producer,
    region: l.region,
    species: l.species,
    process: l.process,
    altitude: l.altitude,
    harvest_window: l.harvest,
    farmgate_per_lb: l.farmgate,
    cup_score: l.cup,
    hash: l.hash,
    prev_hash: l.prevHash,
  };
}

const verifiedCount = (l: MarketLot) => l.badges.filter((b) => b.status === "verified").length;
const isGated = (l: MarketLot) => verifiedCount(l) === 0;
const isFlagged = (l: MarketLot) => l.badges.some((b) => b.status === "flagged");

/* ---------------- Countdown — large mono, ticks every second ---------------- */

function Countdown({ deadline }: { deadline: string | null }) {
  const [target, setTarget] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    let interval = 0;
    const timeout = window.setTimeout(() => {
      setTarget(deadline ? new Date(`${deadline}T23:59:59Z`).getTime() : Date.now() + 2.6 * 86400_000);
      setNow(Date.now());
      interval = window.setInterval(() => setNow(Date.now()), 1000);
    }, 0);
    return () => {
      window.clearTimeout(timeout);
      if (interval) window.clearInterval(interval);
    };
  }, [deadline]);
  if (target === null || now === 0)
    return <span className="font-mono text-2xl font-semibold text-ink md:text-3xl">CLOSES IN —</span>;
  const diff = target - now;
  if (diff <= 0)
    return <span className="font-mono text-2xl font-semibold text-oxblood md:text-3xl">CLOSED — SETTLING</span>;
  const d = Math.floor(diff / 86400_000);
  const h = Math.floor((diff % 86400_000) / 3600_000);
  const m = Math.floor((diff % 3600_000) / 60_000);
  const s = Math.floor((diff % 3600_000) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="font-mono text-2xl font-semibold tabular-nums text-ink md:text-3xl">
      CLOSES IN {d}D {pad(h)}H {pad(m)}M {pad(s)}S
    </span>
  );
}

/* ---------------- Lot detail drawer (S2) ---------------- */

function LotDrawerBody({ lot, accent, onOffer }: { lot: MarketLot; accent: string; onOffer: () => void }) {
  const flagged = isFlagged(lot);
  const handle = lot.producer.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  return (
    <div>
      <TrustStrip badges={lot.badges} subjectId={`LOT ${lot.code}`} />
      <h3 className="mt-5 font-display text-3xl text-ink">{lot.producer}</h3>
      <p className="deck text-lg">
        <em>{lot.species}</em> — <LocationLink focus={{ kind: "lot", value: lot.id }}>{lot.region}</LocationLink>
      </p>

      {/* five badge evidence rows */}
      <ul className="mt-5 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {lot.badges.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    b.status === "verified"
                      ? "var(--status-verified)"
                      : b.status === "flagged"
                        ? "var(--status-flagged)"
                        : "var(--status-review)",
                }}
              />
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink">
                {b.badge_type} — {b.status.replace("_", " ")}
              </span>
              <span className="hidden truncate font-mono text-[10px] text-slate md:inline">{b.evidence}</span>
            </span>
            <span className="whitespace-nowrap font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-oxblood">
              OPEN EVIDENCE →
            </span>
          </li>
        ))}
      </ul>

      {/* lot ledger journey path map (zero-PII origin province + maritime corridor) */}
      {(() => {
        const journey = resolveLotShippingJourney(lot.code);
        const vesselTarget =
          DEMO_VESSEL_TARGETS.find((t) => t.containerId === journey.containerId) ?? DEMO_VESSEL_TARGETS[0];
        const links = buildMaritimeProviderLinks(vesselTarget);
        const mtLink = links.find((l) => l.providerKey === "marinetraffic");
        const shipsGoLink = links.find((l) => l.providerKey === "shipsgo");
        return (
          <div className="mt-6 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="caption">ORIGIN &amp; SHIPPING JOURNEY PATH</p>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                {mtLink && (
                  <a
                    href={mtLink.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="border border-[var(--hairline)] bg-fabric-deep px-2 py-0.5 uppercase tracking-[0.1em] text-[var(--c-steward)] hover:underline"
                  >
                    MARINETRAFFIC ↗
                  </a>
                )}
                {shipsGoLink && (
                  <a
                    href={shipsGoLink.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="border border-[var(--hairline)] bg-fabric-deep px-2 py-0.5 uppercase tracking-[0.1em] text-ink hover:underline"
                  >
                    SHIPSGO ({journey.iso6346}) ↗
                  </a>
                )}
              </div>
            </div>
            <LotJourneyPathMap lotCode={lot.code} accent={accent} />
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] bg-fabric-deep px-3 py-1.5 font-mono text-[10px] text-slate">
              <span>
                CONTAINER <strong className="text-ink">{journey.containerId}</strong> · MBL{" "}
                <strong className="text-ink">{journey.masterBl}</strong>
              </span>
              <span>
                VESSEL <strong className="text-ink">{journey.vesselName}</strong> (IMO {journey.imoNumber})
              </span>
            </div>
          </div>
        );
      })()}

      {/* hash chain */}
      <div className="mt-6">
        <p className="caption mb-2">LEDGER CHAIN</p>
        <HashChainBlock label={`LOT ${lot.code}`} hash={lot.hash} prevHash={lot.prevHash} chained />
        {lot.badges[1] && (
          <HashChainBlock
            label={`BADGE — ${lot.badges[1].badge_type.toUpperCase()}`}
            hash={lot.badges[1].hash}
            prevHash={lot.badges[1].prev_hash}
          />
        )}
      </div>

      {/* seller chip + farmgate */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-[var(--hairline)] p-4">
        <Link to={`/p/${handle}`} className="group flex items-center gap-3">
          <WaxSeal variant="light" size={36} spinning={false} />
          <span>
            <span className="block font-display text-lg text-ink group-hover:underline">{lot.producer}</span>
            <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
              SELLER PROFILE → /p/{handle}
            </span>
          </span>
        </Link>
        <span className="font-mono text-sm font-semibold text-ink">
          {lot.farmgate != null ? `FARMGATE $${lot.farmgate.toFixed(2)}/LB` : "FARMGATE IN TRIAL"}
        </span>
      </div>

      {flagged && (
        <p className="mt-3 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood">
          FLAGGED — THIS LOT CANNOT TRANSACT. REMEDY: RESOLVE THE FLAGGED BADGE AT SOURCE →
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={flagged}
          onClick={onOffer}
          className="ghost-btn disabled:cursor-not-allowed disabled:opacity-40"
          style={{ borderColor: accent, color: accent }}
        >
          <span>PLACE ORDER</span>
          <span className="ghost-arrow">→</span>
        </button>
        <GhostButton>ADD TO GROUP BUY</GhostButton>
        <GhostButton>FOLLOW SELLER</GhostButton>
        {/* social cupping — the deep link convenes a public table pre-tagged with this lot
            (certified-cupper gate applies at the destination); never a paid placement */}
        <GhostButton to={`/app/feed?tab=spaces&cup=${lot.id}`}>CUP THIS LOT</GhostButton>
      </div>

      <p className="caption mt-6">ORDER PIPELINE · PLACED → PAID → SEALED → SHIPPED → DELIVERED</p>
    </div>
  );
}

/* ---------------- Lots tab (S2) ---------------- */

const PROCESS_FILTERS = ["WASHED", "NATURAL", "HONEY", "EXPERIMENTAL"] as const;

function matchesProcess(lot: MarketLot, f: (typeof PROCESS_FILTERS)[number]): boolean {
  const p = lot.process.toLowerCase();
  if (f === "EXPERIMENTAL") return /anaerobic|inoculated|trial|protocol|sealed-tank/.test(p);
  return p.includes(f.toLowerCase());
}

function LotsTab({
  lots,
  accent,
  onOpenLot,
}: {
  lots: MarketLot[];
  accent: string;
  onOpenLot: (l: MarketLot) => void;
}) {
  const [processF, setProcessF] = useState<string | null>(null);
  const [cup84, setCup84] = useState(false);
  const [farmgateShown, setFarmgateShown] = useState(false);
  const [fiveBadges, setFiveBadges] = useState(false);

  const filtered = lots.filter((l) => {
    if (processF && !matchesProcess(l, processF as (typeof PROCESS_FILTERS)[number])) return false;
    if (cup84 && (l.cup == null || l.cup < 84)) return false;
    if (farmgateShown && l.farmgate == null) return false;
    if (fiveBadges && !(l.badges.length === 5 && l.badges.every((b) => b.status === "verified"))) return false;
    return true;
  });

  const chip = (active: boolean, label: string, onClick: () => void) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className="border px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors"
      style={{
        borderColor: active ? accent : "var(--hairline)",
        color: active ? accent : "var(--slate)",
        backgroundColor: active ? `color-mix(in srgb, ${accent} 8%, transparent)` : "transparent",
      }}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="caption mr-1">PROCESS:</span>
        {PROCESS_FILTERS.map((f) => chip(processF === f, f, () => setProcessF((v) => (v === f ? null : f))))}
        <span className="mx-2 h-4 w-px bg-[var(--hairline)]" />
        {chip(cup84, "CUP ≥ 84", () => setCup84((v) => !v))}
        {chip(farmgateShown, "FARMGATE SHOWN", () => setFarmgateShown((v) => !v))}
        {chip(fiveBadges, "5/5 BADGES", () => setFiveBadges((v) => !v))}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((lot, i) => {
          const gated = isGated(lot);
          return (
            <div
              key={lot.id}
              className="relative transition-all duration-500"
              style={{
                opacity: 1,
                transitionDelay: `${i * 80}ms`,
              }}
            >
              <div className={gated ? "pointer-events-none opacity-50 saturate-0" : ""}>
                <ReceiptLotCard lot={toCardLot(lot)} badges={lot.badges} onOpenLedger={() => onOpenLot(lot)} />
              </div>
              {gated ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 border border-[var(--status-review)] bg-[rgb(241_242_234/0.72)] p-4 text-center">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--status-review)" }}>
                    UNLISTED — NEEDS ≥1 VERIFIED BADGE
                  </p>
                  <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                    REMEDY — PUBLISH ORIGIN EVIDENCE → THE GATE OPENS
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label={`Open lot ${lot.code}`}
                  className="absolute inset-0"
                  onClick={() => onOpenLot(lot)}
                />
              )}
              {/* UNDER OFFER corner stamp */}
              {lot.code === "24-031" && (
                <span
                  className="pointer-events-none absolute right-3 top-12 border-2 border-[var(--oxblood)] px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-oxblood"
                  style={{ transform: "rotate(-3deg)" }}
                >
                  UNDER OFFER
                </span>
              )}
            </div>
          );
        })}
      </div>
      {filtered.length === 0 && (
        <p className="mt-6 font-mono text-xs uppercase tracking-[0.14em] text-slate">
          NO LOT PASSES THOSE FILTERS — THE GATE STILL HOLDS.
        </p>
      )}
    </div>
  );
}

/* ---------------- Group buys tab (S3) ---------------- */

function GroupBuysTab({
  groupBuys,
  lots,
  accent,
  extra,
  onCommit,
}: {
  groupBuys: GroupBuy[];
  lots: MarketLot[];
  accent: string;
  /** optimistic local commits: listingId → extra kg ledgered this session */
  extra: Record<string, number>;
  onCommit: (gb: GroupBuy) => void;
}) {
  return (
    <div>
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
        BUY TOGETHER, SETTLE SEPARATELY — COOPERATIVE PURCHASING FOR ROASTERS.
      </p>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {groupBuys.map((gb) => {
          const lot = lots.find((l) => l.id === gb.lotId) ?? null;
          const committed = gb.committed + (extra[gb.id] ?? 0);
          const pct = gb.target > 0 ? Math.min(100, (committed / gb.target) * 100) : 0;
          return (
            <article key={gb.id} className="border border-[var(--hairline)] bg-burlap-card">
              <div className="p-5 pb-0">
                <h3 className="font-display text-2xl leading-tight text-ink">{lot ? lot.name : gb.title}</h3>
                <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">{gb.title}</p>
              </div>
              <div className="mt-3">
                {lot ? (
                  <TrustStrip badges={lot.badges} subjectId={`LOT ${lot.code}`} />
                ) : (
                  <TrustStrip badges={[]} subjectId="POOL — PENDING LOT" />
                )}
              </div>
              <div className="p-5">
                {/* progress */}
                <div className="h-2.5 w-full bg-fabric-deep">
                  <div
                    className="h-full bg-[var(--sage)] transition-all duration-700"
                    style={{ width: `${pct}%`, transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
                  />
                </div>
                <p className="mt-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
                  {committed.toLocaleString()}/{gb.target.toLocaleString()} {gb.unit} COMMITTED
                  {extra[gb.id] ? (
                    <span className="text-[var(--status-verified)]"> · +{extra[gb.id].toLocaleString()} THIS SESSION ✓</span>
                  ) : null}
                </p>

                {/* countdown */}
                <div className="mt-4">
                  <Countdown deadline={gb.deadline} />
                </div>

                {/* committed buyers */}
                <div className="mt-4 flex items-center gap-2">
                  <span className="flex -space-x-1.5">
                    {Array.from({ length: Math.min(gb.buyers, 8) }).map((_, i) => (
                      <WaxSeal key={i} variant="light" size={18} spinning={false} />
                    ))}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                    {gb.buyers} ROASTERS
                  </span>
                </div>

                {/* tier-split table */}
                <table className="mt-4 w-full border-y border-[var(--hairline)]">
                  <tbody>
                    {gb.breaks.map(([band, price]) => (
                      <tr key={band} className="border-b border-dotted border-[var(--hairline)] last:border-b-0">
                        <td className="py-1.5 font-mono text-[11px] text-slate">{band}</td>
                        <td className="py-1.5 text-right font-mono text-[11px] font-semibold text-ink">
                          ${price.toFixed(2)}/{gb.unit === "KG" ? "KG" : "LB"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="mt-4">
                  <GhostButton accent={accent} onClick={() => onCommit(gb)}>
                    COMMIT VOLUME
                  </GhostButton>
                </div>

                <p className="caption mt-4">ORDER-CYCLE AGGREGATION</p>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Cherry bulk tab (S4) ---------------- */

function CherryBulkTab({ rows, lots, tier }: { rows: import("@/components/primitives/data").CherryRow[]; lots: MarketLot[]; tier: PersonaTier }) {
  const green = "var(--c-farmer)";
  return (
    <div>
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
        NEW REVENUE — SELL CHERRY BY THE KILO INTO VERIFIED PROCESSING LOTS.
      </p>
      <ul className="mt-6 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {rows.map((r, i) => {
          const lot = lots.find((l) => l.id === r.lotId) ?? null;
          return (
            <li
              key={r.id}
              className="flex flex-col gap-3 py-5 transition-all duration-500 md:flex-row md:items-center md:gap-6"
              style={{ transitionDelay: `${i * 80}ms` }}
            >
              <span className="h-2 w-2 shrink-0" style={{ backgroundColor: green }} aria-hidden="true" />
              <div className="min-w-0 md:w-64">
                <p className="font-display text-xl leading-tight text-ink">{r.name}</p>
                {lot && (
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                    FEEDS LOT {lot.code} — {verifiedCount(lot)}/5 BADGES VERIFIED
                  </p>
                )}
              </div>
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-slate md:flex-1">
                BUYING CHERRY ·{" "}
                <span
                  className={r.cutoffSoon ? "font-semibold underline decoration-2 underline-offset-2" : ""}
                  style={{ color: r.cutoffSoon ? "var(--status-review)" : undefined }}
                >
                  {r.brixMin == null ? "BRIX: ASK THE SELLER" : `${r.brixMin}° BRIX MIN`}
                </span>{" "}
                · ${r.pricePerKg.toFixed(2)}/KG · {r.window}
              </p>
              {/* farmers sell into the intake (a cherry listing, pre-filled); buyers post what they need */}
              {tier === "farmer" ? (
                <GhostButton accent={green} className="!px-4 !py-2"
                  to={`/app/biz?tier=farmer&tool=farm-products&kind=cherry&name=${encodeURIComponent(`Cherry for ${r.name} (${r.brixMin == null ? "sugar level to agree" : `${r.brixMin}° Brix+`})`)}`}>
                  OFFER CHERRY
                </GhostButton>
              ) : (
                <GhostButton accent={green} className="!px-4 !py-2" to={`/app/market?tier=${tier}&tab=rfq`}>
                  REQUEST CHERRY
                </GhostButton>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        CHERRY PRICES RENDER FROM THE PROCESSING LOT'S LEDGER — COLLECTOR MARGIN ≤20%.
      </p>
    </div>
  );
}

/* ---------------- Commit volume modal ---------------- */

function CommitModal({
  gb,
  committedNow,
  accent,
  onCommitted,
  onClose,
}: {
  gb: GroupBuy;
  /** committed kg including this session's optimistic entries */
  committedNow: number;
  accent: string;
  onCommitted: (listingId: string, kg: number) => void;
  onClose: () => void;
}) {
  const MIN_KG = 10;
  const remaining = Math.max(0, gb.target - committedNow);
  const [qty, setQty] = useState(() => Math.max(MIN_KG, Math.min(60, remaining || MIN_KG)));
  const [phase, setPhase] = useState<"form" | "busy" | "done">("form");
  const [localOnly, setLocalOnly] = useState(false);

  const reason =
    qty < MIN_KG
      ? `MIN COMMIT ${MIN_KG} ${gb.unit} — BELOW THE ORDER-CYCLE LINE`
      : qty > remaining
        ? `OVERSHOOTS THE REMAINING TARGET — ${remaining.toLocaleString()} ${gb.unit} LEFT`
        : null;

  const price = useMemo(() => {
    // breaks are ascending bands like "1–99 KG" — pick the last band whose lower bound ≤ qty
    let best = gb.breaks[0]?.[1] ?? gb.pricePerUnit;
    for (const [band, p] of gb.breaks) {
      const lower = parseFloat(band);
      if (qty >= lower) best = p;
    }
    return best;
  }, [qty, gb]);

  const submit = async () => {
    if (reason || phase !== "form") return;
    setPhase("busy");
    let local = false;
    try {
      // signed in + an open order cycle carries this listing → a member commitment (charged on finalize)
      const { data: auth } = await supabase.auth.getUser();
      const now = new Date().toISOString();
      const { data: open } = auth.user
        ? await supabase.from("order_cycles").select("id").contains("listing_ids", [gb.id]).in("status", ["upcoming", "open"]).lte("opens_at", now).gte("closes_at", now).limit(1)
        : { data: null };
      const { error } = open?.length
        ? await supabase.rpc("cycle_commit", { p_cycle: open[0].id, p_listing: gb.id, p_kg: qty })
        : await supabase.from("group_buy_commits").insert({ listing_id: gb.id, buyer_id: null, quantity_kg: qty });
      if (error) local = true;
    } catch {
      local = true;
    }
    // optimistic render either way — the bar moves now
    onCommitted(gb.id, qty);
    setLocalOnly(local);
    setPhase("done");
  };

  return (
    <Modal open onClose={onClose} label="Commit volume">
      {phase === "done" ? (
        <div className="flex flex-col items-center text-center">
          <WaxSeal variant="light" size={64} />
          <h3 className="statement mt-4 text-2xl text-ink">Commitment ledgered.</h3>
          <p className="mt-2 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink">
            COMMITMENT LEDGERED — № {String(gb.buyers + 1).padStart(3, "0")}
          </p>
          <p className="mt-2 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate">
            {qty.toLocaleString()} {gb.unit} @ ${price.toFixed(2)}/{gb.unit === "KG" ? "KG" : "LB"} · TOTAL $
            {(qty * price).toLocaleString(undefined, { maximumFractionDigits: 0 })} · THE BAR HAS MOVED.
          </p>
          {localOnly && (
            <p className="mt-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--status-review)]">
              LOCAL ONLY — WILL SYNC
            </p>
          )}
          <div className="mt-5">
            <GhostButton accent={accent} onClick={onClose}>
              DONE
            </GhostButton>
          </div>
        </div>
      ) : (
        <>
          <p className="kicker">COMMIT VOLUME</p>
          <h3 className="statement mt-3 text-2xl text-ink">{gb.title}</h3>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            {committedNow.toLocaleString()}/{gb.target.toLocaleString()} {gb.unit} COMMITTED ·{" "}
            {remaining.toLocaleString()} {gb.unit} TO CLOSE THE CYCLE
          </p>
          <div className="mt-4 flex items-center gap-3">
            <input
              type="number"
              min={MIN_KG}
              max={remaining}
              value={qty}
              onChange={(e) => setQty(Math.max(0, parseInt(e.target.value || "0", 10)))}
              className="w-28 border border-[var(--hairline)] bg-burlap-input px-3 py-2 font-mono text-lg text-ink focus:outline-none"
            />
            <span className="font-mono text-xs uppercase tracking-[0.14em] text-slate">{gb.unit}</span>
          </div>
          {reason && (
            <p className="mt-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood">{reason}</p>
          )}
          {/* live price-break tiers */}
          <table className="mt-4 w-full border-y border-[var(--hairline)]">
            <tbody>
              {gb.breaks.map(([band, p]) => {
                const active = p === price;
                return (
                  <tr
                    key={band}
                    className="border-b border-dotted border-[var(--hairline)] last:border-b-0"
                    style={{ backgroundColor: active ? "var(--parchment-deep)" : "transparent" }}
                  >
                    <td className="py-1.5 font-mono text-[11px] text-slate">
                      {active ? "→ " : ""}
                      {band}
                    </td>
                    <td className="py-1.5 text-right font-mono text-[11px] font-semibold text-ink">
                      ${p.toFixed(2)}/{gb.unit === "KG" ? "KG" : "LB"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-4 font-mono text-sm text-ink transition-opacity duration-150" key={price}>
            PRICE BREAK → <span className="font-semibold">${price.toFixed(2)}</span>/{gb.unit === "KG" ? "KG" : "LB"} ·
            TOTAL <span className="font-semibold">${(qty * price).toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
          </p>
          <div className="mt-6 flex gap-3">
            <button
              type="button"
              disabled={!!reason || phase === "busy"}
              onClick={submit}
              className="ghost-btn disabled:cursor-not-allowed disabled:opacity-40"
              style={{ borderColor: accent, color: accent }}
            >
              <span>{phase === "busy" ? "LEDGERING…" : "COMMIT"}</span>
              <span className="ghost-arrow">→</span>
            </button>
            <GhostButton onClick={onClose}>CANCEL</GhostButton>
          </div>
          <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
            SELLERS PAY A SMALL MARKETPLACE FEE ON SETTLED CARD TRADE · FLOOR PAYMENTS ARE SEPARATE AND NEVER DEDUCTED.
          </p>
        </>
      )}
    </Modal>
  );
}

/* ---------------- Place order modal (lot drawer) ---------------- */

function PlaceOrderModal({ lot, accent, onClose }: { lot: MarketLot; accent: string; onClose: () => void }) {
  const [qty, setQty] = useState(60);
  // Medusa price lists: the database prices the order for this buyer; this is its quote
  const quote = useListingQuote(lot.listingId ?? null, qty);
  const listPrice = lot.pricePerKg ?? (lot.farmgate != null ? lot.farmgate * 2.20462 : 0);
  const [charged, setCharged] = useState<number | null>(null);
  const unitPrice = charged ?? quote?.unitPerKg ?? listPrice;
  const [phase, setPhase] = useState<"form" | "busy" | "done">("form");
  const [orderNo, setOrderNo] = useState<string | null>(null);
  const [placedAt, setPlacedAt] = useState<string | null>(null);
  const [localOnly, setLocalOnly] = useState(false);
  const { user } = useAuth();

  const reason =
    !user
      ? "SIGN IN TO PLACE AN ORDER — IT IS WRITTEN TO YOUR ACCOUNT AND CAN BE PAID ONLINE"
      : qty < 1
      ? "MIN ORDER 1 KG — THE LEDGER WRITES IN KILOS"
      : lot.quantityKg != null && qty > lot.quantityKg
        ? `OVERSHOOTS AVAILABLE — ${lot.quantityKg.toLocaleString()} KG ON THE BOOK`
        : unitPrice <= 0
          ? "NO ASK PRICE IN THE LEDGER — THE LOT CANNOT TRANSACT YET"
          : null;

  const submit = async () => {
    if (reason || phase !== "form") return;
    setPhase("busy");
    const at = new Date().toISOString();
    let local = false;
    let id: string | null = null;
    try {
      const { data, error } = await supabase
        .from("orders")
        .insert({
          buyer_id: null,
          listing_id: lot.listingId,
          quantity_kg: qty,
          unit_price: Math.round(unitPrice * 100) / 100,
          status: "placed",
          handoff_log: [{ stage: "placed", at }],
        })
        .select("id, unit_price")
        .single();
      if (error) local = true;
      else {
        id = (data as { id: string } | null)?.id ?? null;
        // what the database actually charged
        if ((data as { unit_price: number } | null)?.unit_price != null) setCharged(Number((data as { unit_price: number }).unit_price));
      }
    } catch {
      local = true;
    }
    setOrderNo(id ?? `LOCAL-${Date.now().toString(36).toUpperCase().slice(-6)}`);
    setPlacedAt(at);
    setLocalOnly(local);
    setPhase("done");
  };

  return (
    <Modal open onClose={onClose} label="Place order">
      {phase === "done" ? (
        <div className="flex flex-col items-center text-center">
          <WaxSeal variant="light" size={64} />
          <h3 className="statement mt-4 text-2xl text-ink">Order placed.</h3>
          <p className="mt-2 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink">
            ORDER PLACED — № {orderNo}
          </p>
          <div className="mt-4 w-full border-y border-[var(--hairline)] py-3 text-left">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              {qty.toLocaleString()} KG @ ${unitPrice.toFixed(2)}/KG · TOTAL $
              {(qty * unitPrice).toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </p>
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
              HANDOFF LOG · 01 — PLACED — {placedAt}
            </p>
          </div>
          {localOnly && (
            <p className="mt-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--status-review)]">
              LOCAL ONLY — WILL SYNC
            </p>
          )}
          {!localOnly && orderNo && /^[0-9a-f-]{36}$/.test(orderNo) && (
            <div className="mt-4">
              <PayButton kind="order" refId={orderNo} accent={accent} />
            </div>
          )}
          <div className="mt-5">
            <GhostButton accent={accent} onClick={onClose}>
              DONE
            </GhostButton>
          </div>
        </div>
      ) : (
        <>
          <p className="kicker">PLACE ORDER</p>
          <h3 className="statement mt-3 text-2xl text-ink">
            {lot.name} — LOT {lot.code}
          </h3>
          <div className="mt-4 flex items-center gap-3">
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(Math.max(0, parseInt(e.target.value || "0", 10)))}
              className="w-28 border border-[var(--hairline)] bg-burlap-input px-3 py-2 font-mono text-lg text-ink focus:outline-none"
            />
            <span className="font-mono text-xs uppercase tracking-[0.14em] text-slate">KG</span>
          </div>
          {reason && (
            <p className="mt-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood">{reason}</p>
          )}
          {quote && quote.discountPct > 0 && (
            <p className="mt-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--status-verified)" }}>
              {quote.priceList} · {quote.group?.toUpperCase()} −{quote.discountPct}% · LIST ${Number(quote.basePerKg).toFixed(2)}/KG
            </p>
          )}
          <p className="mt-4 font-mono text-sm text-ink">
            UNIT PRICE <span className="font-semibold">${unitPrice.toFixed(2)}/KG</span> · TOTAL{" "}
            <span className="font-semibold">
              ${(qty * unitPrice).toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </p>
          <div className="mt-6 flex gap-3">
            <button
              type="button"
              disabled={!!reason || phase === "busy"}
              onClick={submit}
              className="ghost-btn disabled:cursor-not-allowed disabled:opacity-40"
              style={{ borderColor: accent, color: accent }}
            >
              <span>{phase === "busy" ? "WRITING…" : "PLACE ORDER"}</span>
              <span className="ghost-arrow">→</span>
            </button>
            <GhostButton onClick={onClose}>CANCEL</GhostButton>
            {!user && <GhostButton to={`/account?next=${encodeURIComponent(window.location.pathname + window.location.search)}`} accent={accent}>SIGN IN</GhostButton>}
          </div>
          <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
            THE ORDER ENTERS THE PIPELINE AS A LEDGER ENTRY — STATUS PLACED, FIRST HANDOFF WRITTEN.
          </p>
        </>
      )}
    </Modal>
  );
}

/* ---------------- Flavor Foundry — 7-gate wizard (S5) ---------------- */

const GATES = ["01 TARGET", "02 BASE", "03 MIX", "04 SIMULATE", "05 LOCK & NAME", "06 RFQ", "07 VERIFY"] as const;

const TARGET_ATTRS = [
  ["florality", "FLORALITY"],
  ["sweetness", "SWEETNESS"],
  ["acidity", "ACIDITY"],
  ["body", "BODY"],
  ["fruit", "FRUIT"],
] as const;

interface FoundryState {
  gate: number;
  targets: Record<(typeof TARGET_ATTRS)[number][0], number>;
  baseIds: string[];
  mix: Record<string, number>;
  name: string;
  protocolId: string | null;
}

function FoundryWizard({ lots, accent, onClose }: { lots: MarketLot[]; accent: string; onClose: () => void }) {
  const eligible = lots.filter((l) => !isGated(l));
  const [st, setSt] = useState<FoundryState>({
    gate: 0,
    targets: { florality: 7, sweetness: 8, acidity: 6, body: 7, fruit: 8 },
    baseIds: eligible.slice(0, 2).map((l) => l.id),
    mix: {},
    name: "",
    protocolId: null,
  });

  useEffect(() => {
    setSt((s) => ({ ...s, baseIds: eligible.slice(0, 2).map((l) => l.id) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lots.length]);

  const selected = eligible.filter((l) => st.baseIds.includes(l.id));
  const mixTotal = selected.reduce((sum, l) => sum + (st.mix[l.id] ?? Math.floor(100 / Math.max(1, selected.length))), 0);
  const cupPool = selected.map((l) => l.cup).filter((c): c is number => c != null);
  const predicted = cupPool.length ? cupPool.reduce((a, b) => a + b, 0) / cupPool.length : 82;
  const bandLo = Math.max(70, Math.round((predicted - 1.5) * 100) / 100);
  const bandHi = Math.min(100, Math.round((predicted + 1.5) * 100) / 100);

  const advance = () => {
    if (st.gate === 4 && !st.protocolId) {
      const id = `FF-${Date.now().toString(36).toUpperCase().slice(-6)}`;
      setSt((s) => ({ ...s, gate: s.gate + 1, protocolId: id }));
      return;
    }
    setSt((s) => ({ ...s, gate: Math.min(GATES.length - 1, s.gate + 1) }));
  };

  return (
    <div className="bg-fabric-parchment fixed inset-0 z-[70] overflow-y-auto">
      <header className="bg-fabric-parchment sticky top-0 z-10 border-b border-[var(--hairline)]">
        <div className="flex h-12 items-center justify-between px-4 md:px-8">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em]" style={{ color: accent }}>
            FLAVOR FOUNDRY — CUSTOM LOT
          </span>
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-slate hover:text-ink"
          >
            CLOSE ✕
          </button>
        </div>
        {/* gate rail */}
        <div tabIndex={0} className="flex overflow-x-auto border-t border-[var(--hairline)]">
          {GATES.map((g, i) => (
            <button
              key={g}
              type="button"
              onClick={() => i <= st.gate && setSt((s) => ({ ...s, gate: i }))}
              className={`flex-1 whitespace-nowrap border-r border-[var(--hairline)] px-3 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.12em] last:border-r-0 ${
                i === st.gate ? "animate-pulse" : ""
              }`}
              style={{
                color: i < st.gate ? accent : i === st.gate ? "var(--ink)" : "var(--slate)",
                backgroundColor:
                  i < st.gate ? `color-mix(in srgb, ${accent} 10%, transparent)` : "transparent",
                cursor: i <= st.gate ? "pointer" : "default",
              }}
            >
              {i < st.gate ? "✓ " : ""}
              {g}
            </button>
          ))}
        </div>
      </header>

      <div className="mx-auto max-w-[860px] px-4 py-10 md:px-8" key={st.gate}>
        {/* 01 TARGET */}
        {st.gate === 0 && (
          <section>
            <h3 className="font-display text-3xl text-ink">Target the cup.</h3>
            <p className="deck mt-1 text-lg">Mono sliders, honest numbers — the Foundry tunes to evidence.</p>
            <div className="mt-8 space-y-5">
              {TARGET_ATTRS.map(([key, label]) => (
                <div key={key} className="flex items-center gap-4">
                  <span className="w-28 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
                    {label}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={st.targets[key]}
                    onChange={(e) =>
                      setSt((s) => ({ ...s, targets: { ...s.targets, [key]: parseInt(e.target.value, 10) } }))
                    }
                    className="flex-1 accent-[var(--ink)]"
                  />
                  <span className="w-8 text-right font-mono text-sm font-semibold text-ink">{st.targets[key]}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 02 BASE */}
        {st.gate === 1 && (
          <section>
            <h3 className="font-display text-3xl text-ink">Pick base lots.</h3>
            <p className="deck mt-1 text-lg">Verified inventory only — the Gate applies here too.</p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {eligible.map((l) => {
                const on = st.baseIds.includes(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() =>
                      setSt((s) => ({
                        ...s,
                        baseIds: on ? s.baseIds.filter((x) => x !== l.id) : [...s.baseIds, l.id],
                      }))
                    }
                    className="border p-4 text-left transition-colors"
                    style={{
                      borderColor: on ? accent : "var(--hairline)",
                      backgroundColor: on ? `color-mix(in srgb, ${accent} 8%, transparent)` : "transparent",
                    }}
                  >
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                      LOT {l.code} · {verifiedCount(l)}/5 BADGES
                    </p>
                    <p className="mt-1 font-display text-xl text-ink">{l.name}</p>
                    <p className="font-mono text-[11px] text-slate">
                      {l.process} · CUP {l.cup ?? "—"}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 03 MIX */}
        {st.gate === 2 && (
          <section>
            <h3 className="font-display text-3xl text-ink">Set the blend.</h3>
            <p className="deck mt-1 text-lg">Ratios in mono — they must sum to 100.</p>
            <div className="mt-8 space-y-4">
              {selected.map((l) => {
                const val = st.mix[l.id] ?? Math.floor(100 / Math.max(1, selected.length));
                return (
                  <div key={l.id} className="flex items-center gap-4 border border-[var(--hairline)] p-3">
                    <span className="min-w-0 flex-1 truncate font-display text-lg text-ink">{l.name}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={val}
                      onChange={(e) =>
                        setSt((s) => ({
                          ...s,
                          mix: { ...s.mix, [l.id]: Math.max(0, Math.min(100, parseInt(e.target.value || "0", 10))) },
                        }))
                      }
                      className="w-20 border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-right font-mono text-sm text-ink focus:outline-none"
                    />
                    <span className="font-mono text-xs text-slate">%</span>
                  </div>
                );
              })}
            </div>
            <p
              className="mt-4 font-mono text-xs uppercase tracking-[0.14em]"
              style={{ color: mixTotal === 100 ? "var(--status-verified)" : "var(--status-review)" }}
            >
              TOTAL {mixTotal}% {mixTotal === 100 ? "✓ BALANCED" : "— MUST EQUAL 100"}
            </p>
          </section>
        )}

        {/* 04 SIMULATE */}
        {st.gate === 3 && (
          <section>
            <h3 className="font-display text-3xl text-ink">Simulation — honest bands.</h3>
            <div className="mt-8 border border-[var(--hairline)] p-6">
              <p className="caption">PREDICTED CUP</p>
              <div className="relative mt-4 h-8 w-full bg-fabric-deep">
                {/* confidence band grows from a center line */}
                <div
                  className="absolute inset-y-0 left-1/2 bg-[var(--sage)] transition-all duration-700"
                  style={{
                    width: `${((bandHi - bandLo) / 20) * 100}%`,
                    transform: "translateX(-50%)",
                    transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
                  }}
                />
                <div className="absolute inset-y-0 left-1/2 w-px bg-fabric-ink" />
              </div>
              <p className="mt-3 font-mono text-xl font-semibold text-ink">
                PREDICTED CUP {bandLo}–{bandHi}
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                CONFIDENCE: HONEST BAND — SEE ASSUMPTIONS
              </p>
              <ul className="mt-4 space-y-1 border-t border-[var(--hairline)] pt-3">
                {[
                  `BASE POOL: ${selected.length} LOT(S), PANEL MEAN ${predicted.toFixed(2)}`,
                  "BAND WIDTH ±1.5 — PANEL VARIANCE DOCTRINE",
                  "FERMENTATION DEVIATION NOT YET MODELED — DISCLOSE AT LOCK",
                ].map((a) => (
                  <li key={a} className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
                    · {a}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* 05 LOCK & NAME */}
        {st.gate === 4 && (
          <section>
            <h3 className="font-display text-3xl text-ink">Lock &amp; name the lot.</h3>
            <input
              value={st.name}
              onChange={(e) => setSt((s) => ({ ...s, name: e.target.value }))}
              placeholder="NAME THE LOT — E.G. LUNA LÁCTEA II"
              className="mt-8 w-full border border-[var(--hairline)] bg-burlap-input px-4 py-3 font-display text-2xl text-ink placeholder:text-slate focus:outline-none"
            />
            {st.protocolId ? (
              <p className="mt-4 font-mono text-sm text-ink">
                PROTOCOL ID ASSIGNED — <span className="font-semibold">{st.protocolId}</span>
              </p>
            ) : (
              <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
                A PROTOCOL ID IS ASSIGNED WHEN YOU ADVANCE — THE LEDGER NAMES THINGS ONCE.
              </p>
            )}
          </section>
        )}

        {/* 06 RFQ */}
        {st.gate === 5 && (
          <section>
            <h3 className="font-display text-3xl text-ink">Request for quote.</h3>
            <p className="deck mt-1 text-lg">Processors bid against the locked protocol.</p>
            <table className="mt-8 w-full border-y border-[var(--hairline)]">
              <tbody>
                {[
                  ["DESIGN & PROTOCOL FEE", "$900 PER LOT — 50% CREDITABLE TO A LATER LOT"],
                  ["LEDGER & ESCROW FEE", "1.5% OF THE FARMER OSP, ON TOP"],
                  ["FARMER OSP", "SET BY THE ROASTER, PAID TO THE FARM IN FULL · FLOOR $6.62/KG"],
                  ["MOQ — HOUSE", `${TIERS.HOUSE.moqKg} KG`],
                  ["MOQ — SEMI", `${TIERS.SEMI.moqKg} KG`],
                  ["MOQ — DE NOVO", `${TIERS["DE NOVO"].moqKg} KG`],
                  ["TAKE RATE", "SELLER-PAID, ON SETTLED CARD TRADE · NEVER ADVERTISING"],
                ].map(([k, v]) => (
                  <tr key={k} className="border-b border-dotted border-[var(--hairline)] last:border-b-0">
                    <td className="py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-slate">{k}</td>
                    <td className="py-2.5 text-right font-mono text-[11px] font-semibold text-ink">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* 07 VERIFY */}
        {st.gate === 6 && (
          <section>
            <h3 className="font-display text-3xl text-ink">The badge plan.</h3>
            <p className="deck mt-1 text-lg">What this lot will earn — and how.</p>
            <ul className="mt-8 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
              {[
                ["ORIGIN", "GPS fix + harvest log from the base farms"],
                ["PROCESS", "The locked protocol + temperature log, published either way"],
                ["QUALITY", "Panel of 3 cuppers, unrounded score"],
                ["LOGISTICS", "Photo + timestamp at every handoff"],
                ["STORY", "Roaster-to-shelf narrative, signed"],
              ].map(([b, how]) => (
                <li key={b} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
                    {b} — PLANNED
                  </span>
                  <span className="text-right font-mono text-[10px] uppercase tracking-[0.1em] text-slate">{how}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* nav */}
        <div className="mt-10 flex items-center justify-between border-t border-[var(--hairline)] pt-6">
          <button
            type="button"
            disabled={st.gate === 0}
            onClick={() => setSt((s) => ({ ...s, gate: Math.max(0, s.gate - 1) }))}
            className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-slate hover:text-ink disabled:opacity-30"
          >
            ← BACK
          </button>
          {st.gate < GATES.length - 1 ? (
            <GhostButton accent={accent} onClick={advance}>
              NEXT GATE
            </GhostButton>
          ) : (
            <GhostButton accent={accent} onClick={onClose}>
              SUBMIT RFQ
            </GhostButton>
          )}
        </div>

        <p className="mt-8 border-t border-[var(--hairline)] pt-4 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood">
          CONFIDENCE BANDS ARE HONEST — THE FOUNDRY NEVER PROMISES A CUP SCORE IT CANNOT PROVE.
        </p>
      </div>
    </div>
  );
}

/* ---------------- Brave Few tab (S6) ---------------- */

function BraveFewTab({ lots, onOpenLot }: { lots: MarketLot[]; onOpenLot: (l: MarketLot) => void }) {
  const resolve = (code: string): MarketLot | null =>
    lots.find((l) => l.code === code || l.code.endsWith(code) || code.endsWith(l.code)) ?? lots[0] ?? null;

  return (
    <div>
      <p className="kicker">HONOR ROLL</p>
      <h3 className="statement mt-4 text-[32px] text-ink">They paid above the floor — with receipts.</h3>
      <ul className="mt-8 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {BRAVE_FEW.map((e, i) => (
          <li
            key={e.rank}
            className="flex flex-wrap items-center gap-4 py-4 pl-4 transition-all duration-500"
            style={{
              borderLeft: e.rank === 1 ? "3px solid var(--gold)" : "3px solid transparent",
              transitionDelay: `${i * 100}ms`,
            }}
          >
            <span
              className="w-8 font-mono text-sm font-semibold"
              style={{ color: e.rank === 1 ? "var(--gold)" : "var(--slate)" }}
            >
              {String(e.rank).padStart(2, "0")}
            </span>
            {e.rank === 1 && <WaxSeal variant="gold" size={30} />}
            <span className="font-display text-xl text-ink md:text-2xl">{e.buyer}</span>
            <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-slate md:text-[11px]">
              PAID ${e.paidPerLb.toFixed(2)}/LB vs FLOOR $3.00 · LOT {e.lotCode}
            </span>
            <button
              type="button"
              onClick={() => {
                const lot = resolve(e.lotCode);
                if (lot) onOpenLot(lot);
              }}
              className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-oxblood"
            >
              VERIFIED RECEIPT →
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
        RANK IS WRITTEN BY EVIDENCE, NOT BOUGHT. AUCTUM NEVER SELLS PLACEMENT.
      </p>
    </div>
  );
}

/* ---------------- Foundry entry panel (S5) ---------------- */

function FoundryEntry({ accent, onOpen }: { accent: string; onOpen: () => void }) {
  return (
    <div className="grid gap-6 md:grid-cols-2 md:items-center">
      <div>
        <p className="kicker">FLAVOR FOUNDRY · PRIVATE COMMISSIONS</p>
        <h3 className="statement mt-4 text-[32px] text-ink">Commission a fermentation.</h3>
        <p className="mt-4 max-w-md text-slate">
          Design the cup, name the farm and the process, and have the lot fermented to your protocol, judged by an independent cupper and written to the ledger from first reading to last. Farmers pay nothing.
        </p>
        <p className="mt-4 font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-slate">
          {`MINIMUMS · HOUSE ${TIERS.HOUSE.moqKg} · SEMI ${TIERS.SEMI.moqKg} · DE NOVO ${TIERS["DE NOVO"].moqKg} KG`} · $900 DESIGN &amp; PROTOCOL FEE · 1.5% LEDGER &amp; ESCROW FEE
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <GhostButton accent={accent} onClick={onOpen}>
            BEGIN A COMMISSION
          </GhostButton>
          <Link to="/foundry" className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate underline">READ THE OVERVIEW</Link>
        </div>
      </div>
      <figure className="border border-[var(--ink)] bg-burlap-card p-3">
        <img src="/plate-drying-beds.png" alt="Raised drying beds of washed parchment coffee" className="aspect-[3/2] w-full object-cover" />
        <figcaption className="caption mt-2 border-t border-[var(--hairline)] pt-2">
          PLATE — RAISED BEDS, SHADE CLOTH · EVERY COMMISSION STARTS AT THE FARM
        </figcaption>
      </figure>
    </div>
  );
}

/* ================================================================== */
/* Main page                                                           */
/* ================================================================== */

export default function Market() {
  const [tier, setTier] = usePersona();
  const accent = TIER_COLOR[tier];
  const market = useMarketData();
  // Cherry Bulk is the farmer-default mode (?tier=farmer) — set on load and on persona switch
  const [tab, setTab] = useState<TabKey>(
    typeof window !== "undefined" && window.location.hash === "#brave-few"
      ? "brave"
      : typeof window !== "undefined" && TABS.some(([k]) => k === new URLSearchParams(window.location.search).get("tab"))
        ? (new URLSearchParams(window.location.search).get("tab") as TabKey)
        : tier === "farmer" && typeof window !== "undefined" && hasStoredSession(window.localStorage)
        ? "cherry" // a signed-in farmer's default; a first-time visitor starts on LOTS
        : tier === "patron" && typeof window !== "undefined" && hasStoredSession(window.localStorage)
        ? "commissions" // a Patron's workspace
        : "lots",
  );
  const [prevTier, setPrevTier] = useState(tier);
  if (prevTier !== tier) {
    setPrevTier(tier);
    // a deep link (?tab=…) is never overridden by the persona resolving after sign-in
    if (tier === "farmer" && hasStoredSession(window.localStorage) && !new URLSearchParams(window.location.search).get("tab")) setTab("cherry");
    if (tier === "patron" && hasStoredSession(window.localStorage) && !new URLSearchParams(window.location.search).get("tab")) setTab("commissions");
  }
  const [openLot, setOpenLot] = useState<MarketLot | null>(null);
  const [orderLot, setOrderLot] = useState<MarketLot | null>(null);
  const [commitGb, setCommitGb] = useState<GroupBuy | null>(null);
  const [foundryOpen, setFoundryOpen] = useState(false);
  /** optimistic local commits: listingId → extra kg ledgered this session */
  const [extraCommits, setExtraCommits] = useState<Record<string, number>>({});

  const allBadged = market.lots.every((l) => !isGated(l));
  const { user, loading: authLoading } = useAuth();
  const anon = !authLoading && !user;
  const navigate = useNavigate();
  // COMMISSIONS is the Patron workspace and the roaster's inbox for it; no one else needs the tab
  const commissionsTab = tier === "patron" || tier === "roaster";
  const visibleTabs = anon ? TABS.filter(([k]) => (PUBLIC_MARKET_TABS as readonly string[]).includes(k)) : TABS.filter(([k]) => k !== "commissions" || commissionsTab);
  if (anon && !visibleTabs.some(([k]) => k === tab)) setTab("lots");
  const onCommit = anon ? () => navigate(signupHref("/market")) : setCommitGb;

  return (
    <AppSurface folio="08" section="THE EXCHANGE" pillar="market" tier={tier} onTier={setTier}>
      {/* S1 — header + the Gate */}
      <header>
        <p className="kicker" style={{ color: accent }}>
          MARKET — THE EXCHANGE
        </p>
        <hr className="rule mt-4" />
        <h1 className="statement mt-8 text-[40px] leading-tight text-ink">Buy with proof. Sell with story.</h1>

        {/* the Gate banner — oxblood-framed, persistent */}
        <div
          className="mt-8 border border-[var(--oxblood)] p-4"
          style={{ animation: "gateDraw 0.8s cubic-bezier(0.22,1,0.36,1)" }}
        >
          <style>{`@keyframes gateDraw { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }`}</style>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[10px] font-medium uppercase leading-relaxed tracking-[0.12em] text-oxblood md:text-[11px]">
              THE GATE — EVERY LISTING NEEDS ≥1 VERIFIED BADGE TO ACTIVATE. UNVERIFIED LOTS CANNOT BE LISTED. FLAGGED
              LOTS CANNOT TRANSACT. THIS IS THE MOAT.
            </p>
            <p className="whitespace-nowrap font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">
              LISTINGS LIVE — {market.listingCount} · {allBadged ? "ALL BADGED ✓" : "GATE ENFORCED"}
            </p>
          </div>
        </div>

        {/* two-tier category navigation (Option A) — sticky, zero horizontal scrolling */}
        {(() => {
          const visibleMap = new Map<TabKey, string>(visibleTabs);
          const visibleCategories = TAB_CATEGORIES.map((cat) => ({
            ...cat,
            tabs: cat.keys
              .filter((k) => visibleMap.has(k))
              .map((k): [TabKey, string] => [k, visibleMap.get(k)!]),
          })).filter((cat) => cat.tabs.length > 0);
          const activeCategory =
            visibleCategories.find((cat) => cat.tabs.some(([k]) => k === tab)) ?? visibleCategories[0];

          return (
            <div className="sticky top-0 z-30 mt-8 border border-[var(--hairline)] bg-burlap-card">
              {/* Row 1: 4 Category Tabs */}
              <div
                role="navigation"
                aria-label="Market categories"
                className="grid grid-cols-2 border-b border-[var(--hairline)] sm:grid-cols-4"
              >
                {visibleCategories.map((cat) => {
                  const isActiveCat = cat.id === activeCategory?.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={isActiveCat}
                      onClick={() => {
                        if (!isActiveCat && cat.tabs[0]) setTab(cat.tabs[0][0]);
                      }}
                      className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 border-r border-b border-[var(--hairline)] px-3.5 py-2.5 text-left font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] transition-colors last:border-r-0 sm:border-b-0 ${
                        isActiveCat
                          ? "bg-[var(--ink)] text-parchment"
                          : "bg-fabric-parchment text-ink hover:bg-burlap-card hover:text-oxblood"
                      }`}
                    >
                      <span className="truncate">{cat.label}</span>
                      <span
                        className={`shrink-0 font-mono text-[10px] tabular-nums ${
                          isActiveCat ? "text-parchment/75" : "text-slate"
                        }`}
                      >
                        {cat.tabs.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Active Category Sub-Tabs (wrapped, always visible) */}
              {activeCategory && (
                <nav
                  role="tablist"
                  aria-label={`${activeCategory.label} sections`}
                  className="flex flex-wrap items-center gap-1 bg-burlap-card px-2 py-1.5"
                >
                  {activeCategory.tabs.map(([key, label]) => {
                    const isSelected = tab === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setTab(key)}
                        className={`min-h-[38px] cursor-pointer border-b-2 px-3.5 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] transition-colors ${
                          isSelected ? "bg-fabric-parchment font-semibold" : "hover:bg-fabric-parchment/60"
                        }`}
                        style={{
                          borderBottomColor: isSelected ? accent : "transparent",
                          color: isSelected ? accent : "var(--slate)",
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </nav>
              )}
            </div>
          );
        })()}
      </header>

      {/* tab panels */}
      <main className="mt-8">
        {anon && !market.loading && market.lots.length === 0 && market.groupBuys.length === 0 && (
          <div data-testid="market-empty" className="mb-8 flex items-center gap-5 border border-dashed border-[var(--hairline)] p-6 text-ink">
            <svg
              viewBox="0 0 96 64"
              className="h-16 w-24 shrink-0 text-slate"
              role="img"
              aria-label="Line illustration of a verified lot receipt with a wax seal"
            >
              {/* receipt card */}
              <rect x="8" y="8" width="56" height="48" fill="none" stroke="currentColor" strokeWidth="2" />
              {/* receipt header rule */}
              <line x1="16" y1="18" x2="56" y2="18" stroke="currentColor" strokeWidth="2" />
              {/* ledger lines */}
              <line x1="16" y1="27" x2="48" y2="27" stroke="currentColor" strokeWidth="2" />
              <line x1="16" y1="35" x2="48" y2="35" stroke="currentColor" strokeWidth="2" />
              <line x1="16" y1="43" x2="36" y2="43" stroke="currentColor" strokeWidth="2" />
              {/* wax seal with check */}
              <circle cx="74" cy="40" r="12" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M69 40 L73 44 L80 35" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
            <p>
              No public listings yet. Farmers, roasters and shops list verified lots here —{" "}
              <Link to={signupHref("/market")} className="underline">sign up free</Link> to list yours or get notified.
            </p>
          </div>
        )}
        {tab === "lots" && <LotsTab lots={market.lots} accent={accent} onOpenLot={setOpenLot} />}
        {tab === "group" && (
          <GroupBuysTab
            groupBuys={market.groupBuys}
            lots={market.lots}
            accent={accent}
            extra={extraCommits}
            onCommit={onCommit}
          />
        )}
        {tab === "group" && !anon && (
          <section className="mt-12" aria-label="Order cycles">
            <OrderCycles accent={accent} />
          </section>
        )}
        {tab === "map" && <MemberMap />}
        {tab === "cherry" && <CherryBulkTab rows={market.cherry} lots={market.lots} tier={tier} />}
        {tab === "foundry" && <FoundryEntry accent={accent} onOpen={() => setFoundryOpen(true)} />}
        {tab === "community" && <CommunityCompositions accent={accent} />}
        {tab === "brave" && <BraveFewTab lots={market.lots} onOpenLot={setOpenLot} />}
        {tab === "rfq" && <SupplierRfqs accent={accent} />}
        {tab === "products" && <NetworkCatalog accent={accent} />}
        {tab === "groupsell" && <GroupSellBoard accent={accent} />}
        {tab === "requests" && <LotRequestBoard accent={accent} />}
        {tab === "commissions" && <CommissionsTab accent={accent} tier={tier} />}
        {tab === "opportunities" && <OpportunityBoard accent={accent} />}
        {tab === "partners" && <RelationshipsBoard accent={accent} />}
        {tab === "payouts" && <PayeeSetup accent={accent} />}
        {tab === "orders" && <BuyerOrders accent={accent} />}
        {tab === "orders" && (
          <section className="mt-12" aria-label="Custom lot pipeline">
            <CustomLotPipeline accent={accent} scope="mine" />
          </section>
        )}
      </main>

      {/* S7 — take-rate footer */}
      <footer className="mt-16 border-y border-[var(--hairline)] bg-fabric-deep px-4 py-4 text-center">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
          SELLERS PAY A SMALL MARKETPLACE FEE ON SETTLED CARD TRADE · NEVER ADVERTISING · FLOOR PAYMENTS ARE SEPARATE AND NEVER DEDUCTED.
        </p>
      </footer>

      {/* lot detail drawer */}
      <Drawer open={openLot !== null} onClose={() => setOpenLot(null)} kicker={`LOT — ${openLot?.code ?? ""}`} accent={accent}>
        {openLot && (
          <LotDrawerBody
            lot={openLot}
            accent={accent}
            onOffer={() => setOrderLot(openLot)}
          />
        )}
      </Drawer>

      {/* place order modal */}
      {orderLot && <PlaceOrderModal lot={orderLot} accent={accent} onClose={() => setOrderLot(null)} />}

      {/* commit volume modal */}
      {commitGb && (
        <CommitModal
          gb={commitGb}
          committedNow={commitGb.committed + (extraCommits[commitGb.id] ?? 0)}
          accent={accent}
          onCommitted={(listingId, kg) =>
            setExtraCommits((m) => ({ ...m, [listingId]: (m[listingId] ?? 0) + kg }))
          }
          onClose={() => setCommitGb(null)}
        />
      )}

      {/* Flavor Foundry wizard */}
      {foundryOpen && <FoundryWizard lots={market.lots} accent={accent} onClose={() => setFoundryOpen(false)} />}
    </AppSurface>
  );
}
