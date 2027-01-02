import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CANOPY_WATCH_SERIES,
  GREEN_GRADE_CALIBRATION,
  SHAPLEY_6_ACTOR_DATA,
  type StewardQueueLot,
} from "./StewardData";

const AXIS_STYLE = { fontSize: 10, fontFamily: "IBM Plex Mono, monospace", fill: "#536056" };
const GRID_COLOR = "rgba(23, 35, 29, 0.12)";

export function MassBalanceBulletChart({ lots }: { lots: StewardQueueLot[] }) {
  const data = lots.map((lot) => {
    const expectedGreenMin = Math.round(lot.cherryKg * 0.18);
    const expectedGreenMax = Math.round(lot.cherryKg * 0.22);
    const recoveryPct = Number(((lot.weightKg / lot.cherryKg) * 100).toFixed(1));
    return {
      lotCode: lot.lotCode,
      actualKg: lot.weightKg,
      expectedMinKg: expectedGreenMin,
      expectedMaxKg: expectedGreenMax,
      recoveryPct,
      variancePct: lot.weightVariancePct,
    };
  });

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 20, bottom: 8, left: 16 }}>
          <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis type="number" tick={AXIS_STYLE} unit=" kg" />
          <YAxis type="category" dataKey="lotCode" tick={AXIS_STYLE} width={88} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#F1F2EA",
              borderColor: "rgba(23,35,29,0.25)",
              fontFamily: "IBM Plex Mono, monospace",
              fontSize: 11,
            }}
            formatter={(value, name) => [
              `${Number(value).toLocaleString()} kg`,
              name === "expectedMaxKg" ? "22% Recovery Ceiling" : "Container Green Net",
            ]}
          />
          <Bar dataKey="expectedMaxKg" fill="#D5DAC6" barSize={18} name="expectedMaxKg" />
          <Bar dataKey="actualKg" fill="#4A3728" barSize={10} name="actualKg" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PassThroughDotPlot({ lots }: { lots: StewardQueueLot[] }) {
  const data = lots.map((l) => {
    const floorTarget = l.cupScore >= 80 ? 3.0 : Number((l.marketBenchPerLbUsd * 1.15).toFixed(2));
    return {
      lotCode: l.lotCode,
      cupScore: l.cupScore,
      paidUsd: l.paidPerLbUsd,
      floorTarget,
      farmerDirectPct: 100 - l.collectorSharePct,
    };
  });

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 20, bottom: 10, left: 4 }}>
          <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="lotCode" tick={AXIS_STYLE} />
          <YAxis tick={AXIS_STYLE} unit="/lb" domain={[0, 9]} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#F1F2EA",
              borderColor: "rgba(23,35,29,0.25)",
              fontFamily: "IBM Plex Mono, monospace",
              fontSize: 11,
            }}
          />
          <ReferenceLine y={3.0} stroke="#27693b" strokeDasharray="4 4" label={{ value: "$3.00 Floor (80+)", fill: "#27693b", fontSize: 10, position: "insideTopRight" }} />
          <Bar dataKey="floorTarget" fill="#D5DAC6" name="Required Floor ($/lb)" barSize={18} />
          <Line type="monotone" dataKey="paidUsd" stroke="#4A3728" strokeWidth={2} dot={{ r: 5, fill: "#4A3728" }} name="Paid to Farmer ($/lb)" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CanopyWatchChart() {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={CANOPY_WATCH_SERIES} margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
          <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="quarter" tick={AXIS_STYLE} />
          <YAxis tick={AXIS_STYLE} domain={[0.15, 0.95]} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#F1F2EA",
              borderColor: "rgba(23,35,29,0.25)",
              fontFamily: "IBM Plex Mono, monospace",
              fontSize: 11,
            }}
          />
          <ReferenceLine
            x="2020 Q4"
            stroke="#8C2F22"
            strokeDasharray="4 4"
            label={{ value: "31 Dec 2020 Cutoff", fill: "#8C2F22", fontSize: 10, position: "top" }}
          />
          <Area type="monotone" dataKey="shadeBandHigh" stroke="none" fill="#D5DAC6" fillOpacity={0.65} name="2σ Seasonal Ceiling" />
          <Line type="monotone" dataKey="ndvi" stroke="#27693b" strokeWidth={2} dot={{ r: 3 }} name="Sentinel-2 NDVI" />
          <Line type="monotone" dataKey="ndwi" stroke="#1a6666" strokeWidth={1.8} dot={{ r: 2 }} name="Sentinel-2 NDWI" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function GreenGradeCalibrationChart() {
  const blandAltman = GREEN_GRADE_CALIBRATION.map((row) => ({
    lot: row.lot,
    meanScore: Number(((row.cameraScore + row.graderScore) / 2).toFixed(2)),
    diffScore: Number((row.cameraScore - row.graderScore).toFixed(2)),
  }));

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="h-52 w-full">
        <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          Green defects, Cat 1 and Cat 2 (sample lots)
        </p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={GREEN_GRADE_CALIBRATION} margin={{ top: 6, right: 12, bottom: 6, left: -12 }}>
            <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
            <XAxis dataKey="lot" tick={AXIS_STYLE} />
            <YAxis tick={AXIS_STYLE} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#F1F2EA",
                borderColor: "rgba(23,35,29,0.25)",
                fontFamily: "IBM Plex Mono, monospace",
                fontSize: 11,
              }}
            />
            <Bar dataKey="cat1Defects" stackId="d" fill="#8C2F22" name="Category 1 Defects" />
            <Bar dataKey="cat2Defects" stackId="d" fill="#7e5415" name="Category 2 Defects" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div
        role="region"
        aria-label="Scatter plot of the difference between count-based and grader scores for five sample lots"
        className="h-52 w-full"
      >
        <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          Score difference, count minus grader (sample lots)
        </p>
        <ResponsiveContainer width="100%" height="90%">
          <ComposedChart data={blandAltman} margin={{ top: 6, right: 14, bottom: 6, left: -10 }}>
            <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
            <XAxis type="number" dataKey="meanScore" domain={[74, 89]} name="Mean CQI" tick={AXIS_STYLE} />
            <YAxis type="number" domain={[-1, 1]} name="Cam − Grader" tick={AXIS_STYLE} />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              contentStyle={{
                backgroundColor: "#F1F2EA",
                borderColor: "rgba(23,35,29,0.25)",
                fontFamily: "IBM Plex Mono, monospace",
                fontSize: 11,
              }}
            />
            <ReferenceLine y={0} stroke="#17231D" />
            <ReferenceLine y={0.55} stroke="#7e5415" strokeDasharray="3 3" />
            <ReferenceLine y={-0.55} stroke="#7e5415" strokeDasharray="3 3" />
            <Line
              type="monotone"
              dataKey="diffScore"
              name="Cam − Grader"
              stroke="none"
              isAnimationActive={false}
              dot={{ r: 5, fill: "#4A3728", strokeWidth: 0 }}
              activeDot={{ r: 7, fill: "#8C2F22" }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function TimesFmOfferFanChart({
  series,
  varScenarios,
}: {
  series: Array<{ horizon: string; p10: number; p50: number; p90: number; floorUsd: number }>;
  varScenarios: Array<{ scenario: string; varUsd: number; hedgeCoveragePct: number }>;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="h-60 w-full">
        <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          90-Day Offer Price Band, illustrative formula (P10 / P50 / P90 $/lb)
        </p>
        <ResponsiveContainer width="100%" height="90%">
          <ComposedChart data={series} margin={{ top: 8, right: 14, bottom: 6, left: -8 }}>
            <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
            <XAxis dataKey="horizon" tick={AXIS_STYLE} />
            <YAxis tick={AXIS_STYLE} domain={["auto", "auto"]} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#F1F2EA",
                borderColor: "rgba(23,35,29,0.25)",
                fontFamily: "IBM Plex Mono, monospace",
                fontSize: 11,
              }}
            />
            <Area type="monotone" dataKey="p90" stroke="none" fill="#D5DAC6" fillOpacity={0.75} name="P90 Quantile" />
            <Line type="monotone" dataKey="p50" stroke="#4A3728" strokeWidth={2.2} name="P50 Median" />
            <Line type="monotone" dataKey="p10" stroke="#8C2F22" strokeDasharray="3 3" name="P10 Downside" />
            <Line type="monotone" dataKey="floorUsd" stroke="#27693b" strokeWidth={2} dot={false} name="Floor Guarantee" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="h-60 w-full">
        <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          Counterparty Value-at-Risk Exposure ($) by Hedge Posture
        </p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={varScenarios} layout="vertical" margin={{ top: 8, right: 18, bottom: 6, left: 20 }}>
            <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
            <XAxis type="number" tick={AXIS_STYLE} />
            <YAxis type="category" dataKey="scenario" tick={AXIS_STYLE} width={145} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#F1F2EA",
                borderColor: "rgba(23,35,29,0.25)",
                fontFamily: "IBM Plex Mono, monospace",
                fontSize: 11,
              }}
              formatter={(v) => [`$${Number(v).toLocaleString()}`, "95% Portfolio VaR"]}
            />
            <Bar dataKey="varUsd" fill="#4A3728" barSize={16} name="VaR USD" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function ShapleyWaterfallChart() {
  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={SHAPLEY_6_ACTOR_DATA} margin={{ top: 8, right: 16, bottom: 8, left: -8 }}>
          <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
          <XAxis dataKey="actor" tick={AXIS_STYLE} />
          <YAxis tick={AXIS_STYLE} unit="/lb" />
          <Tooltip
            contentStyle={{
              backgroundColor: "#F1F2EA",
              borderColor: "rgba(23,35,29,0.25)",
              fontFamily: "IBM Plex Mono, monospace",
              fontSize: 11,
            }}
            formatter={(val) => [`$${Number(val).toFixed(2)}/lb`, "6-Actor Shapley Attribution"]}
          />
          <Bar dataKey="usdPerLb" fill="#4A3728" barSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const FERMENTATION_CURVE_SERIES = [
  { hour: "0h", tankPh: 5.55, tankTempC: 20.1, vocIndex: 12, awEstimate: 0.94 },
  { hour: "12h", tankPh: 4.92, tankTempC: 22.4, vocIndex: 28, awEstimate: 0.91 },
  { hour: "24h", tankPh: 4.38, tankTempC: 24.8, vocIndex: 49, awEstimate: 0.86 },
  { hour: "36h", tankPh: 3.96, tankTempC: 26.2, vocIndex: 71, awEstimate: 0.77 },
  { hour: "48h (Halt)", tankPh: 3.82, tankTempC: 25.0, vocIndex: 82, awEstimate: 0.68 },
  { hour: "Dry D4", tankPh: 3.84, tankTempC: 27.5, vocIndex: 78, awEstimate: 0.56 },
];

const ARTISAN_ROAST_CURVE_SERIES = [
  { minute: "0:00", btC: 198, etC: 230, ror: 0, dtrZone: 0 },
  { minute: "2:00", btC: 108, etC: 185, ror: 14.2, dtrZone: 0 },
  { minute: "4:30", btC: 152, etC: 214, ror: 11.8, dtrZone: 0 },
  { minute: "7:00", btC: 184, etC: 232, ror: 8.6, dtrZone: 0 },
  { minute: "8:30 FC", btC: 196, etC: 241, ror: 6.4, dtrZone: 14.5 },
  { minute: "10:15 Drop", btC: 209, etC: 246, ror: 4.1, dtrZone: 16.2 },
];

export function FermentationRoastTwinChart({ lotCode = "VN-DL-2701" }: { lotCode?: string }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="h-56 w-full">
        <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          {lotCode} · Fermentation Tank pH &amp; Temp Kinetics (Target Drying aw 0.53–0.58)
        </p>
        <ResponsiveContainer width="100%" height="90%">
          <ComposedChart data={FERMENTATION_CURVE_SERIES} margin={{ top: 8, right: 14, bottom: 6, left: -8 }}>
            <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
            <XAxis dataKey="hour" tick={AXIS_STYLE} />
            <YAxis yAxisId="left" domain={[3.2, 6.2]} tick={AXIS_STYLE} />
            <YAxis yAxisId="right" orientation="right" domain={[15, 32]} tick={AXIS_STYLE} unit="°C" />
            <Tooltip
              contentStyle={{
                backgroundColor: "#F1F2EA",
                borderColor: "rgba(23,35,29,0.25)",
                fontFamily: "IBM Plex Mono, monospace",
                fontSize: 11,
              }}
            />
            <ReferenceLine yAxisId="left" y={3.8} stroke="#8C2F22" strokeDasharray="4 4" label={{ value: "pH 3.80 Drain Gate", fill: "#8C2F22", fontSize: 9, position: "insideTopRight" }} />
            <Area yAxisId="right" type="monotone" dataKey="tankTempC" fill="#D5DAC6" fillOpacity={0.55} stroke="#27693b" name="Tank Temp (°C)" />
            <Line yAxisId="left" type="monotone" dataKey="tankPh" stroke="#4A3728" strokeWidth={2.2} dot={{ r: 3 }} name="Tank pH" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="h-56 w-full">
        <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          Artisan .alog Twin · ET / BT / RoR &amp; 14.5–17% DTR Band
        </p>
        <ResponsiveContainer width="100%" height="90%">
          <ComposedChart data={ARTISAN_ROAST_CURVE_SERIES} margin={{ top: 8, right: 14, bottom: 6, left: -8 }}>
            <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
            <XAxis dataKey="minute" tick={AXIS_STYLE} />
            <YAxis yAxisId="temp" domain={[80, 260]} tick={AXIS_STYLE} unit="°C" />
            <YAxis yAxisId="ror" orientation="right" domain={[0, 18]} tick={AXIS_STYLE} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#F1F2EA",
                borderColor: "rgba(23,35,29,0.25)",
                fontFamily: "IBM Plex Mono, monospace",
                fontSize: 11,
              }}
            />
            <ReferenceArea yAxisId="temp" x1="8:30 FC" x2="10:15 Drop" fill="#D5DAC6" fillOpacity={0.55} />
            <ReferenceLine yAxisId="temp" x="8:30 FC" stroke="#8C2F22" strokeDasharray="4 4" label={{ value: "First Crack (16.2% DTR)", fill: "#8C2F22", fontSize: 9, position: "insideTopLeft" }} />
            <Line yAxisId="temp" type="monotone" dataKey="etC" stroke="#536056" strokeWidth={1.5} dot={false} name="ET (°C)" />
            <Line yAxisId="temp" type="monotone" dataKey="btC" stroke="#4A3728" strokeWidth={2.2} dot={{ r: 3 }} name="Bean Temp (°C)" />
            <Line yAxisId="ror" type="monotone" dataKey="ror" stroke="#27693b" strokeWidth={1.8} strokeDasharray="3 2" name="RoR (°C/min)" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
