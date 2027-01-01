// partner-bridge: see handler.ts for the routes and docs/partner-bridge/openapi.yaml for the contract.
// There is no route that releases stock, moves money or changes the partner's own records.
import { admin, corsHeaders, userFromRequest } from "../_shared/billing.ts";
import { handlePartnerBridge } from "./handler.ts";

const headers = {
  ...corsHeaders,
  "Access-Control-Allow-Headers": `${corsHeaders["Access-Control-Allow-Headers"]}, idempotency-key`,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

Deno.serve((req) =>
  handlePartnerBridge(req, {
    db: admin(),
    userId: async (r) => (await userFromRequest(r))?.id ?? null,
    serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
    headers,
  })
);
