import { useState } from "react";
import { motion } from "framer-motion";
import HashChainBlock from "@/components/HashChainBlock";
import type { TrustBadge } from "@/lib/fallback-data";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Ledger entry labels — trust.md S4, verbatim. */
const ENTRY_LABELS = [
  'REVIEW — ★ 4.9 — SHOP "LAC DUONG ROASTERY"',
  "CUPPING — PANEL 3/3 — 86.00",
  "CERTIFICATION — CUPPER_TIER_2 — RENEWED",
  "FLOOR PAYMENT — $3,000 — SETTLED IN 3 BD",
  "DISPUTE — 0 OPEN · 1 RESOLVED 2024",
  "HANDOFF — SEALED — PHOTO + TIMESTAMP",
];

/** Fallback hash chain fragments (from the bundled proof lots). */
const FALLBACK_CHAIN: [string, string][] = [
  ["9F3A…C21B", "7D04…A98E"],
  ["44BE…07F1", "9F3A…C21B"],
  ["B702…55D9", "44BE…07F1"],
  ["E1A8…9C03", "B702…55D9"],
  ["27F4…61AA", "E1A8…9C03"],
  ["8C19…D47E", "27F4…61AA"],
];

interface ReputationLedgerProps {
  /** live trust_badges (hash / prev_hash chain) — falls back gracefully */
  badges: TrustBadge[];
}

/**
 * trust.md S4 — six hash-chained ledger blocks, CHAINED top to bottom.
 * Hashes read from live trust_badges where available. On scroll each block
 * lights and the running readout counts CHAIN DEPTH — {N}.
 * Hover a block to reveal the full HASH / PREV in a mono tooltip.
 */
export default function ReputationLedger({ badges }: ReputationLedgerProps) {
  const [depth, setDepth] = useState(0);

  const entries = ENTRY_LABELS.map((label, i) => {
    const live = badges[i];
    const [fbHash, fbPrev] = FALLBACK_CHAIN[i];
    return {
      label,
      hash: live?.hash ?? fbHash,
      prev: live?.prev_hash ?? fbPrev,
    };
  });

  return (
    <div className="mt-12 grid gap-10 lg:grid-cols-12">
      {/* mobile sticky depth chip */}
      <p className="sticky top-20 z-30 -mb-2 w-fit border border-[var(--hairline-dark)] bg-[var(--c-trust)] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-parchment lg:hidden">
        CHAIN DEPTH — {depth}
      </p>

      {/* the chain */}
      <div className="lg:col-span-7">
        {entries.map((e, i) => (
          <motion.div
            key={e.label}
            initial={{ opacity: 0.3 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: false, amount: 0.6 }}
            transition={{ duration: 0.5, ease: EASE }}
            onViewportEnter={() => setDepth((d) => Math.max(d, i + 1))}
            className="group relative"
          >
            <HashChainBlock
              label={e.label}
              hash={e.hash}
              prevHash={e.prev}
              chained={i < entries.length - 1}
            />
            {/* full HASH / PREV mono tooltip on hover */}
            <div className="pointer-events-none absolute left-1/2 top-0 z-20 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap border border-[var(--hairline-dark)] bg-[var(--ink)] px-3 py-1.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100 md:block">
              <span className="font-mono text-[10px] tracking-[0.08em] text-parchment">
                HASH {e.hash} / PREV {e.prev}
              </span>
            </div>
          </motion.div>
        ))}
      </div>

      {/* right rail explainer — parchment card on navy */}
      <aside className="lg:col-span-5">
        <div className="lg:sticky lg:top-24">
          <p className="hidden font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--sage)] lg:block">
            CHAIN DEPTH — {depth}
          </p>
          <div className="mt-4 border border-[var(--hairline)] bg-[var(--parchment)] p-6 md:p-8">
            <p className="kicker">REPLAYABLE GROUND TRUTH</p>
            <hr className="rule mt-3 mb-5" />
            <p className="font-display text-xl italic leading-relaxed text-ink md:text-2xl">
              Reviews, cupping scores, certification status, dispute history — appended, hash-chained, exportable
              (WORM). If you did not write it down, it did not happen.
            </p>
            <p className="caption mt-6">HASH-CHAINED · EXPORTABLE · WORM</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
