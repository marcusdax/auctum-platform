/**
 * Phase 3 — Shop: AI Menu Copy Generator (K-Dense Coffee Omni-Expert).
 * Generates café menu descriptions, tasting notes, origin stories, and social snippets
 * directly from lot provenance data, logged under EU AI Act Art. 12.
 */
import { useEffect, useState } from "react";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import { FALLBACK_LOTS } from "@/lib/fallback-data";
import { useKDenseStream } from "@/hooks/useKDenseStream";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";
import { AIHumanOverride } from "@/components/shared/AIHumanOverride";
import { fnv32Hex } from "@/lib/eudr";

interface LotInfo {
  id: string;
  name: string;
  origin: string;
  process: string;
  variety: string;
}

const FORMATS = [
  { key: "menu-card", label: "Menu Card (35 words + 3 tasting notes)" },
  { key: "origin-story", label: "Origin Story (short editorial paragraph)" },
  { key: "social-post", label: "Social Snippet + QR Callout" },
] as const;

export const AiMenuCopyTool: FC = () => {
  const [lots, setLots] = useState<LotInfo[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [format, setFormat] = useState<string>(FORMATS[0].key);
  const [customNotes, setCustomNotes] = useState("");
  const [copied, setCopied] = useState(false);

  const kdense = useKDenseStream({
    skill: "coffee-omni-expert",
    toolSlug: "ai-menu-copy",
    personaTier: "shop",
  });

  useEffect(() => {
    supabase
      .from("lots")
      .select("id,name,origin,process,variety")
      .order("created_at", { ascending: false })
      .limit(40)
      .then(({ data }) => {
        if (data && data.length > 0) {
          setLots(
            (data as Array<{ id: string; name: string; origin: string | null; process: string | null; variety: string | null }>).map((l) => ({
              id: l.id,
              name: l.name,
              origin: l.origin ?? "—",
              process: l.process ?? "—",
              variety: l.variety ?? "—",
            })),
          );
        } else {
          setLots(
            FALLBACK_LOTS.map((l) => ({
              id: l.id,
              name: `SAMPLE ${l.lot_code} · ${l.name}`,
              origin: l.region,
              process: l.process,
              variety: l.species,
            })),
          );
        }
      });
  }, []);

  const lot = lots.find((l) => l.id === selectedId) ?? null;

  const handleGenerate = () => {
    if (!lot) return;
    const fmtLabel = FORMATS.find((f) => f.key === format)?.label ?? format;
    void kdense.send(
      `Write ${fmtLabel} for coffee lot "${lot.name}" (Origin: ${lot.origin}, Process: ${lot.process}, Variety: ${lot.variety}). Extra barista notes: ${customNotes || "none"}. Use grounded, sensory language with zero hype or exclamation marks.`,
      { lot_id: lot.id, format },
    );
  };

  const handleCopy = () => {
    if (!kdense.text) return;
    navigator.clipboard.writeText(kdense.text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="space-y-4 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-shop)]">
          AI MENU COPY (K-DENSE)
        </span>
        {kdense.streaming ? (
          <AIAuditBadge status="pending" />
        ) : kdense.auditReceiptId ? (
          <AIAuditBadge status="logged" receiptId={kdense.auditReceiptId} />
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-[9px] uppercase tracking-[0.14em] text-slate">SELECT LOT</label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
          >
            <option value="">— choose a lot —</option>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[9px] uppercase tracking-[0.14em] text-slate">OUTPUT FORMAT</label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
          >
            {FORMATS.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <input
        type="text"
        value={customNotes}
        onChange={(e) => setCustomNotes(e.target.value)}
        placeholder="Optional brew method or tasting cues (e.g. pour-over, jasmine, blood orange)…"
        className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
      />

      <button
        type="button"
        onClick={handleGenerate}
        disabled={!lot || kdense.streaming}
        className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
        style={{ borderColor: "var(--c-shop)", color: "var(--c-shop)" }}
      >
        {kdense.streaming ? "DRAFTING…" : "GENERATE MENU COPY →"}
      </button>

      {kdense.error && (
        <div className="border border-[var(--hairline)] p-3 text-[9px] text-slate">
          K-Dense copy endpoint is not switched on yet ({kdense.error}).
        </div>
      )}

      {kdense.text && (
        <div className="space-y-3 border border-[var(--hairline)] p-3">
          <div className="whitespace-pre-wrap text-[11px] leading-relaxed">{kdense.text}</div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="border border-[var(--hairline)] px-2.5 py-1 text-[9px] uppercase tracking-[0.12em] text-slate"
            >
              {copied ? "COPIED ✓" : "COPY TEXT"}
            </button>
            {!kdense.streaming && lot && (
              <AIHumanOverride
                toolSlug="ai-menu-copy"
                personaTier="shop"
                model="k-dense-byok"
                promptHash={fnv32Hex(`${lot.id}:${format}`)}
                responseHash={fnv32Hex(kdense.text)}
                provenanceToken={kdense.provenanceToken}
                decisionContext={{ lot_id: lot.id, format }}
                accent="var(--c-shop)"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
