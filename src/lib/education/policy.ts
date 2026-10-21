/**
 * Education policy module (curriculum spec v1 §4.4) — the single owner of
 * every pass threshold, tolerance band, renewal window, drift limit and
 * contract constant in the Education module. Lesson bodies cite these as
 * `{{policy.<key>}}` tokens rendered at display time; assessments carry a
 * `policyRef`. A number is never hardcoded in lesson content (enforced by
 * education.test.ts) or in an assessment pass rule. The migration generator
 * seeds `edu_policy` from policyValues(), so SQL grades against the same
 * numbers.
 *
 * Ported from apps/ledger/server/lib/education/policy.ts and extended for
 * auctum-platform (contract constants, CUPPER_TIER_1/CUPPER_PANEL, drift
 * probation, i18n label keys, point-of-work surfaces).
 *
 * All score-like values are decimal(5.2) strings (spec §4.2). Integer
 * hundredths (`Points`) are the internal arithmetic form — no floats cross
 * a boundary and nothing float-typed ever reaches the database.
 */

// ---------------------------------------------------------------------------
// Decimal helpers — decimal(5,2) values as string, arithmetic in hundredths.
// ---------------------------------------------------------------------------

/** Hundredths of a point/percent; the only arithmetic form we use. */
export type Hundredths = number;

const DECIMAL_RE = /^-?\d+(\.\d{1,2})?$/;

/** Parse a decimal(5,2) string ("83.50") into hundredths (8350). */
export function parseHundredths(value: string): Hundredths {
  if (!DECIMAL_RE.test(value)) {
    throw new Error(`Invalid decimal(5,2) value: ${JSON.stringify(value)}`);
  }
  const negative = value.startsWith('-');
  const abs = negative ? value.slice(1) : value;
  const [whole, frac = ''] = abs.split('.');
  const hundredths = Number.parseInt(whole, 10) * 100 + Number.parseInt(frac.padEnd(2, '0'), 10);
  return negative ? -hundredths : hundredths;
}

