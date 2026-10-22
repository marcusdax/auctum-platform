/**
 * OSS registry wiring — the adopted open-source stack, credited where used.
 *
 * The registry lives in the Supabase `integrations` table
 * (slug, repo, url, stars, license, stack, personas[], primitive,
 *  pairing_stack, integration_idea, risk, tool_slugs[]).
 * Every read degrades gracefully to the bundled fallback below —
 * the same law as src/lib/supabase.ts.
 *
 * `OssCredit` is quiet furniture, never a banner: a hairline-top mono
 * 10–11px caption naming the *pattern* we adopted — not link furniture.
 * No outbound anchors; the license chip stays as a static ledger mark.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface Integration {
  slug: string;
  /** "owner/name" on GitHub */
  repo: string;
  url?: string;
  stars: number | string;
  license: string;
  stack?: string;
  personas?: string[];
  primitive?: string;
  pairing_stack?: string;
  integration_idea?: string;
  risk?: string;
  /** DeskTool slugs this repo powers */
  tool_slugs: string[];
}

/* ------------------------------------------------------------------ */
/* Bundled fallback — the adopted registry (github-repo-brief.md)      */
/* ------------------------------------------------------------------ */

export const FALLBACK_INTEGRATIONS: Integration[] = [
  {"slug": "mercur", "repo": "mercurjs/mercur", "stars": 1863, "license": "MIT", "stack": "TypeScript (Medusa)", "personas": ["farmer", "roaster", "shop"], "primitive": "biz", "pairing_stack": "market", "integration_idea": "Multi-vendor marketplace pattern: every member is a vendor with their own products, orders and storefront on one shared market (vendor panel → products → Market and Feed).", "risk": "MIT — reimplemented natively on Supabase; no Medusa server to run.", "tool_slugs": ["farm-products", "roaster-products", "online-store"]},
  {"slug": "invoiceninja", "repo": "invoiceninja/invoiceninja", "stars": 10311, "license": "Elastic-2.0 (source-available)", "stack": "PHP (Laravel)", "personas": ["farmer", "roaster", "shop"], "primitive": "biz", "pairing_stack": "biz", "integration_idea": "Order to numbered invoice to recorded payment, with client emails at each step.", "risk": "Source-available licence — pattern only, no code copied.", "tool_slugs": ["farm-orders", "sales-orders", "online-store"]},
  {"slug": "crater", "repo": "crater-invoice-inc/crater", "stars": 8352, "license": "AGPL-3.0", "stack": "PHP (Laravel) + Vue", "personas": ["farmer", "roaster", "shop"], "primitive": "biz", "pairing_stack": "biz", "integration_idea": "Small-business invoicing: per-seller numbering, due dates, offline payment methods, printable invoices.", "risk": "AGPL — reimplemented natively.", "tool_slugs": ["farm-orders", "sales-orders"]},
  {"slug": "inventree", "repo": "inventree/InvenTree", "stars": 7743, "license": "MIT", "stack": "Python (Django)", "personas": ["shop", "roaster"], "primitive": "biz", "pairing_stack": "biz", "integration_idea": "Supplier parts and purchase history: who you buy from, what and how often — reorder at today's prices.", "risk": "MIT — pattern reimplemented.", "tool_slugs": ["vendors"]},
  {"slug": "chatwoot", "repo": "chatwoot/chatwoot", "stars": 38089, "license": "MIT (core)", "stack": "Ruby on Rails + Vue", "personas": ["farmer", "roaster", "shop"], "primitive": "feed", "pairing_stack": "biz", "integration_idea": "Conversation-to-contact capture: a message from a Feed post or product becomes a lead in the seller's CRM, with a notification.", "risk": "MIT core — pattern only.", "tool_slugs": ["buyers-crm", "roaster-customer-feed", "customer-feed"]},
  {"slug": "spree", "repo": "spree/spree", "stars": 15771, "license": "BSD-3-Clause", "stack": "Ruby on Rails", "personas": ["shop", "roaster"], "primitive": "market", "pairing_stack": "market", "integration_idea": "B2B and wholesale conventions: minimum order quantities, one order per seller, buyer account with order and invoice history.", "risk": "BSD — pattern only.", "tool_slugs": ["online-store", "roaster-products"]},
  {
    slug: "farmos",
    repo: "farmOS/farmOS",
    stars: 1400,
    license: "GPL-2.0",
    stack: "PHP (Drupal), Field Kit mobile",
    personas: ["farmer"],
    primitive: "Biz, Trust",
    pairing_stack: "ODK Collect → farmOS → Trillian",
    integration_idea:
      "Farm-side record core: plot geolocation, harvest & fermentation logs, hash-anchored into the verification ledger per lot.",
    risk: "GPL-2 — fine for SaaS; Drupal stack is heavier ops.",
    tool_slugs: ["harvest-log", "agronomy-scorecard", "plot-map"],
  },
  {
    slug: "odk-collect",
    repo: "getodk/collect",
    stars: 800,
    license: "Apache-2.0",
    stack: "Kotlin (Android)",
    personas: ["farmer"],
    primitive: "Trust, Biz",
    pairing_stack: "ODK Collect → farmOS → Trillian",
    integration_idea:
      "Offline-first form capture for cherry deliveries, fermentation parameters, and income-floor payments.",
    risk: "Android-only; forms need XLSForm authoring.",
    tool_slugs: ["harvest-log", "income-guarantee-tracker"],
  },
  {
    slug: "kolibri",
    repo: "learningequality/kolibri",
    stars: 1200,
    license: "MIT",
    stack: "Python/Django, offline sync",
    personas: ["farmer"],
    primitive: "Learn",
    pairing_stack: "Kolibri + Frappe LMS",
    integration_idea:
      "Offline-first LMS: agronomy/fermentation curricula sync when connectivity returns; content channels per origin.",
    risk: "Very low — MIT, mature non-profit steward.",
    tool_slugs: ["learn-catalog"],
  },
  {
    slug: "frappe-lms",
    repo: "frappe/lms",
    stars: 3300,
    license: "AGPL-3.0",
    stack: "Frappe/Vue",
    personas: ["farmer", "roaster"],
    primitive: "Learn",
    pairing_stack: "Kolibri + Frappe LMS",
    integration_idea:
      "Online-first courses, quizzes, certifications — credentials that become Trust badges.",
    risk: "AGPL; assumes the Frappe stack.",
    tool_slugs: ["learn-catalog"],
  },
  {
    slug: "trillian",
    repo: "google/trillian",
    stars: 3800,
    license: "Apache-2.0",
    stack: "Go",
    personas: ["farmer", "roaster", "shop", "consumer"],
    primitive: "Trust",
    pairing_stack: "farmOS → Trillian → QR pages",
    integration_idea:
      "Append-only Merkle log of cupping scores, lot transfers, review attestations, and price-benchmark snapshots; inclusion proofs without trusting the DB.",
    risk: "Infrastructure, not an app — real engineering needed.",
    tool_slugs: ["price-benchmark", "counterparty-score"],
  },
  {
    slug: "artisan",
    repo: "artisan-roaster-scope/artisan",
    stars: 1200,
    license: "AGPL-3.0",
    stack: "Python/PyQt (desktop)",
    personas: ["roaster"],
    primitive: "Biz, Trust",
    pairing_stack: "Artisan + Brewtarget",
    integration_idea:
      "Roast-curve capture + recipe versioning: .alog profiles as versioned roast recipes; roast-log hashes into the Trust ledger.",
    risk: "AGPL desktop app — integrate via file format, not linking.",
    tool_slugs: ["recipe-versioning"],
  },
  {
    slug: "brewtarget",
    repo: "Brewtarget/brewtarget",
    stars: 360,
    license: "GPL-3.0",
    stack: "C++/Qt",
    personas: ["roaster"],
    primitive: "Biz",
    pairing_stack: "Artisan + Brewtarget",
    integration_idea:
      "Recipe versioning/comparison engine — the pattern for distiller/fermentation recipe lineage.",
    risk: "Beer-centric domain model; desktop Qt app.",
    tool_slugs: ["recipe-versioning"],
  },
  {
    slug: "medusa",
    repo: "medusajs/medusa",
    stars: 36800,
    license: "MIT",
    stack: "TypeScript/Node headless commerce",
    personas: ["roaster", "shop"],
    primitive: "Market, Biz",
    pairing_stack: "Medusa + ERPNext",
    integration_idea:
      "B2B marketplace backbone: catalogs, custom-lot offers, order-pipeline states, draft orders for group buys.",
    risk: "Core MIT but the repo carries enterprise-licensed directories.",
    tool_slugs: ["order-pipeline", "curated-lots"],
  },
  {
    slug: "erpnext",
    repo: "frappe/erpnext",
    stars: 40300,
    license: "GPL-3.0",
    stack: "Python/Frappe, Vue",
    personas: ["roaster"],
    primitive: "Biz, Market",
    pairing_stack: "Medusa + ERPNext",
    integration_idea:
      "Roaster back-office: batch/lot traceability, cupping-intake quality inspection, supplier portal + RFQ for group purchasing.",
    risk: "GPL-3; heavy framework — customization is Frappe lock-in.",
    tool_slugs: ["order-pipeline", "lot-verify"],
  },
  {
    slug: "open-food-network",
    repo: "openfoodfoundation/openfoodnetwork",
    stars: 1300,
    license: "AGPL-3.0",
    stack: "Ruby on Rails",
    personas: ["farmer", "roaster", "shop"],
    primitive: "Market",
    pairing_stack: "Open Food Network + Foodsoft",
    integration_idea:
      "Farm-gate marketplace: order cycles map to cherry bulk-buy windows; per-producer shopfronts become farm storefronts.",
    risk: "AGPL — fine if isolated as a service; Rails monolith.",
    tool_slugs: ["cooperative-purchase"],
  },
  {
    slug: "foodsoft",
    repo: "foodcoops/foodsoft",
    stars: 360,
    license: "AGPL-3.0",
    stack: "Ruby on Rails",
    personas: ["farmer", "roaster"],
    primitive: "Market",
    pairing_stack: "Open Food Network + Foodsoft",
    integration_idea:
      "The group-buy primitive: member ordering against shared catalogs, order-cycle aggregation, shared-ledger accounting.",
    risk: "Small community, steady and in production across EU food co-ops.",
    tool_slugs: ["cooperative-purchase"],
  },
  {
    slug: "odoo",
    repo: "odoo/odoo",
    stars: 55000,
    license: "LGPL-3.0",
    stack: "Python/JS (Community)",
    personas: ["shop"],
    primitive: "Biz",
    pairing_stack: "Odoo or OSPOS",
    integration_idea:
      "POS + inventory + margin dashboards: per-SKU margins, stock moves, supplier management, QR-story sync into the till.",
    risk: "LGPL module-safe; some features paywalled in Enterprise.",
    tool_slugs: ["pos-integration", "margin-dashboard", "menu-engineering", "procurement-ledger"],
  },
  {
    slug: "ospos",
    repo: "opensourcepos/opensourcepos",
    stars: 4400,
    license: "MIT",
    stack: "PHP (CodeIgniter)",
    personas: ["shop"],
    primitive: "Biz",
    pairing_stack: "Odoo or OSPOS",
    integration_idea:
      "Lightweight POS for small cafés: sales, inventory, reports — lot-story QR links on receipts and menu items.",
    risk: "MIT — zero license risk; smaller feature set than Odoo.",
    tool_slugs: ["pos-integration", "loyalty"],
  },
  {
    slug: "open-food-facts",
    repo: "openfoodfacts/openfoodfacts-server",
    stars: 1200,
    license: "AGPL-3.0",
    stack: "Perl/JS, MongoDB (data ODbL)",
    personas: ["consumer", "shop"],
    primitive: "Trust, Feed",
    pairing_stack: "Trillian → Open-Food-Facts-style QR pages",
    integration_idea:
      "Scan-to-story reference: barcode/QR → per-SKU page pattern, taxonomies, consumer-facing provenance UX.",
    risk: "Model, don't embed — Perl codebase; data under ODbL share-alike.",
    tool_slugs: ["qr-generator", "seo-pages", "schema-export", "scan-to-story"],
  },
  {
    slug: "humhub",
    repo: "humhub/humhub",
    stars: 6800,
    license: "AGPL-3.0",
    stack: "PHP (Yii)",
    personas: ["consumer", "farmer", "roaster", "shop"],
    primitive: "Feed",
    pairing_stack: "HumHub + ledger-generated stories",
    integration_idea:
      "Community layer: spaces per farm/roaster, follow mechanics, post streams — follow-your-farmer without building a social network.",
    risk: "Dual license (AGPL or commercial); PHP monolith.",
    tool_slugs: ["customer-feed", "follow-graph"],
  },
];

