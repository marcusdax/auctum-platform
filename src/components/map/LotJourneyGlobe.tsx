/**
 * LotJourneyGlobe — Phase 3 of docs/map-surfaces-concept.md
 *
 * A rotating orthographic globe that cycles through every verified origin on a
 * carousel: MapLibre's `projection: "globe"` centred on each farm/cooperative
 * in turn, with its shipping arc drawn from origin to destination vault.
 *
 * Zero-PII discipline — the same boundary as every other journey surface. Only
 * values already on the public lot card cross into the globe: cooperative/farm
 * name (never an individual farmer's displayName), region label, lot codes,
 * destination port, vessel name + progress. Raw farm GPS is not shown; the
 * pin's own `precision: "area"` province-scale coordinates are what MapLibre
 * renders.
 *
 * Reduced motion:
 *   - `prefers-reduced-motion: reduce` → carousel auto-advance is disabled,
 *     brief text appears static (no scramble), camera movement uses `jumpTo`
 *     instead of `flyTo`. Manual prev/next still works.
 *
 * WebGL budget — one globe takes one GL context. If the browser cannot grant
 * one, the component renders an accessible SVG fallback with the same brief.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { Map as MlMap } from "maplibre-gl";
import { ChevronLeft, ChevronRight, Pause, Play, Ship, ShieldCheck } from "lucide-react";
import type { MapPin } from "@/lib/map";
import { resolveLotShippingJourney, type LotJourneyRoute } from "../../../packages/domain/src/index.ts";

const OSM_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const CAROUSEL_INTERVAL_MS = 11000;
const FLY_DURATION_MS = 2400;

function supportsWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !("matchMedia" in window)) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/**
 * A tiny character-scramble used for the brief's headline. `text` is the
 * target string; on each change it animates ~600ms of random chars then
 * settles. `disabled` bypasses the animation (reduced-motion). It is text,
 * not UI state — safe to re-run on every carousel tick.
 */
function useScrambledText(text: string, disabled: boolean): string {
  const [out, setOut] = useState(text);
  useEffect(() => {
    if (disabled) {
      setOut(text);
      return;
    }
    const pool = "▘▝▗▖▛▜▟▙━═╗╔╝╚01";
    const start = performance.now();
    const duration = 620;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Settle characters from left to right.
      const fixed = Math.floor(text.length * t);
      let next = text.slice(0, fixed);
      for (let i = fixed; i < text.length; i++) {
        const src = text.charAt(i);
        if (src === " ") next += " ";
        else next += pool[Math.floor(Math.random() * pool.length)];
      }
      setOut(next);
      if (t < 1) raf = requestAnimationFrame(tick);
      else setOut(text);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, disabled]);
  return out;
}

export interface GlobeOriginBrief {
  pinId: string;
  /** Cooperative / farm name — never an individual farmer's displayName. */
  producer: string;
  region: string;
  lotCode: string;
  journey: LotJourneyRoute;
}

interface LotJourneyGlobeProps {
  origins: MapPin[];
  /** Fixed height in pixels or any valid CSS length. Defaults to 560px. */
  height?: string | number;
}

