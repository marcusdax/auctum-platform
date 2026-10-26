/**
 * Copartner tool executors — the browser half of supabase/functions/_shared/copartner-tools.ts.
 *
 * Every tool runs as the signed-in member through supabase-js, so row-level rules and plan
 * checks apply exactly as in the screens. Tools that change data are `confirm: true`: the panel
 * shows the summary and waits for the member before running them. Inputs come from the model,
 * so each executor validates what it uses and returns a readable error instead of guessing.
 */
import { supabase } from "@/lib/supabase";
import { myProfileId } from "@/lib/owner";

/** The member's own business profile — Copartner never writes under a sample business. */
async function ownShopId(): Promise<string> {
  const id = await myProfileId();
  if (!id) throw new InputError("your account has no business profile yet — finish Settings → Profile first");
  return id;
}

export type ToolInput = Record<string, unknown>;
export interface ToolSpec {
  confirm: boolean;
  /** One line for the confirmation card / activity log. */
  summary: (i: ToolInput) => string;
  run: (i: ToolInput, ctx: ToolContext) => Promise<unknown>;
}
export interface ToolContext { navigate: (path: string) => void }

class InputError extends Error {}
const s = (i: ToolInput, k: string, required = true, max = 20000): string | undefined => {
  const v = i[k];
  if (v === undefined || v === null || v === "") {
    if (required) throw new InputError(`${k} is required`);
    return undefined;
  }
  if (typeof v !== "string") throw new InputError(`${k} must be text`);
  if (v.length > max) throw new InputError(`${k} is longer than ${max} characters`);
  return v.trim();
};
const n = (i: ToolInput, k: string, required = false): number | undefined => {
  const v = i[k];
  if (v === undefined || v === null || v === "") {
    if (required) throw new InputError(`${k} is required`);
    return undefined;
  }
  const x = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(x)) throw new InputError(`${k} must be a number`);
  return x;
};
const when = (i: ToolInput, k: string, required = true): string | undefined => {
  const v = s(i, k, required, 64);
  if (v === undefined) return undefined;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new InputError(`${k} must be an ISO 8601 date-time`);
  return d.toISOString();
};
const oneOf = <T extends string>(i: ToolInput, k: string, allowed: readonly T[], fallback?: T): T => {
  const v = (i[k] ?? fallback) as T | undefined;
  if (!v || !allowed.includes(v)) throw new InputError(`${k} must be one of ${allowed.join(", ")}`);
  return v;
};
const uuidList = (i: ToolInput, k: string): string[] => {
  const v = i[k];
  if (!Array.isArray(v) || !v.length || v.some((x) => typeof x !== "string" || !/^[0-9a-f-]{36}$/i.test(x))) throw new InputError(`${k} must be a list of ids`);
  return v as string[];
};

async function db<T>(p: PromiseLike<{ data: T; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.code === "42501" ? `not allowed: ${error.message} — this usually means the member's plan does not include it or the record is not theirs` : error.message);
  return data;
}

export const READ_TABLES = [
  "automations", "campaigns", "subscribers", "email_queue", "crm_contacts", "crm_tasks", "crm_quotes", "crm_activities", "price_lists",
  "order_cycles", "cycle_ledger", "group_buy_commits", "listings", "lots", "orders", "rfqs", "rfq_quotes", "quality_inspections", "green_inventory",
  "recipes", "recipe_versions", "farm_logs", "harvest_logs", "plots", "form_submissions", "pos_tickets", "pos_shifts", "menu_items",
  "loyalty_cards", "referral_codes", "reviews", "review_sources", "spaces", "space_posts", "notifications", "certificates", "edu_channels",
  "edu_cohorts", "google_connections", "products", "sales_orders", "invoices",
] as const;
const NO_CREATED_AT = new Set(["google_connections"]);

const STEP_KINDS = ["wait", "condition", "points", "send"] as const;
function automationSteps(raw: unknown) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 20) throw new InputError("steps must be a list of 1–20 steps");
  return raw.map((st, idx) => {
    const x = st as ToolInput;
    const kind = oneOf(x, "kind", STEP_KINDS);
    if (kind === "wait") return { kind, days: Math.max(0, Math.round(n(x, "days", true)!)) };
    if (kind === "points") return { kind, delta: Math.round(n(x, "delta", true)!) };
    if (kind === "send") {
      const id = s(x, "campaign_id", true, 64)!;
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new InputError(`step ${idx + 1}: campaign_id must be a campaign id`);
      return { kind, campaign_id: id };
    }
    return { kind, field: oneOf(x, "field", ["visits", "spend", "points", "opened"] as const), op: oneOf(x, "op", [">=", "<"] as const), value: n(x, "value", true)! };
  });
}

