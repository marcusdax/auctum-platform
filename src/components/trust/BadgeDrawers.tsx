import { useState } from "react";
import { motion } from "framer-motion";
import { BadgeGlyph } from "@/components/TrustStrip";
import type { BadgeType } from "@/lib/fallback-data";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface Drawer {
  type: BadgeType;
  name: string;
  descriptor: string;
  spec: string[];
  artifact: React.ReactNode;
}

const mono = "font-mono text-[11px] tracking-[0.08em]";

function LedgerLines({ lines }: { lines: string[] }) {
  return (
    <motion.ul
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
      initial="hidden"
      animate="show"
      className="space-y-1.5"
    >
      {lines.map((l) => (
        <motion.li
          key={l}
          variants={{ hidden: { opacity: 0, x: -8 }, show: { opacity: 1, x: 0, transition: { duration: 0.3, ease: EASE } } }}
          className={`${mono} border-b border-dotted border-[var(--hairline-dark)] pb-1 text-parchment`}
        >
          {l}
        </motion.li>
      ))}
    </motion.ul>
  );
}

function ArtifactFrame({ children, caption }: { children: React.ReactNode; caption: string }) {
  return (
    <div className="border border-[var(--hairline-dark)] p-4">
      {children}
      <p className="caption mt-3 !text-[var(--sage)]">{caption}</p>
    </div>
  );
}

const DRAWERS: Drawer[] = [
  {
    type: "origin",
    name: "✓ Origin verified",
    descriptor: "FARM GPS + HARVEST LOG",
    spec: [
      "SOURCE — FARM GPS FIX + HARVEST LOG",
      "A badge is a pointer to a document, not a decoration.",
      "The GPS fix and the log entry must agree, or the badge does not issue.",
    ],
    artifact: (
      <ArtifactFrame caption="EVIDENCE — ORIGIN · LOT 24-017">
        <p className={`${mono} text-parchment`}>12.6667°N 108.0500°E · PLOT ĐL-04</p>
        <div className="mt-3">
          <LedgerLines
            lines={[
              "2024-11-18 — CHERRY PICKED, 412 KG — PLOT ĐL-04",
              "2024-11-19 — CHERRY PICKED, 388 KG — PLOT ĐL-04",
              "2024-11-20 — PULPED SAME DAY — LOGGED 17:42 ICT",
            ]}
          />
        </div>
      </ArtifactFrame>
    ),
  },
  {
    type: "process",
    name: "✓ Process documented",
    descriptor: "FERMENTATION PROTOCOL + TEMP LOG",
    spec: [
      "SOURCE — FERMENTATION PROTOCOL + TEMP LOG",
      "Every protocol carries an ID; every hour carries a temperature.",
      "If it was not written down, it did not happen.",
    ],
    artifact: (
      <ArtifactFrame caption="EVIDENCE — PROCESS · PROTOCOL FF-YEAST-011">
        <p className={`${mono} text-parchment`}>FF-YEAST-011 — Saccharomyces cerevisiae · 72H</p>
        <div className="mt-3">
          <LedgerLines
            lines={[
              "H+00 — 24.1°C — INOCULATED",
              "H+12 — 25.8°C — FIRST TURN",
              "H+24 — 26.2°C — BRIX 14.1",
              "H+36 — 25.4°C — SECOND TURN",
              "H+48 — 24.0°C — BRIX 9.8",
              "H+72 — 22.8°C — DRAINED · LOGGED",
            ]}
          />
        </div>
      </ArtifactFrame>
    ),
  },
  {
    type: "quality",
    name: "✓ Quality attested",
    descriptor: "Q-GRADER SCORECARD · 3 PANELISTS",
    spec: [
      "SOURCE — Q-GRADER SCORECARD · 3 PANELISTS",
      "Numbers before adjectives. The panel scores; the ledger publishes.",
      "Unrounded scores, with the panel range stated.",
    ],
    artifact: (
      <ArtifactFrame caption="EVIDENCE — QUALITY · SCA SCORECARD">
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {[
            ["FRAGRANCE", "8.25"],
            ["FLAVOR", "8.50"],
            ["AFTERTASTE", "8.25"],
            ["ACIDITY", "8.00"],
            ["BODY", "8.50"],
            ["BALANCE", "8.25"],
            ["UNIFORMITY", "10.00"],
            ["CLEANLINESS", "10.00"],
            ["SWEETNESS", "10.00"],
            ["OVERALL", "8.25"],
          ].map(([k, v]) => (
            <p key={k} className={`${mono} flex justify-between text-parchment`}>
              <span className="text-[var(--sage)]">{k}</span>
              <span>{v}</span>
            </p>
          ))}
        </div>
        <p className={`${mono} mt-3 text-parchment`}>
          PANEL 3/3 — SCORE <span className="text-base font-semibold">82.75</span>
        </p>
        <p className={`${mono} mt-1 text-[var(--sage)]`}>UNROUNDED: 82.75 · RANGE ±1.5</p>
        <img
          src="/plate-cupping-table.png"
          alt="Cupping table — bowls, spoons and scorecards"
          loading="lazy"
          className="mt-3 w-full border border-[var(--hairline-dark)] object-cover"
          style={{ aspectRatio: "3/2" }}
        />
      </ArtifactFrame>
    ),
  },
  {
    type: "logistics",
    name: "✓ Logistics sealed",
    descriptor: "PHOTO + TIMESTAMP AT EACH HANDOFF",
    spec: [
      "SOURCE — PHOTO + TIMESTAMP AT EACH HANDOFF",
      "Three angles, a GPS fix, and a timestamp — at every change of hands.",
      "A disputed handoff flags the badge and blocks market transitions.",
    ],
    artifact: (
      <ArtifactFrame caption="EVIDENCE — LOGISTICS · CHAIN OF CUSTODY">
        <LedgerLines
          lines={[
            "FARM — 2025-01-22 08:14 ICT — SEALED",
            "↓ COLLECTOR — 2025-01-23 11:02 ICT — SEAL INTACT",
            "↓ WAREHOUSE — 2025-01-24 15:37 ICT — SEAL INTACT",
          ]}
        />
        <p className={`${mono} mt-3 text-[var(--sage)]`}>SEAL PHOTOGRAPHED · 3 ANGLES · GPS</p>
      </ArtifactFrame>
    ),
  },
  {
    type: "story",
    name: "✓ Story published",
    descriptor: "ROASTER-TO-SHELF NARRATIVE",
    spec: [
      "SOURCE — ROASTER-TO-SHELF NARRATIVE",
      "The narrative is signed, dated, and linked to the procurement ledger.",
      "A story that cannot be traced back does not get told.",
    ],
    artifact: (
      <ArtifactFrame caption="EVIDENCE — STORY · PUBLISHED NARRATIVE">
        <p className="deck text-base !text-parchment">
          "Lot 24-017 left Đắk Lắk at $5.70 a pound — the number is in the ledger, not on the label. We roasted it on
          the 4th of March and wrote that down too."
        </p>
        <p className={`${mono} mt-3 text-[var(--sage)]`}>LINKED TO PROCUREMENT LEDGER — ENTRY 24-017-P3</p>
      </ArtifactFrame>
    ),
  },
];