/** Format hundredths (8350) as a decimal(5,2) string ("83.50"). */
export function formatHundredths(value: Hundredths): string {
  if (!Number.isInteger(value)) {
    throw new Error(`Hundredths must be an integer, got ${value}`);
  }
  const negative = value < 0;
  const abs = Math.abs(value);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}${whole}.${frac}`;
}

/** Percent score (0–100.00) as a decimal(5,2) string from correct/total counts. */
export function percentScore(correct: number, total: number): string {
  if (total <= 0) return '0.00';
  return formatHundredths(Math.round((correct * 10000) / total));
}

/** Absolute difference of two decimal(5,2) strings, in hundredths. */
export function absDiffHundredths(a: string, b: string): Hundredths {
  return Math.abs(parseHundredths(a) - parseHundredths(b));
}

// ---------------------------------------------------------------------------
// Tolerance bands (cupping SOP §5.1–5.2) — points, decimal(5,2).
// ---------------------------------------------------------------------------

export const TOLERANCE_BANDS = {
  /** Tier 1 ±2 pts. */
  tier1: '2.00',
  /** Tier 2 ±1.5 pts. */
  tier2: '1.50',
  /** Tier 3 ±1 pt. */
  tier3: '1.00',
} as const;

export type ToleranceBandTier = keyof typeof TOLERANCE_BANDS;

/** Panel-consistency requirement for Track A4 / annual renewal (±1.5 of panel average). */
export const PANEL_CONSISTENCY = '1.50';
/** Reference-coffee drift allowed over the six-week consistency phase (±1 pt). */
export const REFERENCE_DRIFT_LIMIT = '1.00';
/** Self-variance allowed across three sittings in A4 (±1.5). */
export const SELF_VARIANCE_LIMIT = '1.50';
/** Variance beyond ±3 pts flags drift and starts probation (SOP §1.3). */
export const DRIFT_SUSPENSION_THRESHOLD = '3.00';
/** Consecutive drift breaches that turn probation into a lapse (spec §5.3). */
export const DRIFT_SUSTAINED_BREACHES = 3;

// ---------------------------------------------------------------------------
// Pass thresholds — referenced from assessments via policyRef.
// ---------------------------------------------------------------------------

export const PASS_THRESHOLDS = {
  /** knowledge_check: minimum percent score to pass. */
  knowledgeCheckPass: '80.00',
  /** scenario: minimum percent score across adjudication items. */
  scenarioPass: '80.00',
  /** Track C: adjusted price must be within $0.01 of the key. */
  repricingExactness: '0.01',
  /** Track E: monthly calibration inter-operator agreement target (>90 %). */
  calibrationAgreementTarget: '90.00',
  /** A2 sensory acuity: identifications required / kit size. */
  sensoryAcuityPass: '80.00',
} as const;

export type PassThresholdRef = keyof typeof PASS_THRESHOLDS;

export function resolvePassThreshold(ref: string): string | undefined {
  return (PASS_THRESHOLDS as Record<string, string>)[ref];
}

// ---------------------------------------------------------------------------
// Contract and SOP constants lessons cite — never typed into content.
// ---------------------------------------------------------------------------

export const CONSTANTS = {
  /** Revenue Share Exhibit A moisture band; the signed agreement outranks platform copy (decided 2026-10-21). */
  moistureMinPct: '10.5',
  moistureMaxPct: '12.5',
  /** A2: aroma identifications required out of the kit. */
  aromaRequired: 16,
  aromaKitSize: 20,
  /** A3: descriptors drilled. */
  lexiconDescriptors: 40,
  /** A8 (SOP App. B): sample roast colour and rest. */
  agtronMin: 55,
  agtronMax: 60,
  restMinHours: 12,
  restMaxHours: 24,
  /** C4: cap that prevents predatory re-pricing. */
  repricingCapPct: 50,
  /** C6: claim notice and response windows. */
  claimNoticeBusinessDays: 2,
  claimResponseDays: 14,
  /** C8: counter-evidence notification window. */
  counterEvidenceHours: 24,
  /** D8 / Exhibit C: collector pass-through, retention cap, floor remittance window. */
  collectorPassThroughPct: 80,
  collectorRetainMaxPct: 20,
  floorRemitBusinessDays: 3,
  /** D7: a floor payment missed by this many days past its SLA frees the farmer to sell elsewhere. */
  floorSlaMissDays: 5,
  /** D1/D2: the floor, per lb (Revenue Share §1). */
  floorPerLb: '3.00',
  /** D3/D4: revenue-share tiers (Revenue Share §5) — minimum cup score and share %. */
  shareTier1Min: 86,
  shareTier1Pct: 50,
  shareTier2Min: 80,
  shareTier2Pct: 35,
  shareTier3Min: 75,
  shareTier3Pct: 20,
  shareTier4Min: 70,
  shareTier4Pct: 10,
  /** E: monthly calibration set size. */
  calibrationSetSize: 20,
} as const;

/** Revenue-share percentage for a cup score (0 below the lowest tier). */
export function sharePctForScore(score: number): number {
  const tiers: Array<[number, number]> = [
    [CONSTANTS.shareTier1Min, CONSTANTS.shareTier1Pct],
    [CONSTANTS.shareTier2Min, CONSTANTS.shareTier2Pct],
    [CONSTANTS.shareTier3Min, CONSTANTS.shareTier3Pct],
    [CONSTANTS.shareTier4Min, CONSTANTS.shareTier4Pct],
  ];
  for (const [min, pct] of tiers) if (score >= min) return pct;
  return 0;
}

export type ConstantKey = keyof typeof CONSTANTS;

// ---------------------------------------------------------------------------
// Renewal windows (spec §5.1) and scheduled expiry notices (spec §9).
// ---------------------------------------------------------------------------

export const RENEWAL_TERM_DAYS = {
  /** Annual renewal: CUPPER_TIER_2, CUPPER_PANEL, SAMPLE_CUSTODY, EXCEPTION_ADJUDICATOR. */
  annual: 365,
  /** Collector pass-through attestation follows the agreement term (12 mo). */
  agreementTerm: 365,
  /** DOC_OPERATOR requires monthly calibration participation. */
  monthlyCalibration: 31,
  /** External Q-Grader licence, recorded not conferred (3-year record). */
  qGraderLicence: 1095,
} as const;

/** Days before expires_at at which a credential derives `expiring`. */
export const EXPIRING_WINDOW_DAYS = 30;
/** credential.expiring is emitted at each of these offsets (days). */
export const EXPIRY_NOTICE_DAYS = [30, 7, 1] as const;

/** Flat key → value map: rendered into lesson tokens and seeded into edu_policy. */
export function policyValues(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(CONSTANTS)) out[k] = String(v);
  for (const [k, v] of Object.entries(PASS_THRESHOLDS)) out[`pass.${k}`] = v;
  for (const [k, v] of Object.entries(TOLERANCE_BANDS)) out[`tolerance.${k}`] = v;
  out.panelConsistency = PANEL_CONSISTENCY;
  out.selfVarianceLimit = SELF_VARIANCE_LIMIT;
  out.referenceDriftLimit = REFERENCE_DRIFT_LIMIT;
  out.driftThreshold = DRIFT_SUSPENSION_THRESHOLD;
  out.driftSustainedBreaches = String(DRIFT_SUSTAINED_BREACHES);
  out.expiringWindowDays = String(EXPIRING_WINDOW_DAYS);
  return out;
}

const TOKEN_RE = /\{\{policy\.([A-Za-z0-9_.]+)\}\}/g;

/** Replace `{{policy.key}}` tokens. Unknown keys throw so a typo cannot ship. */
export function renderPolicyTokens(md: string, values: Record<string, string> = policyValues()): string {
  return md.replace(TOKEN_RE, (_, key: string) => {
    if (!(key in values)) throw new Error(`Unknown policy token: ${key}`);
    return values[key];
  });
}

/** Policy keys a body references (used by tests and the migration generator). */
export function policyTokensIn(md: string): string[] {
  return [...md.matchAll(TOKEN_RE)].map((m) => m[1]);
}

// ---------------------------------------------------------------------------
// Credentials — which track issues what, what it gates, how it renews.
// ---------------------------------------------------------------------------

export interface CredentialSpec {
  credentialType: string;
  /** Course slug of the issuing track; null for external or practical-only. */
  courseSlug: string | null;
  /** Renewal term in days; null = does not expire (PRODUCER_ONBOARDED). */
  renewalTermDays: number | null;
  /**
   * FALSE means advisory-only: it appears in transcripts and readiness but
   * may NEVER gate an action. PRODUCER_ONBOARDED is advisory by hard rule
   * (spec §3 Track D): no credential may ever gate a floor payment.
   */
  isGating: boolean;
  /** How it is obtained. */
  issuance: 'track' | 'external' | 'practical' | 'attestation';
}

export const CREDENTIAL_SPECS: readonly CredentialSpec[] = [
  { credentialType: 'CUPPER_TIER_1', courseSlug: null, renewalTermDays: RENEWAL_TERM_DAYS.qGraderLicence, isGating: true, issuance: 'external' },
  { credentialType: 'CUPPER_TIER_2', courseSlug: 'track-a-cupper-certification', renewalTermDays: RENEWAL_TERM_DAYS.annual, isGating: true, issuance: 'track' },
  { credentialType: 'CUPPER_PANEL', courseSlug: null, renewalTermDays: RENEWAL_TERM_DAYS.annual, isGating: true, issuance: 'practical' },
  { credentialType: 'SAMPLE_CUSTODY', courseSlug: 'track-b-sample-custody', renewalTermDays: RENEWAL_TERM_DAYS.annual, isGating: true, issuance: 'track' },
  { credentialType: 'EXCEPTION_ADJUDICATOR', courseSlug: 'track-c-exception-handling', renewalTermDays: RENEWAL_TERM_DAYS.annual, isGating: true, issuance: 'track' },
  // advisory — never gates anything, least of all payment
  { credentialType: 'PRODUCER_ONBOARDED', courseSlug: 'track-d-producer-collector', renewalTermDays: null, isGating: false, issuance: 'track' },
  // gates collector partner status, never a farmer's payment
  { credentialType: 'COLLECTOR_PASSTHROUGH_ATTESTED', courseSlug: 'track-d-producer-collector', renewalTermDays: RENEWAL_TERM_DAYS.agreementTerm, isGating: true, issuance: 'attestation' },
  { credentialType: 'DOC_OPERATOR', courseSlug: 'track-e-doc-intake-operator', renewalTermDays: RENEWAL_TERM_DAYS.monthlyCalibration, isGating: true, issuance: 'track' },
] as const;

export function credentialSpec(credentialType: string): CredentialSpec | undefined {
  return CREDENTIAL_SPECS.find((s) => s.credentialType === credentialType);
}

/** Credential a human must hold to record a practical for a track (spec §4.3). */
export const PRACTICAL_ASSESSOR: Readonly<Record<string, string>> = {
  A: 'CUPPER_TIER_1',
  B: 'SAMPLE_CUSTODY',
};

// ---------------------------------------------------------------------------
// Credential states (spec §5.2). `stale` means the credential was earned
// against a superseded content version; drift is separate: a breach puts the
// holder on probation and sustained breaches lapse the credential. (The
// Ledger state machine mapped drift → stale; that is corrected here.)
// ---------------------------------------------------------------------------

export const CREDENTIAL_STATES = ['active', 'expiring', 'stale', 'probation', 'lapsed'] as const;
export type CredentialState = (typeof CREDENTIAL_STATES)[number];

export interface CredentialFacts {
  expiresAt: string | null;
  revokedAt: string | null;
  /** content_version the credential was earned against. */
  earnedContentVersion: number;
  /** current content_version of the issuing course. */
  currentContentVersion: number;
  /** consecutive drift breaches since the last in-band calibration. */
  driftBreaches: number;
}

/** Derive the state at read time; pure, so the SQL twin can be tested against it. */
export function deriveCredentialState(f: CredentialFacts, now: Date = new Date()): CredentialState {
  if (f.revokedAt) return 'lapsed';
  if (f.expiresAt && new Date(f.expiresAt).getTime() <= now.getTime()) return 'lapsed';
  if (f.driftBreaches >= DRIFT_SUSTAINED_BREACHES) return 'lapsed';
  if (f.driftBreaches > 0) return 'probation';
  if (f.earnedContentVersion < f.currentContentVersion) return 'stale';
  if (f.expiresAt && new Date(f.expiresAt).getTime() - now.getTime() <= EXPIRING_WINDOW_DAYS * 86_400_000) return 'expiring';
  return 'active';
}

/** States in which the authority still holds (stale and probation warn; lapsed blocks). */
export function stateAuthorises(state: CredentialState): boolean {
  return state !== 'lapsed';
}

// ---------------------------------------------------------------------------
// Gated actions — the authorisation map (spec §5.1) and where auctum-platform
// enforces each at the point of work.
// ---------------------------------------------------------------------------

export interface GatedAction {
  /** Stable action identifier other modules check against. */
  action: string;
  /** Credential required to perform it. */
  requiresCredential: string;
  /**
   * Money-adjacent authorities block when the credential is missing or
   * lapsed; the rest warn and allow a reason-required, audited override
   * (spec §12.1). A cup score sets the revenue-share band, so cupping is
   * money-adjacent here (Ledger had it as false).
   */
  moneyAdjacent: boolean;
  /** i18n key of the action phrase used in the block template (addendum D12). */
  labelKey: string;
  /** English fallback for the label. */
  label: string;
  /** Module code of the shortest remedy. */
  remedyModule: string;
  /** Platform surface that enforces it today; null = defined, no UI yet. */
  surface: string | null;
}

export const GATED_ACTIONS: readonly GatedAction[] = [
  { action: 'cupping.independent_standard_check', requiresCredential: 'CUPPER_TIER_2', moneyAdjacent: true, labelKey: 'action.cupping_check', label: 'Record a cup score on a standard quality check', remedyModule: 'A5', surface: 'Roaster › Lot Verification › Intake QC' },
  { action: 'cupping.tier1_exception', requiresCredential: 'CUPPER_TIER_2', moneyAdjacent: true, labelKey: 'action.tier1_exception', label: 'Cup for Tier 1 exception resolution', remedyModule: 'A7', surface: null },
  { action: 'samples.pull_signature', requiresCredential: 'SAMPLE_CUSTODY', moneyAdjacent: false, labelKey: 'action.sample_pull', label: 'Sign a retained-sample pull', remedyModule: 'B2', surface: null },
  { action: 'samples.cabinet_access', requiresCredential: 'SAMPLE_CUSTODY', moneyAdjacent: false, labelKey: 'action.cabinet_access', label: 'Enter a cabinet access log entry', remedyModule: 'B4', surface: null },
  { action: 'samples.destruction_witness', requiresCredential: 'SAMPLE_CUSTODY', moneyAdjacent: false, labelKey: 'action.destruction_witness', label: 'Witness a sample destruction', remedyModule: 'B6', surface: null },
  { action: 'exceptions.tier2_disposition_sign', requiresCredential: 'EXCEPTION_ADJUDICATOR', moneyAdjacent: true, labelKey: 'action.tier2_disposition', label: 'Sign a Tier 2 disposition', remedyModule: 'C3', surface: null },
  { action: 'documents.acceptOcr', requiresCredential: 'DOC_OPERATOR', moneyAdjacent: false, labelKey: 'action.accept_ocr', label: 'Accept OCR results in document intake', remedyModule: 'E3', surface: null },
  { action: 'partners.collector_status', requiresCredential: 'COLLECTOR_PASSTHROUGH_ATTESTED', moneyAdjacent: false, labelKey: 'action.collector_status', label: 'Hold collector partner status', remedyModule: 'D8', surface: null },
] as const;

export function gatedAction(action: string): GatedAction | undefined {
  return GATED_ACTIONS.find((g) => g.action === action);
}

/**
 * Floor-payment actions are enumerated explicitly so a test can prove none
 * of them ever appears in a gating list (spec §3 Track D hard constraint).
 */
export const FLOOR_PAYMENT_ACTIONS = [
  'payments.floor_payment_on_verification',
  'payments.floor_payment_release',
] as const;

/** True when an action is credential-gated. Floor payments are never gated. */
export function isGatedAction(action: string): boolean {
  return GATED_ACTIONS.some((g) => g.action === action);
}

/** Moisture reading inside the Exhibit A band (inclusive), compared in hundredths. */
export function moistureInBand(pct: number): boolean {
  const h = Math.round(pct * 100);
  return h >= parseHundredths(CONSTANTS.moistureMinPct) && h <= parseHundredths(CONSTANTS.moistureMaxPct);
}

/** Band as numbers for form constraints and display. */
export const MOISTURE_BAND = {
  min: parseHundredths(CONSTANTS.moistureMinPct) / 100,
  max: parseHundredths(CONSTANTS.moistureMaxPct) / 100,
} as const;

/**
 * Guard rail: throws if the policy map ever gates a floor payment or lets
 * PRODUCER_ONBOARDED gate anything. Runs at module load and under test.
 */
export function assertPolicyInvariants(): void {
  for (const floorAction of FLOOR_PAYMENT_ACTIONS) {
    if (isGatedAction(floorAction)) {
      throw new Error(`Policy violation: floor payment action ${floorAction} is credential-gated`);
    }
  }
  const producerSpec = credentialSpec('PRODUCER_ONBOARDED');
  if (!producerSpec || producerSpec.isGating) {
    throw new Error('Policy violation: PRODUCER_ONBOARDED must exist and be advisory (is_gating=false)');
  }
  if (GATED_ACTIONS.some((g) => g.requiresCredential === 'PRODUCER_ONBOARDED')) {
    throw new Error('Policy violation: PRODUCER_ONBOARDED must never gate an action');
  }
  for (const g of GATED_ACTIONS) {
    if (!credentialSpec(g.requiresCredential)) {
      throw new Error(`Policy violation: ${g.action} requires unknown credential ${g.requiresCredential}`);
    }
  }
  if (parseHundredths(CONSTANTS.moistureMinPct) >= parseHundredths(CONSTANTS.moistureMaxPct)) {
    throw new Error('Policy violation: moisture band is empty');
  }
}

assertPolicyInvariants();
