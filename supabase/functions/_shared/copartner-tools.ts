// Tool definitions for the AUCTUM Copartner. Executed in the browser as the signed-in member
// (src/lib/copartner/tools.ts implements each name and validates its input); the database's
// row-level rules and plan checks apply exactly as they do for the screens.
// Keep the list and its order stable — it is part of the cached prompt prefix.

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const str = (description: string) => ({ type: "string", description });
const num = (description: string) => ({ type: "number", description });

export const READ_TABLES = [
  "automations", "campaigns", "subscribers", "email_queue", "crm_contacts", "crm_tasks", "crm_quotes", "crm_activities", "price_lists",
  "order_cycles", "cycle_ledger", "group_buy_commits", "listings", "lots", "orders", "rfqs", "rfq_quotes", "quality_inspections", "green_inventory",
  "recipes", "recipe_versions", "farm_logs", "harvest_logs", "plots", "form_submissions", "pos_tickets", "pos_shifts", "menu_items",
  "loyalty_cards", "referral_codes", "reviews", "review_sources", "spaces", "space_posts", "notifications", "certificates", "edu_channels",
  "edu_cohorts", "google_connections", "products", "sales_orders", "invoices",
];

export const COPARTNER_TOOLS = [
  {
    name: "open_page",
    description: "Open a page, tool or tab of AUCTUM for the member (runs immediately). Use paths from the platform guide, e.g. /app/biz?tier=shop&tool=customer-feed&tab=automations or /app/learn?module=D2.",
    input_schema: obj({ path: str("App path starting with /"), label: str("Short name of what you are opening, shown on the button") }, ["path", "label"]),
  },
  {
    name: "get_my_account",
    description: "Read the member's account: persona, display and business name, active plans and every feature they hold, whether they are signed in.",
    input_schema: obj({}),
  },
  {
    name: "read_my_records",
    description: `Read the member's own rows from one table (row-level rules return only what they may see). Tables: ${READ_TABLES.join(", ")}.`,
    input_schema: obj({
      table: { type: "string", enum: READ_TABLES },
      limit: num("Rows to return, 1–100 (default 25), newest first where the table has created_at"),
      match: { type: "object", description: "Optional equality filters, e.g. {\"status\": \"draft\"}", additionalProperties: { type: ["string", "number", "boolean"] } },
    }, ["table"]),
  },
  {
    name: "get_learning_status",
    description: "Read the member's Learn readiness: credentials held and their state, actions blocked or warned and the shortest lesson path, completed lessons.",
    input_schema: obj({ locale: str("Locale code for the sentences, e.g. en or vi (default en)") }),
  },
  {
    name: "create_campaign",
    description: "Create an email campaign draft (Shop Business). Optionally schedule it with send_at; the scheduler sends it then. Sending now stays the member's button in Email Campaigns. Merge tags: {{ .Subscriber.name }} and {{ .Subscriber.attribs.<key> }} (e.g. favorite, visits, spend).",
    input_schema: obj({
      name: str("Internal name"), subject: str("Subject line"), body: str("Plain-text body (links are tracked automatically)"),
      segment: { type: "string", enum: ["confirmed", "rfm:champions", "rfm:loyal", "rfm:at_risk", "rfm:new"], description: "Audience: all confirmed subscribers (default) or an RFM segment. Unconfirmed subscribers are never mailed." },
      send_at: str("Optional ISO 8601 date-time to schedule the send"),
    }, ["name", "subject", "body"]),
  },
  {
    name: "create_automation",
    description: "Create a shop email automation (Shop Business). Trigger and steps as in the platform guide; reference existing campaign ids in send steps (create the campaign first). Starts paused unless active is true.",
    input_schema: obj({
      name: str("Automation name"),
      trigger: { type: "string", enum: ["subscribed", "first_visit", "lapsed_30d"] },
      steps: {
        type: "array", minItems: 1, maxItems: 20,
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["wait", "condition", "points", "send"] },
            days: num("wait: days"), field: { type: "string", enum: ["visits", "spend", "points", "opened"] },
            op: { type: "string", enum: [">=", "<"] }, value: num("condition: threshold"), delta: num("points: change"),
            campaign_id: str("send: campaign id"),
          },
          required: ["kind"], additionalProperties: false,
        },
      },
      active: { type: "boolean", description: "Start running immediately (default false)" },
    }, ["name", "trigger", "steps"]),
  },
  {
    name: "set_automation_active",
    description: "Turn one of the member's automations on or off.",
    input_schema: obj({ automation_id: str("Automation id"), active: { type: "boolean" } }, ["automation_id", "active"]),
  },
  {
    name: "add_subscriber",
    description: "Add a subscriber to the shop's list (Shop Business). They start unconfirmed and receive a confirmation email; they are only mailed after confirming.",
    input_schema: obj({ email: str("Email"), name: str("Name"), favorite: str("Optional favourite drink") }, ["email", "name"]),
  },
  {
    name: "create_crm_contact",
    description: "Add a CRM contact (Shop Business). A phone or an email is required; custom fields must already be defined.",
    input_schema: obj({
      name: str("Contact or business name"), phone: str("Phone"), email: str("Email"), company: str("Company"),
      stage: { type: "string", enum: ["first_visit", "regular", "advocate", "wholesale_lead"] },
      attribs: { type: "object", description: "Custom field values keyed by field key", additionalProperties: true },
    }, ["name"]),
  },
  {
    name: "create_crm_task",
    description: "Create a CRM follow-up task with a due time and optional reminder (Shop Business). Reminders arrive as notifications.",
    input_schema: obj({ title: str("Task"), due_at: str("ISO 8601 due date-time"), remind_hours_before: num("Hours before due to remind (omit for none)"), contact_id: str("Optional CRM contact id") }, ["title", "due_at"]),
  },
  {
    name: "draft_crm_quote",
    description: "Draft a wholesale quote for a CRM contact; the server prices it from the menu and the chosen price list. Lines use menu_item_id + qty, or name + unit_price + qty for custom lines.",
    input_schema: obj({
      contact_id: str("CRM contact id"),
      lines: { type: "array", minItems: 1, maxItems: 50, items: { type: "object", properties: { menu_item_id: str("Menu item id"), name: str("Custom line name"), unit_price: num("Custom line price"), qty: num("Quantity") }, required: ["qty"], additionalProperties: false } },
      price_list_id: str("Optional price list id"), notes: str("Optional terms"), valid_days: num("Validity in days (default 14)"),
    }, ["contact_id", "lines"]),
  },
  {
    name: "create_price_list",
    description: "Create a price list for a customer group (roaster catalog or shop CRM plan): a discount from list price above a minimum quantity.",
    input_schema: obj({ name: str("List name"), customer_group: str("Group, e.g. wholesale cafés"), discount_pct: num("0–60"), min_kg: num("Minimum kg/units") }, ["name", "customer_group", "discount_pct"]),
  },
  {
    name: "create_order_cycle",
    description: "Schedule a cooperative-purchase order cycle (Roaster Pro): a buying window over one or more listings with an optional coordinator fee.",
    input_schema: obj({
      name: str("Cycle name"), listing_ids: { type: "array", items: { type: "string" }, minItems: 1 },
      opens_at: str("ISO 8601 open"), closes_at: str("ISO 8601 close"), fee_pct: num("0–20"), fee_flat_usd: num("Flat fee per member"),
      coordinator_label: str("Coordinator name shown to members"),
    }, ["name", "listing_ids", "opens_at", "closes_at"]),
  },
  {
    name: "log_farm_record",
    description: "Add a farm record (farmOS-style log) for the member's farm: input, observation, activity or maintenance.",
    input_schema: obj({
      log_type: { type: "string", enum: ["input", "observation", "activity", "maintenance"] }, name: str("What happened"),
      quantity: num("Optional amount"), unit: str("Optional unit"), notes: str("Optional notes"), plot_id: str("Optional plot id"),
      status: { type: "string", enum: ["done", "pending"] },
    }, ["log_type", "name"]),
  },
  {
    name: "post_to_space",
    description: "Post to a Feed space the member belongs to.",
    input_schema: obj({ space_id: str("Space id"), body: str("Post text (1–2,000 characters)") }, ["space_id", "body"]),
  },
  {
    name: "create_product",
    description: "Create a product the member sells (farmer: cherry, parchment, green_lot, service; roaster: roasted, green_lot, merch, equipment, service; shop: retail, roasted, merch, equipment, service). Coffee kinds go live only on a lot with a verified badge; otherwise save as a draft.",
    input_schema: obj({
      kind: { type: "string", enum: ["cherry", "parchment", "green_lot", "roasted", "retail", "merch", "equipment", "service"] },
      name: str("Product name"), price: num("Price per unit"), unit: { type: "string", enum: ["kg", "lb", "bag", "box", "each", "hour"] },
      currency: str("ISO currency, default USD"), description: str("Description (markdown, no HTML)"), stock_qty: num("Stock on hand (omit if not tracked)"),
      min_order_qty: num("Minimum order (default 1)"), lot_id: str("Lot id (coffee)"), publish: { type: "boolean", description: "Publish now (default false = draft)" },
    }, ["kind", "name", "price", "unit"]),
  },
  {
    name: "update_order_status",
    description: "Move one of the member's sales orders along: confirmed (takes stock), shipped, delivered, completed, or cancelled. The customer is emailed with the note.",
    input_schema: obj({ order_id: str("Sales order id"), status: { type: "string", enum: ["confirmed", "shipped", "delivered", "completed", "cancelled"] }, note: str("Note for the customer (tracking number, pickup time…)") }, ["order_id", "status"]),
  },
  {
    name: "issue_invoice",
    description: "Issue a numbered invoice for one of the member's sales orders and email it to the customer (payment is offline; the member marks it paid).",
    input_schema: obj({ order_id: str("Sales order id"), due_days: num("Days until due (default 14)"), notes: str("Payment instructions or terms") }, ["order_id"]),
  },
  {
    name: "save_learning_channel",
    description: "Create or update a co-op learning channel: an ordered set of Learn tracks with an announcement, shared at /app/learn?channel=<slug>.",
    input_schema: obj({
      slug: str("Link name, lowercase letters, digits, hyphens"), name: str("Channel title"), announcement: str("Markdown announcement (no HTML)"),
      course_ids: { type: "array", items: { type: "string" }, minItems: 1 }, locale: str("Locale, default vi"), published: { type: "boolean" },
    }, ["slug", "name", "course_ids"]),
  },
];
