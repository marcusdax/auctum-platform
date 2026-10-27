/**
 * Flavor Foundry Phase 8 — the credential ladder, as people see it. A level badge (profile pages, lot cards, the farmer picker) and the
 * Market card that says where you stand and what is next. The level gates two actions and nothing else: it never changes a fee or a price.
 */
import { Link } from "react-router-dom";
import { LADDER_LEVELS, LEVEL_LABEL, LEVEL_MEANS, ladderProgress, levelIndex, type LadderLevel } from "@/lib/ladder";
import { useMyLadder, useProfileLadder } from "@/lib/ladderData";

const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";

export function LevelBadge({ level, accent = "var(--sage, #4a6b4f)", cleanLots }: { level: LadderLevel; accent?: string; cleanLots?: number }) {
  const solid = level === "partner" || level === "proven";
  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2 py-0.5 ${mono} font-semibold`}
      style={solid ? { borderColor: accent, color: "#fff", background: accent } : { borderColor: level === "qualified" ? accent : "var(--hairline)", color: level === "qualified" ? accent : "var(--slate)" }}
      title={LEVEL_MEANS[level]}
      data-testid="level-badge"
      data-level={level}
    >
      {LEVEL_LABEL[level]}
      {typeof cleanLots === "number" && cleanLots > 0 && <span className="font-normal opacity-90">· {cleanLots} CLEAN {cleanLots === 1 ? "LOT" : "LOTS"}</span>}
    </span>
  );
}

/** Profile page: a farmer's level and clean-lot count, or a roaster's Buyer Literate mark. Renders nothing for other accounts. */
export function ProfileLadderBadge({ profileId }: { profileId: string }) {
  const l = useProfileLadder(profileId);
  if (!l) return null;
  if (l.persona === "farmer") {
    return (
      <div className="mt-4" data-testid="profile-ladder">
        <LevelBadge level={l.level} cleanLots={l.cleanLots} />
        <p className="mt-2 max-w-xl text-sm text-slate">{LEVEL_MEANS[l.level]} Earned from the public record, not paid for.</p>
      </div>
    );
  }
  if (!l.buyerLiterate) return null;
  return (
    <div className="mt-4" data-testid="profile-ladder">
      <span className={`inline-flex border px-2 py-0.5 ${mono} font-semibold`} style={{ borderColor: "var(--sage, #4a6b4f)", color: "var(--sage, #4a6b4f)" }} data-testid="buyer-literate-badge">BUYER LITERATE</span>
      <p className="mt-2 max-w-xl text-sm text-slate">Finished Track F, Buyer Literacy: reads a True Price Receipt and a cupping sheet.</p>
    </div>
  );
}

const CRED_STATE: Record<string, string> = {
  active: "CURRENT",
  expiring: "CURRENT · RENEW SOON",
  stale: "CURRENT · REFRESHER DUE",
  probation: "ON PROBATION",
  lapsed: "LAPSED",
  not_held: "NOT HELD",
};

/** Market › LOT REQUESTS: where you stand on the ladder and what is next. */
export function LadderCard({ accent, persona }: { accent: string; persona: string | null | undefined }) {
  const { ladder } = useMyLadder();
  if (!ladder || (persona !== "farmer" && persona !== "roaster")) return null;
  if (persona === "roaster") {
    return (
      <div className="mt-4 border border-[var(--hairline)] p-3" data-testid="ladder-card">
        <p className={`${mono} text-slate`}>
          BUYER LITERACY (TRACK F) · {CRED_STATE[ladder.credentials.buyerLiterate] ?? "NOT HELD"} · OPTIONAL, NEVER REQUIRED TO REQUEST A LOT
        </p>
        <p className="mt-1 text-sm text-slate">
          It shows farmers you can read a True Price Receipt and a cupping sheet. <Link to="/app/learn" className="underline" style={{ color: accent }}>FINISH TRACK F IN LEARN →</Link>
        </p>
      </div>
    );
  }
  const level = ladder.level ?? "listed";
  const prog = ladderProgress(level, ladder.record.cleanLots);
  return (
    <div className="mt-4 border border-[var(--hairline)] p-3" data-testid="ladder-card">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`${mono} text-slate`}>YOUR LEVEL</span>
        <LevelBadge level={level} accent={accent} cleanLots={ladder.record.cleanLots} />
      </div>
      <ol className="mt-3 grid gap-2 sm:grid-cols-4" aria-label="Ladder levels">
        {LADDER_LEVELS.map((l) => (
          <li key={l} className="border border-[var(--hairline)] p-2" style={levelIndex(l) <= levelIndex(level) ? { borderColor: accent } : undefined}>
            <p className={`${mono} font-semibold`} style={{ color: levelIndex(l) <= levelIndex(level) ? accent : "var(--slate)" }}>{levelIndex(l) <= levelIndex(level) ? "✓ " : ""}{LEVEL_LABEL[l]}</p>
            <p className="mt-1 text-xs text-slate">{LEVEL_MEANS[l]}</p>
          </li>
        ))}
      </ol>
      {ladder.next && <p className="mt-3 text-sm text-ink">{ladder.next}</p>}
      {prog && prog.label.startsWith("clean") && <p className={`mt-1 ${mono} text-slate`}>{prog.have} OF {prog.need} {prog.label.toUpperCase()}</p>}
      <p className={`mt-2 ${mono} text-slate`}>
        FERMENTATION OPERATOR (TRACK G) · {CRED_STATE[ladder.credentials.fermentOperator] ?? "NOT HELD"}
        {ladder.record.failedLots + ladder.record.disputedLots > 0 && ` · ${ladder.record.failedLots} LOT${ladder.record.failedLots === 1 ? "" : "S"} WITH A FAILED CUPPING · ${ladder.record.disputedLots} DISPUTED`}
        {ladder.record.bestScore != null && ` · BEST INDEPENDENT CUPPING ${ladder.record.bestScore}`}
      </p>
      {level === "listed" && (
        <p className="mt-1 text-sm text-slate">
          <Link to="/app/learn" className="underline" style={{ color: accent }}>START TRACK G IN LEARN →</Link> Free, and it is the only thing between you and your first roaster request.
        </p>
      )}
      <p className={`mt-2 ${mono} text-slate`}>YOUR LEVEL IS EARNED FROM YOUR RECORD AND CANNOT BE BOUGHT. IT NEVER CHANGES A FEE OR A PRICE.</p>
    </div>
  );
}
