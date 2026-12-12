import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type SciToolSlug =
  | "coffee-prices"
  | "farm-certifications"
  | "roast-curves"
  | "blend-builder"
  | "roaster-crm"
  | "roast-energy"
  | "espresso-dial"
  | "water-chemistry";

const SCI_TOOL_TABS: Array<{ id: SciToolSlug; label: string; persona: string }> = [
  { id: "coffee-prices", label: "Coffee Prices", persona: "Farmer" },
  { id: "farm-certifications", label: "Certifications", persona: "Farmer" },
  { id: "roast-curves", label: "Artisan .alog", persona: "Roaster" },
  { id: "blend-builder", label: "Blend Optimizer", persona: "Roaster" },
  { id: "roaster-crm", label: "Wholesale CRM", persona: "Roaster" },
  { id: "roast-energy", label: "Scope 1/2 Carbon", persona: "Roaster" },
  { id: "espresso-dial", label: "Espresso Dial-In", persona: "Shop" },
  { id: "water-chemistry", label: "Water Chemistry", persona: "Shop" },
];

const ARTISAN_CURVE = [
  { min: 0, bt: 198, et: 224, ror: 0 },
  { min: 2, bt: 102, et: 162, ror: 14.5 },
  { min: 4, bt: 146, et: 196, ror: 13.8 },
  { min: 6, bt: 174, et: 214, ror: 11.2 },
  { min: 8, bt: 196, et: 228, ror: 8.4 },
  { min: 9.5, bt: 205, et: 231, ror: 5.2 },
  { min: 10.8, bt: 211, et: 232, ror: 3.6 },
];

const FERMENTATION_TWIN = [
  { hr: 0, ph: 5.65, tempC: 24.2, aw: 0.94 },
  { hr: 12, ph: 5.1, tempC: 26.8, aw: 0.89 },
  { hr: 24, ph: 4.55, tempC: 29.4, aw: 0.78 },
  { hr: 36, ph: 4.18, tempC: 30.6, aw: 0.64 },
  { hr: 48, ph: 3.96, tempC: 29.8, aw: 0.57 },
  { hr: 60, ph: 3.88, tempC: 27.5, aw: 0.54 },
];

