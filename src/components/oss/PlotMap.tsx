/**
 * Plot geometry, drawn (farmOS land assets). Polygons from public.plots.boundary
 * (GeoJSON, WGS 84) and centre points, on a local equirectangular projection —
 * accurate for farm-sized areas, no map tiles or network needed (works offline).
 * Also: farmOS JSON:API export for plots and logs.
 */
import { useEffect, useState } from "react";
import { isRowId, supabase } from "@/lib/supabase";

export interface MapPlot {
  id: string;
  name: string;
  geo_lat: number;
  geo_lng: number;
  area_ha?: number | null;
  boundary?: { type: "Polygon"; coordinates: [number, number][][] } | null;
}

export function PlotMapSvg({ plots, color = "var(--c-farmer)", height = 220 }: { plots: MapPlot[]; color?: string; height?: number }) {
  if (!plots.length) return null;
  const pts = plots.flatMap((p) => (p.boundary ? p.boundary.coordinates[0] : [[Number(p.geo_lng), Number(p.geo_lat)] as [number, number]]));
  const lat0 = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = pts.map((p) => p[0] * k);
  const ys = pts.map((p) => p[1]);
  const pad = 0.0006;
  const [minX, maxX, minY, maxY] = [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...ys) - pad, Math.max(...ys) + pad];
  const W = 640;
  const H = height;
  const s = Math.min(W / (maxX - minX || 1), H / (maxY - minY || 1));
  const proj = ([lng, lat]: [number, number]) => [(lng * k - minX) * s + (W - (maxX - minX) * s) / 2, H - ((lat - minY) * s + (H - (maxY - minY) * s) / 2)];
  // scale bar: 100 m in degrees of latitude ≈ 0.000899
  const bar = 0.000899 * s;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full border border-[var(--hairline)] bg-[var(--parchment-deep)]" role="img" aria-label={`Map of ${plots.length} plots`}>
      {plots.map((p) => {
        if (p.boundary) {
          const d = p.boundary.coordinates[0].map((c, i) => `${i ? "L" : "M"}${proj(c).map((n) => n.toFixed(1)).join(",")}`).join("") + "Z";
          const [cx, cy] = proj([Number(p.geo_lng), Number(p.geo_lat)]);
          return (
            <g key={p.id}>
              <path d={d} fill={color} fillOpacity={0.15} stroke={color} strokeWidth={1.5} />
              <text x={cx} y={cy} textAnchor="middle" fontSize={11} fontFamily="monospace" fill="var(--ink)">{p.name}{p.area_ha ? ` · ${p.area_ha} ha` : ""}</text>
            </g>
          );
        }
        const [x, y] = proj([Number(p.geo_lng), Number(p.geo_lat)]);
        return (
          <g key={p.id}>
            <circle cx={x} cy={y} r={5} fill={color} />
            <text x={x + 8} y={y + 4} fontSize={11} fontFamily="monospace" fill="var(--ink)">{p.name}</text>
          </g>
        );
      })}
      {bar < W / 2 && (
        <g>
          <line x1={12} y1={H - 12} x2={12 + bar} y2={H - 12} stroke="var(--ink)" strokeWidth={2} />
          <text x={12} y={H - 18} fontSize={10} fontFamily="monospace" fill="var(--slate)">100 m</text>
        </g>
      )}
    </svg>
  );
}

/** "Where it grew" on the consumer scan page: the producer's plots for this lot. */
export function LotPlots({ lotId }: { lotId: string }) {
  const [plots, setPlots] = useState<MapPlot[]>([]);
  useEffect(() => {
    let alive = true;
    if (!isRowId(lotId)) return; // a demo lot has no stored plots
    void (async () => {
      const { data: lot } = await supabase.from("lots").select("owner_id").eq("id", lotId).maybeSingle();
      if (!lot?.owner_id) return;
      const { data } = await supabase.from("plots").select("id,name,geo_lat,geo_lng,area_ha,boundary").eq("owner_id", lot.owner_id);
      if (alive) setPlots((data as MapPlot[]) ?? []);
    })();
    return () => {
      alive = false;
    };
  }, [lotId]);
  if (!plots.length) return null;
  const mapped = plots.filter((p) => p.boundary).length;
  return (
    <section className="mt-10" aria-label="Where it grew">
      <p className="kicker">WHERE IT GREW</p>
      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
        {plots.length} PLOT{plots.length === 1 ? "" : "S"} · {mapped} WITH A MAPPED BOUNDARY (EUDR GEOLOCATION)
      </p>
      <div className="mt-3">
        <PlotMapSvg plots={plots} />
      </div>
    </section>
  );
}

const wkt = (b: NonNullable<MapPlot["boundary"]>) => `POLYGON((${b.coordinates[0].map(([x, y]) => `${x} ${y}`).join(", ")}))`;

/** farmOS 2.x JSON:API documents (land assets + logs) for import into a farmOS instance. */
export function farmosExport(
  plots: MapPlot[],
  logs: { id: string; log_type: string; name: string; timestamp: string; status: string; notes: string | null; quantity: number | null; unit: string | null; plot_id: string | null }[]
) {
  const type = (t: string) => (t === "input" ? "log--input" : t === "observation" ? "log--observation" : t === "maintenance" ? "log--activity" : "log--activity");
  return {
    data: [
      ...plots.map((p) => ({
        type: "asset--land",
        id: p.id,
        attributes: {
          name: p.name,
          land_type: "field",
          is_location: true,
          intrinsic_geometry: { value: p.boundary ? wkt(p.boundary) : `POINT(${p.geo_lng} ${p.geo_lat})` },
        },
      })),
      ...logs.map((l) => ({
        type: type(l.log_type),
        id: l.id,
        attributes: {
          name: l.name,
          timestamp: l.timestamp,
          status: l.status === "pending" ? "pending" : "done",
          notes: l.notes ? { value: l.notes, format: "default" } : null,
          ...(l.quantity != null ? { quantity_note: `${l.quantity} ${l.unit ?? ""}`.trim() } : {}),
        },
        relationships: l.plot_id ? { location: { data: [{ type: "asset--land", id: l.plot_id }] } } : {},
      })),
    ],
  };
}
