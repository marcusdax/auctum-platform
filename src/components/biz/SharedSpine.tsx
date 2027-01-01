import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, Cpu, QrCode, ShieldCheck, Smartphone, Users } from "lucide-react";
import FieldPairingDrawer from "@/components/field-pairing/FieldPairingDrawer";
import { ComplianceDashboard } from "@/components/farmer/ComplianceDashboard";
import { EUDRComplianceCenter } from "@/components/shared/EUDRComplianceCenter";
import {
  CLOUD_ENGINE_GROUPS,
  SHARED_SPINE_PILLARS,
  type B2BTier,
  type DeskTabId,
} from "@/lib/bizArchitecture";
import { TIER_COLOR } from "@/components/primitives/data";

interface SharedSpineProps {
  activeDesk: DeskTabId;
  b2bTier: B2BTier;
  isMember: boolean;
  onOpenToolSlug: (slug: string) => void;
  onSwitchDesk: (desk: DeskTabId) => void;
}

type ExpandPanel = "none" | "compliance" | "cloud";

function pairingPersonaFor(desk: DeskTabId): "farmer" | "collector" | "roaster" | "steward_admin" {
  if (desk === "collector") return "collector";
  if (desk === "steward" || desk === "warehouse") return "steward_admin";
  if (desk === "roaster" || desk === "shop") return "roaster";
  return "farmer";
}

function pillarIcon(id: (typeof SHARED_SPINE_PILLARS)[number]["id"]) {
  switch (id) {
    case "compliance":
      return <ShieldCheck className="h-4 w-4" />;
    case "pairing":
      return <Smartphone className="h-4 w-4" />;
    case "studio":
      return <QrCode className="h-4 w-4" />;
    case "growth":
      return <Users className="h-4 w-4" />;
    case "cloud":
      return <Cpu className="h-4 w-4" />;
  }
}

