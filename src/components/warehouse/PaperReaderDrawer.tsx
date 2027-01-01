import { useMemo, useState } from "react";
import { sha256Hex } from "../../../packages/evidence/src/index.ts";

type ConfirmableField = { key: string; label: string; value: string; confidence: number };

/**
 * Paper Reader (advisory-only). Shows OCR candidate fields from a Bill of Lading /
 * Warehouse Receipt / Delivery Order side by side for one-tap human confirmation.
 * Nothing seals until every field is confirmed; the seal digest binds the confirmed
 * values, not the raw OCR. A named human confirms every field before the Container
 * Evidence Receipt is sealed (house rule: deterministic rules decide, models advise).
 */
export default function PaperReaderDrawer({
  open,
  floorMode,
  candidateFields,
  onClose,
  onConfirm,
}: {
  open: boolean;
  floorMode: boolean;
  candidateFields: ConfirmableField[];
  onClose: () => void;
  onConfirm: (confirmed: Record<string, string>) => void;
}) {
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});

  const allConfirmed = useMemo(
    () => candidateFields.every((f) => confirmed[f.key]),
    [candidateFields, confirmed],
  );

  const sealDigest = useMemo(() => {
    if (!allConfirmed) return null;
    const payload = candidateFields.map((f) => `${f.key}=${edits[f.key] ?? f.value}`).join("\n");
    return sha256Hex(payload);
  }, [candidateFields, confirmed, edits, allConfirmed]);

  if (!open) return null;
  const btnMinH = floorMode ? "min-h-[56px]" : "min-h-[42px]";

  const values = () => {
    const out: Record<string, string> = {};
    for (const f of candidateFields) out[f.key] = edits[f.key] ?? f.value;
    return out;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Paper reader confirmation">
      <div className="w-full max-w-2xl border border-[var(--hairline)] bg-burlap-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              PAPER READER · ADVISORY ONLY · HUMAN CONFIRM REQUIRED
            </p>
            <h3 className="mt-1 font-display text-2xl text-ink">Confirm extracted fields</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={`${btnMinH} cursor-pointer border border-[var(--hairline)] px-3 font-mono text-xs text-ink hover:border-ink`}>
            ✕
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate">
          Candidates come from OCR + table extraction. Every field must be confirmed by a person before sealing.
          Nothing is auto-submitted.
        </p>

        <div className="mt-4 space-y-2">
          {candidateFields.map((f) => (
            <div key={f.key} className="flex flex-col gap-1.5 border border-[var(--hairline)] bg-fabric-parchment p-3 sm:flex-row sm:items-center">
              <div className="flex-1">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{f.label}</p>
                <input
                  type="text"
                  value={edits[f.key] ?? f.value}
                  onChange={(e) => setEdits((m) => ({ ...m, [f.key]: e.target.value }))}
                  aria-label={f.label}
                  className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-burlap-card px-3 font-mono text-sm text-ink"
                />
              </div>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 px-1 font-mono text-[11px] text-ink">
                <input
                  type="checkbox"
                  checked={!!confirmed[f.key]}
                  onChange={(e) => setConfirmed((m) => ({ ...m, [f.key]: e.target.checked }))}
                  className="h-5 w-5 accent-[var(--ink)]"
                />
                Confirmed ({Math.round(f.confidence * 100)}%)
              </label>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-slate">
            {allConfirmed ? (
              <>Seal digest: <strong className="text-ink">{sealDigest?.slice(0, 24)}…</strong></>
            ) : (
              <span className="text-oxblood">Confirm every field to enable sealing.</span>
            )}
          </span>
          <button
            type="button"
            disabled={!allConfirmed}
            onClick={() => onConfirm(values())}
            className={`${btnMinH} cursor-pointer bg-[var(--ink)] px-5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-parchment disabled:cursor-not-allowed disabled:opacity-40`}
          >
            Confirm &amp; Seal
          </button>
        </div>
      </div>
    </div>
  );
}
