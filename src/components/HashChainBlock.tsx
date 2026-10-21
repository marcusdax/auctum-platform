interface HashChainBlockProps {
  /** e.g. "LOT 24-017" */
  label: string;
  /** e.g. "9F3A…C21B" */
  hash: string;
  /** e.g. "7D04…A98E" */
  prevHash?: string;
  /** draw the CHAINED connector below this block */
  chained?: boolean;
  className?: string;
}

/**
 * §5.6 HashChainBlock — navy ledger block with mono LOT / HASH / PREV lines.
 * `CHAINED` connector between blocks: vertical hairline + diamond.
 */
export default function HashChainBlock({
  label,
  hash,
  prevHash,
  chained = false,
  className = "",
}: HashChainBlockProps) {
  return (
    <div className={`flex flex-col items-stretch ${className}`}>
      <div className="border border-[var(--hairline-dark)] bg-[var(--c-trust)] px-4 py-3">
        <p className="font-mono text-[11px] md:text-xs font-medium uppercase tracking-[0.14em] text-parchment">
          {label}
        </p>
        <p className="mt-1 font-mono text-[10px] md:text-[11px] tracking-[0.08em] text-[var(--sage)]">
          HASH {hash}
          {prevHash ? ` / PREV ${prevHash}` : ""}
        </p>
      </div>
      {chained && (
        <div className="flex flex-col items-center py-1" aria-hidden="true">
          <span className="h-4 w-px bg-[var(--hairline-dark)]" />
          <span className="my-0.5 block h-1.5 w-1.5 rotate-45 border border-[var(--sage)]" />
          <span className="h-4 w-px bg-[var(--hairline-dark)]" />
          <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-[var(--sage)]">CHAINED</span>
        </div>
      )}
    </div>
  );
}
