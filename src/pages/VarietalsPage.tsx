/**
 * /app/varietals — Phase 4 of docs/map-surfaces-concept.md.
 *
 * Species × region varietal heatmap + cupping ribbon on one page. Both
 * components read only the public Lot columns and enforce zero-PII.
 */
import { Link } from "react-router-dom";
import AppSurface from "@/components/primitives/chrome";
import { usePersona } from "@/components/app/persona";
import { FALLBACK_LOTS } from "@/lib/fallback-data";
import VarietalHeatmap from "@/components/map/VarietalHeatmap";
import CuppingRibbon from "@/components/map/CuppingRibbon";
import EudrRegionAggregate from "@/components/map/EudrRegionAggregate";

export default function VarietalsPage() {
  const [tier, setTier] = usePersona();
  return (
    <AppSurface folio="12V" section="THE VARIETALS" pillar="market" tier={tier} onTier={setTier}>
      <header className="max-w-3xl">
        <p className="kicker" style={{ color: "var(--c-farmer)" }}>
          THE VARIETALS — SPECIES × REGION × CUP
        </p>
        <hr className="rule mt-3 mb-5" />
        <h1 className="statement text-3xl text-ink md:text-5xl">
          Every lot mapped by species and region, next to every lot's cup score.
        </h1>
        <p className="deck mt-3 text-lg">
          The varietal heatmap shows where each species lives on the platform; the cupping ribbon
          puts every verified cup score on one strip. Sort the ribbon by region to read an origin's
          range in a glance, or high-to-low to see the platform's top lots.
        </p>
        <p className="mt-3 text-sm text-slate">
          Shown: lot code, region, species, cup score. No farmer name, phone number, wallet address,
          or raw farm GPS leaves the origin store.{" "}
          <Link to="/app/harvest" className="underline">
            Prefer the harvest view? Open THE HARVEST →
          </Link>
        </p>
      </header>

      <VarietalHeatmap lots={FALLBACK_LOTS} />
      <CuppingRibbon lots={FALLBACK_LOTS} />
      <EudrRegionAggregate lots={FALLBACK_LOTS} />
    </AppSurface>
  );
}
