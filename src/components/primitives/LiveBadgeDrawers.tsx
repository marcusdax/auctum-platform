/**
 * LiveBadgeDrawers — the five-badge evidence drawers, wired to live
 * `trust_badges` rows for a featured lot. Statuses drive the
 * green/amber/red strip semantics; falls back to bundled constants.
 * Dark (navy) surface — Trust hub only.
 */
import { useEffect, useState } from "react";
import { BadgeGlyph } from "@/components/TrustStrip";
import { supabase } from "@/lib/supabase";
import type { BadgeStatus, BadgeType } from "@/lib/fallback-data";

const TYPE_MAP: Record<string, BadgeType> = {
  origin_verified: "origin",
  process_documented: "process",
  quality_attested: "quality",
  logistics_sealed: "logistics",
  story_published: "story",
  origin: "origin",
  process: "process",
  quality: "quality",
  logistics: "logistics",
  story: "story",
};

const ORDER: BadgeType[] = ["origin", "process", "quality", "logistics", "story"];

const SPEC: Record<BadgeType, { name: string; descriptor: string; remedy: string }> = {
  origin: {
    name: "Origin verified",
    descriptor: "FARM GPS + HARVEST LOG",
    remedy: "REMEDY — PUBLISH THE GPS FIX + HARVEST LOG; THEY MUST AGREE.",
  },
  process: {
    name: "Process documented",
    descriptor: "FERMENTATION PROTOCOL + TEMP LOG",
    remedy: "REMEDY — LOG THE PROTOCOL ID AND HOURLY TEMPERATURES.",
  },
  quality: {
    name: "Quality attested",
    descriptor: "Q-GRADER SCORECARD · 3 PANELISTS",
    remedy: "REMEDY — CONVENE A PANEL OF 3; PUBLISH THE UNROUNDED SCORE.",
  },
  logistics: {
    name: "Logistics sealed",
    descriptor: "PHOTO + TIMESTAMP AT EACH HANDOFF",
    remedy: "REMEDY — RE-VERIFY THE HANDOFF: PHOTO + TIMESTAMP + GPS.",
  },
  story: {
    name: "Story published",
    descriptor: "ROASTER-TO-SHELF NARRATIVE",
    remedy: "REMEDY — SIGN AND DATE THE NARRATIVE; LINK THE PROCUREMENT ENTRY.",
  },
};

interface LiveBadge {
  id: string;
  type: BadgeType;
  status: BadgeStatus;
  evidence: string;
  hash: string;
  prevHash: string;
}

const FALLBACK: LiveBadge[] = ORDER.map((t, i) => ({
  id: `fb-${t}`,
  type: t,
  status: i === 3 ? "in_review" : "verified",
  evidence: SPEC[t].descriptor,
  hash: `${t.toUpperCase().slice(0, 4)}…${(i + 1).toString().padStart(2, "0")}FB`,
  prevHash: i === 0 ? "0X0 — GENESIS" : `${ORDER[i - 1].toUpperCase().slice(0, 4)}…${i.toString().padStart(2, "0")}FB`,
}));

const STATUS_COLOR: Record<BadgeStatus, string> = {
  verified: "var(--status-verified)",
  in_review: "var(--status-review)",
  flagged: "var(--status-flagged)",
};

const short = (h: string | null | undefined): string => {
  if (!h) return "—";
  if (h === "0x0") return "0X0 — GENESIS";
  const clean = h.replace(/[^a-zA-Z0-9]/g, "");
  return clean.length >= 8 ? `${clean.slice(0, 4).toUpperCase()}…${clean.slice(-4).toUpperCase()}` : h;
};

/**
 * Rows of live badge evidence. `entityId` pins to one lot; omit to use
 * the first lot the ledger returns. Status glyph colors are live.
 */
