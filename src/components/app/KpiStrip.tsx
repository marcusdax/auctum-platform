import { useEffect, useRef, useState } from "react";

/** Count-up on first reveal — 1.2s, mono numbers (app.md S1). */
function useCountUp(target: number, duration = 1200): number {
  const [val, setVal] = useState(0);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(target * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

export interface Kpi {
  label: string;
  /** numeric value counts up; string value renders as-is */
  value: number | string;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  /** hero stat — 36px value with tier-color left rule */
  hero?: boolean;
}

function KpiBlock({ kpi, accent }: { kpi: Kpi; accent: string }) {
  const numeric = typeof kpi.value === "number";
  const n = useCountUp(numeric ? (kpi.value as number) : 0);
  const shown = numeric
    ? `${kpi.prefix ?? ""}${n.toFixed(kpi.decimals ?? 0)}${kpi.suffix ?? ""}`
    : kpi.value;
  return (
    <div
      className="border-l pl-3"
      style={{ borderColor: kpi.hero ? accent : "var(--hairline)" }}
    >
      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
        {kpi.label}
      </p>
      <p
        className={`mt-1 font-mono font-semibold leading-none text-ink ${
          kpi.hero ? "text-[28px] md:text-[36px]" : "text-[24px] md:text-[28px]"
        }`}
      >
        {shown}
      </p>
    </div>
  );
}

/**
 * KPI strip — 3–4 mono stat blocks, hairline left rules (app.md S1).
 * Values count up 1.2s on load.
 */
export default function KpiStrip({
  items,
  accent,
  className = "",
}: {
  items: Kpi[];
  accent: string;
  className?: string;
}) {
  return (
    <div className={`grid grid-cols-2 gap-6 md:grid-cols-4 ${className}`}>
      {items.map((k) => (
        <KpiBlock key={k.label} kpi={k} accent={accent} />
      ))}
    </div>
  );
}
