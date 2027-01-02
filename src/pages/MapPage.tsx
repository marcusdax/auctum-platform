/**
 * /app/map — where the chain is. Farmers (ringed when their origin is verified on the ledger),
 * roasters, shops and coffee drinkers who share their location. Filters by persona and
 * verification, search by name or place, "near me", and ?focus=profile:<id> | lot:<id> | q:<place>
 * deep links from anywhere a location is shown. A list beside the map keeps every pin reachable.
 */
import { deskFetch } from "@/lib/deskServer";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarRange, Globe2, Grid3x3, LocateFixed, Search, ShieldCheck, Ship, ExternalLink } from "lucide-react";
import AppSurface from "@/components/primitives/chrome";
import { usePersona } from "@/components/app/persona";
import DemoPill from "@/components/app/DemoPill";
import { useAuth } from "@/lib/auth";
import { PERSONA_PIN, fetchPins, parseFocus, resolveFocus, type MapPin } from "@/lib/map";
import { MapFallback, PinCard } from "@/components/map/Location";
import type { PersonaTier } from "@/lib/fallback-data";
import {
  buildMaritimeProviderLinks,
  DEMO_VESSEL_TARGETS,
  type VesselTrackingTarget,
} from "../../packages/domain/src/index.ts";

import GoogleMapsGuide from "@/components/map/GoogleMapsGuide";

const MapView = lazy(() => import("@/components/map/MapView"));
const PERSONAS: PersonaTier[] = ["farmer", "roaster", "shop", "consumer"];
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

export default function MapPage() {
  const [tier, setTier] = usePersona();
  const [engine, setEngine] = useState<"google" | "osm">("google");

  return (
    <AppSurface folio="12" section="THE MAP" pillar="market" tier={tier} onTier={setTier}>
      <header className="max-w-3xl">
        <p className="kicker" style={{ color: "var(--c-farmer)" }}>THE MAP — SENTINEL FIELD GUIDE &amp; ORIGIN LEDGER</p>
        <hr className="rule mt-3 mb-5" />
        <h1 className="statement text-3xl text-ink md:text-5xl">Farms, roasteries, corridors and satellite field intelligence.</h1>
        <p className="deck mt-3 text-lg">
          Inspect verified direct-trade hubs with Google Maps Platform, Places API (New), Sentinel-2 NDVI/NDWI telemetry, and Gemini Maps Grounding — or switch to OSM / MapLibre for offline archival vectors.
        </p>
      </header>

      <div className="mt-6 mb-6 flex flex-wrap gap-2 border-b border-[var(--hairline)] pb-3">
        <button
          type="button"
          onClick={() => setEngine("google")}
          className={`border px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${
            engine === "google"
              ? "border-[var(--oxblood)] bg-[var(--oxblood)] text-[var(--parchment)]"
              : "border-[var(--hairline)] text-ink hover:border-[var(--ink)]"
          }`}
        >
          GOOGLE MAPS + SENTINEL-2 GUIDE
        </button>
        <button
          type="button"
          onClick={() => setEngine("osm")}
          className={`border px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${
            engine === "osm"
              ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--parchment)]"
              : "border-[var(--hairline)] text-ink hover:border-[var(--ink)]"
          }`}
        >
          OSM / MAPLIBRE OFFLINE VECTOR
        </button>
        <Link
          to="/app/varietals"
          className="ml-auto inline-flex items-center gap-1.5 border border-[var(--c-farmer)] px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-farmer)] hover:bg-[rgba(49,92,38,0.08)]"
        >
          <Grid3x3 size={13} /> VARIETALS →
        </Link>
        <Link
          to="/app/harvest"
          className="inline-flex items-center gap-1.5 border border-[var(--c-farmer)] px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-farmer)] hover:bg-[rgba(49,92,38,0.08)]"
        >
          <CalendarRange size={13} /> HARVEST →
        </Link>
        <Link
          to="/app/globe"
          className="inline-flex items-center gap-1.5 border border-[var(--c-steward)] px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)] hover:bg-[rgba(26,102,102,0.08)]"
        >
          <Globe2 size={13} /> GLOBE VIEW →
        </Link>
      </div>

      {engine === "google" ? <GoogleMapsGuide onSwitchToOsm={() => setEngine("osm")} /> : <MemberMap />}
    </AppSurface>
  );
}

