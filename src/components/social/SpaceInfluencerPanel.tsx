import { useMemo, useState } from "react";
import { Btn, Cap, In, Sel } from "@/components/oss/kit";
import { useTable, newId } from "@/lib/store";
import {
  buildCreatorAttributionUrl,
  CREATOR_DELIVERABLES,
  CREATOR_TIERS,
  creatorTierLabel,
  DEFAULT_FTC_DISCLOSURE,
  evaluateCreatorBrief,
  FALLBACK_CREATOR_COLLABS,
  type CreatorCollab,
  type CreatorDeliverable,
  type CreatorTier,
} from "@/lib/influencerEngine";

/**
 * Creator & Influencer Engagement panel embedded directly inside SpacesHub SpacePage.
 * Displays active hosts/creators for the Space, lets anyone copy a zero-PII attribution
 * link, and gives Space moderators an inline "+ Invite Creator" form synced with
 * Marketing Studio Pro's shared creator_collabs table.
 */
export default function SpaceInfluencerPanel({
  spaceSlug,
  spaceName,
  accent,
  isMod,
}: {
  spaceSlug: string;
  spaceName: string;
  accent: string;
  isMod: boolean;
}) {
  const { rows, insert } = useTable<CreatorCollab>("creator_collabs", FALLBACK_CREATOR_COLLABS);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [handle, setHandle] = useState("");
  const [tier, setTier] = useState<CreatorTier>("cupping_host");
  const [deliverable, setDeliverable] = useState<CreatorDeliverable>("Live Cupping");
  const [lotCode, setLotCode] = useState("25-096B");
  const [note, setNote] = useState<string | null>(null);

  const spaceCollabs = useMemo(() => {
    const exact = rows.filter((c) => c.space_slug === spaceSlug);
    return exact.length > 0 ? exact : rows.slice(0, 2);
  }, [rows, spaceSlug]);

  const isExactMatch = rows.some((c) => c.space_slug === spaceSlug);

  const handleCopyAttribution = async (c: CreatorCollab) => {
    const url = buildCreatorAttributionUrl(spaceSlug, c.lot_code, c.tracking_code);
    try {
      await navigator.clipboard?.writeText(url);
      setNote(`Copied zero-PII attribution link for ${c.creator_handle}.`);
    } catch {
      setNote(`Attribution link: ${url}`);
    }
  };

  const handleQuickInvite = async () => {
    if (!handle.trim()) return;
    const cleanHandle = handle.trim().startsWith("@") ? handle.trim() : `@${handle.trim()}`;
    const slug = `sp-${spaceSlug.slice(0, 10).replace(/[^a-z0-9]/gi, "")}-${cleanHandle.replace(/[^a-z0-9]/gi, "").slice(0, 10)}`;
    const draft: CreatorCollab = {
      id: newId(),
      creator_handle: cleanHandle,
      creator_tier: tier,
      space_slug: spaceSlug,
      lot_code: lotCode.trim(),
      deliverable,
      disclosure_tag: DEFAULT_FTC_DISCLOSURE,
      uses_ai_visuals: false,
      ai_disclosure_included: false,
      compensation_usd: "0.00",
      status: "invited",
      tracking_code: slug.toLowerCase(),
      notes: `Invited to host ${deliverable} in ${spaceName} (Rings 1-3 provenance only).`,
    };
    const gate = evaluateCreatorBrief(draft);
    if (!gate.pass) {
      setNote(`Blocked: ${gate.blocks[0].reason}`);
      return;
    }
    await insert(draft);
    setNote(`Invited ${cleanHandle} to ${spaceName}. Synced with Marketing Studio Pro.`);
    setHandle("");
    setInviteOpen(false);
  };

  return (
    <section
      aria-label="Creator and influencer engagement"
      className="border border-[var(--hairline)] bg-burlap-card p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Cap>CREATORS &amp; HOSTS IN THIS SPACE</Cap>
          <p className="mt-0.5 text-[11px] text-slate">
            {isExactMatch
              ? `Verified hosts linked to ${spaceName}.`
              : "Featured network creators ready to host live cuppings or origin threads here."}
          </p>
        </div>
        {isMod && (
          <Btn onClick={() => setInviteOpen((v) => !v)} accent={accent}>
            {inviteOpen ? "CLOSE" : "+ INVITE CREATOR"}
          </Btn>
        )}
      </div>

      {note && (
        <p role="status" className="border-l-2 border-[var(--ink)] bg-fabric-parchment px-2.5 py-1 font-mono text-[10px] text-ink">
          {note}
        </p>
      )}

      {inviteOpen && isMod && (
        <div className="space-y-2 border border-[var(--hairline)] bg-fabric-parchment p-3 text-xs">
          <In value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@creator_handle" aria-label="Creator handle" />
          <div className="grid gap-2 sm:grid-cols-2">
            <Sel value={tier} onChange={(e) => setTier(e.target.value as CreatorTier)} aria-label="Creator tier">
              {CREATOR_TIERS.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </Sel>
            <Sel value={deliverable} onChange={(e) => setDeliverable(e.target.value as CreatorDeliverable)} aria-label="Deliverable">
              {CREATOR_DELIVERABLES.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </Sel>
          </div>
          <In value={lotCode} onChange={(e) => setLotCode(e.target.value)} placeholder="Lot code (e.g. 25-096B)" aria-label="Lot code" />
          <Btn onClick={() => void handleQuickInvite()} accent={accent} disabled={!handle.trim()}>
            SEND COMPLIANT INVITE
          </Btn>
        </div>
      )}

      <ul className="space-y-2">
        {spaceCollabs.map((c) => {
          const gate = evaluateCreatorBrief(c);
          return (
            <li key={c.id} className="border border-[var(--hairline)] bg-fabric-parchment p-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-mono text-[11px] font-semibold text-ink">{c.creator_handle}</span>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate">
                  {c.deliverable}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate">
                {creatorTierLabel(c.creator_tier)}{c.lot_code ? ` · Lot ${c.lot_code}` : ""}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-1.5 font-mono text-[9px] uppercase tracking-[0.1em]">
                <span className={gate.pass ? "text-ink" : "text-oxblood"}>
                  {gate.pass ? "FTC DISCLOSED" : "DISCLOSURE HOLD"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyAttribution(c)}
                  className="cursor-pointer text-oxblood underline underline-offset-2 hover:text-ink"
                >
                  Copy Attribution Link
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