/* ------------------------------------------------------------------ */
/* Typed fetcher — graceful fallback, same law as lib/supabase.ts      */
/* ------------------------------------------------------------------ */

export async function fetchIntegrations(): Promise<Integration[]> {
  try {
    const { data, error } = await supabase.from("integrations").select("*");
    if (error || !data || data.length === 0) return FALLBACK_INTEGRATIONS;
    return data as Integration[];
  } catch {
    return FALLBACK_INTEGRATIONS;
  }
}

/** Live registry with bundled fallback — pages never break. */
export function useIntegrations(): Integration[] {
  const [rows, setRows] = useState<Integration[]>(FALLBACK_INTEGRATIONS);
  useEffect(() => {
    let alive = true;
    fetchIntegrations().then((r) => {
      if (alive && r.length) setRows(r);
    });
    return () => {
      alive = false;
    };
  }, []);
  return rows;
}

/** Lookup: which repos power a given tool slug. */
export function integrationsForTool(toolSlug: string, integrations: Integration[]): Integration[] {
  return integrations.filter((i) => Array.isArray(i.tool_slugs) && i.tool_slugs.includes(toolSlug));
}

/* ------------------------------------------------------------------ */
/* Display helpers                                                     */
/* ------------------------------------------------------------------ */

const DISPLAY_NAME: Record<string, string> = {
  "mercurjs/mercur": "MERCUR",
  "invoiceninja/invoiceninja": "INVOICE NINJA",
  "crater-invoice-inc/crater": "CRATER",
  "inventree/InvenTree": "INVENTREE",
  "chatwoot/chatwoot": "CHATWOOT",
  "spree/spree": "SPREE",
  "farmOS/farmOS": "FARMOS",
  "getodk/collect": "ODK COLLECT",
  "learningequality/kolibri": "KOLIBRI",
  "frappe/lms": "FRAPPE LMS",
  "google/trillian": "TRILLIAN",
  "artisan-roaster-scope/artisan": "ARTISAN",
  "Brewtarget/brewtarget": "BREWTARGET",
  "medusajs/medusa": "MEDUSA",
  "frappe/erpnext": "ERPNEXT",
  "openfoodfoundation/openfoodnetwork": "OPEN FOOD NETWORK",
  "foodcoops/foodsoft": "FOODSOFT",
  "odoo/odoo": "ODOO",
  "opensourcepos/opensourcepos": "OSPOS",
  "openfoodfacts/openfoodfacts-server": "OPEN FOOD FACTS",
  "humhub/humhub": "HUMHUB",
};

