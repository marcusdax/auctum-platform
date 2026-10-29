/**
 * Field Intelligence (farmer tool) — OpenFarm pattern, the two pieces with free, keyless,
 * CORS-open REST APIs: Open-Meteo (weather + growing-degree days) and SoilGrids (soil profile).
 * Sentinel-2 NDVI/EVI/SAVI/NDWI and auto field-boundary detection need a provider (Copernicus or
 * a tile service) and an API key nobody has supplied yet — not implemented, not faked.
 *
 * Nothing here is persisted: a plot's coordinates are already its identity, so every call is a
 * live read keyed by lat/lng, never written to a table.
 */

export interface DailyWeather {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationMm: number;
}

export interface WeatherResult {
  days: DailyWeather[];
  /** growing degree days, base 10°C (a commonly cited base for Arabica/Robusta) summed over `days` */
  gddSum: number;
  totalPrecipitationMm: number;
}

const GDD_BASE_C = 10;

export async function fetchWeather(lat: number, lng: number): Promise<WeatherResult | null> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&forecast_days=7`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = (await res.json()) as {
      daily?: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_sum: number[] };
    };
    const d = j.daily;
    if (!d) return null;
    const days: DailyWeather[] = d.time.map((date, i) => ({
      date,
      tempMaxC: d.temperature_2m_max[i],
      tempMinC: d.temperature_2m_min[i],
      precipitationMm: d.precipitation_sum[i] ?? 0,
    }));
    const gddSum = days.reduce((a, day) => a + Math.max(0, (day.tempMaxC + day.tempMinC) / 2 - GDD_BASE_C), 0);
    const totalPrecipitationMm = days.reduce((a, day) => a + day.precipitationMm, 0);
    return { days, gddSum: Math.round(gddSum * 10) / 10, totalPrecipitationMm: Math.round(totalPrecipitationMm * 10) / 10 };
  } catch {
    return null;
  }
}

export interface SoilProfile {
  /** pH in water, 0-5cm mean (SoilGrids values are x10; divided back out here) */
  phH2o: number | null;
  /** soil organic carbon, g/kg, 0-5cm mean */
  organicCarbon: number | null;
  /** clay content, %, 0-5cm mean */
  clayPct: number | null;
  /** sand content, %, 0-5cm mean */
  sandPct: number | null;
  /** total nitrogen, g/kg, 0-5cm mean */
  nitrogen: number | null;
}

interface SoilGridsLayer {
  name: string;
  unit_measure: { d_factor: number };
  depths: { label: string; values: { mean?: number } }[];
}

function meanAt(layers: SoilGridsLayer[] | undefined, property: string, depth: string): number | null {
  const layer = layers?.find((l) => l.name === property);
  const d = layer?.depths.find((x) => x.label === depth);
  const raw = d?.values.mean;
  if (raw == null) return null;
  return Math.round((raw / (layer!.unit_measure.d_factor || 1)) * 100) / 100;
}

export async function fetchSoilProfile(lat: number, lng: number): Promise<SoilProfile | null> {
  try {
    const props = ["phh2o", "soc", "clay", "sand", "nitrogen"];
    const url = `https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${lng}&lat=${lat}&${props.map((p) => `property=${p}`).join("&")}&depth=0-5cm&value=mean`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = (await res.json()) as { properties?: { layers?: SoilGridsLayer[] } };
    const layers = j.properties?.layers;
    if (!layers) return null;
    return {
      phH2o: meanAt(layers, "phh2o", "0-5cm"),
      organicCarbon: meanAt(layers, "soc", "0-5cm"),
      clayPct: meanAt(layers, "clay", "0-5cm"),
      sandPct: meanAt(layers, "sand", "0-5cm"),
      nitrogen: meanAt(layers, "nitrogen", "0-5cm"),
    };
  } catch {
    return null;
  }
}
