// pos-ingest — an external POS (Square, Toast, Clover, Lightspeed, Sapo, KiotViet, …) posts its
// sales here so Menu Engineering, margins and loyalty see them. The shop creates a link on the
// Settings page and gets a token once (only its hash is stored).
//
//   POST /functions/v1/pos-ingest
//   Authorization: Bearer <link token>
//   { "sales": [ { "external_id": "sq-8841-1", "sku": "ESP-014", "qty": 2, "unit_price": 3.5, "sold_at": "2026-10-22T08:15:00Z" } ] }
//   → { imported, duplicates, skipped: [{ external_id, reason }] }
//
// Matching is by SKU or barcode on the shop's menu items; the same external_id is never counted
// twice, so a POS can safely resend. Up to 500 sales per request.
import { admin, json } from "../_shared/billing.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!/^[0-9a-f]{48}$/.test(token)) return json({ error: "send the POS link token as Authorization: Bearer <token>" }, 401);
  const body = (await req.json().catch(() => null)) as { sales?: unknown } | null;
  if (!body || !Array.isArray(body.sales)) return json({ error: "body must be { \"sales\": [...] }" }, 400);
  const { data, error } = await admin().rpc("pos_ingest", { p_token: token, p_sales: body.sales });
  if (error) {
    const status = /unknown or revoked/.test(error.message) ? 401 : /no longer has/.test(error.message) ? 403 : 400;
    return json({ error: error.message }, status);
  }
  return json(data);
});
