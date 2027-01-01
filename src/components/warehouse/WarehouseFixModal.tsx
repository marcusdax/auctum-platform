import { useEffect, useRef, useState } from "react";
import type { DeskBlock } from "../../../packages/domain/src/index.ts";

interface WarehouseFixModalProps {
  open: boolean;
  lotId: string;
  blocks: DeskBlock[];
  onClose: () => void;
  onDualSignCountFix?: (lotId: string, witnessRole: string, note: string) => void;
}

const OWNER_LABEL: Record<DeskBlock["owner"], string> = {
  warehouse: "WAREHOUSE FLOOR",
  importer: "IMPORTER (OWNER)",
  buyer: "BUYER / SETTLEMENT",
  quality: "QUALITY / LAB",
};

/**
 * Native <dialog> remediation drawer (adapted from Vanguard ShortestFixModal).
 * Lists every active block on a held lot at once so floor staff fix everything in one pass.
 */
export default function WarehouseFixModal({
  open,
  lotId,
  blocks,
  onClose,
  onDualSignCountFix,
}: WarehouseFixModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [witnessRole, setWitnessRole] = useState("shift_supervisor");
  const [note, setNote] = useState("");

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const hasCountMismatch = blocks.some((b) => b.code === "COUNT_MISMATCH");

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-labelledby="wh-fix-modal-title"
      className="m-auto w-[min(94vw,640px)] border border-[var(--ink)] bg-fabric-parchment p-0 text-ink shadow-xl backdrop:bg-black/60"
    >
      <div className="border-b border-[var(--hairline)] bg-burlap-band px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-oxblood">
              RELEASE GATE HELD · {blocks.length} BLOCK{blocks.length === 1 ? "" : "S"} TO CLEAR
            </p>
            <h3 id="wh-fix-modal-title" className="mt-1 font-display text-2xl text-ink">
              Shortest fix for {lotId}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] border border-[var(--hairline)] bg-burlap-card px-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink hover:border-ink"
          >
            Close
          </button>
        </div>
      </div>

      <div className="max-h-[70vh] space-y-3 overflow-y-auto p-5">
        {blocks.map((b) => (
          <article key={b.code} className="border border-[var(--hairline)] bg-burlap-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-oxblood">
                {b.code}
              </span>
              <span className="border border-[var(--hairline)] bg-fabric-parchment px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
                Owner: {OWNER_LABEL[b.owner]}
              </span>
            </div>
            <p className="mt-2 text-sm text-ink">{b.reason}</p>
            <p className="mt-1.5 font-mono text-xs text-slate">
              <strong className="text-ink">Fix:</strong> {b.remedy}
            </p>
          </article>
        ))}

        {hasCountMismatch && onDualSignCountFix && (
          <div className="border border-[var(--ink)] bg-fabric-parchment p-4">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              DUAL SIGN-OFF COUNT RECONCILIATION (APPEND-ONLY)
            </p>
            <p className="mt-1 text-xs text-slate">
              Manual silent edits are blocked. Record a recount witness role and note to queue an append-only
              correction event in the offline outbox.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Second Witness Role</span>
                <input
                  type="text"
                  value={witnessRole}
                  onChange={(e) => setWitnessRole(e.target.value)}
                  className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-burlap-card px-3 font-mono text-xs text-ink"
                />
              </label>
              <label className="block text-xs">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Recount Note</span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Recounted pallet B4: 39 bags confirmed"
                  className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-burlap-card px-3 font-mono text-xs text-ink"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                onDualSignCountFix(lotId, witnessRole.trim() || "shift_supervisor", note.trim() || "Dual recount logged");
                onClose();
              }}
              className="mt-3 min-h-[48px] w-full bg-[var(--ink)] px-4 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-parchment hover:bg-[var(--oxblood)]"
            >
              Log Dual-Signed Recount Correction
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