function displayName(i: Integration): string {
  return DISPLAY_NAME[i.repo] ?? (i.repo.split("/")[1] ?? i.repo).toUpperCase();
}

/** License chip color: MIT/Apache green, GPL/LGPL sage, AGPL amber. */
function licenseColor(license: string): string {
  const l = license.toUpperCase();
  if (l.includes("AGPL")) return "var(--status-review)";
  if (l.includes("MIT") || l.includes("APACHE") || l.includes("BSD")) return "var(--status-verified)";
  if (l.includes("GPL") || l.includes("LGPL")) return "var(--sage)";
  return "var(--slate)";
}

function formatStars(stars: number | string): string {
  if (typeof stars === "string") return stars.toUpperCase();
  if (stars >= 1000) {
    const k = stars / 1000;
    return `${k >= 10 ? Math.round(k) : k.toFixed(1)}K`;
  }
  return String(stars);
}

/* ------------------------------------------------------------------ */
/* OssCredit — pattern caption, never a link                           */
/* ------------------------------------------------------------------ */

/** The pattern each adopted repo contributes, implemented natively here. */
const PATTERN_BY_REPO: Record<string, string> = {
  "mercurjs/mercur": "PATTERN — MULTI-VENDOR STOREFRONTS",
  "invoiceninja/invoiceninja": "PATTERN — ORDER → INVOICE → PAYMENT",
  "crater-invoice-inc/crater": "PATTERN — ORDER → INVOICE → PAYMENT",
  "inventree/InvenTree": "PATTERN — SUPPLIERS & REORDERS",
  "chatwoot/chatwoot": "PATTERN — CONVERSATION → LEAD",
  "spree/spree": "PATTERN — MULTI-VENDOR STOREFRONTS",
  "farmOS/farmOS": "PATTERN — FIELD-CAPTURE LEDGER",
  "getodk/collect": "PATTERN — FIELD-CAPTURE LEDGER",
  "learningequality/kolibri": "PATTERN — OFFLINE-FIRST LEARNING",
  "frappe/lms": "PATTERN — OFFLINE-FIRST LEARNING",
  "google/trillian": "PATTERN — MERKLE-ANCHORED LEDGER",
  "artisan-roaster-scope/artisan": "PATTERN — ROAST-CURVE VERSIONING",
  "Brewtarget/brewtarget": "PATTERN — ROAST-CURVE VERSIONING",
  "medusajs/medusa": "PATTERN — ORDER-CYCLE AGGREGATION",
  "frappe/erpnext": "PATTERN — ORDER-CYCLE AGGREGATION",
  "openfoodfoundation/openfoodnetwork": "PATTERN — ORDER-CYCLE AGGREGATION",
  "foodcoops/foodsoft": "PATTERN — ORDER-CYCLE AGGREGATION",
  "odoo/odoo": "PATTERN — POS & MARGIN OPS",
  "opensourcepos/opensourcepos": "PATTERN — POS & MARGIN OPS",
  "openfoodfacts/openfoodfacts-server": "PATTERN — PER-SKU PROVENANCE PAGE",
  "humhub/humhub": "PATTERN — COMMUNITY SPACES",
};

