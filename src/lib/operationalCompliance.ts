/**
 * Pure operational compliance, insurance policy expiry, subprocessor register,
 * and release-gate readiness helpers (shared by Admin UI, /legal/*, and tests).
 */

export type PolicyCategory = "tech_eo_cyber" | "cgl" | "d_and_o" | "crime_fidelity" | "other";
export type PolicyHealth = "active" | "expiring" | "expired";

export interface CompliancePolicyRow {
  id: string;
  policy_type: PolicyCategory;
  carrier: string;
  policy_number: string;
  territory: string;
  coverage_limit_usd: number;
  effective_date: string | null;
  expires_on: string;
  coi_ref: string | null;
  notes: string | null;
  updated_at?: string;
}

export interface ComplianceAttestationRow {
  id: string;
  slug: string;
  jurisdiction: string;
  title: string;
  status: "pending" | "signed" | "expired";
  reviewer_name: string | null;
  valid_until: string | null;
  evidence_note: string | null;
  updated_at?: string;
}

export const POLICY_LABELS: Record<PolicyCategory, string> = {
  tech_eo_cyber: "Tech E&O + Cyber Liability",
  cgl: "Commercial General Liability (CGL)",
  d_and_o: "Directors & Officers (D&O)",
  crime_fidelity: "Crime / Social Engineering",
  other: "Other Coverage",
};

export const REQUIRED_ATTESTATION_SLUGS = [
  { slug: "us_tos_privacy", jurisdiction: "US", title: "US Terms of Service & CCPA/CPRA Privacy Review" },
  { slug: "eu_gdpr_sccs", jurisdiction: "EU/UK", title: "GDPR / UK GDPR Subprocessor DPAs & SCCs" },
  { slug: "eu_eudr_boundary", jurisdiction: "EU", title: "EUDR Software vs. Operator Liability Boundary" },
  { slug: "eu_ai_act_art12", jurisdiction: "EU", title: "EU AI Act Art. 12/14/50 Audit & Oversight Review" },
  { slug: "us_ofac_stripe_kyc", jurisdiction: "US/GLOBAL", title: "Stripe Connect Direct-Charge & OFAC/KYC Controls" },
  { slug: "origin_pdpd_consent", jurisdiction: "ORIGINS", title: "Origin Plain-Language Consent (Vietnam PDPD & Smallholder)" },
  { slug: "dr_backup_drill", jurisdiction: "GLOBAL", title: "Quarterly Backup Restore & 72h Breach Runbook Drill" },
  { slug: "us_ca_sb122_salt", jurisdiction: "US-CA", title: "California SB 122 / CDTFA Emergency Regs (1502.2, 1600-1600.3) Nexus & Taxability Signoff" },
  { slug: "us_ca_arl_ab2863", jurisdiction: "US-CA", title: "California Automatic Renewal Law (AB 2863) Consent, Notice & Click-to-Cancel Audit" },
  { slug: "us_ca_cppa_2027", jurisdiction: "US-CA", title: "California CPPA 2027 ADMT, Risk Assessment & Service Provider Cooperation Review" },
  { slug: "us_ca_warehouse_affiliate_nexus", jurisdiction: "US-CA", title: "California Warehouse Opt-In Track 2 Affiliate Nexus & Bailment Boundary Signoff" },
] as const;

export interface SubprocessorEntry {
  name: string;
  purpose: string;
  dataProcessed: string;
  region: string;
  dpaStatus: string;
}

export const SUBPROCESSORS: SubprocessorEntry[] = [
  {
    name: "Supabase, Inc.",
    purpose: "PostgreSQL database, Auth, Row-Level Security, Vault secrets, and Edge Functions",
    dataProcessed: "Account profiles, lot records, compliance attestations, audit logs",
    region: "United States / EU (SCCs)",
    dpaStatus: "Standard DPA + SCCs",
  },
  {
    name: "Cloudflare, Inc.",
    purpose: "Edge web hosting (auctum.coffee), Workers runtime, DDoS protection, optional Stream video",
    dataProcessed: "HTTP request metadata, static assets, uploaded media",
    region: "Global Edge (SCCs)",
    dpaStatus: "Standard DPA + SCCs",
  },
  {
    name: "Stripe, Inc.",
    purpose: "Subscriptions, Stripe Connect direct charges, KYC/AML, OFAC screening, tax forms (1099-K / W-8BEN-E)",
    dataProcessed: "Billing details, payout identity verification, invoice records",
    region: "United States / EEA (SCCs)",
    dpaStatus: "Stripe DPA + PCI-DSS Level 1",
  },
  {
    name: "Google LLC (Gemini API)",
    purpose: "AI assistant (Copartner) and Biz AI tools when GEMINI_API_KEY is configured",
    dataProcessed: "User prompts and lot context (no training on paid API tier)",
    region: "United States / Global (SCCs)",
    dpaStatus: "Google Cloud / AI DPA",
  },
  {
    name: "Anthropic, PBC",
    purpose: "Optional primary Copartner & Crop Health AI model when ANTHROPIC_API_KEY is configured",
    dataProcessed: "User prompts, leaf photos, and lot context",
    region: "United States (SCCs)",
    dpaStatus: "Commercial API DPA",
  },
  {
    name: "Resend / Postmark (Configured Email Provider)",
    purpose: "Transactional receipts, opt-in notifications, and member updates",
    dataProcessed: "Recipient email address and message content",
    region: "United States / EU (SCCs)",
    dpaStatus: "Provider DPA",
  },
  {
    name: "World Resources Institute (Global Forest Watch) & Copernicus Sentinel Hub",
    purpose: "Deforestation screening datasets and Sentinel-2 NDVI satellite imagery for plot checks",
    dataProcessed: "Plot geographic coordinates (WGS84)",
    region: "United States / European Union",
    dpaStatus: "Public / API Terms (non-personal geospatial data)",
  },
];