export default function LotJourneyGlobe({ origins, height = 560 }: LotJourneyGlobeProps) {
  const reducedMotion = usePrefersReducedMotion();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [webglOk, setWebglOk] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  // Build the journey for each origin once per origins change.
  const briefs = useMemo<GlobeOriginBrief[]>(() => {
    return origins
      .filter((p) => p.lots.length > 0)
      .map((p) => {
        const lot = p.lots[0];
        const journey = resolveLotShippingJourney(lot.id);
        return {
          pinId: p.id,
          producer: p.name,
          region: p.place || "—",
          lotCode: journey.lotCode,
          journey,
        };
      });
  }, [origins]);

  const active = briefs[activeIdx] ?? null;
  const scrambled = useScrambledText(active?.producer ?? "", reducedMotion);

  // Carousel auto-advance.
  useEffect(() => {
    if (reducedMotion || paused || briefs.length < 2) return;
    const t = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % briefs.length);
    }, CAROUSEL_INTERVAL_MS);
    return () => window.clearInterval(t);
  }, [reducedMotion, paused, briefs.length]);

  const next = useCallback(() => {
    setActiveIdx((i) => (i + 1) % Math.max(1, briefs.length));
  }, [briefs.length]);
  const prev = useCallback(() => {
    setActiveIdx((i) => (i - 1 + Math.max(1, briefs.length)) % Math.max(1, briefs.length));
  }, [briefs.length]);

  // Initialise MapLibre once.
  useEffect(() => {
    if (!container.current) return;
    if (!supportsWebGL()) {
      setWebglOk(false);
      return;
    }
    let cancelled = false;
    let m: MlMap | null = null;

    void (async () => {
      try {
        const ml = await import("maplibre-gl");
        await import("maplibre-gl/dist/maplibre-gl.css");
        const worker = await import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url");
        ml.setWorkerUrl(worker.default);
        if (cancelled || !container.current) return;
        m = new ml.Map({
          container: container.current,
          style: OSM_STYLE_URL,
          center: [0, 20],
          zoom: 1.7,
          projection: { type: "globe" },
          attributionControl: { compact: true, customAttribution: "Journey data: AUCTUM" },
          dragRotate: false,
          touchZoomRotate: false,
          cooperativeGestures: false,
        });
        map.current = m;
        m.on("error", (e) => {
          const msg = String(e.error?.message ?? "");
          if (/style|tile|glyph|projection/i.test(msg)) setWebglOk(false);
        });
        m.on("load", () => {
          if (cancelled) return;
          setMapReady(true);
        });
      } catch {
        setWebglOk(false);
      }
    })();

    return () => {
      cancelled = true;
      m?.remove();
      map.current = null;
      setMapReady(false);
    };
  }, []);

  // Rebuild GeoJSON layers whenever the active origin changes.
  useEffect(() => {
    if (!mapReady || !active || !map.current) return;
    const m = map.current;
    const j = active.journey;

    const allRoutes: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: briefs.map((b) => ({
        type: "Feature" as const,
        geometry: {
          type: "LineString" as const,
          coordinates: b.journey.waypoints.map((w) => [w.lng, w.lat]),
        },
        properties: { active: b.pinId === active.pinId ? 1 : 0 },
      })),
    };
    const waypointData: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: j.waypoints.map((w) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [w.lng, w.lat] },
        properties: { role: w.role, completed: w.completed ? 1 : 0 },
      })),
    };
    const vesselData: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature" as const,
          geometry: {
            type: "Point" as const,
            coordinates: [j.vesselPosition.lng, j.vesselPosition.lat],
          },
          properties: { name: j.vesselName },
        },
      ],
    };
    const originPins: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: briefs.map((b) => ({
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [b.journey.waypoints[0]!.lng, b.journey.waypoints[0]!.lat],
        },
        properties: { active: b.pinId === active.pinId ? 1 : 0 },
      })),
    };

    const setSource = (id: string, data: GeoJSON.FeatureCollection) => {
      const src = m.getSource(id);
      if (src && "setData" in src) {
        (src as maplibregl.GeoJSONSource).setData(data);
      } else {
        m.addSource(id, { type: "geojson", data });
      }
    };

    setSource("globe-all-routes", allRoutes);
    setSource("globe-origin-pins", originPins);
    setSource("globe-waypoints", waypointData);
    setSource("globe-vessel", vesselData);

    if (!m.getLayer("globe-all-routes-line")) {
      m.addLayer({
        id: "globe-all-routes-line",
        type: "line",
        source: "globe-all-routes",
        paint: {
          "line-color": [
            "case",
            ["==", ["get", "active"], 1],
            "#1a6666",
            "rgba(83, 96, 86, 0.35)",
          ],
          "line-width": ["case", ["==", ["get", "active"], 1], 2.6, 1.1],
          "line-dasharray": ["case", ["==", ["get", "active"], 1], ["literal", [1]], ["literal", [2, 3]]],
          "line-opacity": ["case", ["==", ["get", "active"], 1], 0.95, 0.55],
        },
      });
    }
    if (!m.getLayer("globe-origin-pin-halo")) {
      m.addLayer({
        id: "globe-origin-pin-halo",
        type: "circle",
        source: "globe-origin-pins",
        paint: {
          "circle-radius": ["case", ["==", ["get", "active"], 1], 12, 5],
          "circle-color": "#a67c3a",
          "circle-opacity": ["case", ["==", ["get", "active"], 1], 0.28, 0.18],
        },
      });
    }
    if (!m.getLayer("globe-origin-pin-dot")) {
      m.addLayer({
        id: "globe-origin-pin-dot",
        type: "circle",
        source: "globe-origin-pins",
        paint: {
          "circle-radius": ["case", ["==", ["get", "active"], 1], 5, 3],
          "circle-color": "#a67c3a",
          "circle-stroke-width": ["case", ["==", ["get", "active"], 1], 2, 1],
          "circle-stroke-color": "#F1F2EA",
        },
      });
    }
    if (!m.getLayer("globe-waypoint")) {
      m.addLayer({
        id: "globe-waypoint",
        type: "circle",
        source: "globe-waypoints",
        paint: {
          "circle-radius": 3.5,
          "circle-color": [
            "case",
            ["==", ["get", "role"], "DEST_PORT"],
            "#8c2f22",
            ["==", ["get", "role"], "ROASTERY_VAULT"],
            "#315c26",
            ["==", ["get", "completed"], 1],
            "#1a6666",
            "#536056",
          ],
          "circle-stroke-width": 1.2,
          "circle-stroke-color": "#F1F2EA",
        },
      });
    }
    if (!m.getLayer("globe-vessel-halo")) {
      m.addLayer({
        id: "globe-vessel-halo",
        type: "circle",
        source: "globe-vessel",
        paint: {
          "circle-radius": 12,
          "circle-color": "#8c2f22",
          "circle-opacity": 0.22,
        },
      });
    }
    if (!m.getLayer("globe-vessel-dot")) {
      m.addLayer({
        id: "globe-vessel-dot",
        type: "circle",
        source: "globe-vessel",
        paint: {
          "circle-radius": 5,
          "circle-color": "#8c2f22",
          "circle-stroke-width": 1.6,
          "circle-stroke-color": "#F1F2EA",
        },
      });
    }

    // Camera: fly to the active origin and frame the full route.
    const originWp = j.waypoints[0];
    if (originWp) {
      const opts = {
        center: [originWp.lng, originWp.lat] as [number, number],
        zoom: 2.2,
        essential: true,
      };
      if (reducedMotion) {
        m.jumpTo(opts);
      } else {
        m.flyTo({ ...opts, duration: FLY_DURATION_MS });
      }
    }
  }, [mapReady, active, briefs, reducedMotion]);

  const h: CSSProperties = { height: typeof height === "number" ? `${height}px` : height };

  if (briefs.length === 0) {
    return (
      <div
        className="mt-6 border border-[var(--hairline)] bg-burlap-card p-8 text-center text-sm text-slate"
        style={h}
      >
        No verified origins available to render on the globe yet.
      </div>
    );
  }

  return (
    <div
      className="relative mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]"
      data-testid="lot-journey-globe"
    >
      <div
        className="relative overflow-hidden border border-[var(--hairline)] bg-[#0b1220]"
        style={h}
      >
        {webglOk ? (
          <div ref={container} className="absolute inset-0" aria-hidden="true" />
        ) : (
          <GlobeSvgFallback briefs={briefs} activeIdx={activeIdx} />
        )}
        {/* Carousel controls */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-3"
          aria-hidden="true"
        >
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[rgba(15,22,36,0.72)] px-2 py-1 backdrop-blur">
            <button
              type="button"
              onClick={prev}
              className="inline-flex h-7 w-7 items-center justify-center text-[var(--parchment)] hover:text-[var(--gold)]"
              aria-label="Previous origin"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex h-7 w-7 items-center justify-center text-[var(--parchment)] hover:text-[var(--gold)]"
              aria-label={paused ? "Resume carousel" : "Pause carousel"}
            >
              {paused || reducedMotion ? <Play size={14} /> : <Pause size={14} />}
            </button>
            <button
              type="button"
              onClick={next}
              className="inline-flex h-7 w-7 items-center justify-center text-[var(--parchment)] hover:text-[var(--gold)]"
              aria-label="Next origin"
            >
              <ChevronRight size={16} />
            </button>
            <span className="px-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--parchment)]">
              {activeIdx + 1} / {briefs.length}
            </span>
          </div>
          <div className="pointer-events-auto rounded-full border border-[var(--hairline)] bg-[rgba(15,22,36,0.72)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--parchment)] backdrop-blur">
            {reducedMotion ? "REDUCED MOTION · MANUAL NAV" : paused ? "PAUSED" : "CAROUSEL"}
          </div>
        </div>
      </div>
      {/* Brief panel */}
      {active && <GlobeBrief active={active} scrambledProducer={scrambled} />}
    </div>
  );
}

