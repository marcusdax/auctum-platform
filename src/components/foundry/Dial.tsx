/**
 * Foundry control dial — the ACTUM reference board's engraved face
 * (Desktop/ACTUM/app components/craft/DialBoard.tsx): double rim, 240° arc,
 * 25 ticks (majors every 30°), ink needle, readout window. ARIA slider.
 *  - drag: circular pointer drag around the face (touch / pen too), snapping to steps
 *  - wheel: scroll over the knob steps it (Shift = ×10)
 *  - keyboard: ←/↓ −1 step, →/↑ +1, PgUp/PgDn ×10% of range, Home/End
 */
import { useCallback, useEffect, useId, useRef } from "react";
import { clampToDial, formatDial, type DialDef } from "@/lib/foundry";

const REST_ANGLE = -120; // needle rest, degrees from vertical
const SWEEP = 240;

function DialTicks() {
  const ticks = [];
  for (let i = 0; i <= 24; i++) {
    const a = ((150 + i * 10) * Math.PI) / 180;
    const major = i % 3 === 0;
    const r1 = major ? 106 : 118;
    ticks.push(<line key={i} x1={200 + r1 * Math.cos(a)} y1={200 + r1 * Math.sin(a)} x2={200 + 128 * Math.cos(a)} y2={200 + 128 * Math.sin(a)} strokeWidth={major ? 2 : 0.9} />);
  }
  return <>{ticks}</>;
}

export interface DialProps {
  def: DialDef;
  value: number;
  onChange?: (v: number) => void;
  /** display-only: no drag / wheel / keys, exposed as a read-only slider */
  readOnly?: boolean;
  accent?: string;
  /** true when the dial sits off its house (default) position */
  edited?: boolean;
}

export function Dial({ def, value, onChange, accent = "var(--c-roaster)", edited, readOnly }: DialProps) {
  const live = !readOnly && !!onChange;
  const faceRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const labelId = useId();
  const hintId = useId();
  const range = def.max - def.min;
  const frac = range ? (value - def.min) / range : 0;
  const angle = REST_ANGLE + frac * SWEEP;
  const set = useCallback((v: number) => onChange?.(clampToDial(def, v)), [def, onChange]);

  useEffect(() => {
    const el = faceRef.current;
    if (!el || !live) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      set(value + (e.deltaY < 0 ? 1 : -1) * def.step * (e.shiftKey ? 10 : 1));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [value, def.step, set, live]);

  const fromPointer = (e: React.PointerEvent) => {
    const r = faceRef.current?.getBoundingClientRect();
    if (!r) return;
    let rot = (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI + 90;
    while (rot > 180) rot -= 360;
    while (rot < -180) rot += 360;
    rot = Math.max(REST_ANGLE, Math.min(REST_ANGLE + SWEEP, rot));
    set(def.min + ((rot - REST_ANGLE) / SWEEP) * range);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const big = Math.max(def.step, range / 10);
    const map: Record<string, number> = { ArrowRight: value + def.step, ArrowUp: value + def.step, ArrowLeft: value - def.step, ArrowDown: value - def.step, PageUp: value + big, PageDown: value - big, Home: def.min, End: def.max };
    if (e.key in map) {
      e.preventDefault();
      set(map[e.key]);
    }
  };

  const text = formatDial(def, value);
  const ink = edited ? accent : "var(--ink)";
  return (
    <div className="border border-[var(--hairline)] bg-[var(--parchment)] px-3 pb-3 pt-2">
      <div
        ref={faceRef}
        role="slider"
        tabIndex={0}
        aria-labelledby={labelId}
        aria-describedby={hintId}
        aria-valuemin={def.min}
        aria-valuemax={def.max}
        aria-valuenow={value}
        aria-valuetext={text}
        aria-readonly={live ? undefined : true}
        onPointerDown={(e) => {
          if (!live) return;
          dragging.current = true;
          (e.target as Element).setPointerCapture?.(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) fromPointer(e);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
        onKeyDown={live ? onKeyDown : undefined}
        className={`relative mx-auto max-w-[180px] ${live ? "cursor-grab touch-none active:cursor-grabbing" : ""} select-none rounded-full text-slate outline-none focus-visible:ring-2`}
        style={{ ["--tw-ring-color" as string]: accent }}
      >
        <svg viewBox="0 0 400 400" className="h-auto w-full" stroke="currentColor" fill="none" aria-hidden="true">
          <circle cx="200" cy="200" r="150" strokeWidth="2.2" />
          <circle cx="200" cy="200" r="142" strokeWidth="0.8" />
          <path d="M 89.1 264.0 A 128 128 0 1 1 310.9 264.0" strokeWidth="1.4" />
          <DialTicks />
          <g transform={`rotate(${angle} 200 200)`}>
            <line x1="200" y1="214" x2="200" y2="92" strokeWidth="3.2" stroke={ink} />
            <circle cx="200" cy="200" r="8" fill={ink} stroke="none" />
          </g>
          <rect x="142" y="244" width="116" height="26" strokeWidth="1.2" fill="var(--parchment)" />
        </svg>
      </div>
      <p id={labelId} className="mt-1 text-center font-mono text-[10px] font-medium uppercase leading-relaxed tracking-[0.14em] text-ink">
        {def.label}
      </p>
      <p className="mt-1 text-center font-mono text-[11px] font-medium text-ink" aria-hidden="true">
        {text}
      </p>
      <p id={hintId} className={readOnly ? "sr-only" : "mt-1 text-center text-[11px] leading-snug text-slate"}>
        {readOnly ? `Read-only profile dial. ${def.hint}` : def.hint}
      </p>
    </div>
  );
}
