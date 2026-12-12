import { useSyncExternalStore } from "react";
import { usePersona } from "@/components/app/persona";
import { getViewAsPlan, setViewAsPlan, subscribeViewAs, viewAsPlans } from "@/lib/viewAs";
import { planByCode, type PlanCode } from "@/lib/plans";

/** Admin-only plan chooser for "View as": the persona chips pick who, this picks which plan. Render it only for admins. */
export default function ViewAsPlanSelect({ className = "" }: { className?: string }) {
  const [tier] = usePersona();
  const stored = useSyncExternalStore(subscribeViewAs, getViewAsPlan, () => null);
  const value = stored && planByCode(stored)?.persona_tier === tier ? stored : "";
  return (
    <select
      aria-label="Admin: view as plan"
      className={`bg-transparent px-2 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate ${className}`}
      value={value}
      onChange={(e) => setViewAsPlan((e.target.value || null) as PlanCode | null)}
    >
      <option value="">OWN ACCESS</option>
      {viewAsPlans(tier).map((p) => (
        <option key={p.code} value={p.code}>{p.name.toUpperCase()}{p.amount_cents ? ` · $${p.amount_cents / 100}` : " · FREE"}</option>
      ))}
    </select>
  );
}
