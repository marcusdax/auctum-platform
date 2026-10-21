interface DefinitionBlockProps {
  definitions: string[];
  dark?: boolean;
  className?: string;
}

/**
 * §5.12 DefinitionBlock — double-bordered frame with numbered italic
 * definitions. (The phonetic line is rendered by the caller per §2.)
 */
export default function DefinitionBlock({ definitions, dark = false, className = "" }: DefinitionBlockProps) {
  return (
    <div
      className={`border p-1 ${dark ? "border-[var(--hairline-dark)]" : "border-[var(--hairline)]"} ${className}`}
    >
      <div className={`border px-5 py-4 ${dark ? "border-[var(--hairline-dark)]" : "border-[var(--hairline)]"}`}>
        <ol className="space-y-3">
          {definitions.map((d, i) => (
            <li key={i} className="flex gap-3">
              <span
                className={`font-mono text-xs leading-6 ${dark ? "text-parchment" : "text-oxblood"}`}
                aria-hidden="true"
              >
                {i + 1}.
              </span>
              <p className={`deck text-lg md:text-xl ${dark ? "!text-[var(--sage)]" : ""}`}>{d}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