export function SharedSpine({
  activeDesk,
  b2bTier,
  isMember,
  onOpenToolSlug,
  onSwitchDesk,
}: SharedSpineProps) {
  const [openPanel, setOpenPanel] = useState<ExpandPanel>("none");

  const accent =
    activeDesk === "collector"
      ? TIER_COLOR.farmer
      : activeDesk === "steward" || activeDesk === "warehouse"
        ? "var(--c-steward)"
        : TIER_COLOR[activeDesk];

  const cloudBase = isMember ? "/app/cloud" : "/cloud";
  const isConsumerOrPatron = activeDesk === "consumer" || activeDesk === "patron";

  const togglePanel = (panel: Exclude<ExpandPanel, "none">) => {
    setOpenPanel((cur) => (cur === panel ? "none" : panel));
  };

  return (
    <section
      aria-label="Pinned Shared Cross-Chain Tools Spine"
      className="bg-burlap-band mt-4 border border-[var(--hairline)] p-3 md:p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--hairline)] pb-2.5">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: accent }}>
            SHARED CROSS-CHAIN SPINE · PINNED ABOVE ALL 8 DESKS
          </p>
          <p className="mt-0.5 max-w-3xl text-xs text-slate">
            Governance gates, hardware sync, provenance QR publishing, Cupper Circles / Sales Funnel, and all 14 Cloud AI &amp; Science engines remain anchored here so they never duplicate inside desk grids.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
          <button
            type="button"
            aria-expanded={openPanel === "compliance"}
            onClick={() => togglePanel("compliance")}
            className={`inline-flex min-h-[36px] items-center gap-1 border px-3 py-1.5 transition-colors ${
              openPanel === "compliance"
                ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                : "bg-burlap-card border-[var(--hairline)] text-ink hover:border-ink"
            }`}
          >
            <span>EUDR GATE</span>
            {openPanel === "compliance" ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            aria-expanded={openPanel === "cloud"}
            onClick={() => togglePanel("cloud")}
            className={`inline-flex min-h-[36px] items-center gap-1 border px-3 py-1.5 transition-colors ${
              openPanel === "cloud"
                ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                : "bg-burlap-card border-[var(--hairline)] text-ink hover:border-ink"
            }`}
          >
            <span>14 CLOUD ENGINES</span>
            {openPanel === "cloud" ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* 5 Shared Spine Pillars */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {SHARED_SPINE_PILLARS.map((pillar) => (
          <div
            key={pillar.id}
            className="bg-burlap-card flex flex-col justify-between border border-[var(--hairline)] p-2.5"
          >
            <div>
              <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                <span className="inline-flex items-center gap-1.5" style={{ color: accent }}>
                  {pillarIcon(pillar.id)}
                  {pillar.code}
                </span>
                <span className="bg-fabric-deep border border-[var(--hairline)] px-1.5 py-0.5 text-[8px] text-ink">
                  {pillar.badge}
                </span>
              </div>
              <h3 className="mt-1.5 font-display text-base leading-snug text-ink">{pillar.title}</h3>
              <p className="mt-1 text-xs leading-snug text-slate">{pillar.rationale}</p>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.12em]">
              {pillar.id === "compliance" && (
                <>
                  <button
                    type="button"
                    onClick={() => togglePanel("compliance")}
                    className="bg-fabric-parchment inline-flex min-h-[34px] items-center border px-2 py-1 text-left transition-colors hover:bg-fabric-deep"
                    style={{ borderColor: accent, color: accent }}
                  >
                    {openPanel === "compliance" ? "HIDE GATE ↑" : "OPEN GATE →"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchDesk("steward")}
                    className="bg-fabric-deep inline-flex min-h-[34px] items-center border border-[var(--hairline)] px-2 py-1 text-ink hover:border-ink"
                  >
                    DOOR 06 DDS
                  </button>
                </>
              )}

              {pillar.id === "pairing" && (
                <>
                  <FieldPairingDrawer
                    deskPersona={pairingPersonaFor(activeDesk)}
                    allowPersonaSwitch={activeDesk === "steward" || activeDesk === "collector"}
                    triggerLabel="PAIR HANDSET (QR)"
                    triggerClassName="bg-fabric-parchment inline-flex min-h-[34px] items-center gap-1 border border-[var(--status-verified)] px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-[var(--status-verified)] hover:bg-fabric-deep"
                  />
                  <button
                    type="button"
                    onClick={() => onSwitchDesk("collector")}
                    className="bg-fabric-deep inline-flex min-h-[34px] items-center border border-[var(--hairline)] px-2 py-1 text-ink hover:border-ink"
                  >
                    2G OUTBOX
                  </button>
                </>
              )}

              {pillar.id === "studio" && (
                <>
                  {isConsumerOrPatron ? (
                    <Link
                      to="/app/studio"
                      className="bg-fabric-parchment inline-flex min-h-[34px] items-center border px-2 py-1 hover:bg-fabric-deep"
                      style={{ borderColor: accent, color: accent }}
                    >
                      OPEN STUDIO →
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenToolSlug("marketing-studio")}
                      className="bg-fabric-parchment inline-flex min-h-[34px] items-center border px-2 py-1 hover:bg-fabric-deep"
                      style={{ borderColor: accent, color: accent }}
                    >
                      OPEN STUDIO →
                    </button>
                  )}
                  <Link
                    to="/scan/lot-001"
                    className="bg-fabric-deep inline-flex min-h-[34px] items-center border border-[var(--hairline)] px-2 py-1 text-ink hover:border-ink"
                  >
                    QR PREVIEW
                  </Link>
                </>
              )}

              {pillar.id === "growth" && (
                <>
                  <Link
                    to={isMember ? "/app/circle" : "/circles"}
                    className="bg-fabric-parchment inline-flex min-h-[34px] items-center border px-2 py-1 hover:bg-fabric-deep"
                    style={{ borderColor: accent, color: accent }}
                  >
                    CIRCLES →
                  </Link>
                  <Link
                    to={isMember ? "/app/funnel" : "/funnel"}
                    className="bg-fabric-deep inline-flex min-h-[34px] items-center border border-[var(--hairline)] px-2 py-1 text-ink hover:border-ink"
                  >
                    FUNNEL BOARD
                  </Link>
                </>
              )}

              {pillar.id === "cloud" && (
                <>
                  <button
                    type="button"
                    onClick={() => togglePanel("cloud")}
                    className="bg-fabric-parchment inline-flex min-h-[34px] items-center border px-2 py-1 hover:bg-fabric-deep"
                    style={{ borderColor: accent, color: accent }}
                  >
                    {openPanel === "cloud" ? "HIDE SUITE ↑" : "BROWSE 14 ENGINES"}
                  </button>
                  <Link
                    to={cloudBase}
                    className="bg-fabric-deep inline-flex min-h-[34px] items-center border border-[var(--hairline)] px-2 py-1 text-oxblood hover:border-oxblood"
                  >
                    FULL SUITE →
                  </Link>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Expandable Panel 1: Compliance & EUDR Gate */}
      {openPanel === "compliance" && (
        <div className="mt-4 space-y-4 border-t border-[var(--hairline)] pt-4">
          {activeDesk === "farmer" && (
            <ComplianceDashboard
              onOpenSlug={(slug) => {
                onOpenToolSlug(slug);
              }}
            />
          )}
          <EUDRComplianceCenter
            tier={b2bTier}
            accent={TIER_COLOR[b2bTier]}
            onOpenSlug={(slug) => {
              onOpenToolSlug(slug);
            }}
          />
        </div>
      )}

      {/* Expandable Panel 2: Cloud AI & Scientific Suite (All 14 Engines + 8 Domain Labs) */}
      {openPanel === "cloud" && (
        <div className="mt-4 border-t border-[var(--hairline)] pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              CLOUD AI &amp; SCIENTIFIC SUITE · ALL 14 WORKBENCH ENGINES ORGANIZED BY DOMAIN
            </p>
            <Link
              to={cloudBase}
              className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood underline underline-offset-2"
            >
              LAUNCH FULL SCREEN WORKBENCH →
            </Link>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            {CLOUD_ENGINE_GROUPS.map((group) => (
              <div
                key={group.id}
                className="bg-burlap-card border border-[var(--hairline)] p-3.5"
              >
                <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
                  {group.code} · {group.title}
                </p>
                <p className="mt-1 text-xs text-slate">{group.summary}</p>
                <ul className="mt-3 divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                  {group.engines.map((engine) => (
                    <li key={engine.tab}>
                      <Link
                        to={isMember ? engine.to : `/cloud?tab=${engine.tab}`}
                        className="flex items-start justify-between gap-2 py-2 text-left transition-colors hover:bg-fabric-deep"
                      >
                        <span>
                          <span className="block font-mono text-[11px] font-medium text-ink">{engine.label}</span>
                          <span className="block text-[11px] text-slate">{engine.detail}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] uppercase text-oxblood">OPEN →</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
