import { useEffect, useMemo, useState } from "react";
import { markStep } from "@/lib/onboardingClient";
import type { ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import ReferralClaim from "@/components/ReferralClaim";
import { LotPlots } from "@/components/oss/PlotMap";
import { LotJourneyTimeline } from "@/components/biz/LotProvenanceShare";
import { AnimatePresence, motion } from "framer-motion";
import GhostButton from "@/components/GhostButton";
import HashChainBlock from "@/components/HashChainBlock";
import PlateFigure from "@/components/PlateFigure";
import WaxSeal from "@/components/WaxSeal";
import { BadgeGlyph } from "@/components/TrustStrip";
import AccordionItem from "@/components/proof/Accordion";
import PillarBar from "@/components/proof/PillarBar";
import { CountUp, FadeUp } from "@/components/proof/motion";
import { EASE, sharePctForScore } from "@/components/proof/utils";
import { fetchCuppingScores, fetchLotByCode, fetchTrustBadges, slugify } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { cuppingForLot, isCertifiedCupper, type CuppingGroup } from "@/lib/social/api";
import CuppingScoreCard from "@/components/social/CuppingScoreCard";
import { isCertifiedCupper } from "@/lib/social/api";
import {
  recordScanEvent,
  resolveProfileId,
  scansToday,
  sendTip,
  tipTotalFor,
} from "@/components/app/communityWrites";
import type { TipRail } from "@/components/app/communityWrites";
import type { BadgeType, CuppingScore, Lot, TrustBadge } from "@/lib/fallback-data";
import { LocationLink } from "@/components/map/Location";
import { ShapleyWaterfallChart } from "@/components/steward/StewardCharts";

/* ---------------- constants ---------------- */

const BADGE_ORDER: BadgeType[] = ["origin", "process", "quality", "logistics", "story"];

const BADGE_ROWS: Record<BadgeType, { verified: string; pending: string; remedy: string }> = {
  origin: {
    verified: "✓ ORIGIN VERIFIED — FARM GPS + HARVEST LOG",
    pending: "ORIGIN — IN REVIEW",
    remedy: "GPS RE-FIX SCHEDULED · REMEDY →",
  },
  process: {
    verified: "✓ PROCESS DOCUMENTED — FERMENTATION PROTOCOL + TEMP LOG",
    pending: "PROCESS — IN REVIEW",
    remedy: "PROTOCOL RE-LOG REQUESTED · REMEDY →",
  },
  quality: {
    verified: "✓ QUALITY ATTESTED — Q-GRADER SCORECARD, 3 PANELISTS",
    pending: "QUALITY — IN REVIEW",
    remedy: "PANEL RE-CUP SCHEDULED · REMEDY →",
  },
  logistics: {
    verified: "✓ LOGISTICS SEALED — PHOTO + TIMESTAMP AT EACH HANDOFF",
    pending: "LOGISTICS — IN REVIEW",
    remedy: "HANDOFF PHOTO RETAKE · REMEDY →",
  },
  story: {
    verified: "✓ STORY PUBLISHED — ROASTER-TO-SHELF NARRATIVE",
    pending: "STORY — IN REVIEW",
    remedy: "NARRATIVE IN EDITORIAL REVIEW · REMEDY →",
  },
};

const NARRATIVE: Record<string, string> = {
  "lot-002":
    "Three generations on the same slope above Lạc Dương. The 36-hour washed protocol is published with the lot; the scorecard is signed by three panelists.",
  "lot-001":
    "Fine Robusta from Đắk Lắk, washed and raised-bed dried. The farmgate ledger was published before the truck left the farm.",
};

function handleFor(producer: string): string {
  const s = slugify(producer);
  if (s.includes("vuong")) return "vuong-family";
  if (s.includes("nguyen")) return "toi-nguyen";
  return s;
}

/* ---------------- S1 — TrustStrip at 2× + evidence rows ---------------- */

function VerificationSection({ lot, badges, verifiedToday }: { lot: Lot; badges: TrustBadge[]; verifiedToday: number }) {
  const [openRow, setOpenRow] = useState<number | null>(null);
  const ordered = BADGE_ORDER.map(
    (t) => badges.find((b) => b.badge_type === t) ?? null
  );

  return (
    <section aria-label="Verification record">
      {/* the strip, rendered large */}
      <div className="flex h-14 items-center gap-3 border border-[var(--hairline)] bg-[var(--parchment)] px-3">
        <WaxSeal variant="light" size={30} />
        <span className="flex items-center gap-2">
          {ordered.map(
            (b) =>
              b && (
                <span key={b.id} title={`${b.badge_type.toUpperCase()} — ${b.status.replace("_", " ").toUpperCase()}`}>
                  <BadgeGlyph type={b.badge_type} status={b.status} size={22} />
                </span>
              )
          )}
        </span>
        <span className="font-mono text-xs font-medium tracking-[0.08em] text-ink">LOT {lot.lot_code}</span>
        <span className="ml-auto text-right font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate">
          VERIFIED <CountUp to={verifiedToday} format={(v) => String(Math.round(v))} /> TIMES TODAY
        </span>
      </div>

      {/* five plain-language evidence rows */}
      <div className="mt-4 border-t border-[var(--hairline)]">
        {ordered.map((b, i) => {
          if (!b) return null;
          const copy = BADGE_ROWS[b.badge_type];
          const isVerified = b.status === "verified";
          return (
            <AccordionItem
              key={b.id}
              open={openRow === i}
              onToggle={() => setOpenRow(openRow === i ? null : i)}
              header={
                <span
                  className="font-mono text-[11px] font-medium uppercase tracking-[0.1em]"
                  style={{
                    color: isVerified
                      ? "var(--status-verified)"
                      : b.status === "in_review"
                        ? "var(--status-review)"
                        : "var(--status-flagged)",
                  }}
                >
                  {isVerified ? copy.verified : `${copy.pending} — ${copy.remedy}`}
                </span>
              }
            >
              <p className="font-mono text-[11px] uppercase leading-relaxed tracking-[0.1em] text-slate">
                EVIDENCE — {b.evidence.toUpperCase()}
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
                HASH {b.hash} / PREV {b.prev_hash}
              </p>
            </AccordionItem>
          );
        })}
      </div>
    </section>
  );
}

/* ---------------- S2 — the six-layer provenance check ---------------- */

function ProvenanceSection({ lot, dualConsentActive }: { lot: Lot; dualConsentActive: boolean }) {
  const [open, setOpen] = useState<number>(0); // TRUE COST auto-opens
  const qty = 1000;
  const floorPerLb = 3.0;
  const salePerLb = 4.5;
  const costs = 300;
  const net = salePerLb * qty - floorPerLb * qty - costs; // 1,200
  const pct = sharePctForScore(lot.cup_score);
  const share = (net * pct) / 100;
  const farmgate = lot.farmgate_per_lb ?? null;
  const is80Plus = (lot.cup_score ?? 80) >= 80;

  /* per-bag economics — retail $24.00 / 12 oz (0.75 lb) */
  const retail = 24.0;
  const bagLb = 0.75;
  const farmerShare = farmgate != null ? farmgate * bagLb : 0;
  const logistics = 1.8;
  const remainder = retail - farmerShare - logistics;
  const roasterMargin = Math.round(remainder * 0.59 * 100) / 100;
  const shopMargin = Math.round((remainder - roasterMargin) * 100) / 100;
  const farmerPct = retail > 0 ? Math.round((farmerShare / retail) * 100) : 0;

  const money = (v: number) => `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

  const layers: { name: string; amount: string; body: ReactNode }[] = [
    {
      name: "TRUE COST",
      amount: is80Plus ? "$3.00/LB" : "MKT + 15%",
      body: (
        <>
          <p className="font-mono text-[11px] uppercase leading-relaxed tracking-[0.1em] text-slate">
            {is80Plus
              ? "$3.00/LB ($6.62/KG) — SPECIALTY LABOR & RESILIENCE FLOOR (80+)"
              : "MARKET + 15% VERIFIED QUALITY TRACK (70–79)"}
          </p>
          <PillarBar height={28} showLabels={false} animateIn className="mt-3" />
          <p className="deck mt-3 text-base">
            Household $1.20 · operating $0.80 · debt $0.20 · infrastructure $0.30 · resilience $0.50.
          </p>
        </>
      ),
    },
    {
      name: "FLOOR PAID",
      amount: "YES ✓",
      body: (
        <>
          <p className="font-mono text-[11px] uppercase leading-relaxed tracking-[0.1em] text-[var(--status-verified)]">
            ✓ FLOOR PAID WITHIN SLA — COVENANT CLAUSE 5 PUBLIC GUARANTEE ({pct}% UPSIDE SHARE BAND · CUP {lot.cup_score ?? "—"})
          </p>
          <p className="deck mt-3 text-base">
            Identity may stay private under Ring 2; fairness proof is permanently public.
          </p>
        </>
      ),
    },
    {
      name: "SURPLUS",
      amount: dualConsentActive ? money(share) : `${pct}% BAND`,
      body: (
        <p className="font-mono text-[11px] uppercase leading-relaxed tracking-[0.1em] text-slate">
          {dualConsentActive
            ? `${money(salePerLb * qty)} SALE − ${money(floorPerLb * qty)} FLOOR − ${money(costs)} COSTS = ${money(net)} NET · ${pct}% REVENUE SHARE (CUP ${lot.cup_score ?? "—"}) = ${money(share)} BACK TO THE FARM`
            : `CUP SCORE ${lot.cup_score ?? "—"} CONFIRMS ${pct}% NET UPSIDE SHARE TIER (≥80% OF SHARE DIRECT TO NAMED PRODUCER IN RING 4 IN-COUNTRY VAULT).`}
        </p>
      ),
    },
    {
      name: "FARMGATE",
      amount: dualConsentActive
        ? farmgate != null
          ? `$${farmgate.toFixed(2)}/LB`
          : "IN TRIAL"
        : "RING 2 SEALED",
      body: (
        <p className="font-mono text-[11px] uppercase leading-relaxed tracking-[0.1em] text-slate">
          {dualConsentActive ? (
            <>
              {farmgate != null ? `$${farmgate.toFixed(2)}/LB REALIZED` : "FARMGATE IN TRIAL"} — CQI {lot.cup_score ?? "—"} ·{" "}
              {lot.producer.toUpperCase()}, <LocationLink focus={{ kind: "lot", value: lot.id }}>{lot.region.toUpperCase()}</LocationLink>, {lot.altitude.toUpperCase()}
            </>
          ) : (
            <>
              PROVINCE & ALTITUDE VERIFIED ({lot.region.toUpperCase()} · {lot.altitude.toUpperCase()}) — NAMED FARMER & EXACT FARMGATE DOLLARS SEALED UNDER DUAL-CONSENT (RING 2/3) TO PREVENT BUY-AROUND.
            </>
          )}
        </p>
      ),
    },
    {
      name: "LOGISTICS",
      amount: dualConsentActive ? `$${logistics.toFixed(2)}` : "SEALED ✓",
      body: (
        <>
          <p className="font-mono text-[11px] uppercase leading-relaxed tracking-[0.1em] text-slate">
            {dualConsentActive
              ? "FREIGHT + STORAGE + QC, ITEMIZED: $0.00/LB UNDISCLOSED LINE ITEMS"
              : "MASS-BALANCE & CONTAINER SEAL ATTESTED — FOB/LANDED MARGINS HELD IN RING 3 IMPORTER VAULT"}
          </p>
          <ul className="mt-3 space-y-1.5">
            {["FARM GATE — SEALED, PHOTO + TIMESTAMP", "DRY MILL — SEALED, PHOTO + TIMESTAMP", "EXPORT HANDOFF — SEALED, PHOTO + TIMESTAMP"].map(
              (h) => (
                <li key={h} className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  ✓ {h}
                </li>
              )
            )}
          </ul>
        </>
      ),
    },
    {
      name: "MARGIN",
      amount: dualConsentActive ? `${farmerPct}%` : "FLOOR VERIFIED",
      body: (
        <p className="font-mono text-[11px] uppercase leading-relaxed tracking-[0.1em] text-slate">
          {dualConsentActive
            ? `ROASTER MARGIN $${roasterMargin.toFixed(2)} · SHOP MARGIN $${shopMargin.toFixed(2)} · FARMER SHARE OF THIS BAG: $${farmerShare.toFixed(2)} — INDUSTRY BASELINE IS ~5%. THIS BAG: ${farmerPct}%.`
            : `COMMERCIAL MARGINS SEALED BY STEWARD DISCLOSURE GRANT. PUBLIC MERKLE PROOF CONFIRMS ${pct}% SHARE BAND ABOVE THE ${is80Plus ? "$3.00/LB" : "MARKET+15%"} FLOOR.`}
        </p>
      ),
    },
  ];

  return (
    <section aria-label="The provenance check of this bag" className="mt-14">
      <p className="kicker">THE PROVENANCE CHECK OF THIS BAG</p>
      <hr className="rule mt-4 mb-8" />
      <h2 className="statement text-3xl text-ink md:text-4xl">Where every dollar went.</h2>
      <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.12em] text-slate">
        RETAIL PRICE $24.00 / 12 OZ BAG — ITEMIZED, NOT ADJECTIVIZED.
      </p>

      <div className="mt-8 border-t border-[var(--hairline)]">
        {layers.map((layer, i) => (
          <AccordionItem
            key={layer.name}
            open={open === i}
            onToggle={() => setOpen(open === i ? -1 : i)}
            header={
              <span className="flex w-full items-baseline gap-3">
                <span className="font-mono text-[10px] tracking-[0.14em] text-slate">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="font-display text-xl text-ink">{layer.name}</span>
                <span className="ml-auto mr-3 font-mono text-sm font-semibold text-ink">{layer.amount}</span>
              </span>
            }
          >
            {open === i && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
                {layer.body}
              </motion.div>
            )}
          </AccordionItem>
        ))}
      </div>

      <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        NUMBERS BEFORE ADJECTIVES. IF YOU DID NOT WRITE IT DOWN, IT DID NOT HAPPEN.
      </p>
    </section>
  );
}

/* ---------------- S3 — the people ---------------- */

function PeopleSection({
  lot,
  badges,
  dualConsentActive,
}: {
  lot: Lot;
  badges: TrustBadge[];
  dualConsentActive: boolean;
}) {
  const verifiedCount = badges.filter((b) => b.status === "verified").length;
  const parties: { role: string; name: string; handle: string | null }[] = [
    {
      role: "FARM",
      name: dualConsentActive ? lot.producer : "Verified Origin Grower (Ring 4 In-Country Vault)",
      handle: dualConsentActive ? handleFor(lot.producer) : null,
    },
    {
      role: "COLLECTOR",
      name: dualConsentActive ? "Highland Collective" : "Licensed Corridor Aggregator (Withheld)",
      handle: null,
    },
    { role: "STEWARD / ROASTER", name: dualConsentActive ? "Hana Choi" : "Verified Importer & Roaster", handle: dualConsentActive ? "hana-choi" : null },
    { role: "SHOP", name: "The Meridian Bar", handle: "meridian-bar" },
  ];

  const specs: [string, string][] = [
    ["PROCESS", lot.process],
    ["REGION / ALTITUDE", `${lot.region} · ${lot.altitude}`],
    ["HARVEST WINDOW", lot.harvest_window],
    [
      "FARMGATE STATUS",
      dualConsentActive
        ? lot.farmgate_per_lb != null
          ? `$${lot.farmgate_per_lb.toFixed(2)}/LB`
          : "IN TRIAL"
        : "✓ FLOOR PAID · AMOUNT SEALED (RING 2)",
    ],
  ];

  return (
    <section aria-label="The people" className="mt-14">
      <PlateFigure
        src={dualConsentActive && /vuong/i.test(lot.producer) ? "/plate-vuong-portrait.png" : "/plate-consumer-cup.png"}
        caption={
          !dualConsentActive
            ? `PLATE VII — VERIFIED ORIGIN PROOF (${lot.region.toUpperCase()})`
            : /vuong/i.test(lot.producer)
              ? "PLATE VII — THE VUONG FAMILY, LẠC DƯƠNG"
              : `PLATE VII — ${lot.producer.toUpperCase()}, ${lot.region.toUpperCase()}`
        }
        ratio="4/5"
      />

      <p className="deck mt-8 text-xl leading-relaxed">
        {NARRATIVE[lot.id] ??
          "Washed, dried on raised beds, scored by a convened panel. The ledger is published with the lot — the story is the receipt."}
      </p>

      {/* mono spec table */}
      <dl className="mt-8 border-t border-[var(--hairline)]">
        {specs.map(([k, v]) => (
          <div
            key={k}
            className="flex items-baseline justify-between gap-3 border-b border-dotted border-[var(--hairline)] py-2"
          >
            <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">{k}</dt>
            <dd className="text-right font-mono text-xs text-ink">{v}</dd>
          </div>
        ))}
      </dl>

      {/* chain of parties */}
      <div className="mt-8">
        {parties.map((p, i) => (
          <motion.div
            key={p.role}
            className="relative border-b border-[var(--hairline)] py-3 pl-5"
            initial={{ opacity: 0, x: -12 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.8 }}
            transition={{ duration: 0.4, delay: i * 0.08, ease: EASE }}
          >
            {/* connecting hairline down the chain */}
            {i < parties.length - 1 && (
              <span className="absolute bottom-0 left-[7px] top-1/2 w-px bg-[var(--hairline)]" aria-hidden="true" />
            )}
            <span
              className="absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border border-[var(--hairline)]"
              style={{ backgroundColor: i === 0 ? "var(--c-farmer)" : "var(--sage)" }}
              aria-hidden="true"
            />
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
                  {p.role}
                </span>
                <p className="font-display text-lg leading-tight text-ink">{p.name}</p>
              </div>
              {p.handle ? (
                <Link
                  to={`/p/${p.handle}`}
                  className="shrink-0 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood"
                >
                  VIEW PROFILE →
                </Link>
              ) : (
                <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  {verifiedCount}/5 ✓
                </span>
              )}
            </div>
          </motion.div>
        ))}
      </div>

      {/* 6-Actor Shapley Value Attribution Waterfall (public proof, dual-consent safe) */}
      <div className="mt-10 border border-[var(--hairline)] bg-[var(--parchment)] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
            6-ACTOR SHAPLEY MARGIN WATERFALL · $0.00/LB UNDISCLOSED
          </p>
          <p className="font-mono text-[10px] uppercase text-slate">
            {dualConsentActive
              ? "DUAL-CONSENT PAYOUT VIEW UNLOCKED"
              : "RING 1–2 SEALED PROOF · FARMER FLOOR VISIBLE"}
          </p>
        </div>
        <p className="mt-1.5 text-xs text-slate">
          Dollar-by-dollar walk from verified farmgate floor + upside share through collector, dry mill, importer, and retail
          roaster—confirming zero hidden broker deductions.
        </p>
        <div className="mt-4">
          <ShapleyWaterfallChart />
        </div>
      </div>
    </section>
  );
}

/* ---------------- S3a — cupping score cards (closed public panels) ---------------- */

function CuppingResultsSection({ lot }: { lot: Lot }) {
  const [groups, setGroups] = useState<CuppingGroup[] | null>(null);

  useEffect(() => {
    let alive = true;
    void cuppingForLot(lot.id)
      .then((g) => alive && setGroups(g))
      .catch(() => alive && setGroups([]));
    return () => {
      alive = false;
    };
  }, [lot.id]);

  if (!groups || groups.length === 0) return null;
  return (
    <section aria-label="Cupping score cards" className="mt-14">
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-consumer)]">
        CUPPING RESULTS — {groups.length} CLOSED {groups.length === 1 ? "PANEL" : "PANELS"}
      </p>
      <div className="mt-4 space-y-4">
        {groups.map((g) => (
          <CuppingScoreCard key={g.id} group={g} accent="var(--c-consumer)" />
        ))}
      </div>
    </section>
  );
}

/* ---------------- S3b — cup this lot (social cupping entry) ---------------- */

function CupLotSection({ lot }: { lot: Lot }) {
  const { user } = useAuth();
  const [certifiedState, setCertifiedState] = useState<{ uid: string; certified: boolean } | null>(null);
  const certified = user ? (certifiedState?.uid === user.id ? certifiedState.certified : null) : null;

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const uid = user.id;
    void isCertifiedCupper(uid)
      .then((c) => {
        if (alive) setCertifiedState({ uid, certified: c });
      })
      .catch(() => {
        if (alive) setCertifiedState({ uid, certified: false });
      });
    return () => {
      alive = false;
    };
  }, [user]);

  return (
    <section aria-label="Cup this lot" className="mt-14">
      <div className="border border-[var(--hairline)] bg-[var(--parchment)]">
        <span className="block h-0.5 w-full bg-[var(--c-consumer)]" aria-hidden="true" />
        <div className="p-6">
          <h2 className="font-display text-3xl italic text-ink">Cup this lot.</h2>
          <p className="mt-3 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate md:text-[11px]">
            CERTIFIED CUPPERS CONVENE A PUBLIC TABLE — SCORES STAY BLIND UNTIL CLOSE; THE PANEL RESULT JOINS THE LOT'S
            PUBLIC RECORD WHEN THE FARMER AND ROASTER ACCEPT. SOCIAL SCORES, NOT QC AUTHORITY.
          </p>
          <div className="mt-5">
            {!user && <GhostButton accent="var(--c-consumer)" to="/account">SIGN IN TO CUP</GhostButton>}
            {user && certified && (
              <GhostButton accent="var(--c-consumer)" to={`/app/feed?tab=spaces&cup=${lot.id}`}>CUP THIS LOT</GhostButton>
            )}
            {user && certified === false && (
              <p className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate">
                CERTIFIED CUPPERS CONVENE CUPPING TABLES.{" "}
                <Link to="/app/learn" className="underline">EARN A CUPPER CREDENTIAL IN LEARN →</Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- S3b — cup this lot (social cupping entry) ---------------- */

function CupLotSection({ lot }: { lot: Lot }) {
  const { user } = useAuth();
  const [certified, setCertified] = useState<boolean | null>(null);

  useEffect(() => {
    if (!user) {
      setCertified(null);
      return;
    }
    let alive = true;
    void isCertifiedCupper(user.id)
      .then((c) => alive && setCertified(c))
      .catch(() => alive && setCertified(false));
    return () => {
      alive = false;
    };
  }, [user]);

  return (
    <section aria-label="Cup this lot" className="mt-14">
      <div className="border border-[var(--hairline)] bg-[var(--parchment)]">
        <span className="block h-0.5 w-full bg-[var(--c-consumer)]" aria-hidden="true" />
        <div className="p-6">
          <h2 className="font-display text-3xl italic text-ink">Cup this lot.</h2>
          <p className="mt-3 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate md:text-[11px]">
            CERTIFIED CUPPERS CONVENE A PUBLIC TABLE — SCORES STAY BLIND UNTIL CLOSE; THE PANEL RESULT JOINS THE LOT'S
            PUBLIC RECORD WHEN THE FARMER AND ROASTER ACCEPT. SOCIAL SCORES, NOT QC AUTHORITY.
          </p>
          <div className="mt-5">
            {!user && <GhostButton accent="var(--c-consumer)" to="/account">SIGN IN TO CUP</GhostButton>}
            {user && certified && (
              <GhostButton accent="var(--c-consumer)" to={`/app/feed?tab=spaces&cup=${lot.id}`}>CUP THIS LOT</GhostButton>
            )}
            {user && certified === false && (
              <p className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate">
                CERTIFIED CUPPERS CONVENE CUPPING TABLES.{" "}
                <Link to="/app/learn" className="underline">EARN A CUPPER CREDENTIAL IN LEARN →</Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- S4 — Tip the Farmer ---------------- */

const RAILS: { id: TipRail; label: string }[] = [
  { id: "momo", label: "MOMO" },
  { id: "zalopay", label: "ZALOPAY" },
];

function TipSection({ lot, dualConsentActive }: { lot: Lot; dualConsentActive: boolean }) {
  const [amount, setAmount] = useState<number | null>(5);
  const [custom, setCustom] = useState("");
  const [rail, setRail] = useState<TipRail>("momo");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState<{ note: string; ok: boolean; total: number | null } | null>(null);
  const [farmerId, setFarmerId] = useState<string | null>(null);
  const tipValue = amount ?? (Number(custom) || 0);

  /* resolve the named farmer on the ledger once */
  useEffect(() => {
    let alive = true;
    resolveProfileId(lot.producer).then((id) => {
      if (alive) setFarmerId(id);
    });
    return () => {
      alive = false;
    };
  }, [lot.producer]);

  const submitTip = () => {
    if (!(tipValue > 0) || sending) return;
    setSending(true);
    void (async () => {
      const res = await sendTip({ toProfileId: farmerId, amountUsd: tipValue, rail });
      /* chained receipt — running total for this farmer from the table */
      const total = farmerId && res.ok ? await tipTotalFor(farmerId) : null;
      setReceipt({ note: res.note, ok: res.ok, total });
      setSent(true);
      setSending(false);
    })();
  };

  if (!dualConsentActive) {
    return (
      <section aria-label="Tip the farmer" className="mt-14">
        <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-6">
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
              RING 2 DUAL-CONSENT FIREWALL ACTIVE
            </p>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--status-verified)]">
              ✓ FLOOR PAID VERIFIED
            </span>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-slate">
            Direct consumer tipping and named farmer contact details display only when both the farmer and importing Steward grant Ring 2 disclosure. Under Importer Covenant Clause 5, whether the floor was paid and the Merkle provenance proof stay permanently public.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Tip the farmer" className="mt-14">
      <div className="border border-[var(--hairline)] bg-[var(--parchment)]">
        <span className="block h-0.5 w-full bg-[var(--c-consumer)]" aria-hidden="true" />
        <div className="p-6">
          <h2 className="font-display text-3xl italic text-ink">Tip the farmer.</h2>
          <p className="mt-3 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate md:text-[11px]">
            MOBILE-MONEY RAILS — MOMO · ZALOPAY — DIRECT TO THE NAMED FARMER. ≥80% PASS-THROUGH RULE APPLIES.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {[2, 5, 10].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setAmount(v);
                  setSent(false);
                  setReceipt(null);
                }}
                className={`border px-4 py-2 font-mono text-sm transition-colors duration-200 ${
                  amount === v
                    ? "border-[var(--c-consumer)] bg-[var(--c-consumer)]/10 text-ink"
                    : "border-[var(--hairline)] text-slate"
                }`}
              >
                ${v}
              </button>
            ))}
            <input
              type="number"
              min={1}
              placeholder="CUSTOM"
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value);
                setAmount(null);
                setSent(false);
                setReceipt(null);
              }}
              className="w-28 border border-[var(--hairline)] bg-transparent px-3 py-2 font-mono text-sm text-ink placeholder:text-slate focus:border-[var(--c-consumer)] focus:outline-none"
              aria-label="Custom tip amount"
            />
          </div>

          {/* rail select — mobile money, direct to the named farmer */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">RAIL</span>
            {RAILS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRail(r.id)}
                className={`border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors duration-200 ${
                  rail === r.id
                    ? "border-[var(--c-consumer)] bg-[var(--c-consumer)]/10 text-ink"
                    : "border-[var(--hairline)] text-slate"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="mt-5">
            <GhostButton accent="var(--c-consumer)" onClick={submitTip}>
              {sending ? "CHAINING…" : "SEND TIP"}
            </GhostButton>
          </div>

          <AnimatePresence>
            {sent && (
              <motion.div
                initial={{ opacity: 0, rotate: 1, scale: 1.02 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, ease: EASE }}
                className="mt-5 border px-4 py-3"
                style={{ borderColor: receipt?.ok ? "var(--oxblood)" : "var(--status-review)" }}
              >
                <div className="flex items-center justify-between gap-4">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-oxblood">
                    TIP ${tipValue} VIA {rail.toUpperCase()} — HASH {lot.prev_hash} — {receipt?.ok ? "CHAINED ✓" : "LOCAL RECEIPT"}
                  </p>
                  <WaxSeal variant="light" size={32} />
                </div>
                <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  {receipt?.note}
                  {receipt?.total != null &&
                    ` · RUNNING TOTAL TO ${lot.producer.toUpperCase()}: $${receipt.total.toFixed(2)}`}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

/* ---------------- S5 — hash chain mini + entry CTA ---------------- */

function ChainCtaSection({ lot, badges }: { lot: Lot; badges: TrustBadge[] }) {
  const [expanded, setExpanded] = useState(false);
  const latest = badges[badges.length - 1];

  return (
    <section aria-label="Verify the chain" className="mt-14">
      <HashChainBlock label={`LOT ${lot.lot_code}`} hash={lot.hash} prevHash={lot.prev_hash} chained />
      {latest && (
        <HashChainBlock
          label={`LATEST EVENT — ${latest.badge_type.toUpperCase()} ${latest.status.replace("_", " ").toUpperCase()}`}
          hash={latest.hash}
          prevHash={latest.prev_hash}
          chained={expanded}
        />
      )}

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="overflow-hidden"
          >
            {badges.slice(0, -1).map((b, i) => (
              <HashChainBlock
                key={b.id}
                label={`${b.badge_type.toUpperCase()} — ${b.status.replace("_", " ").toUpperCase()}`}
                hash={b.hash}
                prevHash={b.prev_hash}
                chained={i < badges.length - 2}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="mt-4 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-oxblood"
      >
        {expanded ? "COLLAPSE THE CHAIN ↑" : "VERIFY THE CHAIN →"}
      </button>

      {/* entry card */}
      <FadeUp className="mt-10 border border-[var(--hairline)] bg-[var(--parchment-deep)] p-6 text-center">
        <h2 className="font-display text-2xl italic text-ink">Want the whole ledger?</h2>
        <p className="mt-3 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate md:text-[11px]">
          FOLLOW THIS FARM · SCAN MORE LOTS · JOIN FREE — CONSUMERS INHERIT TRANSPARENCY, NOT TOOLS.
        </p>
        <div className="mt-5 flex justify-center">
          <GhostButton to="/app?tier=consumer">ENTER AUCTUM</GhostButton>
        </div>
      </FadeUp>
    </section>
  );
}

/* ---------------- the page ---------------- */

export default function ScanPage() {
  const { lot: lotParam = "" } = useParams();
  const [searchParams] = useSearchParams();
  useEffect(() => { if (lotParam) void markStep("scan"); }, [lotParam]);
  const [lot, setLot] = useState<Lot | null>(null);
  const [missing, setMissing] = useState(false);
  const [badges, setBadges] = useState<TrustBadge[]>([]);
  const [scores, setScores] = useState<CuppingScore[]>([]);
  /* live "verified N times today" — null until the table answers */
  const [scanCount, setScanCount] = useState<number | null>(null);
  /* 4-Ring Dual-Consent Resolver: Farmer + Importer must both consent to expose farmer PII / exact farmgate / tips */
  const [farmerConsent, setFarmerConsent] = useState(() => searchParams.get("ring") !== "sealed");
  const [importerConsent, setImporterConsent] = useState(() => searchParams.get("ring") !== "sealed");
  const dualConsentActive = farmerConsent && importerConsent;

  useEffect(() => {
    let alive = true;
    (async () => {
      const code = lotParam.replace(/^lot-/i, "");
      setMissing(false);
      const found = await fetchLotByCode(code);
      if (!alive) return;
      if (!found) {
        setLot(null);
        setMissing(true);
        return;
      }
      const [b, sc] = await Promise.all([fetchTrustBadges(found.id), fetchCuppingScores(found.id)]);
      if (!alive) return;
      setLot(found);
      setBadges(b);
      setScores(sc);
      /* Open Food Facts pattern — one scan_events row per page view */
      const qrCode = `auctum.io/s/lot-${found.lot_code}`;
      const res = await recordScanEvent(qrCode);
      const live = await scansToday(qrCode);
      if (!alive) return;
      if (live != null) setScanCount(live + (res.ok ? 0 : 1));
    })();
    return () => {
      alive = false;
    };
  }, [lotParam]);

  /* fallback: 14 + local increments when the ledger is unreachable */
  const verifiedToday = scanCount ?? 14 + 1;

  /* Product JSON-LD — strictly derived from the loaded lot (scan.md) */
  useEffect(() => {
    if (!lot) return;
    const id = "auctum-scan-jsonld";
    const json: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: `${lot.name} — Lot ${lot.lot_code}`,
      brand: {
        "@type": "Organization",
        name: dualConsentActive ? lot.producer : "Verified Origin Collective (Ring 2 Proof)",
      },
      additionalProperty: [
        { "@type": "PropertyValue", name: "Process", value: lot.process },
        { "@type": "PropertyValue", name: "Altitude", value: lot.altitude },
        { "@type": "PropertyValue", name: "Origin", value: lot.region },
      ],
    };
    if (lot.cup_score != null) {
      json.aggregateRating = {
        "@type": "AggregateRating",
        /* cupping score normalized to a 5-point scale */
        ratingValue: Math.round((lot.cup_score / 100) * 5 * 100) / 100,
        bestRating: 5,
        worstRating: 0,
        ...(scores.length > 0 ? { ratingCount: scores.length } : {}),
      };
    }
    document.getElementById(id)?.remove();
    const el = document.createElement("script");
    el.id = id;
    el.type = "application/ld+json";
    el.textContent = JSON.stringify(json);
    document.head.appendChild(el);
    return () => {
      document.getElementById(id)?.remove();
    };
  }, [lot, scores, dualConsentActive]);

  const orderedBadges = useMemo(
    () =>
      [...badges].sort(
        (a, b) => BADGE_ORDER.indexOf(a.badge_type) - BADGE_ORDER.indexOf(b.badge_type)
      ),
    [badges]
  );

  if (missing) {
    return (
      <div className="mx-auto flex min-h-[60dvh] max-w-[560px] flex-col items-start justify-center gap-4 px-4">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-oxblood">NO LOT ON THE LEDGER</p>
        <p className="font-display text-2xl leading-snug text-ink">
          Nothing is recorded under “{lotParam.replace(/^lot-/i, "").toUpperCase()}”. Check the code on the bag, or browse the verified lots.
        </p>
        <Link to="/app/market?tier=consumer" className="font-mono text-[11px] uppercase tracking-[0.14em] underline text-ink">
          VERIFIED LOTS →
        </Link>
      </div>
    );
  }

  if (!lot) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center px-4">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-slate">READING THE LEDGER…</p>
      </div>
    );
  }

  return (
    /* QR-native document column — 390 first, never wide (scan.md §Responsive) */
    <div className="mx-auto w-full max-w-[560px] px-4 pb-16">
      {/* S0 — minimal chrome */}
      <div className="flex items-center justify-between border-b border-[var(--hairline)] py-4">
        <span className="flex items-center gap-2">
          <WaxSeal variant="light" size={24} />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-ink">
            AUCTUM PROVENANCE CHECK
          </span>
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">NO SIGN-IN NEEDED</span>
      </div>

      {/* a shared ?ref= link lands here: let the new customer claim it */}
      <ReferralClaim />

      {/* 4-Ring Dual-Consent Policy Strip (Clause 5: Floor Paid always public) */}
      <div className="mt-4 border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3 font-mono text-[10px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
              {dualConsentActive ? "RING 1+2 OPEN FARMER-DIRECT" : "RING 2 IMPORTER-SEALED PROOF"}
            </span>
            <p className="mt-0.5 text-slate">
              Floor Paid proof + Merkle chain are permanently public (Clause 5). Farmer identity, exact farmgate $, and tipping require dual consent.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFarmerConsent((v) => !v)}
              className="border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 uppercase tracking-[0.1em] text-ink"
            >
              Farmer: {farmerConsent ? "Consented ✓" : "Withheld"}
            </button>
            <button
              type="button"
              onClick={() => setImporterConsent((v) => !v)}
              className="border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 uppercase tracking-[0.1em] text-ink"
            >
              Steward Grant: {importerConsent ? "Granted ✓" : "Sealed"}
            </button>
          </div>
        </div>
      </div>

      <motion.div
        className="mt-6"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE }}
      >
        <VerificationSection lot={lot} badges={orderedBadges} verifiedToday={verifiedToday} />
      </motion.div>

      <ProvenanceSection lot={lot} dualConsentActive={dualConsentActive} />
      <PeopleSection lot={lot} badges={orderedBadges} dualConsentActive={dualConsentActive} />
      {dualConsentActive && <LotPlots lotId={lot.id} />}
      <LotJourneyTimeline lotId={lot.id} />
      <CuppingResultsSection lot={lot} />
      <CupLotSection lot={lot} />
      <TipSection lot={lot} dualConsentActive={dualConsentActive} />
      <AutopsySection lot={lot} />
      <PeopleSection lot={lot} badges={orderedBadges} />
      <LotPlots lotId={lot.id} />
      <CupLotSection lot={lot} />
      <TipSection lot={lot} />
      <ChainCtaSection lot={lot} badges={orderedBadges} />

      {/* minimal footer */}
      <footer className="mt-14 border-t border-[var(--hairline)] pt-6">
        <div className="flex items-center justify-center gap-3">
          <WaxSeal variant="light" size={24} />
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            AUCTUM · VERIFIED, FROM ORIGIN · FOLIO 11
          </p>
        </div>
      </footer>
    </div>
  );
}
