/**
 * Cross-Cutting: Role-Scoped Compliance & Traceability Center.
 * Mounted in Biz.tsx above the tools grid.
 * - Farmer: plain language only (no regulatory acronyms), plot readiness + journey share + proof card.
 * - Roaster: supplier attestations, DDS wizard, blend check, Merkle proof, Track F link.
 * - Shop: supplier attestation status, consumer transparency badge, chain of custody, Track F link.
 */
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { buildMerkleProofCard } from "@/lib/eudr";
import { EUAIActPanel } from "@/components/shared/EUAIActPanel";

interface EUDRComplianceCenterProps {
  tier: "farmer" | "roaster" | "shop";
  accent: string;
  onOpenSlug: (slug: string) => void;
}

export const EUDRComplianceCenter: FC<EUDRComplianceCenterProps> = ({
  tier,
  accent,
  onOpenSlug,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [showAiGov, setShowAiGov] = useState(false);

  const handleDownloadMerkleProof = async () => {
    setDownloading(true);
    try {
      const table = tier === "farmer" ? "plots" : "eudr_supplier_declarations";
      const { data } = await supabase.from(table).select("*").limit(100);
      const card = await buildMerkleProofCard(
        `${tier}:${table}`,
        (data as Array<Record<string, unknown>> | null) ?? [],
      );
      const blob = new Blob([JSON.stringify(card, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `auctum-${tier}-proof-card-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  const title =
    tier === "farmer"
      ? "EXPORT READINESS & LOT JOURNEY"
      : tier === "roaster"
        ? "EUDR COMPLIANCE & AI GOVERNANCE CENTER"
        : "SOURCING TRANSPARENCY & AI GOVERNANCE CENTER";

  const actions: Array<{ label: string; slug?: string; to?: string; onClick?: () => void }> =
    tier === "farmer"
      ? [
          { label: "EXPORT READINESS →", slug: "eudr-compliance" },
          { label: "LOT JOURNEY RECORD →", slug: "lot-provenance-share" },
          { label: downloading ? "BUILDING PROOF…" : "DOWNLOAD PROOF CARD ↓", onClick: handleDownloadMerkleProof },
          { label: "BUYER LITERACY (TRACK F) →", to: "/app/learn" },
        ]
      : tier === "roaster"
        ? [
            { label: "SUPPLIER ATTESTATION →", slug: "eudr-supplier-check" },
            { label: "DDS WIZARD →", slug: "eudr-dds-import" },
            { label: "BLEND CHECK →", slug: "blend-eudr-validator" },
            { label: downloading ? "BUILDING PROOF…" : "MERKLE PROOF ↓", onClick: handleDownloadMerkleProof },
            { label: "TRACK F GUIDE →", to: "/app/learn" },
          ]
        : [
            { label: "PROCUREMENT STATUS →", slug: "procurement-eudr-status" },
            { label: "TRANSPARENCY BADGE →", slug: "eudr-transparency-badge" },
            { label: "STORY LEDGER →", slug: "story-ledger" },
            { label: "TRACK F GUIDE →", to: "/app/learn" },
          ];

  return (
    <section className="bg-burlap-card space-y-3 border border-[var(--hairline)] p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
            {title}
          </div>
          <div className="mt-0.5 text-[10px] text-slate">
            {tier === "farmer"
              ? "Keep your farm records ready for export buyers and share a scannable proof link on every lot."
              : tier === "roaster"
                ? "Verify supplier attestations, prepare TRACES-NT due diligence dossiers, and validate blends before export (EUDR: 30 Dec 2026 large/medium · 30 Jun 2027 micro/small · 30 Dec 2027 soluble; the EU importer stays legal Operator)."
                : "Track supplier compliance status and publish scannable farm-to-cup proof badges on your bags and menu ahead of EUDR 30 Dec 2026 / 30 Jun 2027 / 30 Dec 2027."}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowAiGov((v) => !v)}
          className="bg-fabric-deep border border-[var(--hairline)] px-2.5 py-1 text-[9px] uppercase tracking-[0.12em] text-ink hover:border-ink"
        >
          {showAiGov ? "HIDE AI AUDIT LOG" : "AI AUDIT LOG (ART. 12)"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {(tier === "farmer"
          ? [
              { step: "01", label: "Map your plot", slug: "plot-map" },
              { step: "02", label: "Record lot steps", slug: "lot-provenance-share" },
              { step: "03", label: "Check export readiness", slug: "eudr-compliance" },
            ]
          : tier === "roaster"
            ? [
                { step: "01", label: "Verify suppliers", slug: "eudr-supplier-check" },
                { step: "02", label: "Check blend lots", slug: "blend-eudr-validator" },
                { step: "03", label: "Submit TRACES-NT DDS", slug: "eudr-dds-import" },
              ]
            : [
                { step: "01", label: "Check supplier status", slug: "procurement-eudr-status" },
                { step: "02", label: "Draft menu copy", slug: "ai-menu-copy" },
                { step: "03", label: "Print QR / NFC badge", slug: "eudr-transparency-badge" },
              ]
        ).map((item) => (
          <button
            key={item.step}
            type="button"
            onClick={() => onOpenSlug(item.slug)}
            className="bg-fabric-deep flex items-center gap-2 border border-[var(--hairline)] px-2.5 py-2 text-left transition-colors hover:border-ink"
          >
            <span className="text-[9px] font-semibold" style={{ color: accent }}>
              {item.step}
            </span>
            <span className="text-[10px] text-ink">{item.label} →</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {actions.map((act) =>
          act.to ? (
            <Link
              key={act.label}
              to={act.to}
              className="bg-burlap-band border border-[var(--hairline)] px-2.5 py-1 text-[9px] uppercase tracking-[0.12em] text-ink hover:border-ink"
            >
              {act.label}
            </Link>
          ) : (
            <button
              key={act.label}
              type="button"
              onClick={act.onClick ?? (() => act.slug && onOpenSlug(act.slug))}
              className="bg-fabric-parchment border px-2.5 py-1 text-[9px] uppercase tracking-[0.12em] hover:bg-fabric-deep"
              style={{ borderColor: accent, color: accent }}
            >
              {act.label}
            </button>
          ),
        )}
      </div>

      {showAiGov && <EUAIActPanel tier={tier} accent={accent} />}
    </section>
  );
};
