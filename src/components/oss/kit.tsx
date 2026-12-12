/**
 * Shared furniture for the OSS-pattern modules: tab strips that extend a
 * locked registry tool without adding slugs, the LIVE/LOCAL store label,
 * compact tables, buttons and a multi-series line chart. Archival-ledger
 * rules: mono for data, hairlines, 2px corners, tier color as accent only.
 */
import { useState } from "react";
import type { ReactNode } from "react";
import type { StoreMode } from "@/lib/store";

const tabSlug = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Sub-tabs; `?tab=<slug of label>` in the URL selects one (deep links from other pages). */
export function ToolTabs({ tabs, accent, initial = 0 }: { tabs: [string, ReactNode][]; accent: string; initial?: number }) {
  const [i, setI] = useState(() => {
    const want = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab");
    const hit = want ? tabs.findIndex(([label]) => tabSlug(label) === want) : -1;
    return hit >= 0 ? hit : initial;
  });
  return (
    <div>
      <div role="tablist" className="mb-4 flex flex-wrap gap-1 border-b border-[var(--hairline)]">
        {tabs.map(([label], k) => (
          <button
            key={`${k}-${label}`}
            role="tab"
            type="button"
            aria-selected={k === i}
            onClick={() => setI(k)}
            className="-mb-px border-b-2 px-3 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] transition-colors"
            style={k === i ? { borderColor: accent, color: accent } : { borderColor: "transparent", color: "var(--slate)" }}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">{tabs[i]?.[1]}</div>
    </div>
  );
}

/** Honest provenance label for every store-backed module. */
export function ModeNote({ mode, table }: { mode: StoreMode; table: string }) {
  return mode === "LIVE" ? (
    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">LIVE — public.{table}</span>
  ) : (
    <span
      className="font-mono text-[9px] uppercase tracking-[0.14em] text-oxblood"
      title="These rows are saved on this device and will sync when your account can store them."
    >
      SAVED ON THIS DEVICE · SYNCS WHEN YOUR ACCOUNT CAN STORE IT
    </span>
  );
}

export function Btn({
  children,
  onClick,
  accent = "var(--ink)",
  disabled,
  type = "button",
  solid,
}: {
  children: ReactNode;
  onClick?: () => void;
  accent?: string;
  disabled?: boolean;
  type?: "button" | "submit";
  solid?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${solid ? "bg-fabric-ink" : "bg-burlap-card"} border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] transition-colors disabled:cursor-not-allowed disabled:opacity-40`}
      style={solid ? { borderColor: accent, backgroundColor: accent, color: "var(--parchment)" } : { borderColor: accent, color: accent }}
    >
      {children}
    </button>
  );
}

export function Cap({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate ${className}`}>{children}</p>;
}

export function Receipt({ msg, accent }: { msg: string | null; accent: string }) {
  if (!msg) return null;
  return (
    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
      {msg} ✓
    </p>
  );
}

export function Err({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood">{msg}</p>;
}

export function Table({ head, rows, empty = "NO ROWS YET." }: { head: string[]; rows: ReactNode[][]; empty?: string }) {
  return (
    <div className="bg-burlap-card overflow-x-auto border border-[var(--hairline)] px-2" tabIndex={0} role="region" aria-label={`Table: ${head.join(", ")}`}>
      <table className="w-full min-w-[520px] border-collapse">
        <thead>
          <tr className="bg-fabric-deep border-b border-[var(--hairline)]">
            {head.map((h, i) => (
              <th key={`${i}-${h}`} className="px-2 py-2 text-left font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-[var(--hairline)] align-top last:border-b-0">
              {r.map((c, k) => (
                <td key={k} className="px-2 py-2 font-mono text-[11px] text-ink">
                  {c}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={head.length} className="px-2 py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

const inputCls =
  "bg-burlap-input w-full border border-[var(--hairline)] px-2.5 py-1.5 font-mono text-xs text-ink placeholder:text-slate focus:outline-none focus:border-[var(--ink)]";

// every field gets an accessible name: an explicit aria-label, else its placeholder or title
const named = (p: { "aria-label"?: string; placeholder?: string; title?: string; name?: string }) => p["aria-label"] ?? p.placeholder ?? p.title ?? p.name;
export function In(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} aria-label={named(props)} className={`${inputCls} ${props.className ?? ""}`} />;
}
export function Sel(props: React.SelectHTMLAttributes<HTMLSelectElement> & { placeholder?: string }) {
  const { placeholder, ...rest } = props;
  return <select {...rest} aria-label={named(props) ?? placeholder} className={`${inputCls} ${props.className ?? ""}`} />;
}
export function Area(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} aria-label={named(props)} className={`${inputCls} min-h-[96px] ${props.className ?? ""}`} />;
}
export function Lbl({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

export interface Series {
  label: string;
  color: string;
  points: { t: number; temp: number }[];
  dashed?: boolean;
}

/** Multi-series time/temperature chart (roast curves, overlays). */
export function LineChart({ series, height = 180, markers = [] }: { series: Series[]; height?: number; markers?: { t: number; label: string }[] }) {
  const all = series.flatMap((s) => s.points);
  if (!all.length) return <Cap>NO CURVE DATA.</Cap>;
  const W = 640;
  const H = height;
  const pad = { l: 34, r: 8, t: 8, b: 20 };
  const tMax = Math.max(...all.map((p) => p.t), 1);
  const yMin = Math.floor(Math.min(...all.map((p) => p.temp)) / 10) * 10;
  const yMax = Math.ceil(Math.max(...all.map((p) => p.temp)) / 10) * 10 || 1;
  const x = (t: number) => pad.l + (t / tMax) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - yMin) / Math.max(yMax - yMin, 1)) * (H - pad.t - pad.b);
  const yTicks = [yMin, (yMin + yMax) / 2, yMax];
  const xTicks = Array.from({ length: Math.floor(tMax / 60) + 1 }, (_, i) => i * 60).filter((_, i, a) => a.length <= 12 || i % 2 === 0);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={series.map((s) => s.label).join(", ")}>
        {yTicks.map((v, i) => (
          <g key={`${i}-${v}`}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--hairline)" />
            <text x={pad.l - 4} y={y(v) + 3} textAnchor="end" fontSize="9" fontFamily="IBM Plex Mono, monospace" fill="var(--slate)">
              {Math.round(v)}°
            </text>
          </g>
        ))}
        {xTicks.map((t, i) => (
          <text key={`${i}-${t}`} x={x(t)} y={H - 6} textAnchor="middle" fontSize="9" fontFamily="IBM Plex Mono, monospace" fill="var(--slate)">
            {Math.floor(t / 60)}:00
          </text>
        ))}
        {markers.map((m, i) => (
          <g key={`${i}-${m.label}`}>
            <line x1={x(m.t)} x2={x(m.t)} y1={pad.t} y2={H - pad.b} stroke="var(--oxblood)" strokeDasharray="2 3" />
            <text x={x(m.t) + 3} y={pad.t + 9} fontSize="8" fontFamily="IBM Plex Mono, monospace" fill="var(--oxblood)">
              {m.label}
            </text>
          </g>
        ))}
        {series.map((s, i) => (
          <polyline
            key={`${i}-${s.label}`}
            fill="none"
            stroke={s.color}
            strokeWidth={1.6}
            strokeDasharray={s.dashed ? "4 3" : undefined}
            points={s.points.map((p) => `${x(p.t).toFixed(1)},${y(p.temp).toFixed(1)}`).join(" ")}
          />
        ))}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-4">
        {series.map((s, i) => (
          <span key={`${i}-${s.label}`} className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
            <span className="inline-block h-px w-5" style={{ background: s.color, borderTop: s.dashed ? `1px dashed ${s.color}` : undefined }} />
            {s.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

export const fmtUsd = (n: number) => `$${n.toFixed(2)}`;
export const fmtDate = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "—");
export const mmss = (s: number | null | undefined) => (s == null ? "—" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);
export const daysSince = (iso: string, now = Date.now()) => Math.floor((now - new Date(iso).getTime()) / 86_400_000);
