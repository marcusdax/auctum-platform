/**
 * ChainVerifier — working client-side verification of a lot's trust-badge
 * hash chain (Trillian pattern). Fetches the lot's trust_badges ordered by
 * created_at, recomputes the chain (seed scheme: md5(entity_id + badge_type
 * + status + row_number), genesis prev "0x0"), and renders a verdict block.
 * A demo TAMPER toggle flips one stored hash in local state so the verifier
 * demonstrably catches the broken link.
 */
import { useEffect, useState } from "react";
import WaxSeal from "@/components/WaxSeal";
import { fetchChainRows, verifyChain } from "@/components/primitives/chain";
import type { ChainRow, ChainVerdict } from "@/components/primitives/chain";

type Phase = "idle" | "running" | "done";

export default function ChainVerifier({ entityId }: { entityId?: string }) {
  const [rows, setRows] = useState<ChainRow[] | null>(null);
  const [source, setSource] = useState<"LIVE" | "FALLBACK">("FALLBACK");
  const [tampered, setTampered] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [verdict, setVerdict] = useState<ChainVerdict | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchChainRows(entityId).then(({ rows: r, source: s }) => {
      if (cancelled) return;
      setRows(r);
      setSource(s);
    });
    return () => {
      cancelled = true;
    };
  }, [entityId]);

  const run = () => {
    if (!rows) return;
    setPhase("running");
    setVerdict(null);
    // demo tamper: flip one stored hash in local state — the ledger row
    // is untouched; only this browser's copy is altered.
    const working = rows.map((r) => ({ ...r }));
    if (tampered && working.length >= 3) {
      working[2].hash = "deadbeefdeadbeefdeadbeefdeadbeef";
    }
    window.setTimeout(() => {
      setVerdict(verifyChain(working, source));
      setPhase("done");
    }, 450);
  };

  const ok = verdict && !verdict.broken;

  return (
    <div className="mt-10 border border-[var(--hairline-dark)] p-5 md:p-6">
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={run}
          disabled={!rows || phase === "running"}
          className="border border-parchment px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-parchment transition-colors hover:bg-[rgb(241_242_234/0.08)] disabled:opacity-40"
        >
          {phase === "running" ? "VERIFYING…" : "VERIFY CHAIN"}
        </button>
        <label className="flex cursor-pointer items-center gap-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--sage)]">
          <input
            type="checkbox"
            checked={tampered}
            onChange={(e) => {
              setTampered(e.target.checked);
              setVerdict(null);
              setPhase("idle");
            }}
            className="h-3.5 w-3.5 accent-[#8C2F22]"
          />
          TAMPER DEMO — FLIP LINK 3 IN LOCAL STATE
        </label>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--sage)]">
          {source === "LIVE" ? "READING THE LEDGER DIRECT" : "LEDGER OFFLINE — BUNDLED CHAIN"}
        </span>
      </div>

      {verdict && (
        <div className="mt-5">
          {ok ? (
            <div className="flex items-center gap-4 border border-[var(--status-verified)] p-4">
              <WaxSeal variant="dark" size={56} />
              <div>
                <p className="font-mono text-sm font-semibold uppercase tracking-[0.14em] text-[var(--status-verified)]">
                  CHAIN VERIFIED — {verdict.verified}/{verdict.total} LINKS
                </p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--sage)]">
                  EVERY HASH RECOMPUTED AND MATCHED · GENESIS PREV 0X0 HOLDS
                </p>
              </div>
            </div>
          ) : (
            <div className="border border-[var(--status-flagged)] p-4">
              <p className="font-mono text-sm font-semibold uppercase tracking-[0.14em] text-[var(--status-flagged)]">
                LINK {verdict.broken!.index} — {!verdict.broken!.hashOk ? "HASH MISMATCH" : "PREV_HASH MISMATCH"} ·
                FLAGGED
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--sage)]">
                STORED {verdict.broken!.row.hash ?? "—"} ≠ RECOMPUTED {verdict.broken!.expectedHash} · THE CHAIN
                DOES NOT LIE QUIETLY
              </p>
            </div>
          )}

          {/* per-link ledger */}
          <ul className="mt-4 divide-y divide-[rgb(241_242_234/0.14)] border-y border-[rgb(241_242_234/0.14)]">
            {verdict.links.map((l) => (
              <li key={l.row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
                <span className="w-8 font-mono text-[10px] text-[var(--sage)]">{String(l.index).padStart(2, "0")}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-parchment">
                  {l.row.badge_type} — {l.row.status.replace("_", " ")}
                </span>
                <span className="ml-auto font-mono text-[10px] tracking-[0.06em] text-[var(--sage)]">
                  {l.row.hash ?? "—"}
                </span>
                <span
                  className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em]"
                  style={{ color: l.hashOk && l.prevOk ? "var(--status-verified)" : "var(--status-flagged)" }}
                >
                  {l.hashOk && l.prevOk ? "✓ LINK HOLDS" : "✕ BROKEN"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="caption mt-4 !text-[var(--sage)]">
        PATTERN — MERKLE INCLUSION PROOFS · DEMO SEED USES MD5; PRODUCTION ANCHORS TO SHA-256 OVER AN APPEND-ONLY
        LOG
      </p>
    </div>
  );
}
