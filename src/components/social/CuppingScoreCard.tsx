/**
 * A closed cupping panel's full result: total, spread, the ten SCA attributes, descriptors and (when the
 * table wasn't blind, or it's closed so everyone can see) the per-cupper breakdown. Used on a lot's public
 * /scan/:lot page (the score cards a QR code lands on) and anywhere else a closed CuppingGroup needs its
 * own card, distinct from PostCard's compact feed version of the same result.
 */
import { Link } from "react-router-dom";
import { AvatarStack } from "@/components/social/ui";
import { timeAgo, type CuppingGroup } from "@/lib/social/api";

const ATTR_LABEL: Record<string, string> = {
  fragrance: "FRAGRANCE / AROMA", flavor: "FLAVOR", aftertaste: "AFTERTASTE", acidity: "ACIDITY", body: "BODY",
  balance: "BALANCE", uniformity: "UNIFORMITY", clean_cup: "CLEAN CUP", sweetness: "SWEETNESS", overall: "OVERALL",
};

export default function CuppingScoreCard({ group, accent }: { group: CuppingGroup; accent: string }) {
  const r = group.result;
  const panel = [group.convener, group.farmer, group.roaster].filter((m): m is NonNullable<typeof m> => !!m?.name);
  return (
    <div className="border border-[var(--hairline)] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
          CUPPING PANEL · {group.protocol.toUpperCase()}{group.blind && " · BLIND"}
        </p>
        {group.closedAt && <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">CLOSED {timeAgo(group.closedAt)} AGO</span>}
      </div>
      <p className="mt-1 font-display text-lg text-ink">{group.name}</p>
      {r ? (
        <>
          <div className="mt-2 flex items-baseline gap-4">
            <p className="font-serif text-5xl text-ink">{Number(r.mean).toFixed(2)}</p>
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              <p>{r.cuppers} {r.cuppers === 1 ? "CUPPER" : "CUPPERS"} · MEDIAN {Number(r.median).toFixed(2)}</p>
              <p>RANGE {Number(r.min).toFixed(2)}–{Number(r.max).toFixed(2)}{r.sd != null && ` · σ ${Number(r.sd).toFixed(2)}`}</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
            {Object.entries(r.attributes).filter(([k]) => k !== "defects").map(([k, v]) => (
              <div key={k} className="flex items-center gap-2">
                <span className="w-32 shrink-0 font-mono text-[9px] uppercase tracking-[0.08em] text-slate">{ATTR_LABEL[k] ?? k.replace(/_/g, " ")}</span>
                <span className="h-1.5 flex-1 bg-[var(--hairline)]"><span className="block h-1.5" style={{ width: `${Math.min(100, (Number(v) / 10) * 100)}%`, background: accent }} /></span>
                <span className="w-8 shrink-0 text-right font-mono text-[10px] text-ink">{Number(v).toFixed(2)}</span>
              </div>
            ))}
          </div>
          {r.descriptors.length > 0 && (
            <p className="mt-3 border-t border-[var(--hairline)] pt-2 text-sm text-ink">{r.descriptors.join(" · ")}</p>
          )}
          {group.scores && group.scores.length > 0 && (
            <div className="mt-3 border-t border-[var(--hairline)] pt-2">
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">BY CUPPER</p>
              <ul className="mt-1 space-y-0.5">
                {group.scores.map((s, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-ink">
                    <span>{s.cupper}{s.descriptors.length > 0 && <span className="normal-case tracking-normal text-slate"> — {s.descriptors.join(", ")}</span>}</span>
                    <span className="shrink-0">{Number(s.total).toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">RESULT PENDING.</p>
      )}
      {panel.length > 0 && (
        <div className="mt-3 flex items-center gap-2 border-t border-[var(--hairline)] pt-2">
          <AvatarStack people={panel} />
          <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate">
            CONVENED BY {group.convener.name.toUpperCase()}
            {group.farmer && ` · FARMER ${group.farmer.name.toUpperCase()}`}
            {group.roaster && ` · ROASTER ${group.roaster.name.toUpperCase()}`}
          </span>
        </div>
      )}
      {group.space && (
        <Link to={`/app/feed?tab=spaces&space=${group.space.slug}`} className="mt-2 inline-block font-mono text-[9px] uppercase tracking-[0.12em] underline" style={{ color: accent }}>
          SEE THE DISCUSSION →
        </Link>
      )}
    </div>
  );
}
