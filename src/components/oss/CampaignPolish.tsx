/**
 * Persona-specific campaign polish notes.
 * Better templates and triggers for shop and roaster gated tools.
 */
import { Cap } from "@/components/oss/kit";

export function CampaignPolish() {
  return (
    <div className="mt-3 border border-[var(--hairline)] p-3">
      <Cap>CAMPAIGN POLISH</Cap>
      <div className="mt-2 grid gap-3 sm:grid-cols-2 text-sm">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">Shop</p>
          <ul className="mt-1 list-disc pl-4 text-slate">
            <li>Loyalty milestone triggers</li>
            <li>Low-stock restock reminders</li>
            <li>Post-visit thank-you + referral nudge</li>
          </ul>
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">Roaster</p>
          <ul className="mt-1 list-disc pl-4 text-slate">
            <li>Green-lot available alerts</li>
            <li>Custom-lot RFQ follow-ups</li>
            <li>Harvest-story broadcasts to buyers</li>
          </ul>
        </div>
      </div>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        GATED CAMPAIGNS / AUTOMATIONS · PERSONA TEMPLATES · EXISTING TOOLS
      </p>
    </div>
  );
}