export const TOOLS: Record<string, ToolSpec> = {
  open_page: {
    confirm: false,
    summary: (i) => `Open ${String(i.label ?? i.path)}`,
    run: async (i, ctx) => {
      const path = s(i, "path", true, 500)!;
      if (!path.startsWith("/") || path.startsWith("//")) throw new InputError("path must be an app path starting with /");
      ctx.navigate(path);
      return { opened: path };
    },
  },
  get_my_account: {
    confirm: false,
    summary: () => "Read your account and plans",
    run: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return { signedIn: false };
      const [acct, ent] = await Promise.all([
        supabase.from("accounts").select("persona_tier,display_name,business_name,profile_id,certificate_name,notify_email").eq("user_id", u.user.id).maybeSingle(),
        supabase.rpc("my_entitlements"),
      ]);
      return { signedIn: true, email: u.user.email, account: acct.data, entitlements: ent.data };
    },
  },
  read_my_records: {
    confirm: false,
    summary: (i) => `Read your ${String(i.table).replace(/_/g, " ")}`,
    run: async (i) => {
      const table = oneOf(i, "table", READ_TABLES);
      const limit = Math.min(100, Math.max(1, Math.round(n(i, "limit") ?? 25)));
      let q = supabase.from(table).select("*").limit(limit);
      const match = i.match;
      if (match && typeof match === "object") {
        for (const [k, v] of Object.entries(match as Record<string, unknown>)) {
          if (!/^[a-z_][a-z0-9_]*$/.test(k)) throw new InputError(`bad filter column ${k}`);
          if (!["string", "number", "boolean"].includes(typeof v)) throw new InputError(`filter ${k} must be text, a number or true/false`);
          q = q.eq(k, v as string);
        }
      }
      if (!NO_CREATED_AT.has(table)) q = q.order("created_at", { ascending: false });
      const rows = await db(q);
      return { table, count: (rows as unknown[]).length, rows };
    },
  },
  get_learning_status: {
    confirm: false,
    summary: () => "Read your Learn readiness",
    run: async (i) => db(supabase.rpc("edu_readiness", { p_locale: s(i, "locale", false, 8) ?? "en" })),
  },
  create_campaign: {
    confirm: true,
    summary: (i) => `Create email campaign “${String(i.subject ?? i.name)}”${i.send_at ? ` scheduled for ${new Date(String(i.send_at)).toLocaleString()}` : " as a draft"}`,
    run: async (i) => {
      const send_at = when(i, "send_at", false);
      const row = await db(supabase.from("campaigns").insert({
        shop_id: await ownShopId(), name: s(i, "name", true, 200), subject: s(i, "subject", true, 300), body: s(i, "body", true, 50000),
        segment: oneOf(i, "segment", ["confirmed", "rfm:champions", "rfm:loyal", "rfm:at_risk", "rfm:new"] as const, "confirmed"),
        status: send_at ? "scheduled" : "draft", send_at: send_at ?? null, sent_count: 0,
      }).select("id,name,status,send_at").single());
      return { created: row, next: send_at ? "The scheduler sends it at send_at." : "Draft saved — the member sends it from Customer Feed → Email Campaigns." };
    },
  },
  create_automation: {
    confirm: true,
    summary: (i) => `Create automation “${String(i.name)}” (${String(i.trigger)}, ${Array.isArray(i.steps) ? i.steps.length : 0} steps${i.active ? ", active" : ", paused"})`,
    run: async (i) => {
      const nodes = automationSteps(i.steps);
      const row = await db(supabase.from("automations").insert({
        shop_id: await ownShopId(), name: s(i, "name", true, 200), trigger: oneOf(i, "trigger", ["subscribed", "first_visit", "lapsed_30d"] as const), nodes, active: i.active === true,
      }).select("id,name,trigger,active").single());
      return { created: row, steps: nodes.length };
    },
  },
  set_automation_active: {
    confirm: true,
    summary: (i) => `${i.active ? "Turn on" : "Pause"} automation ${String(i.automation_id).slice(0, 8)}`,
    run: async (i) => {
      const rows = await db(supabase.from("automations").update({ active: i.active === true }).eq("id", s(i, "automation_id", true, 64)!).select("id,name,active"));
      if (!(rows as unknown[]).length) throw new Error("no automation of yours has that id");
      return { updated: (rows as unknown[])[0] };
    },
  },
  add_subscriber: {
    confirm: true,
    summary: (i) => `Add ${String(i.email)} to your list (they confirm by email first)`,
    run: async (i) => {
      const email = s(i, "email", true, 320)!.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError("email is not an email address");
      const fav = s(i, "favorite", false, 100);
      const row = await db(supabase.from("subscribers").insert({
        shop_id: await ownShopId(), email, name: s(i, "name", true, 200), status: "unconfirmed",
        attribs: { visits: 0, spend: 0, ...(fav ? { favorite: fav } : {}), last_visit: new Date().toISOString().slice(0, 10) },
      }).select("id,email,status").single());
      return { created: row, next: "A confirmation email is queued; they are mailed only after confirming." };
    },
  },
  create_crm_contact: {
    confirm: true,
    summary: (i) => `Add CRM contact ${String(i.name)}${i.stage ? ` (${String(i.stage).replace("_", " ")})` : ""}`,
    run: async (i) => {
      const phone = s(i, "phone", false, 40);
      const email = s(i, "email", false, 320);
      if (!phone && !email) throw new InputError("a phone or an email is required");
      const attribs = i.attribs && typeof i.attribs === "object" && !Array.isArray(i.attribs) ? i.attribs : {};
      const now = new Date().toISOString();
      const row = await db(supabase.from("crm_contacts").insert({
        shop_id: await ownShopId(), name: s(i, "name", true, 200), phone: phone ?? null, email: email ?? null, company: s(i, "company", false, 200) ?? null,
        stage: oneOf(i, "stage", ["first_visit", "regular", "advocate", "wholesale_lead"] as const, "first_visit"), attribs, last_activity_at: now,
      }).select("id,name,stage").single());
      return { created: row };
    },
  },
  create_crm_task: {
    confirm: true,
    summary: (i) => `Add task “${String(i.title)}” due ${new Date(String(i.due_at)).toLocaleString()}`,
    run: async (i) => {
      const due = when(i, "due_at")!;
      const h = n(i, "remind_hours_before");
      const remind = h === undefined ? null : new Date(new Date(due).getTime() - Math.max(0, h) * 3600e3).toISOString();
      const contact = s(i, "contact_id", false, 64);
      const row = await db(supabase.from("crm_tasks").insert({ title: s(i, "title", true, 200), due_at: due, remind_at: remind, contact_id: contact ?? null }).select("id,title,due_at,remind_at").single());
      return { created: row };
    },
  },
  draft_crm_quote: {
    confirm: true,
    summary: (i) => `Draft a wholesale quote with ${Array.isArray(i.lines) ? i.lines.length : 0} line(s)`,
    run: async (i) => {
      if (!Array.isArray(i.lines) || !i.lines.length) throw new InputError("lines are required");
      const lines = (i.lines as ToolInput[]).map((l) => l.menu_item_id ? { menu_item_id: s(l, "menu_item_id", true, 64), qty: n(l, "qty", true) } : { name: s(l, "name", true, 200), unit_price: n(l, "unit_price", true), qty: n(l, "qty", true) });
      return db(supabase.rpc("crm_quote", {
        p_contact: s(i, "contact_id", true, 64), p_lines: lines, p_price_list: s(i, "price_list_id", false, 64) ?? null,
        p_notes: s(i, "notes", false, 2000) ?? "", p_valid_days: Math.round(n(i, "valid_days") ?? 14),
      }));
    },
  },
  create_price_list: {
    confirm: true,
    summary: (i) => `Create price list “${String(i.name)}” — ${String(i.discount_pct)}% off for ${String(i.customer_group)}`,
    run: async (i) => {
      const { data: u } = await supabase.auth.getUser();
      const pct = n(i, "discount_pct", true)!;
      if (pct < 0 || pct > 60) throw new InputError("discount_pct must be 0–60");
      const row = await db(supabase.from("price_lists").insert({
        owner_id: u.user?.id, name: s(i, "name", true, 200), customer_group: s(i, "customer_group", true, 100), discount_pct: pct, min_kg: n(i, "min_kg") ?? 0, active: true,
      }).select("id,name,discount_pct,min_kg").single());
      return { created: row };
    },
  },
  create_order_cycle: {
    confirm: true,
    summary: (i) => `Schedule order cycle “${String(i.name)}” ${String(i.opens_at).slice(0, 10)} → ${String(i.closes_at).slice(0, 10)}`,
    run: async (i) => {
      const opens = when(i, "opens_at")!, closes = when(i, "closes_at")!;
      if (closes <= opens) throw new InputError("closes_at must be after opens_at");
      const row = await db(supabase.from("order_cycles").insert({
        name: s(i, "name", true, 200), listing_ids: uuidList(i, "listing_ids"), opens_at: opens, closes_at: closes, status: "upcoming",
        coordinator_label: s(i, "coordinator_label", false, 120) ?? "Coordinator", fee_pct: n(i, "fee_pct") ?? 0, fee_flat_usd: n(i, "fee_flat_usd") ?? 0,
      }).select("id,name,opens_at,closes_at").single());
      return { created: row };
    },
  },
  log_farm_record: {
    confirm: true,
    summary: (i) => `Add ${String(i.log_type)} record “${String(i.name)}”`,
    run: async (i) => {
      const { data: u } = await supabase.auth.getUser();
      const row = await db(supabase.from("farm_logs").insert({
        owner_id: u.user?.id, log_type: oneOf(i, "log_type", ["input", "observation", "activity", "maintenance"] as const), name: s(i, "name", true, 300),
        quantity: n(i, "quantity") ?? null, unit: s(i, "unit", false, 40) ?? null, notes: s(i, "notes", false, 4000) ?? null,
        plot_id: s(i, "plot_id", false, 64) ?? null, status: oneOf(i, "status", ["done", "pending"] as const, "done"), timestamp: new Date().toISOString(),
      }).select("id,log_type,name,hash").single());
      return { created: row };
    },
  },
  post_to_space: {
    confirm: true,
    summary: (i) => `Post to the space: “${String(i.body).slice(0, 80)}${String(i.body).length > 80 ? "…" : ""}”`,
    run: async (i) => {
      const body = s(i, "body", true, 2000)!;
      const row = await db(supabase.from("space_posts").insert({ space_id: s(i, "space_id", true, 64), author_label: "", body }).select("id,space_id").single());
      return { created: row };
    },
  },
  create_product: {
    confirm: true,
    summary: (i) => `${i.publish ? "Publish" : "Save draft"} product “${String(i.name)}” at ${String(i.price)} ${String(i.currency ?? "USD")}/${String(i.unit)}`,
    run: async (i) => {
      const kind = oneOf(i, "kind", ["cherry", "parchment", "green_lot", "roasted", "retail", "merch", "equipment", "service"] as const);
      const price = n(i, "price", true)!;
      if (price < 0) throw new InputError("price must be 0 or more");
      const row = await db(supabase.from("products").insert({
        kind, name: s(i, "name", true, 140), price, unit: oneOf(i, "unit", ["kg", "lb", "bag", "box", "each", "hour"] as const),
        currency: (s(i, "currency", false, 3) ?? "USD").toUpperCase(), description_md: s(i, "description", false, 5000) ?? "", stock_qty: n(i, "stock_qty") ?? null,
        min_order_qty: n(i, "min_order_qty") ?? 1, lot_id: s(i, "lot_id", false, 64) ?? null, status: i.publish === true ? "published" : "draft",
      }).select("id,name,status").single());
      return { created: row };
    },
  },
  update_order_status: {
    confirm: true,
    summary: (i) => `Mark order ${String(i.order_id).slice(0, 8)} ${String(i.status)}${i.note ? ` — “${String(i.note)}”` : ""} (the customer is emailed)`,
    run: async (i) => db(supabase.rpc("advance_sales_order", { p_order: s(i, "order_id", true, 64), p_status: oneOf(i, "status", ["confirmed", "shipped", "delivered", "completed", "cancelled"] as const), p_note: s(i, "note", false, 500) ?? "" })),
  },
  issue_invoice: {
    confirm: true,
    summary: (i) => `Issue and email an invoice for order ${String(i.order_id).slice(0, 8)}, due in ${String(i.due_days ?? 14)} days`,
    run: async (i) => db(supabase.rpc("issue_invoice", { p_order: s(i, "order_id", true, 64), p_due_days: Math.round(n(i, "due_days") ?? 14), p_notes: s(i, "notes", false, 2000) ?? "" })),
  },
  save_learning_channel: {
    confirm: true,
    summary: (i) => `Save learning channel “${String(i.name)}” at /app/learn?channel=${String(i.slug)}`,
    run: async (i) => db(supabase.rpc("edu_save_channel", {
      p_slug: s(i, "slug", true, 41)!.toLowerCase(), p_name: s(i, "name", true, 80), p_announcement: s(i, "announcement", false, 5000) ?? "",
      p_locale: s(i, "locale", false, 8) ?? "vi", p_courses: uuidList(i, "course_ids"), p_published: i.published !== false,
    })),
  },
};

/** Run one tool call; always resolves to a tool_result payload (errors become is_error results). */
export async function runTool(name: string, input: ToolInput, ctx: ToolContext): Promise<{ content: string; is_error: boolean }> {
  const spec = TOOLS[name];
  if (!spec) return { content: `unknown tool ${name}`, is_error: true };
  try {
    const out = await spec.run(input ?? {}, ctx);
    const text = JSON.stringify(out ?? { ok: true });
    return { content: text.length > 60000 ? `${text.slice(0, 60000)}… (truncated — ask for fewer rows)` : text, is_error: false };
  } catch (e) {
    return { content: e instanceof InputError ? `INVALID_INPUT: ${e.message}` : String((e as Error).message ?? e), is_error: true };
  }
}
