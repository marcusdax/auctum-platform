/**
 * /app/harvest — the harvest-moment timeline map. Phase 3C of
 * docs/map-surfaces-concept.md.
 *
 * Shows every lot's harvest window on a calendar axis, grouped by region,
 * colored by species, with a month scrubber for "what's being harvested
 * right now." Reads only the public columns of the Lot record (House
 * Rule #7: no farmer name, phone, ID, wallet, or raw farm GPS).
 */
import { Link } from "react-router-dom";
import AppSurface from "@/components/primitives/chrome";
import { usePersona } from "@/components/app/persona";
import { FALLBACK_LOTS } from "@/lib/fallback-data";
import HarvestTimeline from "@/components/map/HarvestTimeline";

export default function HarvestTimelinePage() {
  const [tier, setTier] = usePersona();

  return (
    <AppSurface folio="12H" section="THE HARVEST" pillar="market" tier={tier} onTier={setTier}>
      <header className="max-w-3xl">
        <p className="kicker" style={{ color: "var(--c-farmer)" }}>
          THE HARVEST — WHAT'S COMING IN RIGHT NOW
        </p>
        <hr className="rule mt-3 mb-5" />
        <h1 className="statement text-3xl text-ink md:text-5xl">
          Every lot on a calendar, grouped by region, colored by species.
        </h1>
        <p className="deck mt-3 text-lg">
          The harvest-moment timeline reads each lot's declared harvest window and places it on the
          calendar axis. Scrub a month to see which origins are picking right now, and what species
          they're picking.
        </p>
        <p className="mt-3 text-sm text-slate">
          Shown: lot code, region, species, harvest window, cup score. No farmer name, phone number,
          wallet address, or raw farm GPS leaves the origin store.{" "}
          <Link to="/app/globe" className="underline">
            Prefer the globe view? Open THE GLOBE →
          </Link>
        </p>
      </header>

      <HarvestTimeline lots={FALLBACK_LOTS} />
    </AppSurface>
  );
}
