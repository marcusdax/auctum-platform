/**
 * Zero-runtime overlay types shared by LotJourneyPathMap (React) and its
 * control-tower adapter (pure TypeScript). Kept in its own module so the
 * adapter can be unit-tested under node --test without pulling in maplibre-gl
 * or lucide-react through the React file's import graph.
 *
 * Contract is strictly zero-PII: only UN/LOCODEs, coordinates of ports, lane
 * segments, and human-readable labels cross this boundary. No farmer name,
 * phone, ID, wallet, or raw origin farm coordinate (AGENTS.md House Rule #7).
 */

export interface JourneyOverlayPortEvent {
  unlocode: string;
  lat: number;
  lng: number;
  severity: "INFO" | "WARNING_48H" | "BREACHED_ESCALATE";
  label: string;
}

export interface JourneyOverlayLaneSegment {
  id: string;
  coordinates: [number, number][];
  accentHex: string;
  label?: string;
}
