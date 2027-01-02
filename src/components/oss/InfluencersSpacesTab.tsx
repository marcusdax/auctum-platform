import { useEffect, useMemo, useState } from "react";
import { Btn, Cap, In, Lbl, ModeNote, Sel, Table } from "@/components/oss/kit";
import TermExplain from "@/components/shared/TermExplain";
import { useTable, newId } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import {
  formatCentsToUsd,
  parseUsdToCents,
  readPromotedLotCode,
  subscribePromotedLotCode,
} from "@/lib/marketingEngine";
import {
  buildCreatorAttributionUrl,
  buildCreatorBriefMarkdown,
  CREATOR_DELIVERABLES,
  CREATOR_TIERS,
  creatorTierLabel,
  DEFAULT_FTC_DISCLOSURE,
  evaluateCreatorBrief,
  FALLBACK_CREATOR_COLLABS,
  nextCollabStatus,
  rollupReferralAttribution,
  summarizeCreatorCollabs,
  type CreatorCollab,
  type CreatorDeliverable,
  type CreatorTier,
  type SpaceReferralEvent,
} from "@/lib/influencerEngine";
import {
  loadLocalReferralEvents,
  recordSpaceReferral,
  subscribeReferralEvents,
} from "@/lib/spaceReferralTracker";

/**
 * 8th tab in Marketing Studio Pro: Influencers & Spaces.
 * Manages creator collaborations linked to Spaces and verified lots, enforces
 * deterministic FTC + CA SB 122 + Ring 4 compliance gates, rolls up budgets in
 * exact integer cents, and tracks zero-PII Space referral attribution.
 */
