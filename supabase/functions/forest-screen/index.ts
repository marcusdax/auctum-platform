// forest-screen — raw numbers for a RISK_REVIEWER to read before they submit a plot_risk_check.
// This function NEVER writes plot_risk_checks itself; only submit_plot_risk_check (a SQL RPC that
// checks the caller holds a current RISK_REVIEWER credential) can, per
// docs/eudr-compliance-concept.md §3/§5.2 — a credentialed person decides, not a script.
//
//   GET ?plot_id=<uuid>   (RISK_REVIEWER only)
//   → { datasets: [{ name, loss_ha | alert_count, period }, ...] }   on success
//   → { datasets: [], error }                                        on a partial/total failure —
//     never silently report zero when a dataset could not be reached
//   → 401 / 403 / 503
//
// Secrets: GFW_API_KEY (required; without it this answers 503 "not configured").
//
// Two independent products from Global Forest Watch's Data API, so a reviewer never decides off a
// single source: annual tree-cover loss (Hansen/UMD, since the EUDR cutoff of 2020-12-31) and the
// integrated deforestation alerts (GLAD-L/GLAD-S2/RADD) for the last 12 months.
//
// NOTE: written against GFW's documented Data API v2 "query a dataset" shape, but not exercised
// against a live GFW account — verify the dataset slugs and SQL column names at
// https://data-api.globalforestwatch.org/datasets before relying on this; a reviewer who sees an
// error here should fall back to checking globalforestwatch.org by hand for that plot.
import { admin, corsHeaders, json, userFromRequest } from "../_shared/billing.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

const GFW_API = "https://data-api.globalforestwatch.org";
const EUDR_CUTOFF_YEAR = 2021; // tree-cover loss *during* 2021 onward counts — the regulation's cutoff is 2020-12-31

type Geometry = { type: string; coordinates: unknown };

async function gfwQuery(dataset: string, sql: string, geometry: Geometry): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${GFW_API}/dataset/${dataset}/latest/query`, {
    method: "POST",
    headers: { "x-api-key": setting("GFW_API_KEY")!, "content-type": "application/json" },
    body: JSON.stringify({ sql, geometry }),
  });
  if (!res.ok) throw new Error(`${dataset}: ${res.status}`);
  const body = (await res.json()) as { data?: Record<string, unknown>[] };
  return body.data ?? [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return json({ error: "GET only" }, 405);
  await loadSettings();
  if (!setting("GFW_API_KEY")) return json({ datasets: [], error: "The deforestation screen is not switched on for this server yet." }, 503);

  const user = await userFromRequest(req);
  if (!user) return json({ error: "Sign in to use the risk review queue." }, 401);

  const db = admin();
  const { data: cred } = await db
    .from("edu_credentials")
    .select("id, revoked_at, expires_at")
    .eq("user_id", user.id)
    .eq("credential_type", "RISK_REVIEWER")
    .maybeSingle();
  const row = cred as { id: string; revoked_at: string | null; expires_at: string | null } | null;
  const credentialOk = !!row && !row.revoked_at && (row.expires_at == null || new Date(row.expires_at) > new Date());
  if (!credentialOk) return json({ error: "This needs a current Risk Reviewer credential." }, 403);

  const plotId = new URL(req.url).searchParams.get("plot_id") ?? "";
  if (!plotId) return json({ error: "plot_id is required" }, 400);
  const { data: plot } = await db.from("plots").select("geo_lat, geo_lng, boundary").eq("id", plotId).maybeSingle();
  if (!plot) return json({ error: "Plot not found." }, 404);
  const p = plot as { geo_lat: number; geo_lng: number; boundary: Geometry | null };
  const geometry: Geometry = p.boundary ?? { type: "Point", coordinates: [p.geo_lng, p.geo_lat] };

  const datasets: { name: string; result: unknown; error?: string }[] = [];
  try {
    const rows = await gfwQuery("umd_tree_cover_loss", `SELECT SUM(area__ha) AS loss_ha FROM data WHERE umd_tree_cover_loss__year >= ${EUDR_CUTOFF_YEAR}`, geometry);
    datasets.push({ name: "GFW — UMD/Hansen tree-cover loss, since 2021", result: { loss_ha: Number(rows[0]?.loss_ha ?? 0) } });
  } catch (e) {
    datasets.push({ name: "GFW — UMD/Hansen tree-cover loss, since 2021", result: null, error: (e as Error).message });
  }
  try {
    const since = new Date();
    since.setUTCFullYear(since.getUTCFullYear() - 1);
    const rows = await gfwQuery("gfw_integrated_alerts", `SELECT COUNT(*) AS alert_count FROM data WHERE gfw_integrated_alerts__date >= '${since.toISOString().slice(0, 10)}'`, geometry);
    datasets.push({ name: "GFW — integrated deforestation alerts, last 12 months", result: { alert_count: Number(rows[0]?.alert_count ?? 0) } });
  } catch (e) {
    datasets.push({ name: "GFW — integrated deforestation alerts, last 12 months", result: null, error: (e as Error).message });
  }

  return json({ datasets });
});
