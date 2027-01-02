import { SampleNotice } from "@/components/shared/SampleNotice";
import { deskFetch } from "@/lib/deskServer";
import { Component, type ErrorInfo, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { Compass, ExternalLink, Layers, MapPin, Navigation, Satellite, Search, Ship, Sparkles } from "lucide-react";
import { enqueueOutboxMutation } from "@/lib/syncOutbox";
import {
  DEMO_VESSEL_TARGETS,
  type VesselTrackingTarget,
} from "../../../packages/domain/src/index.ts";

function isPermittedForGmp(lat?: number, lng?: number): boolean {
  if (typeof lat !== "number" || typeof lng !== "number") return false;
  // Vietnam bounding box guard (never dispatch VN coordinates to Google Maps)
  if (lat >= 8.0 && lat <= 23.5 && lng >= 102.0 && lng <= 110.0) return false;
  return true;
}

export interface CoffeeHubPin {
  id: string;
  name: string;
  role: "ORIGIN_FARM" | "ROASTERY_HUB" | "PORT_CUSTOMS";
  corridor: string;
  countryCode: string;
  lat: number;
  lng: number;
  elevationM: number;
  cultivar: string;
  ndvi: number;
  ndwi: number;
  eudrCleared: boolean;
  fobUsdLb: number;
  notes: string;
}

const PERMITTED_HUBS: CoffeeHubPin[] = [
  {
    id: "col-huila-mirador",
    name: "Finca El Mirador · Huila",
    role: "ORIGIN_FARM",
    corridor: "COL -> EU/CH",
    countryCode: "CO",
    lat: 1.8537,
    lng: -76.0507,
    elevationM: 1820,
    cultivar: "Pink Bourbon",
    ndvi: 0.79,
    ndwi: 0.31,
    eudrCleared: true,
    fobUsdLb: 4.85,
    notes: "2.8 ha WGS84 verified parcel. Sentinel-2 canopy shade 42%, zero deforestation since Dec 31, 2020.",
  },
  {
    id: "bra-sul-minas",
    name: "Fazenda Santa Clara · Sul de Minas",
    role: "ORIGIN_FARM",
    corridor: "BRA -> US/IT",
    countryCode: "BR",
    lat: -21.5553,
    lng: -45.4364,
    elevationM: 1280,
    cultivar: "Yellow Catuai",
    ndvi: 0.74,
    ndwi: 0.24,
    eudrCleared: true,
    fobUsdLb: 3.6,
    notes: "CAR + EUDR Art. 9 polygon verified. Raised-deck natural drying curve stabilized at aw 0.56.",
  },
  {
    id: "eth-gedeb-worka",
    name: "Worka Sakaro Washing Station · Gedeb",
    role: "ORIGIN_FARM",
    corridor: "ETH -> CH/US",
    countryCode: "ET",
    lat: 5.9044,
    lng: 38.2067,
    elevationM: 2110,
    cultivar: "Ethiopian Heirloom 74110",
    ndvi: 0.81,
    ndwi: 0.34,
    eudrCleared: true,
    fobUsdLb: 5.2,
    notes: "Highland shade canopy agroforestry. Cold-chain retained sample vault active at 12°C / 52% RH.",
  },
  {
    id: "de-hamburg-port",
    name: "Hamburg Direct-Trade Customs Hub",
    role: "PORT_CUSTOMS",
    corridor: "COL/ETH -> DE/EU",
    countryCode: "DE",
    lat: 53.5413,
    lng: 9.9841,
    elevationM: 6,
    cultivar: "Multi-Origin Intake",
    ndvi: 0.41,
    ndwi: 0.19,
    eudrCleared: true,
    fobUsdLb: 4.4,
    notes: "TRACES-NT DDS verification checkpoint and GrainPro moisture inspection bay.",
  },
  {
    id: "ch-zurich-roast",
    name: "Zurich Micro-Roastery Collective",
    role: "ROASTERY_HUB",
    corridor: "COL/ETH -> CH",
    countryCode: "CH",
    lat: 47.3769,
    lng: 8.5417,
    elevationM: 408,
    cultivar: "Single-Origin Filter",
    ndvi: 0.48,
    ndwi: 0.22,
    eudrCleared: true,
    fobUsdLb: 4.85,
    notes: "Artisan .alog roast telemetry synced with AUCTUM QR bag provenance.",
  },
  {
    id: "us-seattle-roast",
    name: "Seattle Roastery & Cupping Lab",
    role: "ROASTERY_HUB",
    corridor: "BRA/COL -> US",
    countryCode: "US",
    lat: 47.6062,
    lng: -122.3321,
    elevationM: 56,
    cultivar: "Direct-Trade Espresso",
    ndvi: 0.52,
    ndwi: 0.26,
    eudrCleared: true,
    fobUsdLb: 3.9,
    notes: "CQI Q-Grader sensory lab & cold-chain retained green sample library.",
  },
  {
    id: "it-trieste-port",
    name: "Trieste Specialty Coffee Terminal",
    role: "PORT_CUSTOMS",
    corridor: "BRA/ETH -> IT",
    countryCode: "IT",
    lat: 45.6495,
    lng: 13.7768,
    elevationM: 4,
    cultivar: "Espresso & Single-Origin",
    ndvi: 0.39,
    ndwi: 0.2,
    eudrCleared: true,
    fobUsdLb: 3.75,
    notes: "Mediterranean direct-trade intake terminal with climate-controlled silos.",
  },
];

interface PlaceResultItem {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number | null;
}

interface GroundedPlace {
  title: string;
  uri: string;
  reviewSnippets: { text: string; uri?: string }[];
}

function PlacesSearchController({
  query,
  centerLat,
  centerLng,
  triggerCount,
  onResults,
  onError,
}: {
  query: string;
  centerLat: number;
  centerLng: number;
  triggerCount: number;
  onResults: (items: PlaceResultItem[]) => void;
  onError: (msg: string | null) => void;
}) {
  const placesLib = useMapsLibrary("places");
  const onResultsRef = useRef(onResults);
  const onErrorRef = useRef(onError);
  const lastTriggerRef = useRef(0);

  useEffect(() => {
    onResultsRef.current = onResults;
    onErrorRef.current = onError;
  }, [onResults, onError]);

  useEffect(() => {
    if (!placesLib || triggerCount === 0 || triggerCount === lastTriggerRef.current || !query.trim()) return;
    lastTriggerRef.current = triggerCount;
    let cancelled = false;

    const run = async () => {
      try {
        onErrorRef.current(null);
        const PlaceClass = (placesLib as unknown as {
          Place?: {
            searchByText?: (req: Record<string, unknown>) => Promise<{
              places?: Array<{
                id?: string;
                displayName?: string;
                formattedAddress?: string;
                rating?: number;
                location?: { lat: () => number; lng: () => number };
              }>;
            }>;
          };
        }).Place;

        if (!PlaceClass?.searchByText) {
          onErrorRef.current("Places API (New) is loading — try again in a moment.");
          return;
        }

        const { places } = await PlaceClass.searchByText({
          textQuery: query,
          fields: ["id", "displayName", "formattedAddress", "location", "rating"],
          locationBias: {
            center: { lat: centerLat, lng: centerLng },
            radius: 50000,
          },
          maxResultCount: 8,
        });

        if (cancelled) return;
        const mapped: PlaceResultItem[] = (places ?? [])
          .filter((p) => p.location)
          .map((p, idx) => ({
            id: p.id || `place-${idx}`,
            name: p.displayName || "Coffee Location",
            address: p.formattedAddress || "",
            lat: p.location!.lat(),
            lng: p.location!.lng(),
            rating: p.rating ?? null,
          }));
        onResultsRef.current(mapped);
      } catch (err) {
        if (!cancelled) {
          onErrorRef.current(err instanceof Error ? err.message : "Places search failed.");
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [placesLib, query, centerLat, centerLng, triggerCount]);

  return null;
}

function MapCameraSync({ hubId, lat, lng }: { hubId: string; lat: number; lng: number }) {
  const map = useMap();
  const prevHubIdRef = useRef<string>(hubId);

  useEffect(() => {
    if (!map || prevHubIdRef.current === hubId) return;
    prevHubIdRef.current = hubId;
    map.panTo({ lat, lng });
  }, [map, hubId, lat, lng]);

  return null;
}

function MapStatusWatcher({ onFailure }: { onFailure: (msg: string) => void }) {
  const status = useApiLoadingStatus();
  const onFailureRef = useRef(onFailure);

  useEffect(() => {
    onFailureRef.current = onFailure;
  }, [onFailure]);

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
      onFailureRef.current(
        status === APILoadingStatus.AUTH_FAILURE
          ? "Google Maps authorization failed for this key — verify API restrictions or switch to OSM / MapLibre mode."
          : "Google Maps failed to load — switch to OSM / MapLibre offline vector mode."
      );
    }
  }, [status]);

  return null;
}

class MapCanvasErrorBoundary extends Component<
  { fallback: (msg: string) => ReactNode; children: ReactNode },
  { errMsg: string | null }
> {
  state: { errMsg: string | null } = { errMsg: null };

  static getDerivedStateFromError(error: Error) {
    return { errMsg: error.message || "Google Maps failed to render." };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn("[AUCTUM GoogleMapsGuide]", error, info.componentStack);
  }

  render() {
    if (this.state.errMsg) return this.props.fallback(this.state.errMsg);
    return this.props.children;
  }
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export default function GoogleMapsGuide({ onSwitchToOsm }: { onSwitchToOsm?: () => void }) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
  const [selectedHub, setSelectedHub] = useState<CoffeeHubPin>(PERMITTED_HUBS[0]);
  const [infoOpen, setInfoOpen] = useState(true);
  const [mapRuntimeError, setMapRuntimeError] = useState<string | null>(null);
  const [mapType, setMapType] = useState<"roadmap" | "satellite" | "hybrid" | "terrain">("hybrid");
  const [showNdviBand, setShowNdviBand] = useState(true);
  const [showVesselOverlays, setShowVesselOverlays] = useState(true);
  const [vessels, setVessels] = useState<VesselTrackingTarget[]>(DEMO_VESSEL_TARGETS);
  const [selectedVessel, setSelectedVessel] = useState<VesselTrackingTarget | null>(DEMO_VESSEL_TARGETS[0]);

  useEffect(() => {
    void deskFetch("/v1/logistics/tracking/vessels")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { vessels?: VesselTrackingTarget[] } | null) => {
        if (json?.vessels?.length) {
          setVessels(json.vessels);
          setSelectedVessel(json.vessels[0]);
        }
      })
      .catch(() => {
        /* retain seeded vessels */
      });
  }, []);

  const permittedVessels = useMemo(
    () => vessels.filter((v) => isPermittedForGmp(v.currentLat, v.currentLng)),
    [vessels]
  );

  // Places API (New) search state
  const [placeQuery, setPlaceQuery] = useState("specialty coffee roastery");
  const [placeTrigger, setPlaceTrigger] = useState(0);
  const [placeResults, setPlaceResults] = useState<PlaceResultItem[]>([]);
  const [placeError, setPlaceError] = useState<string | null>(null);

  // Gemini Google Maps Grounding state
  const [groundingQuery, setGroundingQuery] = useState(
    "Top specialty coffee roasteries and cupping labs near Zurich or Seattle"
  );
  const [groundingLoading, setGroundingLoading] = useState(false);
  const [groundingText, setGroundingText] = useState<string | null>(null);
  const [groundedPlaces, setGroundedPlaces] = useState<GroundedPlace[]>([]);
  const [groundingError, setGroundingError] = useState<string | null>(null);

  // Corridor estimator
  const [routeDestId, setRouteDestId] = useState<string>("de-hamburg-port");
  const routeDest = useMemo(
    () => PERMITTED_HUBS.find((h) => h.id === routeDestId) ?? PERMITTED_HUBS[3],
    [routeDestId]
  );
  const corridorKm = useMemo(
    () => Math.round(haversineKm(selectedHub, routeDest)),
    [selectedHub, routeDest]
  );

  const runMapsGrounding = async () => {
    if (!groundingQuery.trim()) return;
    setGroundingLoading(true);
    setGroundingError(null);
    try {
      const res = await deskFetch("/api/ai/maps-grounding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: groundingQuery,
          latitude: selectedHub.lat,
          longitude: selectedHub.lng,
        }),
      });
      const json = (await res.json()) as {
        text?: string;
        places?: GroundedPlace[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Maps grounding failed.");
      setGroundingText(json.text ?? "");
      setGroundedPlaces(json.places ?? []);
    } catch (err) {
      setGroundingError(err instanceof Error ? err.message : "Maps grounding request failed.");
    } finally {
      setGroundingLoading(false);
    }
  };

  const queuePlotToOutbox = (hub: CoffeeHubPin) => {
    enqueueOutboxMutation({
      entityType: "farm_plot",
      lotCode: hub.id.toUpperCase(),
      summary: `Sample parcel ${hub.name} (NDVI ${hub.ndvi}, NDWI ${hub.ndwi})`,
      sample: true,
      payload: {
        plotCode: hub.id.toUpperCase(),
        farmName: hub.name,
        corridor: hub.corridor,
        countryCode: hub.countryCode,
        elevationM: hub.elevationM,
        hectares: 2.8,
        cultivar: hub.cultivar,
        ndviScore: hub.ndvi,
        ndwiScore: hub.ndwi,
        eudrCleared: hub.eudrCleared,
        geojson: { type: "Point", coordinates: [hub.lng, hub.lat] },
      },
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
      <div className="lg:col-span-2">
        <SampleNotice>The farms, roasteries, ships, satellite readings and prices on this map are invented examples.</SampleNotice>
      </div>
      {/* Left: Interactive Google Maps Platform Canvas */}
      <div className="flex flex-col border border-[var(--hairline)] bg-burlap-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] bg-fabric-deep px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Satellite size={14} className="text-oxblood" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
              GOOGLE MAPS PLATFORM · SENTINEL-2 FIELD GUIDE
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["hybrid", "satellite", "terrain", "roadmap"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setMapType(t)}
                className={`border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                  mapType === t
                    ? "border-[var(--ink)] bg-fabric-ink text-[var(--parchment)]"
                    : "border-[var(--hairline)] text-slate hover:text-ink"
                }`}
              >
                {t}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowNdviBand((v) => !v)}
              className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                showNdviBand
                  ? "border-[#1F5B3C] bg-[#1F5B3C]/10 text-[#1F5B3C]"
                  : "border-[var(--hairline)] text-slate"
              }`}
            >
              <Layers size={10} /> NDVI/NDWI {showNdviBand ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              onClick={() => setShowVesselOverlays((v) => !v)}
              className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                showVesselOverlays
                  ? "border-[#1a6666] bg-[#1a6666]/10 text-[#1a6666]"
                  : "border-[var(--hairline)] text-slate"
              }`}
            >
              <Ship size={10} /> AIS VESSELS ({permittedVessels.length})
            </button>
          </div>
        </div>

        {/* Places API (New) Search Bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--hairline)] px-4 py-2">
          <Search size={13} className="text-slate" />
          <input
            type="text"
            value={placeQuery}
            onChange={(e) => setPlaceQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && setPlaceTrigger((c) => c + 1)}
            placeholder="Search roasteries, coffee labs, or mills near active hub (Places API New)…"
            className="min-w-0 flex-1 border border-[var(--hairline)] bg-burlap-input px-2.5 py-1 text-xs text-ink focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setPlaceTrigger((c) => c + 1)}
            className="border border-[var(--ink)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:bg-fabric-ink hover:text-[var(--parchment)]"
          >
            SEARCH PLACES
          </button>
        </div>

        {/* Map Canvas */}
        <div className="relative h-[460px] w-full">
          {apiKey && !mapRuntimeError ? (
            <MapCanvasErrorBoundary
              fallback={(msg) => (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <p className="max-w-md font-mono text-xs uppercase text-oxblood">
                    Google Maps canvas unavailable: {msg}
                  </p>
                  {onSwitchToOsm && (
                    <button
                      type="button"
                      onClick={onSwitchToOsm}
                      className="border border-[var(--ink)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:bg-fabric-ink hover:text-[var(--parchment)]"
                    >
                      SWITCH TO OSM / MAPLIBRE →
                    </button>
                  )}
                </div>
              )}
            >
              <APIProvider
                apiKey={apiKey}
                libraries={["marker", "places"]}
                onError={(err) => {
                  const message =
                    err instanceof Error
                      ? `Google Maps loader error: ${err.message}`
                      : "Google Maps failed to load — switch to OSM / MapLibre offline vector.";
                  setPlaceError(message);
                  setMapRuntimeError(message);
                }}
              >
                <MapStatusWatcher
                  onFailure={(msg) => {
                    setPlaceError(msg);
                    setMapRuntimeError(msg);
                  }}
                />
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
                  defaultCenter={{ lat: selectedHub.lat, lng: selectedHub.lng }}
                  defaultZoom={4}
                  mapTypeId={mapType}
                  gestureHandling="greedy"
                  className="h-full w-full"
                >
                  <MapCameraSync hubId={selectedHub.id} lat={selectedHub.lat} lng={selectedHub.lng} />
                  {PERMITTED_HUBS.map((hub) => {
                    const isOrigin = hub.role === "ORIGIN_FARM";
                    const isPort = hub.role === "PORT_CUSTOMS";
                    const isSelected = hub.id === selectedHub.id;
                    const bg = isOrigin ? "#1F5B3C" : isPort ? "#8A5A12" : "#8C2F22";
                    return (
                      <AdvancedMarker
                        key={hub.id}
                        position={{ lat: hub.lat, lng: hub.lng }}
                        title={hub.name}
                        onClick={() => {
                          setSelectedHub(hub);
                          setInfoOpen(true);
                        }}
                      >
                        <div
                          className={`flex items-center justify-center border-2 border-[#F1F2EA] shadow-sm transition-transform ${
                            isSelected ? "h-5 w-5 scale-110 ring-2 ring-[#F1F2EA]" : "h-3.5 w-3.5"
                          }`}
                          style={{
                            backgroundColor: bg,
                            borderRadius: isPort ? "2px" : "9999px",
                          }}
                        >
                          {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-[#F1F2EA]" />}
                        </div>
                      </AdvancedMarker>
                    );
                  })}

                  {showVesselOverlays &&
                    permittedVessels.map((v) => (
                      <AdvancedMarker
                        key={v.containerId ?? v.iso6346}
                        position={{ lat: v.currentLat!, lng: v.currentLng! }}
                        title={`${v.vesselName} (${v.iso6346})`}
                        onClick={() => setSelectedVessel(v)}
                      >
                        <div
                          className="flex h-5 w-5 items-center justify-center border-2 border-[#F1F2EA] shadow-sm"
                          style={{
                            backgroundColor:
                              v.milestoneStatus === "AT_ANCHOR" ? "#8C2F22" : "#1a6666",
                            transform: "rotate(45deg)",
                          }}
                        />
                      </AdvancedMarker>
                    ))}

                  {placeResults.map((p) => (
                    <AdvancedMarker
                      key={p.id}
                      position={{ lat: p.lat, lng: p.lng }}
                      title={p.name}
                    >
                      <div
                        className="h-3 w-3 border-2 border-[#F1F2EA] shadow-sm"
                        style={{ backgroundColor: "#17231D", borderRadius: "9999px" }}
                      />
                    </AdvancedMarker>
                  ))}

                  {infoOpen && (
                    <InfoWindow
                      position={{ lat: selectedHub.lat, lng: selectedHub.lng }}
                      onCloseClick={() => setInfoOpen(false)}
                    >
                      <div className="max-w-[240px] bg-burlap-card p-1 text-ink">
                        <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-oxblood">
                          {selectedHub.corridor} · {selectedHub.elevationM}m
                        </p>
                        <p className="mt-0.5 font-display text-sm font-semibold">{selectedHub.name}</p>
                        <p className="mt-1 text-[11px] leading-snug text-slate">{selectedHub.notes}</p>
                        <p className="mt-1.5 font-mono text-[10px] font-semibold text-[#1F5B3C]">
                          NDVI {selectedHub.ndvi.toFixed(2)} · NDWI {selectedHub.ndwi.toFixed(2)} · FOB ${selectedHub.fobUsdLb.toFixed(2)}/lb
                        </p>
                      </div>
                    </InfoWindow>
                  )}
                </GoogleMap>
                <PlacesSearchController
                  query={placeQuery}
                  centerLat={selectedHub.lat}
                  centerLng={selectedHub.lng}
                  triggerCount={placeTrigger}
                  onResults={setPlaceResults}
                  onError={setPlaceError}
                />
              </APIProvider>
            </MapCanvasErrorBoundary>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center font-mono text-xs uppercase text-slate">
              <p className="max-w-md">
                {mapRuntimeError ??
                  "Google Maps API key not detected in runtime environment. Switch to OSM / MapLibre mode for offline vector mapping."}
              </p>
              {onSwitchToOsm && (
                <button
                  type="button"
                  onClick={onSwitchToOsm}
                  className="border border-[var(--ink)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:bg-fabric-ink hover:text-[var(--parchment)]"
                >
                  SWITCH TO OSM / MAPLIBRE →
                </button>
              )}
            </div>
          )}

          {/* Live Vessel & Container AIS Overlay HUD */}
          {showVesselOverlays && selectedVessel && (
            <div
              className="pointer-events-auto absolute bottom-3 right-3 max-w-xs border border-[var(--hairline)] bg-burlap-card/95 p-3 shadow-sm"
              data-testid="sentinel-ais-hud"
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[#1a6666]">
                <span className="inline-flex items-center gap-1">
                  <Ship size={11} /> SAMPLE VESSELS
                </span>
                <span className="text-ink">{selectedVessel.iso6346}</span>
              </div>
              <p className="mt-1 font-display text-sm font-semibold text-ink">{selectedVessel.vesselName}</p>
              <p className="mt-0.5 font-mono text-[10px] text-slate">
                {selectedVessel.originUnlocode} → {selectedVessel.destinationUnlocode} ·{" "}
                {selectedVessel.currentLat?.toFixed(2)}°, {selectedVessel.currentLng?.toFixed(2)}° ·{" "}
                {selectedVessel.speedKnots ?? 18.4} kn
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {vessels.map((v) => (
                  <button
                    key={v.containerId ?? v.iso6346}
                    type="button"
                    onClick={() => setSelectedVessel(v)}
                    className={`border px-1.5 py-0.5 font-mono text-[9px] ${
                      v.iso6346 === selectedVessel.iso6346
                        ? "border-ink bg-fabric-ink text-[var(--parchment)]"
                        : "border-[var(--hairline)] bg-fabric-deep text-ink"
                    }`}
                  >
                    {v.iso6346}
                  </button>
                ))}
              </div>
              {onSwitchToOsm && (
                <button
                  type="button"
                  onClick={onSwitchToOsm}
                  className="mt-2 w-full border border-[var(--ink)] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ink hover:bg-fabric-ink hover:text-[var(--parchment)]"
                >
                  VIEW FULL VN ORIGIN &amp; SEA LANES IN MAPLIBRE →
                </button>
              )}
            </div>
          )}

          {/* Sentinel-2 Spectral HUD */}
          {showNdviBand && (
            <div className="pointer-events-auto absolute bottom-3 left-3 max-w-xs border border-[var(--hairline)] bg-burlap-card/95 p-3 shadow-sm">
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[#1F5B3C]">
                COPERNICUS SENTINEL-2 SPECTRAL READOUT
              </p>
              <div className="mt-1.5 grid grid-cols-3 gap-2 font-mono text-[10px]">
                <div>
                  <span className="block text-slate">NDVI</span>
                  <strong className="text-ink">{selectedHub.ndvi.toFixed(2)}</strong>
                </div>
                <div>
                  <span className="block text-slate">NDWI</span>
                  <strong className="text-ink">{selectedHub.ndwi.toFixed(2)}</strong>
                </div>
                <div>
                  <span className="block text-slate">EUDR 2020</span>
                  <strong className="text-ink">SAMPLE</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => queuePlotToOutbox(selectedHub)}
                className="mt-2 w-full border border-[var(--ink)] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ink hover:bg-fabric-ink hover:text-[var(--parchment)]"
              >
                TRY SAVING THIS SAMPLE →
              </button>
            </div>
          )}
        </div>

        {/* Hub selector strip */}
        <div className="border-t border-[var(--hairline)] bg-fabric-deep px-4 py-2.5">
          <div className="flex flex-wrap gap-1.5">
            {PERMITTED_HUBS.map((hub) => (
              <button
                key={hub.id}
                type="button"
                onClick={() => {
                  setSelectedHub(hub);
                  setInfoOpen(true);
                }}
                className={`inline-flex items-center gap-1 border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] ${
                  selectedHub.id === hub.id
                    ? "border-[var(--oxblood)] bg-[var(--oxblood)] text-[var(--parchment)]"
                    : "border-[var(--hairline)] bg-burlap-card text-ink hover:border-[var(--ink)]"
                }`}
              >
                <MapPin size={10} />
                {hub.name.split("·")[0].trim()}
              </button>
            ))}
          </div>
          {placeError && (
            <p className="mt-2 font-mono text-[10px] text-oxblood">{placeError}</p>
          )}
          {placeResults.length > 0 && (
            <div className="mt-2 border-t border-[var(--hairline)] pt-2">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                PLACES API (NEW) DISCOVERED NEAR {selectedHub.name.toUpperCase()} ({placeResults.length})
              </p>
              <div className="mt-1 grid gap-1.5 sm:grid-cols-2">
                {placeResults.slice(0, 4).map((p) => (
                  <div key={p.id} className="border border-[var(--hairline)] bg-burlap-card px-2.5 py-1.5 text-xs">
                    <p className="font-medium text-ink">{p.name}</p>
                    <p className="truncate text-[11px] text-slate">{p.address}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Trade Corridor Routing + Gemini Maps Grounding */}
      <div className="flex flex-col gap-5">
        {/* Corridor Logistics Card */}
        <section className="border border-[var(--hairline)] bg-burlap-card p-4">
          <div className="flex items-center gap-2">
            <Navigation size={14} className="text-oxblood" />
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
              DIRECT-TRADE CORRIDOR TELEMETRY
            </h2>
          </div>
          <p className="mt-1.5 text-xs text-slate">
            Great-circle transit & cold-chain retained sample routing anchored to AUCTUM&apos;s $3.00/lb USD floor.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="border border-[var(--hairline)] p-2.5">
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">ACTIVE NODE</span>
              <p className="mt-0.5 text-xs font-medium text-ink">{selectedHub.name}</p>
            </div>
            <label className="block border border-[var(--hairline)] p-2.5">
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">DESTINATION HUB</span>
              <select
                value={routeDestId}
                onChange={(e) => setRouteDestId(e.target.value)}
                className="mt-0.5 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-xs font-medium text-ink focus:outline-none"
              >
                {PERMITTED_HUBS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--hairline)] pt-3 font-mono text-[10px]">
            <div>
              <dt className="text-slate">DISTANCE</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink">{corridorKm.toLocaleString()} km</dd>
            </div>
            <div>
              <dt className="text-slate">SEA TRANSIT</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink">{Math.max(4, Math.round(corridorKm / 460))} days</dd>
            </div>
            <div>
              <dt className="text-slate">SAMPLE VAULT</dt>
              <dd className="mt-0.5 text-sm font-semibold text-[#1F5B3C]">12°C / &lt;55%</dd>
            </div>
          </dl>
        </section>

        {/* Gemini Google Maps Grounding Explorer */}
        <section className="flex flex-1 flex-col border border-[var(--hairline)] bg-burlap-card p-4">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-oxblood" />
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
              GEMINI MAPS GROUNDING (GOOGLE MAPS DATA)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate">
            Ask Gemini (<span className="font-mono">gemini-4-hydrogen</span>) with live Google Maps grounding to locate verified roasteries, dry mills, cafés, and cupping labs.
          </p>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={groundingQuery}
              onChange={(e) => setGroundingQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void runMapsGrounding()}
              className="min-w-0 flex-1 border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 text-xs text-ink focus:border-[var(--ink)] focus:outline-none"
              placeholder="Ask about specialty coffee places near this corridor…"
            />
            <button
              type="button"
              onClick={() => void runMapsGrounding()}
              disabled={groundingLoading}
              className="inline-flex items-center gap-1 border border-[var(--oxblood)] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-oxblood hover:bg-[var(--oxblood)] hover:text-[var(--parchment)] disabled:opacity-50"
            >
              <Compass size={11} />
              {groundingLoading ? "QUERYING…" : "GROUND"}
            </button>
          </div>

          {groundingError && (
            <p className="mt-2 font-mono text-[10px] text-oxblood">{groundingError}</p>
          )}

          {groundingText && (
            <div className="mt-3 max-h-48 overflow-y-auto border border-[var(--hairline)] bg-fabric-deep p-3 text-xs leading-relaxed text-ink whitespace-pre-wrap">
              {groundingText}
            </div>
          )}

          {groundedPlaces.length > 0 && (
            <div className="mt-3 space-y-2">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                VERIFIED GOOGLE MAPS SOURCES ({groundedPlaces.length})
              </p>
              <ul className="max-h-52 space-y-1.5 overflow-y-auto">
                {groundedPlaces.map((pl, idx) => (
                  <li key={`${pl.uri}-${idx}`} className="border border-[var(--hairline)] p-2.5 text-xs">
                    <a
                      href={pl.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-oxblood hover:underline"
                    >
                      {pl.title} <ExternalLink size={11} />
                    </a>
                    {pl.reviewSnippets.slice(0, 1).map((snip, sIdx) => (
                      <p key={sIdx} className="mt-1 text-[11px] italic text-slate">
                        &ldquo;{snip.text}&rdquo;
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
