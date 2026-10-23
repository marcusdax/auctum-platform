/**
 * Open Stack page — data module.
 * Reads the Supabase `integrations` table; degrades gracefully to the
 * bundled fallback (all 15 ranked repos from the repo-scout brief) so
 * the page never breaks.
 */
import { supabase } from "@/lib/supabase";

export type StackId = "trust" | "market" | "biz" | "learn" | "feed";

export type Persona = "Farmers" | "Roasters" | "Shops" | "Consumers" | "All";

export interface Integration {
  slug: string;
  rank: number;
  repo: string;
  url: string;
  stars: string;
  license: string;
  stack: string;
  personas: Persona[];
  primitive: string;
  pairing_stack: StackId;
  integration_idea: string;
  risk: string;
  tool_slugs: string[];
}

export const PERSONA_COLOR: Record<Persona, string> = {
  Farmers: "var(--c-farmer)",
  Roasters: "var(--c-roaster)",
  Shops: "var(--c-shop)",
  Consumers: "var(--c-consumer)",
  All: "var(--c-trust)",
};

export type LicenseTone = "verified" | "sage" | "amber";

/** License badge color law: MIT/Apache-2 = verified green; LGPL/GPL = sage; AGPL = amber. */
export function licenseTone(license: string): LicenseTone {
  const l = license.toLowerCase();
  if (l.startsWith("mit") || l.startsWith("apache")) return "verified";
  if (l.includes("agpl") || l.includes("odbl") || l.includes("dual")) return "amber";
  return "sage"; // GPL / LGPL
}

export const LICENSE_TONE_COLOR: Record<LicenseTone, string> = {
  verified: "var(--status-verified)",
  sage: "var(--sage)",
  amber: "var(--status-review)",
};

export const STACK_LABEL: Record<StackId, string> = {
  trust: "TRUST STACK",
  market: "MARKET STACK",
  biz: "BIZ STACK",
  learn: "LEARN STACK",
  feed: "FEED STACK",
};