function GlobeBrief({
  active,
  scrambledProducer,
}: {
  active: GlobeOriginBrief;
  scrambledProducer: string;
}) {
  const j = active.journey;
  const destWp = j.waypoints.find((w) => w.role === "DEST_PORT");
  const vaultWp = j.waypoints.find((w) => w.role === "ROASTERY_VAULT");
  return (
    <aside
      key={active.pinId}
      className="relative border border-[var(--hairline)] bg-burlap-card p-5 animate-[fade-in_0.5s_ease]"
      aria-live="polite"
      style={{ animation: "fadeIn 0.4s ease-out" }}
    >
      <p
        className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--c-farmer)]"
      >
        VERIFIED ORIGIN · {j.regionLabel.toUpperCase()}
      </p>
      <h3
        className="mt-1 font-display text-2xl text-ink"
        style={{ fontVariantLigatures: "none" }}
      >
        {scrambledProducer}
      </h3>
      <p className="mt-2 text-sm text-slate">{active.region}</p>
      <hr className="my-4 border-t border-[var(--hairline)]" />
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 font-mono text-[10px] uppercase tracking-[0.12em]">
        <dt className="text-slate">LOT</dt>
        <dd className="text-ink">{j.lotCode}</dd>
        <dt className="text-slate">CONTAINER</dt>
        <dd className="text-ink">{j.iso6346}</dd>
        <dt className="text-slate">VESSEL</dt>
        <dd className="text-ink">{j.vesselName}</dd>
        {destWp && (
          <>
            <dt className="text-slate">PORT</dt>
            <dd className="text-ink">{destWp.code}</dd>
          </>
        )}
        {vaultWp && (
          <>
            <dt className="text-slate">VAULT</dt>
            <dd className="text-ink">{vaultWp.label}</dd>
          </>
        )}
      </dl>
      <div className="mt-4 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--c-steward)]">
        <Ship size={13} /> {j.voyageProgressPct}% SEA LEG · {j.milestoneStatus.replace(/_/g, " ")}
      </div>
      <div className="mt-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--gold)]">
        <ShieldCheck size={13} /> VERIFIED ORIGIN
      </div>
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </aside>
  );
}

