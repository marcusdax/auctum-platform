interface FolioMarkProps {
  folio: string;
  section: string;
  dark?: boolean;
  className?: string;
}

/** §5.12 FolioMark — `FOLIO 0X — SECTION` mono, top-right. */
export default function FolioMark({ folio, section, dark = false, className = "" }: FolioMarkProps) {
  return (
    <div
      className={`caption ${dark ? "!text-[var(--sage)]" : ""} absolute right-4 top-4 md:right-8 md:top-6 ${className}`}
    >
      FOLIO {folio} — {section}
    </div>
  );
}