export default function LiveBadgeDrawers({ entityId }: { entityId?: string }) {
  const [badges, setBadges] = useState<LiveBadge[]>(FALLBACK);
  const [source, setSource] = useState<"LIVE" | "FALLBACK">("FALLBACK");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // demo lot codes ("lot-002") are not row ids: keep the bundled badges
    if (entityId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entityId)) return;
    (async () => {
      try {
        let q = supabase
          .from("trust_badges")
          .select("id,entity_id,badge_type,status,evidence_note,hash,prev_hash,created_at")
          .eq("entity_type", "lot")
          .order("created_at", { ascending: true });
        if (entityId) q = q.eq("entity_id", entityId);
        const { data, error } = await q;
        if (cancelled || error || !data || data.length === 0) return;
        const rows = data as {
          id: string;
          entity_id: string;
          badge_type: string;
          status: string;
          evidence_note: string | null;
          hash: string | null;
          prev_hash: string | null;
        }[];
        const target = entityId ?? rows[0].entity_id;
        const mine = rows.filter((r) => r.entity_id === target);
        if (mine.length === 0) return;
        const mapped: LiveBadge[] = mine.map((r) => ({
          id: r.id,
          type: TYPE_MAP[r.badge_type] ?? "origin",
          status: (r.status === "verified" || r.status === "flagged" ? r.status : "in_review") as BadgeStatus,
          evidence: r.evidence_note ?? SPEC[TYPE_MAP[r.badge_type] ?? "origin"].descriptor,
          hash: short(r.hash),
          prevHash: short(r.prev_hash),
        }));
        mapped.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
        setBadges(mapped);
        setSource("LIVE");
      } catch {
        /* fallback constants stand */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [entityId]);

  return (
    <div className="mt-12 border-t border-[var(--hairline-dark)]">
      <p className="caption mt-3 !text-[var(--sage)]">
        LIVE BADGE REGISTER — {source === "LIVE" ? "LEDGER ROWS, READ DIRECT" : "LEDGER OFFLINE · BUNDLED EVIDENCE"}
      </p>
      {badges.map((b) => {
        const spec = SPEC[b.type];
        const isOpen = open === b.id;
        const color = STATUS_COLOR[b.status];
        return (
          <div key={b.id} className="border-b border-[var(--hairline-dark)]">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : b.id)}
              className="group flex w-full items-center gap-4 px-2 py-5 text-left transition-colors duration-200 hover:bg-[rgb(241_242_234/0.04)]"
            >
              <span className="transition-transform duration-300 group-hover:rotate-45">
                <BadgeGlyph type={b.type} status={b.status} size={20} />
              </span>
              <span className="font-display text-xl text-parchment md:text-2xl">
                {b.status === "verified" ? "✓ " : b.status === "flagged" ? "⚑ " : "◷ "}
                {spec.name}
              </span>
              <span
                className="border px-2 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
                style={{ borderColor: color, color }}
              >
                {b.status.replace("_", " ")}
              </span>
              <span className="ml-auto hidden text-right font-mono text-[10px] md:text-[11px] uppercase tracking-[0.14em] text-[var(--sage)] sm:block">
                {spec.descriptor}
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
                <div className="px-2 pb-8 pt-2">
                  <div className="border border-[var(--hairline-dark)] p-4">
                    <p className="font-mono text-[11px] tracking-[0.08em] text-parchment">{b.evidence}</p>
                    <p className="mt-3 border-t border-dotted border-[var(--hairline-dark)] pt-2 font-mono text-[10px] tracking-[0.08em] text-[var(--sage)]">
                      HASH {b.hash} / PREV {b.prevHash}
                    </p>
                    {b.status !== "verified" && (
                      <p
                        className="mt-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                        style={{ color }}
                      >
                        {spec.remedy}
                      </p>
                    )}
                    <p className="caption mt-3 !text-[var(--sage)]">
                      EVIDENCE — {b.type.toUpperCase()} · {source === "LIVE" ? "FROM THE LEDGER" : "BUNDLED PROOF"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
