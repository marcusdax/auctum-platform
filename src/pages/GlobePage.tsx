/**
 * /app/globe — verified-origin carousel on a rotating globe. Phase 3 of
 * docs/map-surfaces-concept.md. Same zero-PII discipline as every other
 * journey surface: only publicly visible fields cross the boundary.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import AppSurface from "@/components/primitives/chrome";
import { usePersona } from "@/components/app/persona";
import { fetchPins, type MapPin } from "@/lib/map";
import LotJourneyGlobe from "@/components/map/LotJourneyGlobe";

export default function GlobePage() {
  const [tier, setTier] = usePersona();
  const [pins, setPins] = useState<MapPin[] | null>(null);

  useEffect(() => {
    void fetchPins().then((r) => setPins(r.pins));
  }, []);

  const verifiedFarmers = useMemo(
    () => (pins ?? []).filter((p) => p.persona === "farmer" && p.verified && p.lots.length > 0),
    [pins]
  );

  return (
    <AppSurface folio="12G" section="THE GLOBE" pillar="market" tier={tier} onTier={setTier}>
      <header className="max-w-3xl">
        <p className="kicker" style={{ color: "var(--c-steward)" }}>
          THE GLOBE — VERIFIED ORIGIN CAROUSEL
        </p>
        <hr className="rule mt-3 mb-5" />
        <h1 className="statement text-3xl text-ink md:text-5xl">
          Every verified origin. On one rotating globe.
        </h1>
        <p className="deck mt-3 text-lg">
          The same OpenStreetMap that powers every lot card, projected onto an orthographic globe.
          Origins cycle on an 11-second carousel; each brief fades in with lot, container, vessel,
          and destination vault; the shipping arc traces from origin province to the roasting
          country. Reduced motion pauses rotation and switches to manual navigation.
        </p>
        <p className="mt-3 text-sm text-slate">
          Shown: verified farm and cooperative origins only. No individual farmer names, phone
          numbers, wallet addresses, or raw farm GPS leave the origin store.{" "}
          <Link to="/app/map" className="underline">
            Prefer the flat map? Open THE MAP →
          </Link>
        </p>
      </header>

      {pins === null ? (
        <div
          className="mt-6 border border-[var(--hairline)] bg-burlap-card p-8 text-center text-sm text-slate"
          style={{ height: 560 }}
        >
          Loading verified origins…
        </div>
      ) : (
        <LotJourneyGlobe origins={verifiedFarmers} />
      )}
    </AppSurface>
  );
}
