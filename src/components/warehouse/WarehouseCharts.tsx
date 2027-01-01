import { useMemo } from "react";
import {
  coupleReleaseToDemurrage,
  evaluateReleaseSli,
  type ReleaseEvent,
  type ReleaseOwner,
} from "../../../packages/domain/src/index.ts";
import TermExplain from "@/components/shared/TermExplain";

const OWNER_LABELS: Record<ReleaseOwner, string> = {
  warehouse: "Warehouse floor",
  importer: "Importer",
  buyer: "Buyer / Roaster",
  quality: "Quality / Lab",
};

/**
 * Stacked horizontal bar chart showing 48-hour release SLI attainment and owner attribution.
 * Powered deterministically by evaluateReleaseSli().
 */
export function ReleaseSliAttributionChart({
  events,
  nowIso,
  targetHours = 48,
}: {
  events: ReleaseEvent[];
  nowIso: string;
  targetHours?: number;
}) {
  const sli = useMemo(() => evaluateReleaseSli(events, nowIso, targetHours), [events, nowIso, targetHours]);
  const owners: ReleaseOwner[] = ["warehouse", "importer", "buyer", "quality"];
  const maxOwnerTotal = Math.max(1, ...owners.map((o) => sli.byOwner[o].total));

  return (
    <div className="border border-[var(--hairline)] bg-burlap-card p-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            <TermExplain id="release_sli_attribution">48-Hour Release SLI by Owner</TermExplain>
          </p>
          <p className="mt-0.5 text-xs text-slate">
            Shows who holds the ball on every release so dock bottlenecks stay separate from external holds.
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-2xl leading-none text-ink">{sli.attainmentPct}%</p>
          <p className="mt-0.5 font-mono text-[10px] text-slate">
            {sli.onTime} on time · {sli.atRisk} at risk · {sli.late} late · {sli.held} held
          </p>
        </div>
      </div>

      <div className="space-y-2" role="img" aria-label={`Release SLI attainment ${sli.attainmentPct} percent across ${sli.total} releases`}>
        {owners.map((owner) => {
          const slice = sli.byOwner[owner];
          const wOn = (slice.onTime / maxOwnerTotal) * 100;
          const wRisk = (slice.atRisk / maxOwnerTotal) * 100;
          const wLate = (slice.late / maxOwnerTotal) * 100;
          const wHeld = (slice.held / maxOwnerTotal) * 100;
          return (
            <div key={owner} className="grid grid-cols-[120px_1fr_54px] items-center gap-2 text-xs">
              <span className="truncate font-mono text-[11px] text-ink">{OWNER_LABELS[owner]}</span>
              <div className="flex h-4 w-full overflow-hidden border border-[var(--hairline)] bg-fabric-parchment">
                {wOn > 0 && <div style={{ width: `${wOn}%` }} className="h-full bg-[var(--ink)]" title={`On time: ${slice.onTime}`} />}
                {wRisk > 0 && <div style={{ width: `${wRisk}%` }} className="h-full bg-amber-600" title={`At risk: ${slice.atRisk}`} />}
                {wLate > 0 && <div style={{ width: `${wLate}%` }} className="h-full bg-[var(--oxblood)]" title={`Late: ${slice.late}`} />}
                {wHeld > 0 && <div style={{ width: `${wHeld}%` }} className="h-full bg-slate-500" title={`Held: ${slice.held}`} />}
              </div>
              <span className="text-right font-mono text-[11px] text-slate">{slice.total} lots</span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] text-slate">
        <div className="flex flex-wrap gap-3">
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 bg-[var(--ink)]" /> On time</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 bg-amber-600" /> At risk</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 bg-[var(--oxblood)]" /> Late</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 bg-slate-500" /> Held by gate</span>
        </div>
        <span>Rule: {sli.formulaVersion}</span>
      </div>
    </div>
  );
}

/**
 * Demurrage-Coupled Release Clock priority banner.
 * Powered deterministically by coupleReleaseToDemurrage().
 */
export function DemurrageCoupledAlert({
  iso6346,
  requestedAt,
  nowIso,
  daysInsideTerminal,
  demurrageFreeDays = 4,
}: {
  iso6346: string;
  requestedAt: string;
  nowIso: string;
  daysInsideTerminal: number;
  demurrageFreeDays?: number;
}) {
  const coupled = useMemo(
    () =>
      coupleReleaseToDemurrage(
        { requested: requestedAt },
        nowIso,
        {
          iso6346,
          portUnlocode: "USOAK",
          carrierName: "Maersk Oakland Terminal",
          demurrageFreeDays,
          detentionFreeDays: 5,
          daysInsideTerminal,
          daysOutGatedWithEquipment: 0,
          customsCleared: true,
          portCongestionIndex: 55,
        },
        48,
      ),
    [iso6346, requestedAt, nowIso, daysInsideTerminal, demurrageFreeDays],
  );

  const isCoupled = coupled.coupling.code === "DEMURRAGE_COUPLED";

  return (
    <div
      className={`border p-3.5 text-xs ${
        isCoupled
          ? "border-[var(--oxblood)] bg-fabric-parchment text-ink"
          : "border-[var(--hairline)] bg-burlap-card text-ink"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${isCoupled ? "text-oxblood" : "text-ink"}`}>
          <TermExplain id="demurrage_coupled_clock">
            {isCoupled ? "DEMURRAGE COUPLED PRIORITY" : "DEMURRAGE CLOCK HEALTHY"}
          </TermExplain>
          {" "}· {iso6346}
        </p>
        <span className="font-mono text-[11px] text-slate">
          Accrued: ${coupled.demurrage.totalAccruedUsd} · 7d proj: ${coupled.demurrage.projected7dUsd}
        </span>
      </div>
      <p className="mt-1.5 leading-relaxed text-ink">{coupled.coupling.reason}</p>
      <p className="mt-1 font-mono text-[11px] text-oxblood">Next step: {coupled.coupling.remedy}</p>
    </div>
  );
}

/**
 * ERH & Moisture Risk Ladder SVG chart.
 * Visualizes 60% mold-free ceiling, 75% quality ceiling, and 80% exponential mold zone.
 */
export function ErhMoistureLadderChart({
  moisturePct,
  erhPct,
  waterActivity,
}: {
  moisturePct: number;
  erhPct: number;
  waterActivity: number;
}) {
  const clampedErh = Math.max(40, Math.min(95, erhPct));
  const erhX = ((clampedErh - 40) / 55) * 100;
  const x60 = ((60 - 40) / 55) * 100;
  const x75 = ((75 - 40) / 55) * 100;
  const x80 = ((80 - 40) / 55) * 100;

  const statusLabel =
    erhPct >= 80 || waterActivity > 0.7 || moisturePct >= 13
      ? "TIER-1 QUALITY HOLD"
      : erhPct >= 75 || moisturePct >= 12.5
        ? "QUALITY CEILING WARNING"
        : "SAFE QUALITY BAND";

  const isAlert = statusLabel !== "SAFE QUALITY BAND";

  return (
    <div className="border border-[var(--hairline)] bg-burlap-card p-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            <TermExplain id="erh_75_ceiling">ERH &amp; Moisture Risk Ladder</TermExplain>
          </p>
          <p className="mt-0.5 text-xs text-slate">
            Storing without mold (80% ERH) and storing without losing cup quality (75% ERH) are two different thresholds.
          </p>
        </div>
        <span
          className={`border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] ${
            isAlert ? "border-[var(--oxblood)] text-oxblood" : "border-[var(--ink)] text-ink"
          }`}
        >
          {statusLabel}
        </span>
      </div>

      <svg
        viewBox="0 0 400 76"
        className="h-auto w-full"
        role="img"
        aria-label={`ERH risk ladder showing ${erhPct.toFixed(1)} percent ERH, ${moisturePct.toFixed(1)} percent moisture, and ${waterActivity.toFixed(2)} water activity`}
      >
        {/* Safe zone 40-60% */}
        <rect x="0" y="22" width={(x60 / 100) * 400} height="22" fill="#17231D" fillOpacity="0.14" />
        {/* Watch zone 60-75% */}
        <rect x={(x60 / 100) * 400} y="22" width={((x75 - x60) / 100) * 400} height="22" fill="#B45309" fillOpacity="0.18" />
        {/* Quality ceiling zone 75-80% */}
        <rect x={(x75 / 100) * 400} y="22" width={((x80 - x75) / 100) * 400} height="22" fill="#7B2229" fillOpacity="0.28" />
        {/* Mold risk zone 80-95% */}
        <rect x={(x80 / 100) * 400} y="22" width={((100 - x80) / 100) * 400} height="22" fill="#7B2229" fillOpacity="0.55" />

        {/* Threshold ticks */}
        <line x1={(x60 / 100) * 400} y1="16" x2={(x60 / 100) * 400} y2="50" stroke="#17231D" strokeWidth="1" strokeDasharray="2 2" />
        <line x1={(x75 / 100) * 400} y1="14" x2={(x75 / 100) * 400} y2="52" stroke="#7B2229" strokeWidth="1.5" />
        <line x1={(x80 / 100) * 400} y1="16" x2={(x80 / 100) * 400} y2="50" stroke="#7B2229" strokeWidth="1.5" strokeDasharray="2 2" />

        {/* Labels */}
        <text x={(x60 / 100) * 400} y="66" textAnchor="middle" fontSize="9" fill="#475569" fontFamily="monospace">60% Mold-free</text>
        <text x={(x75 / 100) * 400 - 4} y="11" textAnchor="end" fontSize="9" fill="#7B2229" fontFamily="monospace" fontWeight="bold">75% Quality</text>
        <text x={(x80 / 100) * 400 + 4} y="66" textAnchor="start" fontSize="9" fill="#7B2229" fontFamily="monospace">80% Mold</text>

        {/* Live marker */}
        <circle cx={(erhX / 100) * 400} cy="33" r="6" fill={isAlert ? "#7B2229" : "#17231D"} stroke="#F5F0E6" strokeWidth="2" />
      </svg>

      <div className="grid grid-cols-3 gap-2 border-t border-[var(--hairline)] pt-2 font-mono text-[11px]">
        <div>
          <span className="block text-[10px] text-slate"><TermExplain id="moisture_10_12_band">Moisture</TermExplain></span>
          <strong className={moisturePct >= 13 ? "text-oxblood" : "text-ink"}>{moisturePct.toFixed(1)}%</strong>
        </div>
        <div>
          <span className="block text-[10px] text-slate">Lot ERH</span>
          <strong className={erhPct >= 75 ? "text-oxblood" : "text-ink"}>{erhPct.toFixed(1)}%</strong>
        </div>
        <div>
          <span className="block text-[10px] text-slate"><TermExplain id="water_activity_aw">Water activity</TermExplain></span>
          <strong className={waterActivity > 0.7 ? "text-oxblood" : "text-ink"}>{waterActivity.toFixed(2)} a_w</strong>
        </div>
      </div>
    </div>
  );
}