function GlobeSvgFallback({
  briefs,
  activeIdx,
}: {
  briefs: GlobeOriginBrief[];
  activeIdx: number;
}) {
  const j = briefs[activeIdx]?.journey;
  if (!j) return null;
  const pts = j.waypoints.map((w) => ({
    x: ((w.lng + 180) / 360) * 100,
    y: 100 - ((w.lat + 90) / 180) * 100,
  }));
  const poly = pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  return (
    <svg
      viewBox="0 0 100 50"
      preserveAspectRatio="xMidYMid meet"
      className="h-full w-full"
      role="img"
      aria-label={`Shipping journey map for ${j.regionLabel} — WebGL unavailable, archival SVG shown`}
    >
      <defs>
        <radialGradient id="globe-fallback-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1a6666" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#1a6666" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="100" height="50" fill="#0b1220" />
      <circle
        cx={pts[0]?.x ?? 50}
        cy={pts[0]?.y ?? 25}
        r="8"
        fill="url(#globe-fallback-halo)"
      />
      <polyline
        points={poly}
        fill="none"
        stroke="#1a6666"
        strokeWidth="0.3"
        strokeDasharray="0.8,0.6"
        strokeLinecap="round"
      />
      {pts.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r="0.6"
          fill={i === 0 ? "#a67c3a" : i === pts.length - 1 ? "#315c26" : "#1a6666"}
          stroke="#F1F2EA"
          strokeWidth="0.15"
        />
      ))}
    </svg>
  );
}