export default function InfluencersSpacesTab({ accent }: { accent: string }) {
  const { rows, mode, insert, update, remove } = useTable<CreatorCollab>(
    "creator_collabs",
    FALLBACK_CREATOR_COLLABS,
  );
  const [adding, setAdding] = useState(false);
  const [handle, setHandle] = useState("");
  const [tier, setTier] = useState<CreatorTier>("q_grader_host");
  const [spaceSlug, setSpaceSlug] = useState("oakland-cupping-room");
  const [lotCode, setLotCode] = useState(() => readPromotedLotCode() || "25-096B");
  const [deliverable, setDeliverable] = useState<CreatorDeliverable>("Live Cupping");
  const [compensation, setCompensation] = useState("150.00");
  const [disclosureTag, setDisclosureTag] = useState(DEFAULT_FTC_DISCLOSURE);
  const [usesAi, setUsesAi] = useState(false);
  const [aiLabelIncluded, setAiLabelIncluded] = useState(true);
  const [trackingCode, setTrackingCode] = useState("");
  const [notes, setNotes] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [localEvents, setLocalEvents] = useState<SpaceReferralEvent[]>(() => loadLocalReferralEvents());
  const [remoteEvents, setRemoteEvents] = useState<SpaceReferralEvent[]>([]);

  useEffect(() => {
    return subscribePromotedLotCode((code) => {
      if (code) setLotCode(code);
    });
  }, []);

  useEffect(() => {
    const syncLocal = () => setLocalEvents(loadLocalReferralEvents());
    const unsub = subscribeReferralEvents(syncLocal);
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await supabase
          .from("space_referral_events")
          .select("id,tracking_code,space_slug,lot_code,event_type,occurred_at")
          .order("occurred_at", { ascending: false })
          .limit(250);
        if (!cancelled && Array.isArray(data)) {
          setRemoteEvents(data as SpaceReferralEvent[]);
        }
      } catch {
        /* local mirror remains active when offline or unauthenticated */
      }
    })();
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const mergedEvents = useMemo(() => {
    const seen = new Set<string>();
    const out: SpaceReferralEvent[] = [];
    for (const evt of [...remoteEvents, ...localEvents]) {
      const key = `${evt.id}:${evt.tracking_code}:${evt.event_type}:${evt.occurred_at}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(evt);
    }
    return out;
  }, [remoteEvents, localEvents]);

  const summary = useMemo(() => summarizeCreatorCollabs(rows), [rows]);
  const attribution = useMemo(
    () => rollupReferralAttribution(rows, mergedEvents),
    [rows, mergedEvents],
  );

  const draftCollab: CreatorCollab = {
    id: "draft-preview",
    creator_handle: handle.trim() || "@creator",
    creator_tier: tier,
    space_slug: spaceSlug.trim() || "auctum-network",
    lot_code: lotCode.trim(),
    deliverable,
    disclosure_tag: disclosureTag,
    uses_ai_visuals: usesAi,
    ai_disclosure_included: aiLabelIncluded,
    compensation_usd: formatCentsToUsd(parseUsdToCents(compensation || "0")),
    status: "invited",
    tracking_code:
      trackingCode.trim() ||
      `sp-${(lotCode.trim() || "lot").toLowerCase().replace(/[^a-z0-9]/g, "")}-${(handle.trim() || "host").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) || "host"}`,
    notes,
  };
  const draftGate = evaluateCreatorBrief(draftCollab);

  const handleCreate = async () => {
    if (!handle.trim() || !draftGate.pass) return;
    await insert({
      ...draftCollab,
      id: newId(),
      creator_handle: handle.trim().startsWith("@") ? handle.trim() : `@${handle.trim()}`,
    });
    setNotice(`Invited ${draftCollab.creator_handle} to Space "${draftCollab.space_slug}" with compliant disclosure.`);
    setHandle("");
    setTrackingCode("");
    setNotes("");
    setAdding(false);
  };

  const handleCopyLink = async (c: CreatorCollab) => {
    const url = buildCreatorAttributionUrl(c.space_slug, c.lot_code, c.tracking_code);
    try {
      await navigator.clipboard?.writeText(url);
      setNotice(`Copied zero-PII Space attribution link for ${c.creator_handle}: ${url}`);
    } catch {
      setNotice(`Attribution link for ${c.creator_handle}: ${url}`);
    }
  };

  const handleExportBrief = (c: CreatorCollab) => {
    const md = buildCreatorBriefMarkdown(c);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auctum-creator-brief-${c.tracking_code}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRecordTestVisit = async (c: CreatorCollab) => {
    const evt = await recordSpaceReferral({
      trackingCode: c.tracking_code,
      spaceSlug: c.space_slug,
      lotCode: c.lot_code || null,
      eventType: "space_visit",
      allowDuplicate: true,
    });
    if (evt) {
      setNotice(`Recorded zero-PII Space referral touch for ${c.creator_handle} (${c.tracking_code}).`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Cap>INFLUENCERS &amp; CREATOR ENGAGEMENT IN SPACES</Cap>
          <p className="mt-1 text-sm text-slate">
            Coordinate coffee educators, Q-graders, and origin storytellers inside Spaces. Every brief enforces FTC disclosure, CA SB 122 labels, and{" "}
            <TermExplain id="eudr_four_rings">Four-Ring Data Isolation</TermExplain>.
          </p>
        </div>
        <Btn onClick={() => setAdding((v) => !v)} accent={accent}>
          {adding ? "CANCEL" : "+ CREATOR BRIEF"}
        </Btn>
      </div>

      {/* 4-Card Creator Rollup Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "ACTIVE COLLABS", value: `${summary.activeCount} / ${summary.totalCount}` },
          { label: "COMMITTED USD", value: `$${summary.committedUsd}` },
          { label: "DISCLOSURE PASS", value: `${summary.disclosurePassPct}%` },
          { label: "SPACES LINKED", value: String(summary.uniqueSpaces) },
        ].map((card) => (
          <div key={card.label} className="border border-[var(--hairline)] bg-fabric-parchment p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{card.label}</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">{card.value}</p>
          </div>
        ))}
      </div>

      {notice && (
        <p role="status" className="border-l-2 border-[var(--ink)] bg-fabric-parchment px-3 py-1.5 font-mono text-[11px] text-ink">
          {notice}
        </p>
      )}

      <ModeNote mode={mode} table="creator_collabs" />

      {adding && (
        <div className="space-y-3 border border-[var(--hairline)] bg-fabric-parchment p-4">
          <Cap>CREATE SPACE CREATOR BRIEF</Cap>
          <div className="grid gap-3 sm:grid-cols-2">
            <Lbl label="Creator Handle">
              <In value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@mayacups" />
            </Lbl>
            <Lbl label="Creator Tier">
              <Sel value={tier} onChange={(e) => setTier(e.target.value as CreatorTier)}>
                {CREATOR_TIERS.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </Sel>
            </Lbl>
            <Lbl label="Target Space Slug">
              <In value={spaceSlug} onChange={(e) => setSpaceSlug(e.target.value)} placeholder="oakland-cupping-room" />
            </Lbl>
            <Lbl label="Linked Lot Code">
              <In value={lotCode} onChange={(e) => setLotCode(e.target.value)} placeholder="25-096B" />
            </Lbl>
            <Lbl label="Deliverable">
              <Sel value={deliverable} onChange={(e) => setDeliverable(e.target.value as CreatorDeliverable)}>
                {CREATOR_DELIVERABLES.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </Sel>
            </Lbl>
            <Lbl label="Compensation (USD, 0.00 for sample-only)">
              <In value={compensation} onChange={(e) => setCompensation(e.target.value)} placeholder="150.00" />
            </Lbl>
            <Lbl label="Mandatory FTC Disclosure Tag">
              <In value={disclosureTag} onChange={(e) => setDisclosureTag(e.target.value)} />
            </Lbl>
            <Lbl label="Zero-PII Tracking Slug (auto if blank)">
              <In value={trackingCode} onChange={(e) => setTrackingCode(e.target.value)} placeholder={draftCollab.tracking_code} />
            </Lbl>
          </div>

          <Lbl label="Brief Notes (Rings 1-3 Public Provenance Only)">
            <In value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Cupping notes, Space AMA time, verified origin facts" />
          </Lbl>

          <div className="flex flex-wrap gap-4 text-xs text-ink">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={usesAi} onChange={(e) => setUsesAi(e.target.checked)} className="h-4 w-4 accent-[var(--ink)]" />
              Uses AI-assisted visuals
            </label>
            {usesAi && (
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={aiLabelIncluded} onChange={(e) => setAiLabelIncluded(e.target.checked)} className="h-4 w-4 accent-[var(--ink)]" />
                CA SB 122 AI disclosure included
              </label>
            )}
          </div>

          {!draftGate.pass && (
            <div className="space-y-1.5 border border-[var(--oxblood)] bg-burlap-card p-3 text-xs">
              {draftGate.blocks.map((b) => (
                <div key={b.code}>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">{b.code}</p>
                  <p className="text-ink">{b.reason}</p>
                  <p className="font-mono text-[10px] text-oxblood">Remedy: {b.remedy}</p>
                </div>
              ))}
            </div>
          )}

          <Btn onClick={handleCreate} accent={accent} disabled={!handle.trim() || !draftGate.pass}>
            INVITE &amp; SAVE BRIEF
          </Btn>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          NO CREATOR BRIEFS YET. TAP &quot;+ CREATOR BRIEF&quot; TO INVITE A HOST TO A SPACE.
        </p>
      ) : (
        <Table
          head={["Creator", "Tier", "Space / Lot", "Deliverable", "Gate", "Status", "Budget", "Actions"]}
          rows={rows.map((c) => {
            const gate = evaluateCreatorBrief(c);
            return [
              c.creator_handle,
              creatorTierLabel(c.creator_tier),
              `${c.space_slug}${c.lot_code ? ` · ${c.lot_code}` : ""}`,
              c.deliverable,
              <span
                key={`gate-${c.id}`}
                className={`inline-block border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em] ${
                  gate.pass ? "border-[var(--ink)] text-ink" : "border-[var(--oxblood)] text-oxblood"
                }`}
              >
                {gate.pass ? "COMPLIANT" : "HOLD"}
              </span>,
              <button
                key={`status-${c.id}`}
                type="button"
                onClick={() => void update(c.id, { status: nextCollabStatus(c.status) })}
                className="inline-block cursor-pointer border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em]"
                style={{
                  borderColor: c.status === "live" ? accent : "var(--hairline)",
                  color: c.status === "live" ? accent : "var(--slate)",
                }}
              >
                {c.status.replace("_", " ")}
              </button>,
              `$${formatCentsToUsd(parseUsdToCents(c.compensation_usd))}`,
              <div key={`act-${c.id}`} className="flex flex-wrap items-center gap-2 font-mono text-[9px] uppercase">
                <button type="button" onClick={() => void handleCopyLink(c)} className="cursor-pointer underline hover:text-oxblood">
                  Link
                </button>
                <button type="button" onClick={() => handleExportBrief(c)} className="cursor-pointer underline hover:text-oxblood">
                  Brief .md
                </button>
                <button type="button" onClick={() => void handleRecordTestVisit(c)} className="cursor-pointer underline hover:text-oxblood">
                  + Visit
                </button>
                <button type="button" onClick={() => void remove(c.id)} className="cursor-pointer text-slate hover:text-red-600" aria-label={`Remove ${c.creator_handle}`}>
                  &times;
                </button>
              </div>,
            ];
          })}
        />
      )}

      {/* Zero-PII Space Referral Attribution Analytics */}
      <section className="space-y-3 border border-[var(--hairline)] bg-burlap-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Cap>SPACE REFERRAL ATTRIBUTION ANALYTICS (ZERO-PII)</Cap>
            <p className="mt-1 text-xs text-slate">
              Append-only referral ledger from Space <code className="font-mono">?ref=</code> arrivals. No IP addresses, cookies, or personal identifiers are stored.
            </p>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            TABLE: space_referral_events
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "TOTAL TOUCHES", value: String(attribution.totalTouches) },
            { label: "SPACE VISITS", value: String(attribution.byEventType.space_visit) },
            { label: "LOT VIEWS", value: String(attribution.byEventType.lot_view) },
            {
              label: "CUPPING / QR",
              value: String(attribution.byEventType.cupping_join + attribution.byEventType.qr_scan),
            },
          ].map((stat) => (
            <div key={stat.label} className="border border-[var(--hairline)] bg-fabric-parchment p-2.5">
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{stat.label}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-ink">{stat.value}</p>
            </div>
          ))}
        </div>

        {attribution.rows.length > 0 && (
          <Table
            head={["Creator", "Tracking Slug", "Visits", "Lot Views", "Cupping", "QR", "Total", "Cost / Touch"]}
            rows={attribution.rows.map((r) => [
              r.creatorHandle,
              r.trackingCode,
              String(r.visits),
              String(r.lotViews),
              String(r.cuppingJoins),
              String(r.qrScans),
              String(r.totalTouches),
              r.totalTouches > 0 ? `$${r.costPerTouchUsd}` : "0 touches",
            ])}
          />
        )}
      </section>
    </div>
  );
}
