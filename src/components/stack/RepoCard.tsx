import { motion } from "framer-motion";
import type { Integration } from "@/components/stack/data";
import { LICENSE_TONE_COLOR, PERSONA_COLOR, STACK_LABEL, licenseTone } from "@/components/stack/data";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function LicenseBadge({ license }: { license: string }) {
  const tone = licenseTone(license);
  const color = LICENSE_TONE_COLOR[tone];
  const lower = license.toLowerCase();
  const note = lower.includes("odbl") ? " · DATA ODBL" : lower.includes("dual") ? " · DUAL" : "";
  return (
    <span
      className="inline-flex items-center rounded-[2px] border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
      style={{ borderColor: color, color }}
    >
      {license}
      {note}
    </span>
  );
}

/**
 * Receipt-style repo card: sage header strip (rank · repo · stars),
 * license badge, personas, primitive, integration idea, risk note.
 */
export default function RepoCard({ integration }: { integration: Integration }) {
  const i = integration;
  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.7, ease: EASE }}
      className="flex flex-col rounded-[2px] border border-[var(--hairline)] bg-[var(--parchment)]"
    >
      {/* sage header strip */}
      <div className="flex items-center justify-between gap-3 bg-[var(--slate)] px-4 py-2">
        <p className="font-mono text-[10px] md:text-[11px] font-medium uppercase tracking-[0.14em] text-ink">
          № {String(i.rank).padStart(2, "0")} — {i.repo}
        </p>
        <p className="shrink-0 font-mono text-[10px] md:text-[11px] font-semibold tracking-[0.1em] text-ink">
          ★ {i.stars}
        </p>
      </div>

      <div className="flex flex-1 flex-col px-4 py-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <a
            href={i.url}
            target="_blank"
            rel="noreferrer"
            className="font-display text-xl font-semibold text-ink underline decoration-[var(--hairline)] underline-offset-4 transition-colors hover:text-oxblood hover:decoration-[var(--oxblood)]"
          >
            {i.repo.split("/")[1]}
          </a>
          <LicenseBadge license={i.license} />
          <span className="caption">{STACK_LABEL[i.pairing_stack]}</span>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-ink">{i.integration_idea}</p>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-1.5">
            {Array.from(new Set(i.personas)).map((p) => (
              <span key={p} className="flex items-center gap-1">
                <span className="block h-2 w-2 rounded-full" style={{ backgroundColor: PERSONA_COLOR[p] }} />
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">{p}</span>
              </span>
            ))}
          </span>
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
            PRIMITIVE — {i.primitive}
          </span>
        </div>

        <div className="mt-4 border-t border-[var(--hairline)] pt-3">
          <p className="font-mono text-[10px] leading-relaxed tracking-[0.04em] text-slate">
            <span className="font-semibold uppercase tracking-[0.14em] text-[var(--status-review)]">RISK — </span>
            {i.risk}
          </p>
        </div>
      </div>
    </motion.article>
  );
}
