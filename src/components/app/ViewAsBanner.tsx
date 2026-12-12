import { Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { planByCode } from "@/lib/plans";
import { setViewAsPlan } from "@/lib/viewAs";
import { TIER_LABELS, usePersona, usePersonaSwitch } from "@/components/app/persona";

/**
 * Admin-only strip shown while an admin is looking through another persona or plan. It says what is and is not simulated:
 * the screens (gates, paywalls, locked cards) follow the chosen plan; the database still answers as the admin's own account.
 */
export default function ViewAsBanner() {
  const { viewAsPlan } = useAuth();
  const { canSwitch, viewingAs } = usePersonaSwitch();
  const [tier] = usePersona();
  if (!canSwitch || (!viewingAs && !viewAsPlan)) return null;
  const plan = viewAsPlan ? planByCode(viewAsPlan) : null;
  return (
    <div role="status" aria-label="Admin view-as" className="border-b border-[var(--hairline)] bg-[var(--parchment)] px-4 py-2 md:px-12">
      <p className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-oxblood">
        ADMIN VIEW — SEEING THE APP AS A {TIER_LABELS[tier]}
        {plan ? ` ON ${plan.name.toUpperCase()}${plan.amount_cents ? "" : " (FREE)"}` : ""}.
        <span className="text-slate"> SCREENS SHOW WHAT THAT ACCOUNT SEES; SAVES AND SERVER CHECKS STILL RUN AS YOUR ADMIN ACCOUNT. </span>
        {plan ? (
          <>
            <button type="button" className="underline" onClick={() => setViewAsPlan(null)}>OWN ACCESS</button>
            <span className="text-slate"> · </span>
          </>
        ) : null}
        <Link to="/app/admin?section=settings" className="underline">PLATFORM SETTINGS</Link>
        <span className="text-slate"> · </span>
        <Link to="/app" className="underline" onClick={() => setViewAsPlan(null)}>EXIT VIEW</Link>
      </p>
    </div>
  );
}