/** Whole days remaining until YYYY-MM-DD (negative if past). */
export function daysUntilDate(dateStr: string | null | undefined, nowMs = Date.now()): number | null {
  if (!dateStr) return null;
  const target = Date.parse(dateStr);
  if (!Number.isFinite(target)) return null;
  return Math.ceil((target - nowMs) / 86_400_000);
}

/** Classify an insurance policy as active, expiring (<= 30 days), or expired. */
export function classifyPolicyStatus(expiresOn: string, nowMs = Date.now(), warnDays = 30): PolicyHealth {
  const days = daysUntilDate(expiresOn, nowMs);
  if (days === null || days < 0) return "expired";
  if (days <= warnDays) return "expiring";
  return "active";
}

export interface ReleaseGateSummary {
  ready: boolean;
  hasActiveTechEoCyber: boolean;
  activePolicies: number;
  expiringPolicies: number;
  expiredPolicies: number;
  signedAttestations: number;
  pendingAttestations: number;
  blockers: string[];
}

/**
 * Evaluate overall production release-gate readiness from active insurance policies
 * and jurisdiction legal attestations.
 */
export function evaluateReleaseGate(
  policies: Pick<CompliancePolicyRow, "policy_type" | "expires_on">[],
  attestations: Pick<ComplianceAttestationRow, "slug" | "status" | "valid_until">[],
  nowMs = Date.now(),
): ReleaseGateSummary {
  let activePolicies = 0;
  let expiringPolicies = 0;
  let expiredPolicies = 0;
  let hasActiveTechEoCyber = false;

  for (const p of policies) {
    const st = classifyPolicyStatus(p.expires_on, nowMs);
    if (st === "expired") {
      expiredPolicies++;
    } else {
      activePolicies++;
      if (st === "expiring") expiringPolicies++;
      if (p.policy_type === "tech_eo_cyber") hasActiveTechEoCyber = true;
    }
  }

  let signedAttestations = 0;
  let pendingAttestations = 0;
  const attBySlug = new Map(attestations.map((a) => [a.slug, a]));

  for (const req of REQUIRED_ATTESTATION_SLUGS) {
    const row = attBySlug.get(req.slug);
    const days = row?.valid_until ? daysUntilDate(row.valid_until, nowMs) : null;
    const stillValid = row?.status === "signed" && (days === null || days >= 0);
    if (stillValid) signedAttestations++;
    else pendingAttestations++;
  }

  const blockers: string[] = [];
  if (!hasActiveTechEoCyber) blockers.push("Active Tech E&O + Cyber Liability policy required.");
  if (pendingAttestations > 0) blockers.push(`${pendingAttestations} required legal/compliance signoff(s) pending.`);

  return {
    ready: blockers.length === 0,
    hasActiveTechEoCyber,
    activePolicies,
    expiringPolicies,
    expiredPolicies,
    signedAttestations,
    pendingAttestations,
    blockers,
  };
}

/** Remaining hours in the 72-hour GDPR supervisory notification window (negative if overdue). */
export function breachHoursRemaining(detectedAt: string, nowMs = Date.now()): number {
  const start = Date.parse(detectedAt);
  if (!Number.isFinite(start)) return 0;
  const deadline = start + 72 * 3_600_000;
  return Math.round(((deadline - nowMs) / 3_600_000) * 10) / 10;
}

/** Remaining days in the 30-day GDPR / CCPA DSAR fulfillment SLA (negative if overdue). */
export function dsarDaysRemaining(createdAt: string, nowMs = Date.now(), slaDays = 30): number {
  const start = Date.parse(createdAt);
  if (!Number.isFinite(start)) return 0;
  const deadline = start + slaDays * 86_400_000;
  return Math.ceil((deadline - nowMs) / 86_400_000);
}