export default function ScientificToolsPanel({ initialTool }: { initialTool?: string | null }) {
  const validInitial = SCI_TOOL_TABS.some((t) => t.id === initialTool)
    ? (initialTool as SciToolSlug)
    : "coffee-prices";
  const [tool, setTool] = useState<SciToolSlug>(validInitial);

  // 1. Coffee Prices
  const [cMarketUsd, setCMarketUsd] = useState(2.38);
  const [cupScore, setCupScore] = useState(83.5);
  const [fxRate, setFxRate] = useState(25400); // VND per USD

  // 2. Certifications
  const [certs, setCerts] = useState([
    { id: "c1", scheme: "EUDR Art. 9 Polygon Package", holder: "Krông Pắc Plot #01", expires: "2027-06-30", status: "ACTIVE" },
    { id: "c2", scheme: "Rainforest Alliance / Utz", holder: "Lạc Dương Co-op", expires: "2027-02-15", status: "RENEW <60D" },
    { id: "c3", scheme: "Organic NOP / EU", holder: "Cư M'gar Wet Mill", expires: "2027-11-20", status: "ACTIVE" },
  ]);
  const [newCertName, setNewCertName] = useState("");
  const [newCertDate, setNewCertDate] = useState("2027-12-30");

  // 3. Roast Curves (Artisan .alog)
  const [fcTimeSec, setFcTimeSec] = useState(525);
  const [dropTimeSec, setDropTimeSec] = useState(624);
  const dtrPct = useMemo(() => {
    if (dropTimeSec <= 0 || dropTimeSec <= fcTimeSec) return 0;
    return Number((((dropTimeSec - fcTimeSec) / dropTimeSec) * 100).toFixed(1));
  }, [fcTimeSec, dropTimeSec]);

  // 4. Blend Builder
  const [pctA, setPctA] = useState(60);
  const [fobA, setFobA] = useState(4.65);
  const [fobB, setFobB] = useState(3.25);
  const [wholesalePriceKg, setWholesalePriceKg] = useState(22.5);
  const blendFobLb = useMemo(() => Number(((pctA * fobA + (100 - pctA) * fobB) / 100).toFixed(2)), [pctA, fobA, fobB]);
  const roastedCogsKg = useMemo(() => Number(((blendFobLb * 2.20462) / 0.85 + 1.85).toFixed(2)), [blendFobLb]);
  const blendMarginPct = useMemo(
    () => Number((((wholesalePriceKg - roastedCogsKg) / Math.max(0.1, wholesalePriceKg)) * 100).toFixed(1)),
    [wholesalePriceKg, roastedCogsKg]
  );

  // 5. Roaster CRM
  const [crmAccounts] = useState([
    { account: "The Meridian Bar", normalDays: 7, sinceLastOrder: 6, kgWeek: 42, note: "Healthy weekly cadence" },
    { account: "Karmic Espresso Room", normalDays: 10, sinceLastOrder: 19, kgWeek: 28, note: "ANOMALY (+9d overdue) · Offer cupping call" },
    { account: "Sora Roaster Bar", normalDays: 14, sinceLastOrder: 11, kgWeek: 35, note: "On schedule" },
  ]);

  // 6. Roast Energy & Shade Carbon
  const [batchGreenKg, setBatchGreenKg] = useState(60);
  const [gasKwh, setGasKwh] = useState(28.5);
  const [elecKwh, setElecKwh] = useState(5.2);
  const [shadeTreeCoveragePct, setShadeTreeCoveragePct] = useState(42);
  const scope12KgCo2PerKg = useMemo(() => {
    const grossCo2 = gasKwh * 0.202 + elecKwh * 0.41;
    const perRoastedKg = grossCo2 / Math.max(1, batchGreenKg * 0.85);
    const offsetCredit = (shadeTreeCoveragePct / 100) * 0.16;
    return {
      gross: Number(perRoastedKg.toFixed(3)),
      net: Number(Math.max(0.02, perRoastedKg - offsetCredit).toFixed(3)),
    };
  }, [batchGreenKg, gasKwh, elecKwh, shadeTreeCoveragePct]);

  // 7. Espresso Dial-in
  const [doseG, setDoseG] = useState(18.5);
  const [yieldG, setYieldG] = useState(39.0);
  const [tdsPct, setTdsPct] = useState(9.4);
  const eyPct = useMemo(() => Number(((yieldG * tdsPct) / Math.max(1, doseG)).toFixed(2)), [doseG, yieldG, tdsPct]);

  // 8. Water Chemistry (SCA + LSI)
  const [caPpm, setCaPpm] = useState(18);
  const [mgPpm, setMgPpm] = useState(10);
  const [hco3Ppm, setHco3Ppm] = useState(40);
  const [waterTempC, setWaterTempC] = useState(93);
  const waterMetrics = useMemo(() => {
    const gh = Math.round(caPpm * 2.497 + mgPpm * 4.118);
    const kh = Math.round(hco3Ppm * 0.82);
    const pHs = 12.2 - Math.log10(Math.max(1, caPpm * 2.497)) - Math.log10(Math.max(1, kh)) - 0.015 * waterTempC;
    const lsi = Number((7.1 - pHs).toFixed(2));
    return { gh, kh, lsi };
  }, [caPpm, mgPpm, hco3Ppm, waterTempC]);

  const floorBenchmarkUsd = cupScore >= 80 ? 3.0 : cupScore >= 70 ? Number((cMarketUsd * 1.15).toFixed(2)) : cMarketUsd;

  return (
    <section className="mt-6 space-y-6 border border-[var(--hairline)] bg-[var(--parchment)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            GCP SCIENTIFIC TOOL SUITE — ALL 8 UPGRADED CONNECTORS
          </p>
          <p className="mt-0.5 text-xs text-slate">
            Deterministic calculators and telemetry curves backing Farmer, Roaster, and Shop operations.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SCI_TOOL_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTool(t.id)}
            className={`border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
              tool === t.id
                ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--parchment)]"
                : "border-[var(--hairline)] bg-[var(--parchment-deep)] text-ink"
            }`}
          >
            {t.persona}: {t.label}
          </button>
        ))}
      </div>

      {tool === "coffee-prices" && (
        <div className="grid gap-4 md:grid-cols-4 font-mono text-xs">
          <label className="block border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">ICE / Đắk Lắk Spot ($/lb)</span>
            <input type="number" step="0.05" value={cMarketUsd} onChange={(e) => setCMarketUsd(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <label className="block border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Verified Cup Score (CQI/SCA)</span>
            <input type="number" step="0.5" value={cupScore} onChange={(e) => setCupScore(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <label className="block border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">VND / USD FX Rate</span>
            <input type="number" step="50" value={fxRate} onChange={(e) => setFxRate(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3">
            <p className="text-[10px] uppercase text-slate">AUCTUM GATE FLOOR ({cupScore >= 80 ? "80+ SPECIALTY" : "70–79 MKT+15%"})</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--status-verified)]">
              ${floorBenchmarkUsd.toFixed(2)}/lb · {Math.round(floorBenchmarkUsd * 2.20462 * fxRate).toLocaleString()} VND/kg
            </p>
          </div>
        </div>
      )}

      {tool === "farm-certifications" && (
        <div className="space-y-4 font-mono text-xs">
          <div className="divide-y divide-[var(--hairline)] border border-[var(--hairline)]">
            {certs.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span>
                  <strong className="text-ink">{c.scheme}</strong> · {c.holder}
                </span>
                <span className="tabular-nums text-slate">
                  Exp {c.expires} · <strong className="text-ink">{c.status}</strong>
                </span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Scheme (e.g. CQI Fine Robusta)"
              value={newCertName}
              onChange={(e) => setNewCertName(e.target.value)}
              className="border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 text-xs"
            />
            <input
              type="date"
              value={newCertDate}
              onChange={(e) => setNewCertDate(e.target.value)}
              className="border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!newCertName.trim()) return;
                setCerts((prev) => [
                  ...prev,
                  { id: `c-${Date.now()}`, scheme: newCertName.trim(), holder: "Origin Ledger Parcel", expires: newCertDate, status: "ACTIVE" },
                ]);
                setNewCertName("");
              }}
              className="border border-[var(--ink)] bg-[var(--ink)] px-3 py-1.5 text-[10px] uppercase text-[var(--parchment)]"
            >
              ADD CERTIFICATE ✓
            </button>
          </div>
        </div>
      )}

      {tool === "roast-curves" && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3 font-mono text-xs">
            <label className="border border-[var(--hairline)] p-3">
              <span className="text-[10px] uppercase text-slate">First Crack (sec)</span>
              <input type="number" value={fcTimeSec} onChange={(e) => setFcTimeSec(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
            </label>
            <label className="border border-[var(--hairline)] p-3">
              <span className="text-[10px] uppercase text-slate">Drop Time (sec)</span>
              <input type="number" value={dropTimeSec} onChange={(e) => setDropTimeSec(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
            </label>
            <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3">
              <p className="text-[10px] uppercase text-slate">DEVELOPMENT TIME RATIO (TARGET 14.5–17%)</p>
              <p className={`mt-1 text-xl font-semibold tabular-nums ${dtrPct >= 14.5 && dtrPct <= 17.5 ? "text-[var(--status-verified)]" : "text-[var(--status-review)]"}`}>
                {dtrPct}% {dtrPct >= 14.5 && dtrPct <= 17.5 ? "✓ OPTIMAL" : "▲ ADJUST DROP"}
              </p>
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="border border-[var(--hairline)] p-3">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                FERMENTATION KINETICS (PH / °C · TARGET AW 0.53–0.58)
              </p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={FERMENTATION_TWIN} margin={{ top: 8, right: 16, bottom: 6, left: -10 }}>
                    <CartesianGrid stroke="rgba(23,35,29,0.12)" strokeDasharray="3 3" />
                    <XAxis dataKey="hr" unit="h" tick={{ fontSize: 10 }} />
                    <YAxis yAxisId="left" domain={[3.5, 6]} tick={{ fontSize: 10 }} />
                    <YAxis yAxisId="right" orientation="right" domain={[22, 34]} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <ReferenceArea yAxisId="left" y1={3.85} y2={4.25} fill="#D5DAC6" fillOpacity={0.5} />
                    <Line yAxisId="left" type="monotone" dataKey="ph" stroke="#315c26" strokeWidth={2} name="Tank pH" />
                    <Line yAxisId="right" type="monotone" dataKey="tempC" stroke="#7a5c14" strokeWidth={1.6} strokeDasharray="3 3" name="Core Temp (°C)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="border border-[var(--hairline)] p-3">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                ARTISAN .ALOG ROAST CURVE (BT / ET · 14.5–17% DTR ZONE)
              </p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={ARTISAN_CURVE} margin={{ top: 8, right: 16, bottom: 6, left: -10 }}>
                    <CartesianGrid stroke="rgba(23,35,29,0.12)" strokeDasharray="3 3" />
                    <XAxis dataKey="min" unit="m" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <ReferenceArea x1={8} x2={10.8} fill="#D5DAC6" fillOpacity={0.5} />
                    <Line type="monotone" dataKey="bt" stroke="#1a6666" strokeWidth={2} name="Bean Temp (°C)" />
                    <Line type="monotone" dataKey="et" stroke="#8C2F22" strokeWidth={1.6} strokeDasharray="3 3" name="Env Temp (°C)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {tool === "blend-builder" && (
        <div className="grid gap-3 md:grid-cols-4 font-mono text-xs">
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Lot A Share (%) [Huila]</span>
            <input type="number" min={0} max={100} value={pctA} onChange={(e) => setPctA(Math.max(0, Math.min(100, Number(e.target.value))))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Lot A / B FOB ($/lb)</span>
            <div className="mt-1 flex gap-1">
              <input type="number" step="0.1" value={fobA} onChange={(e) => setFobA(Number(e.target.value))} className="w-1/2 border border-[var(--hairline)] bg-transparent px-1.5 py-1 tabular-nums" />
              <input type="number" step="0.1" value={fobB} onChange={(e) => setFobB(Number(e.target.value))} className="w-1/2 border border-[var(--hairline)] bg-transparent px-1.5 py-1 tabular-nums" />
            </div>
          </label>
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Wholesale Price ($/kg)</span>
            <input type="number" step="0.5" value={wholesalePriceKg} onChange={(e) => setWholesalePriceKg(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3">
            <p className="text-[10px] uppercase text-slate">FLOOR-LOCKED ROASTED MARGIN</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--status-verified)]">
              {blendMarginPct}% · COGS ${roastedCogsKg}/kg
            </p>
            <p className="text-[10px] text-slate">Weighted green ${blendFobLb}/lb</p>
          </div>
        </div>
      )}

      {tool === "roaster-crm" && (
        <div className="divide-y divide-[var(--hairline)] border border-[var(--hairline)] font-mono text-xs">
          {crmAccounts.map((a) => (
            <div key={a.account} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
              <div>
                <p className="font-semibold text-ink">{a.account}</p>
                <p className="text-[10px] text-slate">
                  Avg cycle: {a.normalDays}d · Current elapsed: {a.sinceLastOrder}d · {a.kgWeek} kg/wk
                </p>
              </div>
              <span className={a.sinceLastOrder > a.normalDays ? "text-[var(--status-flagged)]" : "text-[var(--status-verified)]"}>
                {a.note}
              </span>
            </div>
          ))}
        </div>
      )}

      {tool === "roast-energy" && (
        <div className="grid gap-3 md:grid-cols-4 font-mono text-xs">
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Batch Green (kg)</span>
            <input type="number" value={batchGreenKg} onChange={(e) => setBatchGreenKg(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Gas / Elec (kWh)</span>
            <div className="mt-1 flex gap-1">
              <input type="number" step="0.5" value={gasKwh} onChange={(e) => setGasKwh(Number(e.target.value))} className="w-1/2 border border-[var(--hairline)] bg-transparent px-1.5 py-1 tabular-nums" />
              <input type="number" step="0.5" value={elecKwh} onChange={(e) => setElecKwh(Number(e.target.value))} className="w-1/2 border border-[var(--hairline)] bg-transparent px-1.5 py-1 tabular-nums" />
            </div>
          </label>
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Origin Shade Canopy (%)</span>
            <input type="number" max={100} value={shadeTreeCoveragePct} onChange={(e) => setShadeTreeCoveragePct(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3">
            <p className="text-[10px] uppercase text-slate">NET INTENSITY (KG CO2e / KG ROASTED)</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--status-verified)]">
              {scope12KgCo2PerKg.net} kg (gross {scope12KgCo2PerKg.gross})
            </p>
          </div>
        </div>
      )}

      {tool === "espresso-dial" && (
        <div className="grid gap-3 md:grid-cols-4 font-mono text-xs">
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Dry Dose (g)</span>
            <input type="number" step="0.5" value={doseG} onChange={(e) => setDoseG(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Beverage Yield (g)</span>
            <input type="number" step="0.5" value={yieldG} onChange={(e) => setYieldG(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Refractometer TDS (%)</span>
            <input type="number" step="0.1" value={tdsPct} onChange={(e) => setTdsPct(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3">
            <p className="text-[10px] uppercase text-slate">EXTRACTION YIELD (SCA 18–22%)</p>
            <p className={`mt-1 text-xl font-semibold tabular-nums ${eyPct >= 18 && eyPct <= 22 ? "text-[var(--status-verified)]" : "text-[var(--status-review)]"}`}>
              {eyPct}% · Ratio 1:{(yieldG / Math.max(1, doseG)).toFixed(2)}
            </p>
          </div>
        </div>
      )}

      {tool === "water-chemistry" && (
        <div className="grid gap-3 md:grid-cols-4 font-mono text-xs">
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Ca²⁺ / Mg²⁺ (ppm)</span>
            <div className="mt-1 flex gap-1">
              <input type="number" value={caPpm} onChange={(e) => setCaPpm(Number(e.target.value))} className="w-1/2 border border-[var(--hairline)] bg-transparent px-1.5 py-1 tabular-nums" />
              <input type="number" value={mgPpm} onChange={(e) => setMgPpm(Number(e.target.value))} className="w-1/2 border border-[var(--hairline)] bg-transparent px-1.5 py-1 tabular-nums" />
            </div>
          </label>
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Alkalinity HCO₃⁻ (ppm)</span>
            <input type="number" value={hco3Ppm} onChange={(e) => setHco3Ppm(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <label className="border border-[var(--hairline)] p-3">
            <span className="text-[10px] uppercase text-slate">Boiler Temp (°C)</span>
            <input type="number" value={waterTempC} onChange={(e) => setWaterTempC(Number(e.target.value))} className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 tabular-nums" />
          </label>
          <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3">
            <p className="text-[10px] uppercase text-slate">GH / KH (SCA 50–80 / 30–40)</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--status-verified)]">
              GH {waterMetrics.gh} · KH {waterMetrics.kh} ppm
            </p>
            <p className="text-[10px] text-slate">LSI: {waterMetrics.lsi} (Boiler guardrail)</p>
          </div>
        </div>
      )}
    </section>
  );
}
