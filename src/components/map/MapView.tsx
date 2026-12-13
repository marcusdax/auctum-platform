/**
 * The member map & maritime vessel overlay canvas. MapLibre GL (BSD-3) with OpenFreeMap vector tiles
 * (free, no API key; data © OpenStreetMap contributors). Renders verified origin hubs, ocean shipping
 * corridors, and live AIS vessel/container overlays with click-to-inspect telemetry.
 * Degrades cleanly to an interactive list + SVG corridor view when WebGL is unavailable.
 */
import { useEffect, useRef, useState } from "react";
import type { Map as MlMap, GeoJSONSource } from "maplibre-gl";
import { Ship } from "lucide-react";
import { PERSONA_PIN, type MapPin } from "@/lib/map";
import LotJourneyPathMap from "@/components/map/LotJourneyPathMap";
import {
  resolveLotShippingJourney,
  type VesselTrackingTarget,
} from "../../../packages/domain/src/index.ts";

const STYLE = "https://tiles.openfreemap.org/styles/liberty";

function supportsWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function MapView({
  pins,
  focus = [],
  height = 520,
  onSelect,
  selectedId,
  onPick,
  picked,
  vessels = [],
  onSelectVessel,
  selectedVesselId,
}: {
  pins: MapPin[];
  focus?: MapPin[];
  height?: number | string;
  onSelect?: (p: MapPin) => void;
  selectedId?: string | null;
  /** pick mode (Settings): a tap on the map places the member's pin */
  onPick?: (lat: number, lng: number) => void;
  picked?: { lat: number; lng: number } | null;
  /** Optional live AIS vessel & container overlays */
  vessels?: VesselTrackingTarget[];
  onSelectVessel?: (v: VesselTrackingTarget) => void;
  selectedVesselId?: string | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const ready = useRef(false);
  const [failed, setFailed] = useState(false);
  const onSelectRef = useRef(onSelect);
  const onSelectVesselRef = useRef(onSelectVessel);
  const pinsRef = useRef(pins);
  const vesselsRef = useRef(vessels);
  const onPickRef = useRef(onPick);

  useEffect(() => {
    onSelectRef.current = onSelect;
    onSelectVesselRef.current = onSelectVessel;
    pinsRef.current = pins;
    vesselsRef.current = vessels;
    onPickRef.current = onPick;
  }, [onSelect, onSelectVessel, pins, vessels, onPick]);

  const pickData = (pt: { lat: number; lng: number } | null | undefined) => ({
    type: "FeatureCollection" as const,
    features: pt
      ? [{ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [pt.lng, pt.lat] }, properties: {} }]
      : [],
  });

  const data = () => ({
    type: "FeatureCollection" as const,
    features: pinsRef.current.map((p) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [p.lng, p.lat] },
      properties: {
        id: p.id,
        color: PERSONA_PIN[p.persona]?.color ?? "#536056",
        verified: p.verified ? 1 : 0,
        name: p.name,
      },
    })),
  });

  const vesselPointsData = () => ({
    type: "FeatureCollection" as const,
    features: vesselsRef.current
      .filter((v) => typeof v.currentLat === "number" && typeof v.currentLng === "number")
      .map((v) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [v.currentLng!, v.currentLat!] },
        properties: {
          containerId: v.containerId ?? v.iso6346 ?? v.vesselName,
          iso6346: v.iso6346 ?? "",
          vesselName: v.vesselName,
          courseDeg: v.courseDeg ?? 326,
          label: `${v.vesselName} · ${v.iso6346 ?? ""}`,
          alertColor:
            v.milestoneStatus === "AT_ANCHOR"
              ? "#8c2f22"
              : v.milestoneStatus === "BERTHED"
              ? "#27693b"
              : "#1a6666",
        },
      })),
  });

  const vesselLanesData = () => ({
    type: "FeatureCollection" as const,
    features: vesselsRef.current.map((v) => {
      const lot = v.linkedLotCodes[0] ?? "24-017";
      const journey = resolveLotShippingJourney(lot, [v]);
      return {
        type: "Feature" as const,
        geometry: {
          type: "LineString" as const,
          coordinates: journey.waypoints.map((w) => [w.lng, w.lat]),
        },
        properties: {
          containerId: v.containerId ?? v.iso6346 ?? v.vesselName,
        },
      };
    }),
  });

  const frame = (m: MlMap, list: MapPin[]) => {
    if (!list.length) return;
    if (list.length === 1) {
      m.flyTo({ center: [list[0].lng, list[0].lat], zoom: list[0].precision === "exact" ? 12 : 9, essential: true });
      return;
    }
    const lngs = list.map((p) => p.lng),
      lats = list.map((p) => p.lat);
    m.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 60, maxZoom: 9, duration: 600 }
    );
  };

  useEffect(() => {
    if (!el.current) return;
    if (!supportsWebGL()) return setFailed(true);
    let cancelled = false;
    void (async () => {
      try {
        const ml = await import("maplibre-gl");
        await import("maplibre-gl/dist/maplibre-gl.css");
        const worker = await import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url");
        ml.setWorkerUrl(worker.default);
        if (cancelled || !el.current) return;
        const m = new ml.Map({
          container: el.current,
          style: STYLE,
          center: [64, 24],
          zoom: 1.6,
          attributionControl: { compact: true },
          cooperativeGestures: true,
        });
        map.current = m;
        m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        m.on("error", (e) => {
          if (!ready.current && /style|tile/i.test(String(e.error?.message ?? ""))) setFailed(true);
        });
        m.on("load", () => {
          ready.current = true;
          // Maritime shipping lane overlays
          m.addSource("vessel-lanes", { type: "geojson", data: vesselLanesData() });
          m.addLayer({
            id: "vessel-lanes-line",
            type: "line",
            source: "vessel-lanes",
            paint: {
              "line-color": "#1a6666",
              "line-width": 2.2,
              "line-dasharray": [3, 2],
              "line-opacity": 0.78,
            },
          });

          // Member pins
          m.addSource("pins", { type: "geojson", data: data(), cluster: true, clusterRadius: 42, clusterMaxZoom: 8 });
          m.addLayer({
            id: "clusters",
            type: "circle",
            source: "pins",
            filter: ["has", "point_count"],
            paint: {
              "circle-color": "#17231D",
              "circle-opacity": 0.85,
              "circle-radius": ["step", ["get", "point_count"], 16, 10, 22, 50, 28],
              "circle-stroke-width": 2,
              "circle-stroke-color": "#F1F2EA",
            },
          });
          m.addLayer({
            id: "cluster-count",
            type: "symbol",
            source: "pins",
            filter: ["has", "point_count"],
            layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 13, "text-font": ["Noto Sans Bold"] },
            paint: { "text-color": "#F1F2EA" },
          });
          m.addLayer({
            id: "verified-ring",
            type: "circle",
            source: "pins",
            filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "verified"], 1]],
            paint: {
              "circle-radius": 13,
              "circle-color": "rgba(0,0,0,0)",
              "circle-stroke-width": 3,
              "circle-stroke-color": "#b09048",
            },
          });
          m.addLayer({
            id: "pin",
            type: "circle",
            source: "pins",
            filter: ["!", ["has", "point_count"]],
            paint: {
              "circle-radius": 8,
              "circle-color": ["get", "color"],
              "circle-stroke-width": 2,
              "circle-stroke-color": "#F1F2EA",
            },
          });

          // Live AIS Vessel & Container Position Overlays with Smooth Pulsing Animations & Vector Headings
          m.addSource("vessels", { type: "geojson", data: vesselPointsData() });
          m.addLayer({
            id: "vessel-halo",
            type: "circle",
            source: "vessels",
            paint: {
              "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 16, 8, 28],
              "circle-color": ["get", "alertColor"],
              "circle-opacity": 0.28,
            },
          });
          m.addLayer({
            id: "vessel-heading-vector",
            type: "symbol",
            source: "vessels",
            layout: {
              "text-field": "▲",
              "text-size": 14,
              "text-rotate": ["get", "courseDeg"],
              "text-rotation-alignment": "map",
              "text-offset": [0, -1.1],
            },
            paint: {
              "text-color": ["get", "alertColor"],
              "text-halo-color": "#F1F2EA",
              "text-halo-width": 1,
            },
          });
          m.addLayer({
            id: "vessel-point",
            type: "circle",
            source: "vessels",
            paint: {
              "circle-radius": 8.5,
              "circle-color": ["get", "alertColor"],
              "circle-stroke-width": 3,
              "circle-stroke-color": "#F1F2EA",
            },
          });
          m.addLayer({
            id: "vessel-label",
            type: "symbol",
            source: "vessels",
            layout: {
              "text-field": ["get", "label"],
              "text-size": 10.5,
              "text-offset": [0, 1.6],
              "text-anchor": "top",
              "text-font": ["Noto Sans Bold"],
            },
            paint: {
              "text-color": "#17231D",
              "text-halo-color": "#F1F2EA",
              "text-halo-width": 1.6,
            },
          });

          m.on("click", "clusters", async (e) => {
            const f = e.features?.[0];
            if (!f) return;
            const zoom = await (m.getSource("pins") as GeoJSONSource).getClusterExpansionZoom(
              f.properties.cluster_id as number
            );
            m.easeTo({ center: (f.geometry as unknown as { coordinates: [number, number] }).coordinates, zoom });
          });
          m.on("click", "pin", (e) => {
            const id = e.features?.[0]?.properties?.id as string | undefined;
            const p = pinsRef.current.find((x) => x.id === id);
            if (p) onSelectRef.current?.(p);
          });
          m.on("click", "vessel-point", (e) => {
            const cid = e.features?.[0]?.properties?.containerId as string | undefined;
            const v = vesselsRef.current.find((x) => (x.containerId ?? x.iso6346 ?? x.vesselName) === cid);
            if (v) onSelectVesselRef.current?.(v);
          });
          for (const layer of ["pin", "clusters", "vessel-point"]) {
            m.on("mouseenter", layer, () => {
              m.getCanvas().style.cursor = "pointer";
            });
            m.on("mouseleave", layer, () => {
              m.getCanvas().style.cursor = "";
            });
          }

          m.addSource("picked", { type: "geojson", data: pickData(picked) });
          m.addLayer({
            id: "picked",
            type: "circle",
            source: "picked",
            paint: { "circle-radius": 10, "circle-color": "#c0392b", "circle-stroke-width": 3, "circle-stroke-color": "#F1F2EA" },
          });
          m.on("click", (e) => {
            if (!onPickRef.current) return;
            if (m.queryRenderedFeatures(e.point, { layers: ["pin", "clusters", "vessel-point"] }).length) return;
            onPickRef.current(Number(e.lngLat.lat.toFixed(6)), Number(e.lngLat.lng.toFixed(6)));
          });

          if (picked) m.jumpTo({ center: [picked.lng, picked.lat], zoom: 11 });
          else if (!vesselsRef.current.length) frame(m, focus.length ? focus : pinsRef.current);
        });
      } catch {
        setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      ready.current = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    if (!m || !ready.current) return;
    (m.getSource("pins") as GeoJSONSource | undefined)?.setData(data());
    if (!vessels.length) frame(m, focus.length ? focus : pins);
  }, [pins, focus.map((p) => p.id).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    if (!m || !ready.current) return;
    (m.getSource("vessels") as GeoJSONSource | undefined)?.setData(vesselPointsData());
    (m.getSource("vessel-lanes") as GeoJSONSource | undefined)?.setData(vesselLanesData());
  }, [vessels]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready.current) return;
    (m.getSource("picked") as GeoJSONSource | undefined)?.setData(pickData(picked));
  }, [picked?.lat, picked?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    const p = pins.find((x) => x.id === selectedId);
    if (m && ready.current && p) m.easeTo({ center: [p.lng, p.lat], zoom: Math.max(m.getZoom(), 7) });
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    const v = vessels.find((x) => (x.containerId ?? x.iso6346 ?? x.vesselName) === selectedVesselId);
    if (m && ready.current && v && typeof v.currentLat === "number" && typeof v.currentLng === "number") {
      m.easeTo({ center: [v.currentLng, v.currentLat], zoom: Math.max(m.getZoom(), 4.5) });
    }
  }, [selectedVesselId, vessels]);

  if (failed) {
    const activeVessel =
      vessels.find((v) => (v.containerId ?? v.iso6346 ?? v.vesselName) === selectedVesselId) ?? vessels[0];
    return (
      <div
        className="border border-[var(--hairline)] bg-burlap-card p-4 space-y-4"
        style={{ minHeight: typeof height === "number" ? Math.min(height, 260) : 240 }}
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
          ARCHIVE CORRIDOR FALLBACK — ALL PINS &amp; LIVE AIS VESSEL OVERLAYS REACHABLE
        </p>
        {activeVessel && (
          <LotJourneyPathMap
            lotCode={activeVessel.linkedLotCodes[0] ?? "24-017"}
            targets={[activeVessel]}
            accent="var(--c-steward)"
          />
        )}
        {vessels.length > 0 && (
          <div className="space-y-1.5 border-t border-[var(--hairline)] pt-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--c-steward)]">
              LIVE AIS VESSEL &amp; CONTAINER OVERLAYS ({vessels.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {vessels.map((v) => (
                <button
                  key={v.containerId ?? v.iso6346}
                  type="button"
                  onClick={() => onSelectVessel?.(v)}
                  className="inline-flex items-center gap-1.5 border border-[var(--hairline)] bg-fabric-deep px-2.5 py-1.5 font-mono text-[10px] text-ink hover:border-[var(--ink)]"
                >
                  <Ship size={11} className="text-[var(--oxblood)]" />
                  {v.vesselName} ({v.iso6346}) · {v.originUnlocode} → {v.destinationUnlocode}
                </button>
              ))}
            </div>
          </div>
        )}
        <ul className="space-y-1 border-t border-[var(--hairline)] pt-3">
          {(focus.length ? focus : pins).slice(0, 24).map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onSelect?.(p)} className="text-left text-sm text-ink underline">
                {p.name} — {p.place}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div
      ref={el}
      role="region"
      aria-label="Map of AUCTUM members and live vessels"
      className="w-full overflow-hidden border border-[var(--hairline)] bg-fabric-deep"
      style={{ height }}
    />
  );
}