/** The map with filters, search, near-me and the list — on its own page and in Market → Map. */
export function MemberMap() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const focusParam = params.get("focus");
  const placeParam = params.get("place");
  const focus = parseFocus(focusParam);
  const [pins, setPins] = useState<MapPin[] | null>(null);
  const [live, setLive] = useState(false);
  // ?persona=farmer,roaster shows only those; ?verified=1 starts with verified origins only
  const [show, setShow] = useState<Record<PersonaTier, boolean>>(() => {
    const only = (params.get("persona") ?? "").split(",").filter((x): x is PersonaTier => (PERSONAS as string[]).includes(x));
    return Object.fromEntries(PERSONAS.map((p) => [p, !only.length || only.includes(p)])) as Record<PersonaTier, boolean>;
  });
  const [verifiedOnly, setVerifiedOnly] = useState(params.get("verified") === "1");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<MapPin | null>(null);
  const [dismissedFocusId, setDismissedFocusId] = useState<string | null>(null);
  const [near, setNear] = useState<MapPin[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [vessels, setVessels] = useState<VesselTrackingTarget[]>(DEMO_VESSEL_TARGETS);
  const [showVessels, setShowVessels] = useState(true);
  const [selectedVessel, setSelectedVessel] = useState<VesselTrackingTarget | null>(DEMO_VESSEL_TARGETS[0]);

  useEffect(() => {
    void fetchPins().then((r) => {
      setPins(r.pins);
      setLive(r.live);
    });
    void deskFetch("/v1/logistics/tracking/vessels")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { vessels?: VesselTrackingTarget[] } | null) => {
        if (json?.vessels?.length) {
          setVessels(json.vessels);
          setSelectedVessel(json.vessels[0]);
        }
      })
      .catch(() => {
        /* keep DEMO_VESSEL_TARGETS */
      });
  }, []);

  const visible = useMemo(() => (pins ?? []).filter((p) => show[p.persona] && (!verifiedOnly || p.verified)
    && (!q.trim() || fold(`${p.name} ${p.place} ${p.lots.map((l) => l.name).join(" ")}`).includes(fold(q.trim())))), [pins, show, verifiedOnly, q]);
  const focused = useMemo(() => {
    const f = parseFocus(focusParam);
    if (!pins || !f) return [];
    const direct = resolveFocus(pins, f);
    return direct.length || !placeParam ? direct : resolveFocus(pins, { kind: "q", value: placeParam });
  }, [pins, focusParam, placeParam]);
  const activePin = sel ?? (focused.length === 1 && focused[0].id !== dismissedFocusId ? focused[0] : null);

  const nearMe = () => {
    setNote(null);
    if (!navigator.geolocation) return setNote("This device cannot share its location.");
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude: la, longitude: lo } = pos.coords;
      const d = (p: MapPin) => Math.hypot(p.lat - la, (p.lng - lo) * Math.cos((la * Math.PI) / 180));
      setNear([...visible].sort((a, b) => d(a) - d(b)).slice(0, 8));
    }, () => setNote("Location permission was not given — the map shows everyone."), { timeout: 10000 });
  };

  const counts = Object.fromEntries(PERSONAS.map((p) => [p, (pins ?? []).filter((x) => x.persona === p).length])) as Record<PersonaTier, number>;
  const list = near ?? (focused.length ? focused : visible);

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label="Show on the map">
        {PERSONAS.map((p) => (
          <button key={p} type="button" aria-pressed={show[p]} onClick={() => setShow({ ...show, [p]: !show[p] })}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em]"
            style={show[p] ? { borderColor: PERSONA_PIN[p].color, color: PERSONA_PIN[p].color } : { borderColor: "var(--hairline)", color: "var(--slate)" }}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: show[p] ? PERSONA_PIN[p].color : "var(--hairline)" }} aria-hidden="true" />
            {PERSONA_PIN[p].label} · {counts[p]}
          </button>
        ))}
        <button type="button" aria-pressed={verifiedOnly} onClick={() => setVerifiedOnly((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em]"
          style={verifiedOnly ? { borderColor: "var(--gold)", color: "var(--gold)" } : { borderColor: "var(--hairline)", color: "var(--slate)" }}>
          <ShieldCheck size={13} /> VERIFIED ORIGIN ONLY
        </button>
        <button
          type="button"
          aria-pressed={showVessels}
          onClick={() => setShowVessels((v) => !v)}
          className="inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em]"
          style={
            showVessels
              ? { borderColor: "var(--c-steward)", backgroundColor: "rgba(26, 102, 102, 0.08)", color: "var(--c-steward)" }
              : { borderColor: "var(--hairline)", color: "var(--slate)" }
          }
        >
          <Ship size={13} /> SAMPLE VESSELS &amp; CONTAINERS · {vessels.length}
        </button>
        <label className="ml-auto flex items-center gap-2 border-b border-[var(--hairline)] py-1">
          <Search size={14} className="text-slate" aria-hidden="true" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setNear(null); }} placeholder="Search a farm, town or lot" aria-label="Search the map"
            className="w-56 bg-transparent text-[15px] text-ink outline-none" />
        </label>
        <button type="button" onClick={nearMe} className="inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ borderColor: "var(--c-farmer)", color: "var(--c-farmer)" }}>
          <LocateFixed size={13} /> NEAR ME
        </button>
      </div>
      {note && <p className="mt-2 text-sm text-slate">{note}</p>}
      {focus && (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
          SHOWING {focus.kind === "q" ? focus.value : focused[0]?.name ?? focus.value}{focused.length === 0 && pins ? " — NOBODY THERE HAS SHARED A LOCATION YET" : ""} ·{" "}
          <button type="button" className="underline" onClick={() => { const n = new URLSearchParams(params); n.delete("focus"); setParams(n, { replace: true }); setSel(null); setDismissedFocusId(null); }}>SHOW EVERYONE</button>
        </p>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {pins === null ? <MapFallback height={560} /> : (
          <Suspense fallback={<MapFallback height={560} />}>
            <MapView
              pins={visible}
              focus={near ?? focused}
              height="min(68vh, 640px)"
              onSelect={(p) => { setSel(p); setDismissedFocusId(null); }}
              selectedId={activePin?.id}
              vessels={showVessels ? vessels : []}
              onSelectVessel={(v) => setSelectedVessel(v)}
              selectedVesselId={selectedVessel?.containerId ?? selectedVessel?.iso6346 ?? null}
            />
          </Suspense>
        )}
        <aside className="space-y-3">
          {activePin && <PinCard pin={activePin} onClose={() => { setSel(null); if (focused.length === 1) setDismissedFocusId(focused[0].id); }} />}
          {showVessels && selectedVessel && (
            <div className="border border-[var(--c-steward)] bg-burlap-card p-3 space-y-2" data-testid="sentinel-vessel-overlay-card">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em]">
                <span className="font-semibold text-[var(--c-steward)]">SAMPLE VESSEL &amp; CONTAINER</span>
                <span className="text-ink">{selectedVessel.iso6346}</span>
              </div>
              <p className="font-display text-base text-ink">{selectedVessel.vesselName}</p>
              <p className="font-mono text-[10px] text-slate">
                {selectedVessel.originUnlocode} → {selectedVessel.destinationUnlocode} ·{" "}
                {selectedVessel.currentLat?.toFixed(2)}°, {selectedVessel.currentLng?.toFixed(2)}° ·{" "}
                {selectedVessel.speedKnots ?? 18} kn
              </p>
              <p className="font-mono text-[10px] text-ink">
                Lots: {selectedVessel.linkedLotCodes.join(", ")} · {selectedVessel.milestoneStatus.replace(/_/g, " ")}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[9px]">
                {vessels.map((v) => (
                  <button
                    key={v.containerId ?? v.iso6346}
                    type="button"
                    onClick={() => setSelectedVessel(v)}
                    className={`border px-2 py-0.5 uppercase ${
                      v.iso6346 === selectedVessel.iso6346
                        ? "border-ink bg-fabric-ink text-[var(--parchment)]"
                        : "border-[var(--hairline)] bg-fabric-deep text-ink"
                    }`}
                  >
                    {v.iso6346}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 border-t border-[var(--hairline)] pt-2 font-mono text-[10px]">
                {buildMaritimeProviderLinks(selectedVessel)
                  .filter((l) => l.providerKey === "marinetraffic" || l.providerKey === "shipsgo")
                  .map((l) => (
                    <a
                      key={l.providerKey}
                      href={l.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-oxblood underline"
                    >
                      {l.providerName.split(" ")[0]} <ExternalLink size={10} />
                    </a>
                  ))}
              </div>
            </div>
          )}
          <div className="border border-[var(--hairline)]">
            <p className="border-b border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
              {near ? "NEAREST TO YOU" : focused.length ? "HERE" : `${visible.length} ON THE MAP`}{!live && pins ? " · DEMO PINS" : ""}
            </p>
            <ul className="max-h-[420px] divide-y divide-[var(--hairline)] overflow-y-auto" tabIndex={0} aria-label="Members on the map">
              {list.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setSel(p)} className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-[var(--parchment-deep)]">
                    <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PERSONA_PIN[p.persona].color }} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">{p.name}{p.verified ? " ✓" : ""}{p.demo && <DemoPill />}</span>
                      <span className="block text-xs text-slate">{p.place}</span>
                    </span>
                  </button>
                </li>
              ))}
              {pins && list.length === 0 && <li className="px-3 py-4 text-sm text-slate">Nobody matches.</li>}
            </ul>
          </div>
          <p className="text-xs text-slate">
            {user ? <>Choose whether you appear, and how precisely, in <Link to="/app/settings?section=map" className="underline">Settings → Map</Link>.</>
              : <><Link to="/account" className="underline">Sign in</Link> to put your farm, roastery or bar on the map.</>}
          </p>
        </aside>
      </div>
    </div>
  );
}