/** Bundled fallback — the ranked top 15 from the repo-scout brief (2026-10). */
export const FALLBACK_INTEGRATIONS: Integration[] = [
  {
    slug: "farmos",
    rank: 1,
    repo: "farmOS/farmOS",
    url: "https://github.com/farmOS/farmOS",
    stars: "1.4k",
    license: "GPL-2.0",
    stack: "PHP (Drupal), Field Kit mobile",
    personas: ["Farmers"],
    primitive: "Biz, Trust",
    pairing_stack: "trust",
    integration_idea:
      "Fork as the farm-side record core: plot geolocation, harvest & fermentation logs, input tracking. Records hash-anchored into Auctum's verification ledger per lot; feeds EUDR-style geodata to roaster lot pages.",
    risk: "GPL-2 (fine for SaaS, careful with distributed forks); Drupal stack = heavier ops; very actively maintained.",
    tool_slugs: ["farm-records", "plot-geodata", "harvest-log"],
  },
  {
    slug: "kolibri",
    rank: 2,
    repo: "learningequality/kolibri",
    url: "https://github.com/learningequality/kolibri",
    stars: "1.2k",
    license: "MIT",
    stack: "Python/Django, offline sync",
    personas: ["Farmers"],
    primitive: "Learn",
    pairing_stack: "learn",
    integration_idea:
      'White-label the offline-first LMS as "Auctum Academy": agronomy/fermentation curricula sync when connectivity returns; content channels per origin/co-op.',
    risk: "Very low risk: MIT, mature non-profit steward, purpose-built for low-connectivity.",
    tool_slugs: ["auctum-academy", "offline-curricula"],
  },
  {
    slug: "odk-collect",
    rank: 3,
    repo: "getodk/collect",
    url: "https://github.com/getodk/collect",
    stars: "800",
    license: "Apache-2.0",
    stack: "Kotlin (Android)",
    personas: ["Farmers"],
    primitive: "Trust, Biz",
    pairing_stack: "trust",
    integration_idea:
      "Offline-first form capture for cherry deliveries, fermentation parameters (temp/Brix/pH), income-floor payments; submissions feed lot-quality records that later anchor Trust scores.",
    risk: "Apache-2, extremely active, proven at billions-of-datapoints scale in ag/NGO field work. Android-only; forms need authoring (ODK Build/XLSForm).",
    tool_slugs: ["field-capture", "fermentation-forms", "floor-payment-records"],
  },
  {
    slug: "medusa",
    rank: 4,
    repo: "medusajs/medusa",
    url: "https://github.com/medusajs/medusa",
    stars: "36.8k",
    license: "MIT",
    stack: "TypeScript/Node headless commerce",
    personas: ["Roasters", "Shops"],
    primitive: "Market, Biz",
    pairing_stack: "market",
    integration_idea:
      "Backbone for the B2B marketplace: roaster product catalogs, custom-lot offers, order pipeline states, draft orders for group-buys; B2B module gives per-account pricing.",
    risk: "Core MIT but repo contains enterprise-licensed directories — must isolate; fast-moving API churn.",
    tool_slugs: ["b2b-catalog", "order-pipeline", "draft-group-buys"],
  },
  {
    slug: "openfoodnetwork",
    rank: 5,
    repo: "openfoodfoundation/openfoodnetwork",
    url: "https://github.com/openfoodfoundation/openfoodnetwork",
    stars: "1.3k",
    license: "AGPL-3.0",
    stack: "Ruby on Rails",
    personas: ["Farmers", "Roasters", "Shops"],
    primitive: "Market",
    pairing_stack: "market",
    integration_idea:
      "Production-proven farm-gate marketplace: order cycles map directly to cherry bulk-buy windows and co-op aggregated sales; enterprise-per-producer shopfronts become farm storefronts.",
    risk: "AGPL (SaaS copyleft — fine if Auctum is open or isolates services); Rails monolith, smaller contributor pool.",
    tool_slugs: ["order-cycles", "farm-storefronts"],
  },
  {
    slug: "erpnext",
    rank: 6,
    repo: "frappe/erpnext",
    url: "https://github.com/frappe/erpnext",
    stars: "40.3k",
    license: "GPL-3.0",
    stack: "Python/Frappe, Vue",
    personas: ["Roasters"],
    primitive: "Biz, Market",
    pairing_stack: "market",
    integration_idea:
      "Roaster back-office: green-bean inventory with batch/lot traceability, quality-inspection doctypes for cupping intake, supplier portal + RFQ flow adaptable to cooperative/group purchasing, shipping visibility.",
    risk: "GPL-3 (ok for internal/SaaS); heavy framework, customization = Frappe lock-in.",
    tool_slugs: ["green-bean-inventory", "cupping-intake", "supplier-rfq"],
  },
  {
    slug: "artisan",
    rank: 7,
    repo: "artisan-roaster-scope/artisan",
    url: "https://github.com/artisan-roaster-scope/artisan",
    stars: "1.2k",
    license: "AGPL-3.0",
    stack: "Python/PyQt (desktop)",
    personas: ["Roasters"],
    primitive: "Biz, Trust",
    pairing_stack: "trust",
    integration_idea:
      'Roast-curve capture + recipe versioning: import/parse Artisan .alog profiles as versioned "roast recipes" attached to lots; roast-log hashes written to the Trust ledger as processing evidence.',
    risk: "AGPL desktop app (integrate via file format/API, not linking); small core team; actively maintained.",
    tool_slugs: ["roast-recipes", "roast-log-anchoring"],
  },
  {
    slug: "trillian",
    rank: 8,
    repo: "google/trillian",
    url: "https://github.com/google/trillian",
    stars: "3.8k",
    license: "Apache-2.0",
    stack: "Go",
    personas: ["All"],
    primitive: "Trust",
    pairing_stack: "trust",
    integration_idea:
      "The hash-chained reputation/verification ledger: append-only Merkle-log of cupping scores, lot transfers, review attestations, and price-benchmark snapshots; anyone can verify inclusion/consistency proofs without trusting Auctum's DB.",
    risk: "Infrastructure, not an app — real engineering needed; Apache-2, active.",
    tool_slugs: ["verification-ledger", "inclusion-proofs", "price-snapshots"],
  },
  {
    slug: "openfoodfacts",
    rank: 9,
    repo: "openfoodfacts/openfoodfacts-server",
    url: "https://github.com/openfoodfacts/openfoodfacts-server",
    stars: "1.2k",
    license: "AGPL-3.0 (data: ODbL)",
    stack: "Perl/JS, MongoDB",
    personas: ["Consumers", "Shops"],
    primitive: "Trust, Feed",
    pairing_stack: "trust",
    integration_idea:
      "Scan-to-story reference: barcode/QR → product page pattern, taxonomies, and consumer-facing provenance UX to model Auctum's per-SKU QR pages on; potential data exchange via their API.",
    risk: "Perl codebase (model, don't embed); data under ODbL share-alike.",
    tool_slugs: ["qr-scan-pages", "sku-provenance"],
  },
  {
    slug: "foodsoft",
    rank: 10,
    repo: "foodcoops/foodsoft",
    url: "https://github.com/foodcoops/foodsoft",
    stars: "360",
    license: "AGPL-3.0",
    stack: "Ruby on Rails",
    personas: ["Farmers", "Roasters"],
    primitive: "Market",
    pairing_stack: "market",
    integration_idea:
      "The group-buy primitive: member ordering against shared supplier catalogs, order-cycle aggregation, and shared-ledger accounting — directly reusable for cherry/input bulk-buys and roaster cooperative green-bean purchases.",
    risk: "Small community (steady, in production across EU food co-ops); AGPL.",
    tool_slugs: ["group-buy", "shared-ledger-accounting"],
  },
  {
    slug: "odoo",
    rank: 11,
    repo: "odoo/odoo",
    url: "https://github.com/odoo/odoo",
    stars: "55k",
    license: "LGPL-3.0 (Community)",
    stack: "Python/JS",
    personas: ["Shops"],
    primitive: "Biz",
    pairing_stack: "biz",
    integration_idea:
      "POS + inventory + margin dashboards for shops: community POS and inventory apps give per-SKU margins, stock moves, and supplier management; Odoo modules could sync Auctum SKUs/QR stories into the shop's till.",
    risk: "LGPL (module-safe); some features paywalled in Enterprise; huge and complex.",
    tool_slugs: ["shop-pos", "per-sku-margins"],
  },
  {
    slug: "ospos",
    rank: 12,
    repo: "opensourcepos/opensourcepos",
    url: "https://github.com/opensourcepos/opensourcepos",
    stars: "4.4k",
    license: "MIT",
    stack: "PHP (CodeIgniter)",
    personas: ["Shops"],
    primitive: "Biz",
    pairing_stack: "biz",
    integration_idea:
      "Lightweight alternative POS for small cafés: sales, inventory, reports; add an Auctum plugin that attaches lot-story QR links to receipts/menu items.",
    risk: "MIT = zero license risk; smaller feature set than Odoo; moderate cadence.",
    tool_slugs: ["cafe-pos", "receipt-qr-links"],
  },
  {
    slug: "humhub",
    rank: 13,
    repo: "humhub/humhub",
    url: "https://github.com/humhub/humhub",
    stars: "6.8k",
    license: "AGPL-3.0 / commercial dual",
    stack: "PHP (Yii)",
    personas: ["Consumers", "All"],
    primitive: "Feed",
    pairing_stack: "feed",
    integration_idea:
      'Consumer community layer: spaces per farm/roaster, follow mechanics, posts/streams — powers "follow your farmer" social feed without building a social network from scratch.',
    risk: "Dual license (AGPL or paid) — fine if Auctum stays open-source or buys license; PHP monolith.",
    tool_slugs: ["community-spaces", "follow-your-farmer"],
  },
  {
    slug: "frappe-lms",
    rank: 14,
    repo: "frappe/lms",
    url: "https://github.com/frappe/lms",
    stars: "3.3k",
    license: "AGPL-3.0",
    stack: "Frappe/Vue",
    personas: ["Farmers", "Roasters"],
    primitive: "Learn",
    pairing_stack: "learn",
    integration_idea:
      'Modern LMS alternative to Kolibri when online-first is acceptable: courses, quizzes, certifications (e.g., "fermentation quality" certificates that become Trust badges).',
    risk: "AGPL; assumes Frappe stack (pairs naturally if ERPNext adopted).",
    tool_slugs: ["certified-courses", "badge-credentials"],
  },
  {
    slug: "brewtarget",
    rank: 15,
    repo: "Brewtarget/brewtarget",
    url: "https://github.com/Brewtarget/brewtarget",
    stars: "360",
    license: "GPL-3.0",
    stack: "C++/Qt",
    personas: ["Roasters"],
    primitive: "Biz",
    pairing_stack: "biz",
    integration_idea:
      "Recipe versioning/comparison engine (brewing, but the model generalizes): ingredient DB, batch records, recipe diffs — pattern for distiller/fermentation recipe lineage.",
    risk: "Beer-centric domain model; desktop Qt app (pattern/fork, not embed).",
    tool_slugs: ["recipe-lineage", "batch-diffs"],
  },
];

/** Guarded fetch — returns the bundled fallback on error or empty rows. */
export async function fetchIntegrations(): Promise<Integration[]> {
  try {
    const { data, error } = await supabase
      .from("integrations")
      .select("*")
      .order("stars", { ascending: false });
    if (error || !data || data.length === 0) return FALLBACK_INTEGRATIONS;
    // the live table has no rank column: rank is the order by stars
    return (data as Omit<Integration, "rank">[]).map((r, i) => ({ ...r, rank: (r as Partial<Integration>).rank ?? i + 1 }) as Integration);
  } catch {
    return FALLBACK_INTEGRATIONS;
  }
}
