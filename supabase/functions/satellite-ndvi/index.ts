// satellite-ndvi — the satellite crop view on Plot Map (OpenFarm "partly built" item #2):
// a vegetation-health reading (NDVI) from Sentinel-2, via Sentinel Hub's Statistical API.
//
//   GET ?plot_id=<uuid>   (signed-in members only, their own plot)
//   → { reading: { ndvi_mean, ndvi_min, ndvi_max, cloud_pct, scene_date } }   on success
//   → { reading: null, error }                                              when no cloud-free
//     scene was found in the window, or the upstream call failed
//   → 401 / 403 / 503 for auth, ownership and configuration problems
//
// Secrets: SENTINEL_HUB_CLIENT_ID + SENTINEL_HUB_CLIENT_SECRET (required; without them this
// answers 503 "not configured" — never a fabricated reading). Set on Settings -> Platform Keys
// (Sentinel Hub / Copernicus Data Space Ecosystem -> Account Settings -> OAuth clients).
//
// NOTE: written against Sentinel Hub's documented Statistical API v1 shape, but not exercised
// against a live Sentinel Hub account (no credentials available while building this) — the
// first real call should be checked against the dashboard's request log before relying on it.
import { admin, corsHeaders, json, userFromRequest } from "../_shared/billing.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

const TOKEN_URL = "https://services.sentinel-hub.com/oauth/token";
const STATS_URL = "https://services.sentinel-hub.com/api/v1/statistics";
const LOOKBACK_DAYS = 30;
// a clean NDVI read needs the plot's pixels mostly cloud-free; else re-report the cloud fraction
const MIN_VALID_PIXEL_FRACTION = 0.5;

// NDVI = (NIR - Red) / (NIR + Red) from Sentinel-2 bands B08/B04, masked to valid pixels.
const EVALSCRIPT = `//VERSION=3
function setup() {
  return { input: [{ bands: ["B04", "B08", "dataMask"] }], output: [{ id: "default", bands: 1 }, { id: "dataMask", bands: 1 }] };
}
function evaluatePixel(s) {
  const ndvi = (s.B08 - s.B04) / (s.B08 + s.B04 || 1e-6);
  return { default: [ndvi], dataMask: [s.dataMask] };
}`;

type Geometry = { type: string; coordinates: unknown };

/** The plot's walked/drawn boundary when there is one, else a ~60m square around its point — enough area for a Sentinel-2 pixel or two at 10m resolution. */
function geometryFor(plot: { geo_lat: number; geo_lng: number; boundary: Geometry | null }): Geometry {
  if (plot.boundary) return plot.boundary;
  const dLat = 0.00027; // ~30m
  const dLng = 0.00027 / Math.cos((plot.geo_lat * Math.PI) / 180);
  const { geo_lat: lat, geo_lng: lng } = plot;
  return { type: "Polygon", coordinates: [[[lng - dLng, lat - dLat], [lng + dLng, lat - dLat], [lng + dLng, lat + dLat], [lng - dLng, lat + dLat], [lng - dLng, lat - dLat]]] };
}

async function getToken(): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: setting("SENTINEL_HUB_CLIENT_ID")!, client_secret: setting("SENTINEL_HUB_CLIENT_SECRET")! }),
  });
  if (!res.ok) throw new Error(`Sentinel Hub sign-in failed (${res.status})`);
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error("Sentinel Hub sign-in returned no token");
  return data.access_token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return json({ error: "GET only" }, 405);
  await loadSettings();
  if (!setting("SENTINEL_HUB_CLIENT_ID") || !setting("SENTINEL_HUB_CLIENT_SECRET")) {
    return json({ error: "The satellite crop view is not switched on for this server yet." }, 503);
  }

  const user = await userFromRequest(req);
  if (!user) return json({ error: "Sign in to use the satellite crop view." }, 401);

  const plotId = new URL(req.url).searchParams.get("plot_id") ?? "";
  if (!plotId) return json({ error: "plot_id is required" }, 400);

  const db = admin();
  const { data: account } = await db.from("accounts").select("profile_id").eq("user_id", user.id).maybeSingle();
  const profileId = (account as { profile_id: string | null } | null)?.profile_id ?? null;
  if (!profileId) return json({ error: "Finish Settings → Profile first." }, 403);

  const { data: plot } = await db.from("plots").select("id, owner_id, geo_lat, geo_lng, boundary").eq("id", plotId).maybeSingle();
  if (!plot || (plot as { owner_id: string | null }).owner_id !== profileId) return json({ error: "That plot is not yours." }, 403);

  try {
    const token = await getToken();
    const to = new Date();
    const from = new Date(to.getTime() - LOOKBACK_DAYS * 86_400_000);
    const res = await fetch(STATS_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        input: {
          bounds: { geometry: geometryFor(plot as { geo_lat: number; geo_lng: number; boundary: Geometry | null }), properties: { crs: "http://www.opengis.net/def/crs/EPSG/0/4326" } },
          data: [{ type: "sentinel-2-l2a" }],
        },
        aggregation: {
          timeRange: { from: from.toISOString(), to: to.toISOString() },
          aggregationInterval: { of: `P${LOOKBACK_DAYS}D` },
          evalscript: EVALSCRIPT,
          resx: 10,
          resy: 10,
        },
        calculations: { default: {} },
      }),
    });
    if (!res.ok) {
      return json({ reading: null, error: `Sentinel Hub could not be reached (${res.status}).` }, 502);
    }
    const stats = (await res.json()) as {
      data?: { interval?: { from?: string; to?: string }; outputs?: { default?: { bands?: { B0?: { stats?: { mean?: number; min?: number; max?: number; sampleCount?: number; noDataCount?: number } } } } } }[];
    };
    const interval = stats.data?.[0];
    const b0 = interval?.outputs?.default?.bands?.B0?.stats;
    if (!interval || !b0 || b0.mean == null) {
      return json({ reading: null, error: "No cloud-free satellite pass over this plot in the last 30 days — try again later." });
    }
    const sampleCount = b0.sampleCount ?? 0;
    const noDataCount = b0.noDataCount ?? 0;
    const validFraction = sampleCount > 0 ? (sampleCount - noDataCount) / sampleCount : 0;
    if (validFraction < MIN_VALID_PIXEL_FRACTION) {
      return json({ reading: null, error: `Mostly cloud over this plot (${Math.round((1 - validFraction) * 100)}% obscured) — try again later.` });
    }
    const reading = {
      ndvi_mean: Math.round((b0.mean ?? 0) * 1000) / 1000,
      ndvi_min: b0.min != null ? Math.round(b0.min * 1000) / 1000 : null,
      ndvi_max: b0.max != null ? Math.round(b0.max * 1000) / 1000 : null,
      cloud_pct: Math.round((1 - validFraction) * 1000) / 10,
      scene_date: (interval.interval?.to ?? to.toISOString()).slice(0, 10),
    };
    await db.from("ndvi_readings").insert({ owner_id: profileId, plot_id: plotId, ...reading });
    return json({ reading });
  } catch {
    return json({ reading: null, error: "The satellite crop view is unavailable right now — try again shortly." }, 502);
  }
});
