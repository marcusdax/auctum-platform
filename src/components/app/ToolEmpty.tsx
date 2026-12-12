import { useRef } from "react";
import { Link } from "react-router-dom";

/**
 * One empty state for every member tool (Phase 3): a line on what the tool is for and a primary
 * "Add your first …" action. While rows load it shows a skeleton instead — never sample rows.
 * With no `to`/`onAction`, the action focuses the tool's first field.
 */
export default function ToolEmpty({
  loading = false,
  what,
  action,
  to,
  onAction,
  extra,
}: {
  loading?: boolean;
  what: string;
  action: string;
  to?: string;
  onAction?: () => void;
  extra?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  if (loading)
    return (
      <div data-testid="tool-loading" aria-busy="true" className="mb-6 space-y-2">
        {[0, 1, 2].map((i) => <div key={i} className="h-8 animate-pulse bg-[var(--parchment-deep)]" />)}
      </div>
    );
  const focusFirst = () => {
    const root = ref.current?.parentElement;
    const el = root?.querySelector<HTMLElement>("input:not([type=hidden]),textarea,select");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.focus();
  };
  const cls = "mt-3 inline-block border border-[var(--oxblood)] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood hover:bg-[var(--oxblood)] hover:text-[var(--parchment)]";
  return (
    <div ref={ref} data-testid="tool-empty" className="mb-6 border border-dashed border-[var(--hairline)] p-5">
      <p className="text-ink">{what}</p>
      {to ? (
        <Link to={to} className={cls}>{action} →</Link>
      ) : (
        <button type="button" data-empty-action className={cls} onClick={onAction ?? focusFirst}>{action} →</button>
      )}
      {extra}
    </div>
  );
}
