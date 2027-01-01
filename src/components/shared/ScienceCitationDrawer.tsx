import { useState } from "react";

export interface ScienceCitation {
  id: string;
  topic: string;
  threshold: string;
  source: string;
  summary: string;
  operationalRule: string;
}

const CITATIONS: readonly ScienceCitation[] = [
  {
    id: "sca-moisture-aw",
    topic: "Green Coffee Moisture & Water Activity Ceiling",
    threshold: "10-12% MC (washed), <= 13.0% escalation, <= 0.70 a_w",
    source: "Specialty Coffee Association (SCA) Green Coffee Standards & ICO Coffee Storage Guidelines",
    summary:
      "Washed arabica imported at 10-12% moisture maintains cup stability. Above 13.0% moisture, equilibrium relative humidity approaches 75%, accelerating lipid oxidation and cup fade.",
    operationalRule:
      "Lots at >= 12.5% MC enter daily spot checks; lots at >= 13.0% MC or > 0.70 a_w trigger Tier-1 Quality Hold.",
  },
  {
    id: "erh-mold-ladder",
    topic: "ERH Quality Ceiling vs. Fungal Growth Threshold",
    threshold: "<= 60% RH mold-free | 75% ERH quality ceiling | >= 80% RH exponential mold",
    source: "FAO / ICO Prevention of Mold Formation & Ochratoxin A (OTA) in Coffee",
    summary:
      "Aspergillus ochraceus and Penicillium species are prevented below 60% RH and accelerate rapidly above 80% RH. Quality loss begins earlier at 75% ERH before visible mold appears.",
    operationalRule:
      "Separate quality preservation (75% ERH) from mold prevention (80% ERH) on every storage dashboard.",
  },
  {
    id: "moisture-migration",
    topic: "Container-to-Warehouse Moisture Migration",
    threshold: "Delta T > 10 C across transit or dock perimeter",
    source: "International Coffee Organization (ICO) & Post-Harvest Storage Physics Literature",
    summary:
      "Direct sun, cold exterior walls, or warm ocean containers discharged into cool coastal air drive localized vapor condensation inside outer bags even when ambient warehouse sensors read normal.",
    operationalRule:
      "Stratify rack checks (top tier and dock-door perimeter) after container discharge and cold coastal nights.",
  },
  {
    id: "hermetic-liner",
    topic: "Hermetic Barrier Liners & Handling Integrity",
    threshold: "Zero hook punctures; intact heat/tie seal",
    source: "Journal of Stored Products Research (Hermetic Coffee Storage Trials)",
    summary:
      "Multi-layer polyethylene barrier liners stabilize internal water activity and slow flavor fading over 6-12 months, provided the liner is never punctured by dock hooks.",
    operationalRule:
      "Require explicit No-Hooks confirmation during devanning before sealing a Container Evidence Receipt.",
  },
  {
    id: "soluble-mass-balance",
    topic: "2.6:1 Green-to-Soluble Mass Balance",
    threshold: "2.6 kg green coffee equivalent per 1.0 kg soluble coffee",
    source: "ICO Conversion Factors & EU Deforestation Regulation (EUDR) Mass-Balance Guidance",
    summary:
      "Standard green-bean equivalent conversion verifies that declared certified soluble volumes match audited green coffee input weights.",
    operationalRule:
      "Enforce integer-gram input/output validation in Steward Commercial & Boundaries before certificate export.",
  },
];

/**
 * Advisory scientific citation drawer for Warehouse Climate/ERH and Steward Science Lab.
 * Grounded in SCA/ICO/FAO and peer-reviewed storage physics; never overrides deterministic rules.
 */
export default function ScienceCitationDrawer({
  buttonLabel = "Scientific Evidence & Thresholds",
  filterIds,
}: {
  buttonLabel?: string;
  filterIds?: string[];
}) {
  const [open, setOpen] = useState(false);
  const items = filterIds ? CITATIONS.filter((c) => filterIds.includes(c.id)) : CITATIONS;

  const handleDownloadBrief = () => {
    const lines = [
      "# AUCTUM.COFFEE Scientific Threshold & Citation Brief",
      "",
      "Advisory documentary reference. Deterministic rules in packages/domain decide all gate verdicts.",
      "",
      ...items.flatMap((c) => [
        `## ${c.topic}`,
        `- **Threshold:** ${c.threshold}`,
        `- **Reference:** ${c.source}`,
        `- **Summary:** ${c.summary}`,
        `- **Operational rule:** ${c.operationalRule}`,
        "",
      ]),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "auctum-scientific-citations-brief.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-[36px] cursor-pointer border border-[var(--hairline)] bg-burlap-card px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink hover:border-ink"
      >
        {buttonLabel}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Scientific evidence and threshold citations"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto border border-[var(--hairline)] bg-fabric-parchment p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--hairline)] pb-3">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                  SCIENTIFIC REFERENCES · ADVISORY ONLY
                </p>
                <h3 className="mt-1 font-display text-2xl text-ink">
                  Peer-Reviewed Thresholds Behind AUCTUM Gates
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close scientific references"
                className="min-h-[40px] cursor-pointer border border-[var(--hairline)] bg-burlap-card px-3 font-mono text-xs text-ink hover:border-ink"
              >
                ✕
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate">
              Every warehouse hold and steward compliance gate maps to a published physical or regulatory standard.
              Use this brief when explaining holds to importers, roasters, or auditors.
            </p>

            <div className="mt-4 space-y-3">
              {items.map((c) => (
                <article key={c.id} className="border border-[var(--hairline)] bg-burlap-card p-3.5 text-xs">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="font-display text-base text-ink">{c.topic}</h4>
                    <span className="font-mono text-[10px] font-semibold text-oxblood">{c.threshold}</span>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-slate">{c.source}</p>
                  <p className="mt-2 leading-relaxed text-ink">{c.summary}</p>
                  <p className="mt-1.5 font-mono text-[11px] text-ink">
                    <strong>AUCTUM rule:</strong> {c.operationalRule}
                  </p>
                </article>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] pt-3">
              <span className="font-mono text-[10px] text-slate">
                Deterministic rules decide · Citations are documentary
              </span>
              <button
                type="button"
                onClick={handleDownloadBrief}
                className="min-h-[40px] cursor-pointer bg-[var(--ink)] px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-parchment"
              >
                Export Citation Brief (.md)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
