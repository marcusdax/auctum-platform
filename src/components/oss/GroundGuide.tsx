/**
 * Open Foris Ground — simple step-by-step guide for non-technical farmers.
 * Complements the existing ODK Form. Map-first, offline, EUDR-friendly.
 */
import { Cap, Btn } from "@/components/oss/kit";

const FARMER = "var(--c-farmer)";

export function GroundGuide() {
  return (
    <div className="mt-4 border border-[var(--hairline)] p-3">
      <Cap>OPEN FORIS GROUND — MAP-FIRST FIELD COLLECTION (SIMPLE FOR FARMERS)</Cap>
      <p className="mt-2 text-sm text-slate">
        Use this when you need to mark plot boundaries or points on a map, even with no internet. Works on any Android phone. Complements the ODK form for structured questions.
      </p>

      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-ink">
        <li>
          <strong>Install the app</strong> — Search “Open Foris Ground” in the Google Play Store, or ask a co-op helper to install it. No account needed on the phone.
        </li>
        <li>
          <strong>Get the survey</strong> — Open the app. Scan the QR code or tap the link your co-op or Auctum sends you. The survey downloads for offline use.
        </li>
        <li>
          <strong>In the field (offline OK)</strong> — Open the map. Tap to mark the center of your plot, or walk the edges and tap the corners for a polygon. Take a photo of the trees and the boundary.
        </li>
        <li>
          <strong>Come back online</strong> — The app sends the data by itself when you have signal. You do not need to tap “Upload”.
        </li>
        <li>
          <strong>Check here</strong> — Your plot appears in Plot Map and the Compliance Dashboard. Risk screening runs automatically.
        </li>
      </ol>

      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href="https://play.google.com/store/apps/details?id=org.openforis.ground"
          target="_blank"
          rel="noopener noreferrer"
          className="ghost-btn ghost-btn-light"
          style={{ borderColor: FARMER, color: FARMER }}
        >
          <span>GET ANDROID APP</span>
          <span className="ghost-arrow">→</span>
        </a>
        <a
          href="https://www.openforis.org/ground/"
          target="_blank"
          rel="noopener noreferrer"
          className="ghost-btn ghost-btn-light"
        >
          <span>WEB CONSOLE (CO-OP)</span>
          <span className="ghost-arrow">→</span>
        </a>
      </div>

      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        DESIGNED FOR NON-TECHNICAL USERS · OFFLINE FIRST · AUTO SYNC · EUDR GEOLOCATION READY · WORKS WITH WHISP RISK CHECK
      </p>
    </div>
  );
}
