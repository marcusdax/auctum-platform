/**
 * Generates supabase/migrations/20261020_oss_patterns.sql from the DDL below
 * plus the seed rows in src/lib/oss-seeds.ts (single source of truth).
 *
 *   node scripts/gen-oss-migration.ts
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { OSS_SEEDS } from "../src/lib/oss-seeds.ts";

const DDL: Record<string, string> = {
  pos_sales: `id uuid primary key default gen_random_uuid(),
  shop_id uuid not null, menu_item_id uuid not null, qty integer not null check (qty > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0), sold_at timestamptz not null default now(), ticket text`,
  recipe_lines: `id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null, ingredient text not null, qty numeric(12,3) not null check (qty > 0),
  unit text not null, unit_cost numeric(12,4) not null check (unit_cost >= 0)`,
  inventory_moves: `id uuid primary key default gen_random_uuid(),
  shop_id uuid not null, sku text not null, label text not null,
  kind text not null check (kind in ('receive','sale','adjust','waste')), qty numeric(12,3) not null,
  unit text not null, note text, created_at timestamptz not null default now()`,
  subscribers: `id uuid primary key default gen_random_uuid(),
  shop_id uuid not null, email text not null, name text not null,
  status text not null default 'unconfirmed' check (status in ('unconfirmed','confirmed','unsubscribed')),
  attribs jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
  unique (shop_id, email)`,
  campaigns: `id uuid primary key default gen_random_uuid(),
  shop_id uuid not null, name text not null, subject text not null, body text not null,
  segment text not null default 'confirmed', status text not null default 'draft' check (status in ('draft','scheduled','sent')),
  send_at timestamptz, sent_count integer not null default 0, created_at timestamptz not null default now()`,
  campaign_deliveries: `id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  subscriber_id uuid not null references public.subscribers(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','exported')),
  opened_at timestamptz, clicked_at timestamptz, created_at timestamptz not null default now(),
  unique (campaign_id, subscriber_id)`,
  automations: `id uuid primary key default gen_random_uuid(),
  shop_id uuid not null, name text not null,
  trigger text not null check (trigger in ('subscribed','first_visit','lapsed_30d')),
  nodes jsonb not null default '[]'::jsonb, active boolean not null default false, created_at timestamptz not null default now()`,
  score_rules: `id uuid primary key default gen_random_uuid(),
  shop_id uuid not null, event text not null, points integer not null, unique (shop_id, event)`,
  crm_contacts: `id uuid primary key default gen_random_uuid(),
  shop_id uuid not null, name text not null, phone text, email text,
  stage text not null default 'first_visit' check (stage in ('first_visit','regular','advocate','wholesale_lead')),
  last_activity_at timestamptz not null default now(), created_at timestamptz not null default now()`,
  crm_activities: `id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.crm_contacts(id) on delete cascade,
  kind text not null check (kind in ('note','visit','email','task')), body text not null,
  created_at timestamptz not null default now()`,
  loyalty_cards: `id uuid primary key default gen_random_uuid(),
  shop_id uuid not null, phone text not null, holder text not null, stamps integer not null default 0 check (stamps >= 0),
  reward_threshold integer not null default 9 check (reward_threshold > 0), rewards_issued integer not null default 0,
  created_at timestamptz not null default now(), unique (shop_id, phone)`,
  stamp_events: `id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.loyalty_cards(id) on delete cascade, delta integer not null,
  staff text not null, nonce text not null unique, created_at timestamptz not null default now()`,
  referral_codes: `id uuid primary key default gen_random_uuid(),
  shop_id uuid not null, referrer_name text not null, referrer_phone text not null, code text not null unique,
  created_at timestamptz not null default now()`,
  referral_events: `id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.referral_codes(id) on delete cascade,
  referee_name text not null, referee_phone text not null unique,
  converted_at timestamptz, reward_issued boolean not null default false, created_at timestamptz not null default now()`,
  spaces: `id uuid primary key default gen_random_uuid(),
  slug text not null unique, name text not null, owner_profile_id uuid not null,
  persona_scope text not null default 'all' check (persona_scope in ('all','trade','farmer')),
  description text not null default '', created_at timestamptz not null default now()`,
  space_members: `id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade, member_label text not null,
  role text not null default 'member' check (role in ('owner','member')), created_at timestamptz not null default now(),
  unique (space_id, member_label)`,
  space_posts: `id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade, author_label text not null,
  body text not null check (length(body) between 1 and 2000), created_at timestamptz not null default now()`,
  order_cycles: `id uuid primary key default gen_random_uuid(),
  name text not null, coordinator_label text not null, listing_ids uuid[] not null default '{}',
  opens_at timestamptz not null, closes_at timestamptz not null,
  status text not null default 'upcoming' check (status in ('upcoming','open','closed','finalized')),
  created_at timestamptz not null default now(), check (closes_at > opens_at)`,
  cycle_ledger: `id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.order_cycles(id) on delete cascade, member_label text not null,
  kind text not null check (kind in ('charge','payment','adjustment')), amount_usd numeric(12,2) not null,
  memo text not null default '', created_at timestamptz not null default now()`,
  price_lists: `id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, name text not null, customer_group text not null,
  discount_pct numeric(5,2) not null check (discount_pct between 0 and 60), min_kg numeric(10,2) not null default 0,
  active boolean not null default true, created_at timestamptz not null default now()`,
  quality_inspections: `id uuid primary key default gen_random_uuid(),
  lot_id uuid not null, inspector text not null, moisture_pct numeric(5,2) not null, water_activity numeric(4,3) not null,
  defects_cat1 integer not null default 0, defects_cat2 integer not null default 0, screen_size integer not null,
  cup_score numeric(5,2), verdict text not null check (verdict in ('accepted','rejected','hold')), notes text,
  created_at timestamptz not null default now()`,
  rfqs: `id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null, title text not null, spec text not null, qty_kg numeric(10,2) not null check (qty_kg > 0),
  needed_by date not null, status text not null default 'open' check (status in ('open','awarded','closed')),
  awarded_quote_id uuid, created_at timestamptz not null default now()`,
  rfq_quotes: `id uuid primary key default gen_random_uuid(),
  rfq_id uuid not null references public.rfqs(id) on delete cascade, supplier_label text not null, supplier_id uuid,
  price_per_kg numeric(10,2) not null check (price_per_kg > 0), lead_days integer not null check (lead_days > 0),
  cup_score numeric(5,2), verified_badges integer not null default 0, created_at timestamptz not null default now()`,
  certificates: `id uuid primary key default gen_random_uuid(),
  holder_label text not null, course_id uuid not null, course_title text not null,
  score_pct numeric(5,2) not null check (score_pct >= 80), cert_hash text not null unique, issued_at timestamptz not null default now()`,
  farm_logs: `id uuid primary key default gen_random_uuid(),
  plot_id uuid, owner_id uuid not null, log_type text not null check (log_type in ('input','observation','activity','maintenance')),
  name text not null, quantity numeric(12,3), unit text, status text not null default 'done' check (status in ('done','pending')),
  timestamp timestamptz not null default now(), notes text`,
  review_sources: `id uuid primary key default gen_random_uuid(),
  review_id uuid not null, source text not null check (source in ('google')),
  source_id text not null unique, author text not null, imported_at timestamptz not null default now()`,
  tree_heads: `id uuid primary key default gen_random_uuid(),
  tree_size integer not null check (tree_size >= 0), root_hash text not null, created_at timestamptz not null default now(),
  unique (tree_size, root_hash)`,
};

function lit(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v) && v.every((x) => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x))) return `array[${v.map((x) => `'${x}'`).join(",")}]::uuid[]`;
  if (typeof v === "object") return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

const out: string[] = [
  "-- Auctum OSS-pattern tables (generated by scripts/gen-oss-migration.ts — do not hand-edit).",
  "-- Patterns: OSPOS/Odoo (pos_sales, inventory_moves), plate costing (recipe_lines),",
  "-- listmonk (subscribers, campaigns, campaign_deliveries), Mautic (automations, score_rules),",
  "-- Twenty/Krayin (crm_contacts, crm_activities), punch cards (loyalty_cards, stamp_events),",
  "-- refref (referral_codes, referral_events), HumHub (spaces, space_members, space_posts),",
  "-- Open Food Network / Foodsoft (order_cycles, cycle_ledger), Medusa (price_lists),",
  "-- ERPNext (quality_inspections, rfqs, rfq_quotes), Frappe LMS (certificates), farmOS (farm_logs),",
  "-- Trillian (tree_heads).",
  "--",
  "-- RLS mirrors the existing demo tables: anon may read and write. Tighten to",
  "-- auth.uid()-scoped policies before real tenants are onboarded.",
  "",
  "begin;",
  "",
];

for (const [table, cols] of Object.entries(DDL)) {
  out.push(`create table if not exists public.${table} (\n  ${cols}\n);`);
  out.push(`alter table public.${table} enable row level security;`);
  for (const [verb, clause] of [["select", "using (true)"], ["insert", "with check (true)"], ["update", "using (true) with check (true)"], ["delete", "using (true)"]] as const) {
    out.push(`drop policy if exists "${table}_anon_${verb}" on public.${table};`);
    out.push(`create policy "${table}_anon_${verb}" on public.${table} for ${verb} to anon, authenticated ${clause};`);
  }
  out.push("");
}

for (const [table, rows] of Object.entries(OSS_SEEDS)) {
  if (!rows.length) continue;
  const cols = Object.keys(rows[0]);
  out.push(`insert into public.${table} (${cols.join(", ")}) values`);
  out.push(
    rows
      .map((r) => `  (${cols.map((c) => lit((r as Record<string, unknown>)[c])).join(", ")})`)
      .join(",\n") + "\non conflict (id) do nothing;"
  );
  out.push("");
}

out.push("notify pgrst, 'reload schema';", "", "commit;", "");

mkdirSync("supabase/migrations", { recursive: true });
writeFileSync("supabase/migrations/20261020_oss_patterns.sql", out.join("\n"));
console.log(`wrote ${Object.keys(DDL).length} tables, ${Object.values(OSS_SEEDS).reduce((a, r) => a + r.length, 0)} seed rows`);
