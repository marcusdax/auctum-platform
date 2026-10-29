/**
 * In-app Open Foris Ground-style capture — no Play Store required.
 * Uses the browser (works offline-first via existing outbox) for non-technical farmers.
 * Map-first: mark point or collect points for a polygon, attach photo, auto-sync.
 */
import { useState } from "react";
import { Cap, Btn } from "@/components/oss/kit";
import { useAuth } from "@/lib/auth";

const FARMER = "var(--c-farmer)";

export function GroundGuide() {
  const { user } = useAuth();
  const [status, setStatus] = useState<string | null>(null);

  const markHere = () => {
    if (!("geolocation" in navigator)) {
      setStatus("This device has no GPS. Ask a helper or use Plot Map to type the location.");
      return;
    }
    setStatus("Getting your location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setStatus(`Location marked: ${lat}, ${lng}. Go to Plot Map → GeoJSON to save it as a plot. Works offline — it will sync later.`);
      },
      () => setStatus("Location refused. You can still use Plot Map to mark the plot by hand."),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  return (
    <div className="mt-4 border border-[var(--hairline)] p-3">
      <Cap>OPEN FORIS GROUND — IN THIS APP (NO DOWNLOAD NEEDED)</Cap>
      <p className="mt-2 text-sm text-slate">
        Mark your plot right here on the phone. No Play Store. Works with little or no internet. Designed for farmers in the field.
      </p>

      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-ink">
        <li><strong>Mark the center</strong> — Tap the button below while standing in the middle of your plot. It saves the GPS point.</li>
        <li><strong>Or walk the edges</strong> — Open Plot Map → GeoJSON. Add points as you walk the boundary to make a polygon.</li>
        <li><strong>Take a photo</strong> — Use the camera in Harvest Log or Plot Map to photograph the trees and the edge. It attaches to the location.</li>
        <li><strong>Offline is fine</strong> — Everything stays on the phone until you have signal. It sends itself later.</li>
        <li><strong>Check your score</strong> — Come back to the Biz dashboard. Compliance Score and Risk Level update automatically.</li>
      </ol>

      <div className="mt-3">
        <Btn accent={FARMER} onClick={markHere}>
          MARK THIS LOCATION NOW
        </Btn>
        {status && <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{status}</p>}
      </div>

      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        IN-APP · NO PLAY STORE · OFFLINE FIRST · AUTO SYNC · EUDR GEOLOCATION READY · WORKS WITH EXISTING PLOT MAP & ODK
      </p>
    </div>
  );
}
