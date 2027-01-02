import DemoPill from "@/components/app/DemoPill";
/**
 * Location, everywhere it appears: a place name becomes a tappable link that pops out a map
 * drawer centred on that member, lot or place, with "Open the full map" for the rest. The pin card
 * says what the location can prove (verified origin, GPS, placed by the member, town-level).
 */
import { lazy, Suspense, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { MapPin as PinIcon, ShieldCheck } from "lucide-react";
import { Drawer } from "@/components/primitives/chrome";
import { PERSONA_PIN, PROVENANCE, fetchPins, focusParam, pinHandle, resolveFocus, type MapFocus, type MapPin } from "@/lib/map";
import LotJourneyPathMap from "@/components/map/LotJourneyPathMap";

const MapView = lazy(() => import("@/components/map/MapView"));

export function MapFallback({ height = 320 }: { height?: number | string }) {
  return <div className="flex w-full items-center justify-center border border-[var(--hairline)] bg-fabric-deep font-mono text-[10px] uppercase tracking-[0.14em] text-slate" style={{ height }}>LOADING THE MAP…</div>;
}

export function PinCard({ pin, onClose }: { pin: MapPin; onClose?: () => void }) {
  const persona = PERSONA_PIN[pin.persona];
  return (
    <div className="border border-[var(--hairline)] bg-burlap-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: persona?.color }}>{pin.persona.toUpperCase()}</p>
          <p className="text-[16px] font-semibold text-ink">{pin.name}{pin.demo && <DemoPill />}</p>
          <p className="text-sm text-slate">{pin.place || "—"}</p>
        </div>
        {onClose && <button type="button" onClick={onClose} className="font-mono text-[10px] uppercase text-slate underline" aria-label="Close">×</button>}
      </div>
      <p className="mt-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: pin.verified ? "var(--status-verified)" : "var(--slate)" }}>
        {pin.verified ? <><ShieldCheck size={13} /> VERIFIED ORIGIN — MAPPED PLOTS + A VERIFIED ORIGIN BADGE</> : PROVENANCE[pin.source]}
        {pin.precision === "area" ? " · SHOWN WITHIN ≈ 5 KM" : ""}
      </p>
      {pin.lots.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-sm text-ink">
          {pin.lots.slice(0, 4).map((l) => <li key={l.id}>☕ {l.name}</li>)}
        </ul>
      )}
      {/*
       * Phase 2 of map-surfaces-concept.md: show the first linked lot's
       * shipping journey the moment an origin pin is opened. The strip reuses
       * the same zero-PII discipline as every other journey surface.
       */}
      {pin.lots.length > 0 && (
        <div className="-mx-3 mt-3 border-t border-[var(--hairline)]">
          <LotJourneyPathMap lotCode={pin.lots[0].id} variant="compact" />
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-3 font-mono text-[10px] uppercase tracking-[0.12em]">
        {!pin.id.startsWith("demo-") || pin.displayName ? <Link to={`/p/${pinHandle(pin)}`} className="underline" style={{ color: persona?.color }}>PROFILE →</Link> : null}
        {pin.products > 0 && <Link to={`/p/${pinHandle(pin)}#products`} className="underline text-ink">{pin.products} FOR SALE →</Link>}
        <a href={`https://www.openstreetmap.org/?mlat=${pin.lat}&mlon=${pin.lng}#map=${pin.precision === "exact" ? 14 : 11}/${pin.lat}/${pin.lng}`} target="_blank" rel="noopener noreferrer" className="underline text-slate">DIRECTIONS (OSM) ↗</a>
      </div>
    </div>
  );
}

/** The pop-out: a map focused on what the link names, without leaving the page. */
export function MapDrawer({ focus, title, open, onClose }: { focus: MapFocus; title: string; open: boolean; onClose: () => void }) {
  const [pins, setPins] = useState<MapPin[] | null>(null);
  const [sel, setSel] = useState<MapPin | null>(null);
  useEffect(() => { if (open && !pins) void fetchPins().then((r) => setPins(r.pins)); }, [open, pins]);
  // a lot or profile the map does not know (yet) falls back to the place named in the link
  const direct = pins ? resolveFocus(pins, focus) : [];
  const hits = pins && !direct.length && focus.kind !== "q" ? resolveFocus(pins, { kind: "q", value: title }) : direct;
  useEffect(() => { if (hits.length === 1) setSel(hits[0]); }, [hits.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Drawer open={open} onClose={onClose} kicker={`MAP — ${title.toUpperCase()}`} accent="var(--c-farmer)">
      {open && (
        <div className="space-y-3">
          {pins === null ? <MapFallback /> : (
            <Suspense fallback={<MapFallback />}>
              <MapView pins={pins} focus={hits} height={360} onSelect={setSel} selectedId={sel?.id} />
            </Suspense>
          )}
          {pins && hits.length === 0 && <p className="text-sm text-slate">No member has shared a location for “{title}” yet — the map shows everyone who has.</p>}
          {sel ? <PinCard pin={sel} onClose={() => setSel(null)} /> : hits.length > 1 && (
            <ul className="space-y-1">{hits.map((p) => <li key={p.id}><button type="button" onClick={() => setSel(p)} className="text-left text-sm text-ink underline">{p.name} — {p.place}</button></li>)}</ul>
          )}
          <Link to={`/app/map?focus=${encodeURIComponent(focusParam(focus))}${focus.kind !== "q" ? `&place=${encodeURIComponent(title)}` : ""}`} onClick={onClose} className="inline-block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] underline" style={{ color: "var(--c-farmer)" }}>
            OPEN THE FULL MAP →
          </Link>
        </div>
      )}
    </Drawer>
  );
}

/** A place name that opens the map. Use wherever a location, origin or region is shown. */
export function LocationLink({ focus, children, className = "" }: { focus: MapFocus; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const label = typeof children === "string" ? children : focus.value;
  return (
    <>
      <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}
        className={`inline-flex items-baseline gap-1 text-left underline decoration-dotted underline-offset-2 hover:decoration-solid ${className}`}
        aria-label={`Show ${label} on the map`}>
        <PinIcon size={12} className="shrink-0 self-center" aria-hidden="true" />
        {children}
      </button>
      {open && <MapDrawer focus={focus} title={label} open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