/**
 * trust.md S3 — five horizontal evidence drawers (full-width hairline rows).
 * Dark (navy) surface. Accordion opens 0.25s; evidence artifacts stagger in.
 */
export default function BadgeDrawers() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <div className="mt-12 border-t border-[var(--hairline-dark)]">
      {DRAWERS.map((d, i) => {
        const isOpen = open === i;
        return (
          <div key={d.type} className="border-b border-[var(--hairline-dark)]">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : i)}
              className="group flex w-full items-center gap-4 px-2 py-5 text-left transition-colors duration-200 hover:bg-[rgb(241_242_234/0.04)]"
            >
              <span className="transition-transform duration-300 group-hover:rotate-45">
                <BadgeGlyph type={d.type} status="verified" size={20} />
              </span>
              <span className="font-display text-xl text-parchment md:text-2xl">{d.name}</span>
              <span className="ml-auto hidden text-right font-mono text-[10px] md:text-[11px] uppercase tracking-[0.14em] text-[var(--sage)] sm:block">
                {d.descriptor}
              </span>
              <span className="shrink-0 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">
                {isOpen ? "CLOSE ↑" : "OPEN EVIDENCE →"}
              </span>
            </button>
            <div
              className="grid transition-[grid-template-rows] duration-[250ms] ease-out"
              style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
            >
              <div className="overflow-hidden">
                <div className="grid gap-6 px-2 pb-8 pt-2 md:grid-cols-2 md:gap-10">
                  <ul className="space-y-3">
                    {d.spec.map((s, idx) => (
                      <li
                        key={s}
                        className={
                          idx === 0
                            ? "font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--sage)]"
                            : "text-sm leading-relaxed text-parchment"
                        }
                      >
                        {s}
                      </li>
                    ))}
                  </ul>
                  {isOpen && d.artifact}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
