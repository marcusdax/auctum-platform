import { useMemo, useState } from "react";
import {
  planConsolidationWave,
  triageTailLot,
  type WaveRelease,
} from "../../../packages/domain/src/index.ts";

const INITIAL_WAVE: WaveRelease[] = [
  { releaseId: "DO-9041", ownerAccountId: "Importer A", destination: "Portland, OR", bags: 4, gramsPerBag: 69_000, sharingAllowed: true },
  { releaseId: "DO-9046", ownerAccountId: "Importer B", destination: "Portland, OR", bags: 3, gramsPerBag: 69_000, sharingAllowed: true },
  { releaseId: "DO-9047", ownerAccountId: "Importer C", destination: "Portland, OR", bags: 3, gramsPerBag: 69_000, sharingAllowed: false },
  { releaseId: "DO-9044", ownerAccountId: "Importer B", destination: "Denver, CO", bags: 2, gramsPerBag: 69_000, sharingAllowed: true },
  { releaseId: "DO-9051", ownerAccountId: "Importer A", destination: "Denver, CO", bags: 4, gramsPerBag: 69_000, sharingAllowed: true },
];

export default function TailAndWavePanel({ floorMode }: { floorMode: boolean }) {
  const [tailBags, setTailBags] = useState(3);
  const [daysStored, setDaysStored] = useState(85);
  const [tariffUsd, setTariffUsd] = useState("3.00");
  const [carryPct, setCarryPct] = useState("1.50");
  const [waveReleases, setWaveReleases] = useState<WaveRelease[]>(INITIAL_WAVE);

  const tailAdvice = useMemo(() => {
    const cleanTariff = Number.isFinite(Number(tariffUsd)) && Number(tariffUsd) >= 0 ? Number(tariffUsd).toFixed(4) : "0.0000";
    const cleanCarry = Number.isFinite(Number(carryPct)) && Number(carryPct) >= 0 ? Number(carryPct).toFixed(4) : "0.0000";
    return triageTailLot({
      lotId: "LOT-TAIL-089",
      bags: Math.max(1, tailBags),
      gramsPerBag: 69_000,
      daysStored: Math.max(0, daysStored),
      askPerLbUsd: "5.2500",
      storagePerBagMonthUsd: cleanTariff,
      carryPctPerMonth: cleanCarry,
    });
  }, [tailBags, daysStored, tariffUsd, carryPct]);

  const wavePlan = useMemo(() => planConsolidationWave(waveReleases, 10, 900_000), [waveReleases]);

  const toggleConsent = (releaseId: string) => {
    setWaveReleases((prev) =>
      prev.map((r) => (r.releaseId === releaseId ? { ...r, sharingAllowed: !r.sharingAllowed } : r)),
    );
  };

  const btnMinH = floorMode ? "min-h-[52px]" : "min-h-[38px]";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Tail Lot Finder */}
      <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            TAIL LOT FINDER · ADVISORY ONLY (OWNER DECIDES)
          </p>
          <h3 className="mt-1 font-display text-2xl text-ink">Sub-pallet carrying cost &amp; next step</h3>
          <p className="mt-1 text-xs text-slate">
            Surfaces partial pallets dragging working capital and floor space. Suggests one concrete next step for the
            owning importer without moving stock automatically.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Bags Remaining</span>
            <input
              type="number"
              min={1}
              max={60}
              value={tailBags}
              onChange={(e) => setTailBags(Math.max(1, Number(e.target.value)))}
              className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
            />
          </label>
          <label className="block text-xs">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Days Stored</span>
            <input
              type="number"
              min={0}
              max={600}
              value={daysStored}
              onChange={(e) => setDaysStored(Math.max(0, Number(e.target.value)))}
              className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
            />
          </label>
          <label className="block text-xs">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Site Tariff ($/bag/mo)</span>
            <input
              type="text"
              inputMode="decimal"
              value={tariffUsd}
              onChange={(e) => setTariffUsd(e.target.value)}
              className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
            />
          </label>
          <label className="block text-xs">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Carry Cost (%/mo)</span>
            <input
              type="text"
              inputMode="decimal"
              value={carryPct}
              onChange={(e) => setCarryPct(e.target.value)}
              className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-sm text-ink"
            />
          </label>
        </div>

        <div className="border border-[var(--ink)] bg-fabric-parchment p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              SUGGESTED ACTION · {tailAdvice.action}
            </span>
            <span className="font-mono text-[10px] text-slate">{tailAdvice.formulaVersion}</span>
          </div>
          <p className="mt-2 text-sm text-ink">{tailAdvice.reason}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--hairline)] pt-3 font-mono text-xs">
            <div>
              <span className="block text-[10px] text-slate">LOT VALUE</span>
              <strong className="text-ink">${Number(tailAdvice.valueUsd).toFixed(2)}</strong>
            </div>
            <div>
              <span className="block text-[10px] text-slate">MONTHLY DRAG</span>
              <strong className="text-oxblood">${Number(tailAdvice.monthlyCostUsd).toFixed(2)}</strong>
            </div>
            <div>
              <span className="block text-[10px] text-slate">COST TO DATE</span>
              <strong className="text-ink">${Number(tailAdvice.costToDateUsd).toFixed(2)}</strong>
            </div>
          </div>
        </div>
      </section>

      {/* Shared Pallet Consolidation Wave Planner */}
      <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              SHARED PALLETS · OWNER-CONSENT WAVE PLANNER
            </p>
            <h3 className="mt-1 font-display text-2xl text-ink">
              {wavePlan.pallets.length} pallets planned ({wavePlan.palletsSaved} saved vs. {wavePlan.palletsAlone} solo)
            </h3>
          </div>
        </div>

        <div className="space-y-2">
          {waveReleases.map((r) => (
            <div
              key={r.releaseId}
              className="flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] bg-fabric-parchment px-3 py-2 text-xs"
            >
              <div>
                <span className="font-mono font-semibold text-ink">{r.releaseId}</span> · {r.ownerAccountId} ·{" "}
                <strong>{r.bags} bags</strong> → {r.destination}
              </div>
              <button
                type="button"
                onClick={() => toggleConsent(r.releaseId)}
                className={`${btnMinH} cursor-pointer border px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] ${
                  r.sharingAllowed
                    ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                    : "border-[var(--oxblood)] bg-burlap-card text-oxblood"
                }`}
              >
                {r.sharingAllowed ? "Sharing Consented" : "Solo Pallet Only"}
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-2 border-t border-[var(--hairline)] pt-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate">
            STAGING BAY OUTPUT (MAX 10 BAGS / 900 KG PER PALLET)
          </p>
          {wavePlan.pallets.map((p, idx) => (
            <div key={`${p.destination}-${idx}`} className="border border-[var(--hairline)] bg-fabric-parchment p-3 text-xs">
              <div className="flex items-center justify-between font-mono text-[11px] font-semibold text-ink">
                <span>
                  PALLET #{idx + 1} · {p.destination}
                </span>
                <span>
                  {p.bags} bags ({(p.grams / 1000).toFixed(0)} kg)
                </span>
              </div>
              <p className="mt-1 text-slate">
                {p.items.map((it) => `${it.releaseId} (${it.ownerAccountId}: ${it.bags}b)`).join(" + ")}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