function patternCaption(i: Integration): string {
  return PATTERN_BY_REPO[i.repo] ?? "PATTERN — ADOPTED, IMPLEMENTED NATIVELY";
}

/**
 * Hairline-top mono caption: PATTERN — COMMUNITY SPACES · HUMHUB · AGPL-3.0.
 * Non-link furniture: no outbound anchors; the license chip is a static
 * ledger mark colored by family (MIT/Apache green, GPL sage, AGPL amber).
 */
export function OssCredit({ integration, className = "" }: { integration: Integration; className?: string }) {
  const chip = licenseColor(integration.license);
  return (
    <p
      className={`border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate ${className}`}
    >
      {patternCaption(integration)} · {displayName(integration)}{" "}
      <span
        className="inline-block border px-1 py-px align-middle text-[9px] font-medium leading-tight"
        style={{ borderColor: chip, color: chip }}
      >
        {integration.license.toUpperCase()}
      </span>{" "}
      · ★{formatStars(integration.stars)} — IMPLEMENTED NATIVELY
    </p>
  );
}

/**
 * Convenience: render credits for every repo mapped to a tool slug.
 * Renders nothing when the tool has no mapping. `repos` narrows to
 * specific repos (e.g. Kolibri only on offline surfaces).
 */
export function OssCreditForTool({
  toolSlug,
  repos,
  className = "",
}: {
  toolSlug: string;
  repos?: string[];
  className?: string;
}) {
  const integrations = useIntegrations();
  const matched = integrationsForTool(toolSlug, integrations).filter(
    (i) => !repos || repos.includes(i.repo)
  );
  if (matched.length === 0) return null;
  return (
    <div className={className}>
      {matched.map((i) => (
        <OssCredit key={i.repo} integration={i} />
      ))}
    </div>
  );
}
