/**
 * Generates supabase/migrations/20261019000001_base_tables_local_parity.sql:
 * the hosted project's base tables (lots, plots, orders, listings, …) for a
 * fresh local stack, so every feature can be tested end to end locally.
 *
 *   node scripts/gen-base-parity-migration.ts
 *
 * Reads only what the public (publishable-key) API exposes: one request per
 * table, column types inferred from the rows. On the hosted project every
 * statement is guarded by "table does not exist", so the migration is a no-op
 * there; demo rows are inserted `on conflict do nothing`.
 */
import { writeFileSync } from "node:fs";

const URL_ = process.env.VITE_SUPABASE_URL ?? "https://mgibqeyjobhbuepxnoam.supabase.co";
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_3QiLUqPT5x3Ec7bx7HFcbw_FNGKjCZ_";

const TABLES = [
  "tools", "lots", "trust_badges", "cupping_scores", "reviews", "feed_posts", "follows", "listings", "orders",
  "courses", "enrollments", "menu_items", "loyalty_members", "harvest_logs", "plots", "plot_scores", "recipes",
  "recipe_versions", "story_entries", "scan_events", "tips", "farmer_payouts", "roaster_catalog_items",
  "license_records", "group_buy_commits", "price_benchmarks", "integrations",
];

// columns whose type cannot be inferred from empty/null samples
const KNOWN: Record<string, Record<string, string>> = {
  follows: { id: "uuid primary key default gen_random_uuid()", follower_id: "uuid", followed_id: "uuid", created_at: "timestamptz not null default now()" },
};
const OVERRIDE: Record<string, string> = {
  // spans that may hold null in every public row
  "enrollments.completed_at": "timestamptz",
  "enrollments.profile_id": "uuid",
  "feed_posts.media_url": "text",
  "trust_badges.prev_hash": "text",
  "recipe_versions.prev_hash": "text",
  "story_entries.prev_hash": "text",
  "listings.deadline": "timestamptz",
  "listings.lot_id": "uuid",
  "menu_items.listing_id": "uuid",
  "scan_events.listing_id": "uuid",
  "farmer_payouts.lb": "numeric",
  "farmer_payouts.cup_score": "numeric",
  "harvest_logs.moisture_pct": "numeric",
  "harvest_logs.brix": "numeric",
  "harvest_logs.ph": "numeric",
  "harvest_logs.temp_c": "numeric",
  "harvest_logs.note": "text",
  "cupping_scores.notes": "text",
  "trust_badges.evidence_url": "text",
  "trust_badges.evidence_note": "text",
  "recipe_versions.notes": "text",
  "recipe_versions.curve": "jsonb",
  "orders.handoff_log": "jsonb",
  "integrations.personas": "jsonb",
  "integrations.tool_slugs": "jsonb",
  "license_records.expires_at": "date",
  // whole numbers in every public row, but quantities/money/temperatures/scores are not integers by nature
  "lots.quantity_kg": "numeric", "listings.quantity_kg": "numeric", "listings.min_commit_kg": "numeric",
  "orders.quantity_kg": "numeric", "harvest_logs.weight_kg": "numeric", "group_buy_commits.quantity_kg": "numeric",
  "tips.amount_usd": "numeric", "recipe_versions.charge_temp_c": "numeric",
  "cupping_scores.uniformity": "numeric", "cupping_scores.clean_cup": "numeric", "cupping_scores.sweetness": "numeric",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function inferType(values: unknown[]): string {
  const vs = values.filter((v) => v !== null && v !== undefined);
  if (!vs.length) return "text";
  if (vs.every((v) => typeof v === "boolean")) return "boolean";
  if (vs.every((v) => typeof v === "number")) return vs.every((v) => Number.isInteger(v)) ? "integer" : "numeric";
  if (vs.every((v) => typeof v === "object")) return "jsonb";
  if (vs.every((v) => typeof v === "string" && UUID.test(v))) return "uuid";
  if (vs.every((v) => typeof v === "string" && TS.test(v))) return "timestamptz";
  if (vs.every((v) => typeof v === "string" && DATE.test(v))) return "date";
  return "text";
}

const lit = (v: unknown, type: string): string => {
  if (v === null || v === undefined) return "null";
  if (type === "jsonb") return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
};

const blocks: string[] = [];
for (const t of [...TABLES, "profiles"]) {
  const r = await fetch(`${URL_}/rest/v1/${t}?select=*&limit=1000`, { headers: { apikey: KEY } });
  if (!r.ok) throw new Error(`${t}: ${r.status}`);
  const rows = (await r.json()) as Record<string, unknown>[];
  const cols = rows.length ? Object.keys(rows[0]) : Object.keys(KNOWN[t] ?? {});
  const types = Object.fromEntries(cols.map((c) => [c, OVERRIDE[`${t}.${c}`] ?? inferType(rows.map((row) => row[c]))]));
  if (t === "profiles") {
    // table comes from 20261019000000; only the demo rows are added here
    if (rows.length) blocks.push(`insert into public.profiles (${cols.join(", ")}) values\n${rows.map((row) => `  (${cols.map((c) => lit(row[c], types[c])).join(", ")})`).join(",\n")}\non conflict (id) do nothing;`);
    continue;
  }
  const defs = KNOWN[t]
    ? Object.entries(KNOWN[t]).map(([c, d]) => `      ${c} ${d}`)
    : cols.map((c) => {
        if (c === "id") return `      id uuid primary key default gen_random_uuid()`;
        if (c === "created_at") return `      created_at timestamptz not null default now()`;
        return `      ${c} ${types[c]}`;
      });
  const insert = rows.length
    ? `\n    insert into public.${t} (${cols.join(", ")}) values\n${rows.map((row) => `      (${cols.map((c) => lit(row[c], types[c])).join(", ")})`).join(",\n")}\n    on conflict (id) do nothing;`
    : "";
  blocks.push(`do $$
begin
  if to_regclass('public.${t}') is null then
    create table public.${t} (
${defs.join(",\n")}
    );
    alter table public.${t} enable row level security;
    -- demo parity: the hosted project's tables are publicly readable and writable by the app
    create policy ${t}_local_read on public.${t} for select to anon, authenticated using (true);
    create policy ${t}_local_insert on public.${t} for insert to anon, authenticated with check (true);
    create policy ${t}_local_update on public.${t} for update to anon, authenticated using (true) with check (true);${insert}
  end if;
end $$;`);
}

const sql = `-- Local parity for the hosted project's base tables (generated by scripts/gen-base-parity-migration.ts).
-- Every block runs only when the table is missing, so this is a no-op on the hosted project.
-- Column types are inferred from the public rows; demo rows are copied as they are.

${blocks.join("\n\n")}

notify pgrst, 'reload schema';
`;
writeFileSync(new URL("../supabase/migrations/20261019000001_base_tables_local_parity.sql", import.meta.url), sql);
console.log(`parity: ${TABLES.length} tables`);
