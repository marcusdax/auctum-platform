/**
 * Field weather chart — the 7-day Open-Meteo forecast for a plot, drawn with recharts
 * (already a platform dependency; imported directly, no wrapper layer).
 *
 * Truth-in-data: every point is a genuine dated forecast day returned live by
 * Open-Meteo for the plot's own coordinates (see src/lib/fieldIntelligence.ts —
 * nothing is stored). The day-by-day list under the chart carries the same values
 * as its text/table equivalent, and the section header states source + retrieval time.
 */
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyWeather } from "@/lib/fieldIntelligence";

const MONO = "'IBM Plex Mono', ui-monospace, monospace";

/** "12 JAN"-style tick from an ISO date — short enough to stay readable at 320px. */
function tickLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d
    .toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" })
    .toUpperCase();
}

export default function FieldWeatherChart({ days }: { days: DailyWeather[] }) {
  const data = days.map((d) => ({
    label: tickLabel(d.date),
    high: Math.round(d.tempMaxC * 10) / 10,
    low: Math.round(d.tempMinC * 10) / 10,
    rain: Math.round(d.precipitationMm * 10) / 10,
  }));
  if (data.length === 0) return null;

  const warmest = Math.max(...data.map((d) => d.high));
  const coldest = Math.min(...data.map((d) => d.low));
  const wettest = Math.max(...data.map((d) => d.rain));

  return (
    <div
      role="img"
      aria-label={`7-day forecast chart: daily high and low temperature in degrees Celsius (lines, left axis) and rain in millimetres (bars, right axis). Highs reach ${warmest}°C, lows dip to ${coldest}°C, heaviest daily rain ${wettest} mm. The day list below uses the same source data.`}
      className="mt-3 h-56 w-full min-w-0"
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -4 }} barCategoryGap="30%">
          <CartesianGrid stroke="var(--hairline)" vertical={false} />
          <XAxis
            dataKey="label"
            interval={1}
            tick={{ fontSize: 9, fill: "var(--slate)", fontFamily: MONO }}
            tickLine={false}
            axisLine={{ stroke: "var(--hairline)" }}
          />
          <YAxis
            yAxisId="temp"
            unit="°"
            width={40}
            tick={{ fontSize: 9, fill: "var(--slate)", fontFamily: MONO }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            yAxisId="rain"
            orientation="right"
            unit="mm"
            width={40}
            tick={{ fontSize: 9, fill: "var(--slate)", fontFamily: MONO }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ stroke: "var(--hairline)" }}
            contentStyle={{
              background: "var(--parchment)",
              border: "1px solid var(--hairline)",
              borderRadius: 2,
              fontFamily: MONO,
              fontSize: 11,
              color: "var(--ink)",
            }}
            labelStyle={{ color: "var(--ink)" }}
          />
          <Legend
            iconType="plainline"
            wrapperStyle={{ fontFamily: MONO, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em" }}
          />
          <Bar
            yAxisId="rain"
            dataKey="rain"
            name="Rain (mm)"
            fill="var(--sage)"
            fillOpacity={0.55}
            isAnimationActive={false}
          />
          <Line
            yAxisId="temp"
            type="monotone"
            dataKey="high"
            name="High (°C)"
            stroke="var(--oxblood)"
            strokeWidth={2}
            dot={{ r: 2, fill: "var(--oxblood)", strokeWidth: 0 }}
            isAnimationActive={false}
          />
          <Line
            yAxisId="temp"
            type="monotone"
            dataKey="low"
            name="Low (°C)"
            stroke="var(--c-farmer)"
            strokeWidth={2}
            dot={{ r: 2, fill: "var(--c-farmer)", strokeWidth: 0 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
