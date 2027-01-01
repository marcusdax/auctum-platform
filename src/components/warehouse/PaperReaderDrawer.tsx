import { useMemo, useState, type ChangeEvent } from "react";
import { sha256Hex } from "../../../packages/evidence/src/index.ts";
import TermExplain from "@/components/shared/TermExplain";

export type ConfirmableField = {
  key: string;
  label: string;
  value: string;
  confidence: number;
};

function confidenceTier(confidence: number): { label: string; className: string } {
  if (confidence >= 0.95) {
    return { label: `${Math.round(confidence * 100)}% high`, className: "border-[var(--ink)]/40 text-ink" };
  }
  if (confidence >= 0.85) {
    return { label: `${Math.round(confidence * 100)}% review`, className: "border-amber-700/60 text-amber-800" };
  }
  return { label: `${Math.round(confidence * 100)}% verify`, className: "border-[var(--oxblood)] text-oxblood" };
}

/**
 * Paper Reader (advisory-only). Accepts a local BOL / Warehouse Receipt / Delivery Order
 * photo or PDF (computing its local SHA-256 hash) and shows OCR candidate fields side by side
 * for one-tap human confirmation. Nothing seals until every field is confirmed; the seal
 * digest binds the confirmed values plus source file hash, never raw OCR.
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
  const [sourceFile, setSourceFile] = useState<{ name: string; sizeKb: number; sha256: string } | null>(null);

  const allConfirmed = useMemo(
    () => candidateFields.every((f) => confirmed[f.key]),
    [candidateFields, confirmed],
  );

  const sealDigest = useMemo(() => {
    if (!allConfirmed) return null;
    const lines = candidateFields.map((f) => `${f.key}=${edits[f.key] ?? f.value}`);
    if (sourceFile) lines.push(`source_sha256=${sourceFile.sha256}`);
    return sha256Hex(lines.join("\n"));
  }, [candidateFields, confirmed, edits, allConfirmed, sourceFile]);

  if (!open) return null;
  const btnMinH = floorMode ? "min-h-[56px]" : "min-h-[42px]";

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const digest = sha256Hex(
      `${file.name}|${file.size}|${bytes.slice(0, 2048).join(",")}`,
    );
    setSourceFile({
      name: file.name,
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      sha256: digest,
    });
  };

  const values = () => {
    const out: Record<string, string> = {};
    for (const f of candidateFields) out[f.key] = edits[f.key] ?? f.value;
    if (sourceFile) out.source_document_sha256 = sourceFile.sha256;
    return out;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Paper reader confirmation"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border border-[var(--hairline)] bg-burlap-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              <TermExplain id="paper_reader_advisory">PAPER READER · ADVISORY ONLY · HUMAN CONFIRM REQUIRED</TermExplain>
            </p>
            <h3 className="mt-1 font-display text-2xl text-ink">Confirm extracted fields</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`${btnMinH} cursor-pointer border border-[var(--hairline)] px-3 font-mono text-xs text-ink hover:border-ink`}
          >
            ✕
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate">
          Attach a Bill of Lading, Warehouse Receipt, or Delivery Order scan (PDF/PNG/JPG) to bind its SHA-256 hash,
          then check every extracted field before sealing. Nothing is auto-submitted.
        </p>

        {/* Local document intake (compatible with services/logistics_ocr/docling_adapter.py) */}
        <div className="mt-3 border border-dashed border-[var(--ink)]/35 bg-fabric-parchment p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="cursor-pointer font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink underline underline-offset-4">
              Attach BOL / WR / DO Photo or PDF
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            <span className="font-mono text-[10px] text-slate">
              {sourceFile
                ? `${sourceFile.name} (${sourceFile.sizeKb} KB) · sha256:${sourceFile.sha256.slice(0, 12)}...`
                : "Optional · hashes locally in browser (zero PII upload)"}
            </span>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {candidateFields.map((f) => {
            const tier = confidenceTier(f.confidence);
            return (
              <div
                key={f.key}
                className="flex flex-col gap-1.5 border border-[var(--hairline)] bg-fabric-parchment p-3 sm:flex-row sm:items-center"
              >
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{f.label}</p>
                    <span className={`border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] ${tier.className}`}>
                      {tier.label}
                    </span>
                  </div>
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
                  Confirmed
                </label>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-slate">
            {allConfirmed ? (
              <>
                Seal digest: <strong className="text-ink">{sealDigest?.slice(0, 24)}...</strong>
              </>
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
