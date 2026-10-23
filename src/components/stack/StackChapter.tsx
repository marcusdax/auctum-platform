import { motion } from "framer-motion";
import type { Integration, Persona, StackId } from "@/components/stack/data";
import { PERSONA_COLOR, STACK_LABEL } from "@/components/stack/data";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export interface FlowNode {
  /** Node heading — repo short name or an in-house artifact */
  label: string;
  /** Mono descriptor line under the heading */
  sub: string;
  /** Slugs of integrations this node is built with (pulls persona dots) */
  slugs: string[];
  /** True for gaps Auctum builds itself */
  inHouse?: boolean;
}

interface StackChapterProps {
  stackId: StackId;
  index: string;
  deck: string;
  nodes: FlowNode[];
  integrations: Integration[];
}

function PersonaDots({ personas }: { personas: Persona[] }) {
  const unique = Array.from(new Set(personas));
  return (
    <span className="flex items-center gap-1.5" role="img" aria-label={`Serves: ${unique.join(", ")}`}>
      {unique.map((p) => (
        <span
          key={p}
          title={p}
          className="block h-2 w-2 rounded-full"
          style={{ backgroundColor: PERSONA_COLOR[p] }}
        />
      ))}
    </span>
  );
}

/**
 * Ledger-flow diagram: hairline repo nodes joined by mono connector arrows.
 * Each node carries tier-color dots for the personas it serves.
 */
export default function StackChapter({ stackId, index, deck, nodes, integrations }: StackChapterProps) {
  const bySlug = new Map(integrations.map((i) => [i.slug, i]));

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.7, ease: EASE }}
      className="border-t border-[var(--hairline)]"
      aria-label={STACK_LABEL[stackId]}
    >
      <div className="mx-auto max-w-[1296px] px-4 py-12 md:px-8 md:py-16">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
          <span className="font-mono text-xs tracking-[0.14em] text-slate">{index}</span>
          <h3 className="font-display text-2xl md:text-3xl font-semibold text-ink">{STACK_LABEL[stackId]}</h3>
          <span className="ml-auto caption">{deck}</span>
        </div>

        <div className="mt-8 flex flex-col items-stretch gap-0 lg:flex-row lg:items-stretch">
          {nodes.map((node, i) => {
            const repos = node.slugs
              .map((s) => bySlug.get(s))
              .filter((r): r is Integration => Boolean(r));
            const personas = repos.flatMap((r) => r.personas);
            return (
              <div key={node.label} className="flex flex-col lg:flex-row lg:flex-1 lg:items-stretch">
                {/* connector */}
                {i > 0 && (
                  <div className="flex items-center justify-center py-1 lg:px-2 lg:py-0" aria-hidden="true">
                    <span className="font-mono text-sm text-oxblood lg:hidden">↓</span>
                    <span className="hidden font-mono text-sm text-oxblood lg:block">—→</span>
                  </div>
                )}
                {/* node */}
                <div
                  className={`flex-1 rounded-[2px] border px-4 py-4 ${
                    node.inHouse
                      ? "border-dashed border-[var(--oxblood)]"
                      : "border-[var(--hairline)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-mono text-[12px] md:text-[13px] font-semibold uppercase tracking-[0.08em] text-ink">
                      {node.label}
                    </p>
                    {personas.length > 0 && <PersonaDots personas={personas} />}
                  </div>
                  <p className="mt-2 font-mono text-[10px] md:text-[11px] uppercase tracking-[0.12em] text-slate">
                    {node.sub}
                  </p>
                  {node.inHouse && (
                    <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.18em] text-oxblood">
                      AUCTUM IN-HOUSE — NO MATURE OSS
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </motion.section>
  );
}
