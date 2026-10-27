/**
 * Sales Funnel Phase 3 — Partner Directory and member affiliate links. Pure helpers; the database is the authority
 * (supabase/migrations/20261201000000_affiliate_directory.sql). AUCTUM never rewrites or tags a member's own links,
 * and every link says who earns. Creator affiliates reuse the partner program (?via=, approved partner terms).
 */
export type Persona = "farmer" | "roaster" | "shop" | "consumer" | "patron";

export interface AffiliateProgram {
  id: string; slug: string; name: string; category: string; personas: string[]; apply_url: string;
  auctum_ref_url: string | null; blurb: string; active: boolean; sort: number; checked_at: string | null;
}
export interface AffiliateLink {
  id: string; program_id: string | null; label: string; url: string; disclosure: string; public: boolean;
  status: "active" | "hidden"; hidden_reason: string | null; clicks: number; created_at: string;
}
export interface AffiliateSettings {
  auctum_earns_enabled: boolean; creator_partners_enabled: boolean; creator_requires_review: boolean;
  max_links_per_user: number; default_disclosure: string;
}

/** PLACEHOLDER defaults — mirror the seed row; the database row is authoritative. Marcus to confirm each. */
export const DEFAULT_AFFILIATE_SETTINGS: AffiliateSettings = {
  auctum_earns_enabled: false,
  creator_partners_enabled: false,
  creator_requires_review: true,
  max_links_per_user: 12,
  default_disclosure: "Affiliate link — I may earn a commission if you buy through it. AUCTUM earns nothing from it.",
};

/** Mirrors public.affiliate_url_ok(): full https URL with a real host, no spaces/angle brackets, ≤ 500 chars. */
export function affiliateUrlOk(raw: string): boolean {
  const u = raw.trim();
  return u.length <= 500 && /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[^\s<>"]*)?$/.test(u);
}

/** Programs relevant to a persona (farmers see all — none are persona-specific to them yet), active only, in sort order. */
export function programsFor(programs: AffiliateProgram[], persona: Persona): AffiliateProgram[] {
  return programs
    .filter((p) => p.active && (persona === "farmer" || p.personas.length === 0 || p.personas.includes(persona)))
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
}

/** Which link to show for a directory row, and who earns from it. AUCTUM's ref link only when the setting is on. */
export function directoryLink(p: AffiliateProgram, s: Pick<AffiliateSettings, "auctum_earns_enabled">): { href: string; whoEarns: string } {
  if (s.auctum_earns_enabled && p.auctum_ref_url) {
    return { href: p.auctum_ref_url, whoEarns: "AUCTUM referral link — AUCTUM may earn a fee if you sign up. You pay the same." };
  }
  return { href: p.apply_url, whoEarns: "Direct link — AUCTUM earns nothing. Apply to earn with your own audience." };
}

export function canAddLink(count: number, s: Pick<AffiliateSettings, "max_links_per_user">): boolean {
  return count < s.max_links_per_user;
}

/** The member's URL is stored and opened exactly as typed (trimmed) — never tagged. */
export function outboundHref(url: string): string {
  return url.trim();
}

/** Copy for the creator application state. */
export function creatorStatusLabel(app: { status: string } | null, code: string | null, enabled: boolean): string {
  if (code) return "Approved — your creator partner link uses the standard AUCTUM partner terms.";
  if (!app) return enabled ? "Not applied yet." : "Creator partner applications are not open yet.";
  if (app.status === "pending") return "Application received — an admin reviews it before your link is issued.";
  if (app.status === "rejected") return "Not approved this time.";
  return "Approved.";
}
