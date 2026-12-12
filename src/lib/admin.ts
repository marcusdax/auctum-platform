/**
 * Admin console helpers (/app/admin). Pure, testable. The server is the authority: every admin RPC in
 * supabase/migrations/20261129000000_admin_console.sql checks is_platform_admin() and writes admin_audit;
 * nothing here grants access — it only shapes input and refuses obviously bad payloads before the round-trip.
 */
export const ADMIN_SECTIONS = [
  ["settings", "Platform settings"],
  ["curriculum", "Curriculum maker"],
  ["partners", "Partner program"],
  ["circles", "Circles"],
  ["affiliates", "Affiliates & directory"],
  ["plans", "Plans & features"],
  ["moderation", "Moderation"],
  ["users", "Users & roles"],
  ["patrons", "Patron applications"],
  ["health", "Platform health"],
  ["demo", "Demo data"],
  ["risk_review", "Deforestation risk review"],
] as const;

/** Typed confirmation required by admin_purge_demo (must match the SQL). */
export const PURGE_DEMO_CONFIRM = "DELETE DEMO DATA";
export type AdminSection = (typeof ADMIN_SECTIONS)[number][0];

export function sectionFrom(raw: string | null): AdminSection {
  return (ADMIN_SECTIONS.find(([id]) => id === raw)?.[0] ?? "settings") as AdminSection;
}

export const MODERATION_QUEUES = [
  ["listings", "Market listings"],
  ["feed_posts", "Feed posts"],
  ["qc_checks", "Flagged QC checks"],
] as const;
export type ModerationQueue = (typeof MODERATION_QUEUES)[number][0];

export const TRACKS = ["A", "B", "C", "D", "E", "F", "G"] as const;

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

export function validSlug(s: string): boolean {
  return /^[a-z0-9][a-z0-9-]{2,60}$/.test(s);
}

export function validFeature(f: string): boolean {
  return /^[a-z0-9_-]+:[a-z0-9_:-]+$/.test(f);
}

export interface CheckOption { id: string; text: string }
export interface CheckItem { prompt: string; options: CheckOption[]; correct: string }

/** Problems with a knowledge check draft, in the order a human would fix them. Empty = ready to save. */
export function checkProblems(items: CheckItem[]): string[] {
  const out: string[] = [];
  if (!items.length) out.push("Add at least one question.");
  items.forEach((it, i) => {
    const n = i + 1;
    if (!it.prompt.trim()) out.push(`Question ${n} needs a prompt.`);
    const opts = it.options.filter((o) => o.text.trim());
    if (opts.length < 2) out.push(`Question ${n} needs two or more options.`);
    if (!opts.some((o) => o.id === it.correct)) out.push(`Question ${n} needs a correct option.`);
  });
  return out;
}

/** Drop blank options and re-letter them a, b, c… keeping the correct answer pointing at the same text. */
export function normalizeCheck(items: CheckItem[]): CheckItem[] {
  return items.map((it) => {
    const kept = it.options.filter((o) => o.text.trim());
    const options = kept.map((o, i) => ({ id: String.fromCharCode(97 + i), text: o.text.trim() }));
    const idx = kept.findIndex((o) => o.id === it.correct);
    return { prompt: it.prompt.trim(), options, correct: idx >= 0 ? options[idx].id : "" };
  });
}

/** Dollars typed in a form → cents, or null for blank. Throws on nonsense so the form can say so. */
export function dollarsToCents(v: string): number | null {
  const t = v.trim().replace(/^\$/, "");
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new Error(`"${v}" is not an amount`);
  return Math.round(Number(t) * 100);
}

export function rate(num: number, den: number): string {
  return den > 0 ? `${Math.round((num / den) * 1000) / 10}%` : "—";
}

/** Credentials an admin may grant by hand. LADDER_PROVEN and LADDER_PARTNER are derived from a farmer's lots and cannot be (the SQL refuses them). */
export const GRANTABLE_CREDENTIALS = [
  ["FERMENT_OPERATOR", "Fermentation Operator (Track G) — a farmer becomes Qualified"],
  ["CUPPER_TIER_2", "Cupper Tier 2 (Track A)"],
  ["CUPPER_TIER_1", "Cupper Tier 1 (Q-Grader license, external)"],
  ["CUPPER_PANEL", "Cupper Panel seat (De Novo panels)"],
  ["BUYER_LITERATE", "Buyer Literate (Track F, advisory)"],
  ["PRODUCER_ONBOARDED", "Producer Onboarded (Track D)"],
  ["SAMPLE_CUSTODY", "Sample Custody (Track B)"],
  ["EXCEPTION_ADJUDICATOR", "Exception Adjudicator (Track C)"],
  ["DOC_OPERATOR", "Document Intake Operator (Track E)"],
  ["RISK_REVIEWER", "Risk Reviewer (deforestation screening — docs/eudr-compliance-concept.md §3)"],
] as const;

/** The grant and revoke RPCs refuse a reason shorter than this; the form checks first. */
export const CREDENTIAL_REASON_MIN = 10;
export const credentialReasonOk = (reason: string) => reason.trim().length >= CREDENTIAL_REASON_MIN;
