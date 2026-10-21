/**
 * Curriculum seed data (curriculum spec v1 §3) — the six tracks A–F with
 * their real modules, lessons and assessments, condensed from the governing
 * SOPs. Lesson bodies are concise markdown summaries of the spec content;
 * every lesson carries a `sourceRef` reverse index into its governing SOP
 * section (spec §6) and `contentVersion` 1.
 *
 * Thresholds are NEVER written into content (spec §4.4): assessments carry a
 * `policyRef` resolved at grade time from lib/education/policy.ts, and item
 * tolerances are copied from policy constants at seed time.
 *
 * IDs are deterministic (fixed UUIDs) so both the pg seed and the in-memory
 * fixtures are idempotent and refer to the same rows.
 */

import {
  PASS_THRESHOLDS,
  TOLERANCE_BANDS,
  type PassThresholdRef,
} from './policy.ts';
import type { AssessmentKind } from './grading.ts';

/** Deterministic education UUIDs: ed<prefix>0000-0000-4000-8000-<12 hex>. */
export function eduUuid(prefix: number, n: number): string {
  return `ed${prefix.toString(16)}00000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
}

export interface LessonSeed {
  id: string;
  title: string;
  bodyMd: string;
  estMinutes: number;
  sourceRef: string;
}

export interface AssessmentItemSeed {
  id: string;
  prompt: string;
  itemType: 'single_choice' | 'numeric';
  key: Record<string, unknown>;
  /** decimal(5,2) string; numeric items only. */
  tolerance: string | null;
}

export interface AssessmentSeed {
  id: string;
  kind: AssessmentKind;
  title: string;
  policyRef: PassThresholdRef | null;
  items: AssessmentItemSeed[];
}

export interface ModuleSeed {
  id: string;
  title: string;
  sourceRef: string;
  lessons: LessonSeed[];
  assessment: AssessmentSeed | null;
}

export interface CourseSeed {
  id: string;
  slug: string;
  track: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  title: string;
  audience: string;
  credentialType: string | null;
  isGating: boolean;
  optional: boolean;
  modules: ModuleSeed[];
}

// Deterministic id sequences (course 1–6; module/lesson/assessment/item counters).
let moduleSeq = 0;
let lessonSeq = 0;
let assessmentSeq = 0;
let itemSeq = 0;

function lesson(title: string, estMinutes: number, sourceRef: string, bodyMd: string): LessonSeed {
  lessonSeq += 1;
  return { id: eduUuid(2, lessonSeq), title, bodyMd: bodyMd.trim(), estMinutes, sourceRef };
}

function choice(
  prompt: string,
  options: Array<[string, string]>,
  correct: string,
): AssessmentItemSeed {
  itemSeq += 1;
  return {
    id: eduUuid(4, itemSeq),
    prompt,
    itemType: 'single_choice',
    key: { options: options.map(([id, text]) => ({ id, text })), correct },
    tolerance: null,
  };
}

function numeric(prompt: string, expected: string, tolerance: string): AssessmentItemSeed {
  itemSeq += 1;
  return { id: eduUuid(4, itemSeq), prompt, itemType: 'numeric', key: { expected }, tolerance };
}

function assessment(
  kind: AssessmentKind,
  title: string,
  policyRef: PassThresholdRef | null,
  items: AssessmentItemSeed[],
): AssessmentSeed {
  assessmentSeq += 1;
  return { id: eduUuid(3, assessmentSeq), kind, title, policyRef, items };
}

function module(
  title: string,
  sourceRef: string,
  lessons: LessonSeed[],
  assess: AssessmentSeed | null = null,
): ModuleSeed {
  moduleSeq += 1;
  return { id: eduUuid(1, moduleSeq), title, sourceRef, lessons, assessment: assess };
}

// ---------------------------------------------------------------------------
// Track A — Cupper Certification (flagship; SOP §1.2 seven-week sequence)
// ---------------------------------------------------------------------------

const trackA: CourseSeed = {
  id: eduUuid(0, 1),
  slug: 'track-a-cupper-certification',
  track: 'A',
  title: 'Cupper Certification',
  audience: 'qc_cupper',
  credentialType: 'CUPPER_TIER_2',
  isGating: true,
  optional: false,
  modules: [
    module('A1 · Why cupping is not an art', 'cupping-sop-governance', [
      lesson('Governance: cup scores as financial instruments', 25, 'cupping-sop-governance', `
Cupping at Auctum is governance, not craft theatre. A cup score is a financial instrument: it sets the tier, the tier sets the revenue-share percentage, and the percentage moves real money between the company and the farmer. A score that cannot be defended is not an opinion — it is a liability.

Inconsistency is fraud liability. If two sittings of the same coffee produce materially different scores, one of them is wrong, and whichever one was attached to a payment decision is now evidence. This module establishes why the platform treats cupping authority as a credentialed grant, not a job description.
      `),
    ], assessment('knowledge_check', 'A1 knowledge check', 'knowledgeCheckPass', [
      choice('A cup score at Auctum is best described as…', [
        ['a', 'A sensory opinion recorded for marketing copy'],
        ['b', 'A financial instrument that sets tier and revenue share'],
        ['c', 'An internal QC note with no contractual weight'],
        ['d', 'A buyer-facing rating rounded to the nearest integer'],
      ], 'b'),
      choice('Why is cupper inconsistency treated as fraud liability?', [
        ['a', 'Because inconsistency violates the SCA cupping form'],
        ['b', 'Because an indefensible score attached to a payment decision becomes evidence'],
        ['c', 'Because it slows down the exception queue'],
        ['d', 'Because buyers complain about flavor drift'],
      ], 'b'),
      choice('Cupping authority on the platform is…', [
        ['a', 'Implicit in the QC job description'],
        ['b', 'Granted by seniority'],
        ['c', 'A credentialed grant issued and revoked by the platform'],
        ['d', 'Delegated by the shift supervisor'],
      ], 'c'),
    ])),
    module('A2 · Sensory acuity', 'cupping-sop§phase1-wk1', [
      lesson('Twenty reference aromas and five basic tastes', 45, 'cupping-sop§phase1-wk1', `
Week 1 of the certification sequence is acuity: {{policy.aromaKitSize}} reference aroma compounds and the five basic tastes at varying concentrations. The work is physical — a real aroma kit, real dilution series — and the application's role is to record results, not to administer them.

The pass bar is {{policy.aromaRequired}} of {{policy.aromaKitSize}} aroma identifications, logged in-app against the session. Below that, the rest of the track is premature: lexicon and consistency work assume a nose that can reliably detect the references.
      `),
    ], assessment('practical', 'A2 aroma identification practical', 'sensoryAcuityPass', [])),
    module('A3 · The lexicon', 'cupping-sop§phase2-wk2-3', [
      lesson('Fifty descriptors against physical references', 60, 'cupping-sop§phase2-wk2-3', `
Weeks 2–3 build the shared vocabulary: fifty-plus WCR Sensory Lexicon descriptors, each learned against a physical reference standard, then drilled comparatively until placement is consistent. The lexicon exists so that "musty" means the same thing in Buôn Ma Thuột and in Hamburg.

Assessment is practical: {{policy.lexiconDescriptors}} or more descriptors placed consistently across drills, recorded by a credentialed assessor. The app stores the measured values and the assessor identity; the smelling happens in the room.
      `),
    ], assessment('practical', 'A3 lexicon placement practical', null, [])),
    module('A4 · Consistency', 'cupping-sop§phase3-wk4-6', [
      lesson('Same coffee, three sittings — variance is the signal', 60, 'cupping-sop§phase3-wk4-6', `
Weeks 4–6 are the heart of certification: the same coffee cupped in three sittings, ten panel cups against Q-Graders, and daily reference-coffee calibration for six weeks. The measured quantities are self-variance, distance from the panel average, and reference drift over time.

Every scored cup writes a calibration data point. The credential responds to the trend, not to a single sitting — this is the cupper performance dashboard generalised, and it is what later drives drift flagging.
      `),
    ], assessment('calibration', 'A4 consistency calibration', null, [])),
    module('A5 · The scorecard', 'cupping-sop§4.2-4.3', [
      lesson('Ten attributes, three-cup average, half-point precision', 40, 'cupping-sop§5.3', `
The scorecard has ten attributes; the lot score is the average of three cups, scored to half-point precision. Rounding destroys money: the difference between 84.0 and 85.0 is a tier boundary, and a tier boundary is a revenue-share percentage.

This module drills the mechanics — attribute scoring, averaging, and what rounding silently does to a farmer's payment — before letting you touch a production scorecard.
      `),
    ], assessment('knowledge_check', 'A5 scorecard check', 'knowledgeCheckPass', [
      choice('The lot score on an Auctum scorecard is…', [
        ['a', 'The highest of three cups'],
        ['b', 'The median of five cups'],
        ['c', 'The average of three cups at half-point precision'],
        ['d', 'The lead cupper\u2019s score, rounded up'],
      ], 'c'),
      choice('Why are cup scores never rounded to integers?', [
        ['a', 'Rounding is slower to compute'],
        ['b', 'An integer score destroys revenue-share precision at tier boundaries'],
        ['c', 'The SCA form has decimal boxes'],
        ['d', 'Buyers prefer decimal typography'],
      ], 'b'),
      numeric('Cups score 84.00, 85.00 and 84.50. Enter the three-cup lot score.', '84.50', TOLERANCE_BANDS.tier3),
    ])),
    module('A6 · Tolerance bands and red flags', 'cupping-sop§5.1-5.2', [
      lesson('Tier bands and automatic escalation defects', 35, 'cupping-sop§5.1-5.2', `
Verification is scored against tolerance bands that tighten as consequence rises: the same variance that is noise on a routine check is a dispute on a chain-of-custody question. The bands are policy values, read from the platform policy module — this lesson teaches the concept, the policy module owns the numbers.

Musty, phenolic, or over-fermented character is not a scoring judgement; it is an automatic escalation. A cupper who tastes a red-flag defect and scores around it instead of escalating has failed the procedure regardless of the number written down.
      `),
    ], assessment('scenario', 'A6 tolerance adjudication', 'scenarioPass', [
      choice('A verification cup lands 1.2 pts from the reference on a Tier 1 check. The correct call is…', [
        ['a', 'Within tolerance — record and release'],
        ['b', 'Automatic escalation'],
        ['c', 'Re-cup until it agrees'],
        ['d', 'Average the two scores'],
      ], 'a'),
      choice('You detect a phenolic note on a routine verification cup. You must…', [
        ['a', 'Score it down 2 points and continue'],
        ['b', 'Note it in comments only'],
        ['c', 'Escalate automatically — red-flag defects are not scoring judgements'],
        ['d', 'Ask the supplier to confirm the note'],
      ], 'c'),
      numeric('Reference 86.50, observed 84.00. Enter the absolute delta.', '2.50', PASS_THRESHOLDS.repricingExactness),
    ])),
    module('A7 · Cupping inside an exception', 'cupping-sop§6', [
      lesson('Single vs. panel, blind against the retained sample', 35, 'cupping-sop§6', `
Inside an exception, cupping is evidence production. Tier 1 exceptions may be resolved by a single credentialed cupper; Tier 2 and Tier 3 require a panel and a blind presentation against the retained sample. Your score is binding only when the procedure that produced it was binding.

The retained sample is the reference of truth. A cupping that does not present blind against it is a tasting, not a verification, and its score carries no weight in a disposition.
      `),
    ], assessment('scenario', 'A7 exception cupping scenarios', 'scenarioPass', [
      choice('A Tier 2 exception cupping requires…', [
        ['a', 'A single credentialed cupper'],
        ['b', 'A panel and blind presentation against the retained sample'],
        ['c', 'The supplier\u2019s own QC report'],
        ['d', 'Two warehouse coordinators'],
      ], 'b'),
      choice('When is your exception cup score binding?', [
        ['a', 'Whenever you hold any cupping credential'],
        ['b', 'When the score is above 86'],
        ['c', 'Only when produced under the binding procedure for that tier'],
        ['d', 'When two managers countersign it'],
      ], 'c'),
    ])),
    module('A8 · Room, water, roast', 'cupping-sop§2-3', [
      lesson('Environmental checklist and equipment calibration', 30, 'cupping-sop§app-b', `
The cupping room is part of the instrument. Sample roast targets Agtron {{policy.agtronMin}}–{{policy.agtronMax}} with {{policy.restMinHours}}–{{policy.restMaxHours}} hours of rest; the room, water and grinder are checked against a daily checklist, and the equipment calibration log is itself evidence when a score is later questioned.

This module is a daily-checklist competency: you demonstrate that you can run the environment checks, not that you can recite them.
      `),
    ], assessment('knowledge_check', 'A8 environment checklist', 'knowledgeCheckPass', [
      choice('The sample roast colour target for cupping is…', [
        ['a', 'Agtron 35–40'],
        ['b', 'Agtron 55–60'],
        ['c', 'Agtron 70–75'],
        ['d', 'Any consistent roast'],
      ], 'b'),
      choice('Samples should rest after roasting for…', [
        ['a', '0–2 hours'], ['b', '4–6 hours'], ['c', '12–24 hours'], ['d', '72 hours'],
      ], 'c'),
      choice('The equipment calibration log matters because…', [
        ['a', 'Auditors like paperwork'],
        ['b', 'It is evidence when a score is later questioned'],
        ['c', 'Insurance requires it'],
        ['d', 'It sets the water temperature automatically'],
      ], 'b'),
    ])),
  ],
};

// ---------------------------------------------------------------------------
// Track B — Retained Sample Custody
// ---------------------------------------------------------------------------

const trackB: CourseSeed = {
  id: eduUuid(0, 2),
  slug: 'track-b-sample-custody',
  track: 'B',
  title: 'Retained Sample Custody',
  audience: 'warehouse_receiving',
  credentialType: 'SAMPLE_CUSTODY',
  isGating: true,
  optional: false,
  modules: [
    module('B1 · Why the sample is evidence', 'sample-sop§3.2', [
      lesson('A compromised sample invalidates the chain', 20, 'sample-sop§3.2', `
The retained sample is the physical proof of what the lot was when it arrived. If the sample is compromised, every downstream verification, dispute and claim built on it collapses — the supplier-claim scenario in the SOP exists because this has happened.

Custody is therefore an evidentiary discipline, not a storage chore. This module grounds the rest of the track: every seal, label and log entry exists to keep the sample admissible.
      `),
    ], assessment('knowledge_check', 'B1 knowledge check', 'knowledgeCheckPass', [
      choice('The retained sample exists to…', [
        ['a', 'Let buyers re-taste before reordering'],
        ['b', 'Provide physical proof of the lot\u2019s condition at receipt'],
        ['c', 'Seed the cupping lab\u2019s reference library'],
        ['d', 'Cover QC training exercises'],
      ], 'b'),
      choice('If a retained sample is compromised…', [
        ['a', 'Only that sample is lost'],
        ['b', 'Downstream verifications and claims built on it collapse'],
        ['c', 'The lot is automatically downgraded'],
        ['d', 'Nothing — the cup score is already recorded'],
      ], 'b'),
    ])),
    module('B2 · The pull', 'sample-sop§4', [
      lesson('Middle-position selection and the full-bag rule', 25, 'sample-sop§4', `
A sample pull has arithmetic, not vibes: middle-position selection from the container manifest, the full-bag rule, no partial samples, and a photograph before anything is removed. The pull is where custody begins; a sloppy pull is a compromised chain from minute one.

The guided simulation walks a real container manifest and grades the selection arithmetic. On the floor, the same arithmetic applies with gloves on and poor light.
      `),
    ], assessment('scenario', 'B2 pull simulation', 'scenarioPass', [
      choice('A compliant sample pull requires…', [
        ['a', 'Top-position bags — easiest to reach'],
        ['b', 'Middle-position selection, full bags only, photographed before removal'],
        ['c', 'Any bag, as long as it is labelled later'],
        ['d', 'Partial samples from several bags blended'],
      ], 'b'),
      choice('Partial samples are prohibited because…', [
        ['a', 'They are harder to seal'],
        ['b', 'They under-represent the bag and break the evidence chain'],
        ['c', 'The cabinet has limited space'],
        ['d', 'They dry out faster'],
      ], 'b'),
    ])),
    module('B3 · Seal and label', 'sample-sop§5', [
      lesson('Tamper-evident sealing and the twelve label fields', 30, 'sample-sop§5', `
Sealing happens on the floor, before movement, with tamper-evident materials. The label carries twelve required fields; the photographs are multi-angle, timestamped and GPS-tagged. A sample sealed later in the office is not sealed — the gap is exactly where disputes live.

Assessment is practical: produce one compliant sealed sample under dual verification. The app records the result, the photos and the verifier — the bag itself is the artefact.
      `),
    ], assessment('practical', 'B3 compliant sealed sample', null, [])),
    module('B4 · Dual verification', 'sample-sop§4.3', [
      lesson('Supervisor and manager sign-off; what "intact" means', 20, 'sample-sop§4.3', `
No single person vouches for a sample. Supervisor and manager both sign, and "intact" has a precise meaning: seals unbroken, label fields complete and legible, no visual or olfactory anomaly. "Looks fine" is not intact.

The photo-judgement drill presents real seal photographs — some compliant, some not — graded against a key. It is cheap to run, genuinely hard, and directly transferable to the floor.
      `),
    ], assessment('knowledge_check', 'B4 photo-judgement drill', 'knowledgeCheckPass', [
      choice('A seal photo shows a clean tamper-evident tape join but the label is missing the GPS tag. Verdict:', [
        ['a', 'Intact — the seal is what matters'],
        ['b', 'Not intact — a required label field is missing'],
        ['c', 'Intact if the supervisor agrees'],
        ['d', 'Intact if the lot is low-value'],
      ], 'b'),
      choice('Dual verification means…', [
        ['a', 'Two photos from two angles'],
        ['b', 'Supervisor and manager both sign off'],
        ['c', 'Two samples from the same bag'],
        ['d', 'Sealing twice'],
      ], 'b'),
      choice('"Intact" requires…', [
        ['a', 'Seals unbroken, label complete, no visual or olfactory anomaly'],
        ['b', 'A quick visual glance'],
        ['c', 'The bag feels heavy enough'],
        ['d', 'The barcode scans'],
      ], 'a'),
    ])),
    module('B5 · Cabinet discipline', 'sample-sop§6', [
      lesson('Environment, sensors, and the daily manual log', 20, 'sample-sop§6', `
The cabinet holds at controlled temperature and humidity with redundant sensors and a daily manual backup log, and it is never co-located with active inventory. Redundancy is deliberate: a sensor that fails silently converts the cabinet into a claim-liability generator.

This is a checklist competency: run the daily check, record it honestly, and treat any out-of-spec reading as an incident, not an inconvenience.
      `),
    ], assessment('knowledge_check', 'B5 cabinet checklist', 'knowledgeCheckPass', [
      choice('The retained-sample cabinet must be…', [
        ['a', 'Next to active inventory for convenience'],
        ['b', 'Environment-controlled, redundantly sensored, and separate from active inventory'],
        ['c', 'Locked only during audits'],
        ['d', 'In the cupping lab'],
      ], 'b'),
      choice('An out-of-spec humidity reading is…', [
        ['a', 'A note for next week\u2019s check'],
        ['b', 'An incident — logged and escalated immediately'],
        ['c', 'Ignore if under 2 % RH'],
        ['d', 'Fixed by opening the door'],
      ], 'b'),
    ])),
    module('B6 · Access and custody log', 'sample-sop§7', [
      lesson('Who may open it, and recording seal condition honestly', 20, 'sample-sop§7', `
Cabinet access is restricted to designated QC roles, and every entry is a dual-verification log record. Re-sealing follows protocol, and the original seal condition is recorded honestly — including when it was already compromised on arrival. The log is the chain of custody; a gap in it is a gap in the evidence.

Honesty in the log is the whole job. Recording a found-broken seal as intact does not protect the company; it converts a supplier problem into our problem.
      `),
    ], assessment('scenario', 'B6 custody scenarios', 'scenarioPass', [
      choice('You open the cabinet and find a sample seal already broken. You…', [
        ['a', 'Re-seal it and log it as intact'],
        ['b', 'Record the found condition honestly, dual-verify, and escalate'],
        ['c', 'Discard the sample quietly'],
        ['d', 'Wait to see if anyone notices'],
      ], 'b'),
      choice('Who may open the retained-sample cabinet?', [
        ['a', 'Any warehouse staff on shift'],
        ['b', 'Designated QC roles, with dual-verification log entry'],
        ['c', 'Anyone holding a sample bag'],
        ['d', 'The night watchman'],
      ], 'b'),
    ])),
    module('B7 · Retention and destruction', 'sample-sop§8', [
      lesson('Duration by lot status; witnessed destruction', 20, 'sample-sop§8', `
Retention duration follows lot status, and an active dispute or arbitration holds the sample open indefinitely — destroying it early is destroying evidence. When destruction is finally due, it is witnessed by two people and recorded.

The scenario set drills the hold-open rule: if in doubt, the sample stays. Storage is cheap; a lost arbitration is not.
      `),
    ], assessment('scenario', 'B7 retention scenarios', 'scenarioPass', [
      choice('A lot enters arbitration two weeks before its sample\u2019s scheduled destruction. You…', [
        ['a', 'Destroy on schedule — the calendar rules'],
        ['b', 'Hold the sample open for the duration of the dispute'],
        ['c', 'Destroy half, keep half'],
        ['d', 'Ask the supplier\u2019s permission'],
      ], 'b'),
      choice('Sample destruction requires…', [
        ['a', 'A single custodian'],
        ['b', 'Two-person witnessed destruction, recorded'],
        ['c', 'A manager\u2019s verbal approval'],
        ['d', 'Nothing — it is waste'],
      ], 'b'),
    ])),
    module('B8 · When it goes wrong', 'sample-sop§8.4', [
      lesson('Incident report and the do-not-cup rule', 15, 'sample-sop§8.4', `
Damaged, lost, or environmentally compromised samples follow one path: incident report, immediate escalation, and the do-not-cup rule — a sample with a visual or olfactory anomaly is never cupped, because the result would be quoted as evidence anyway.

The instinct to "just check it by cupping" is the failure mode. The procedure exists precisely for the day someone is tempted.
      `),
    ], assessment('scenario', 'B8 incident scenarios', 'scenarioPass', [
      choice('A retained sample smells musty on cabinet check. The correct action is…', [
        ['a', 'Cup it to confirm'],
        ['b', 'File an incident report; do not cup an anomalous sample'],
        ['c', 'Air it out and re-seal'],
        ['d', 'Blend it with a good sample'],
      ], 'b'),
      choice('Why is cupping a compromised sample forbidden?', [
        ['a', 'It wastes cupping supplies'],
        ['b', 'The result would be quoted as evidence despite being meaningless'],
        ['c', 'The SCA forbids it'],
        ['d', 'It voids the cupper\u2019s credential'],
      ], 'b'),
    ])),
  ],
};

// ---------------------------------------------------------------------------
// Track C — Exception Handling & Disposition (assessed hardest; touches money)
// ---------------------------------------------------------------------------

const trackC: CourseSeed = {
  id: eduUuid(0, 3),
  slug: 'track-c-exception-handling',
  track: 'C',
  title: 'Exception Handling & Disposition',
  audience: 'ops_commercial',
  credentialType: 'EXCEPTION_ADJUDICATOR',
  isGating: true,
  optional: false,
  modules: [
    module('C1 · The five-phase lifecycle', 'supplier-agreement§A', [
      lesson('Where exceptions are raised and what a hard hold stops', 25, 'supplier-agreement§A', `
An exception moves through five phases from raise to resolution, and a hard hold is exactly that: the lot stops. No shipment, no payment progression, no quiet workarounds — the hold is the machine doing its job while humans adjudicate.

Knowing where in the lifecycle an exception sits tells you what actions are even possible. Most disposition errors are lifecycle errors: acting on a lot whose phase forbids it.
      `),
    ], assessment('knowledge_check', 'C1 lifecycle check', 'knowledgeCheckPass', [
      choice('A hard hold on a lot stops…', [
        ['a', 'Only the invoice'],
        ['b', 'Shipment and payment progression until adjudication'],
        ['c', 'Nothing — it is advisory'],
        ['d', 'Only the cup score publication'],
      ], 'b'),
      choice('Most disposition errors are actually…', [
        ['a', 'Pricing errors'],
        ['b', 'Lifecycle errors — acting in a phase that forbids it'],
        ['c', 'Translation errors'],
        ['d', 'Warehouse errors'],
      ], 'b'),
    ])),
    module('C2 · Tier classification', 'supplier-agreement§B', [
      lesson('Minor variance, quality-identity risk, chain compromise', 25, 'supplier-agreement§B', `
Tier 1 is minor variance; Tier 2 is quality-identity risk; Tier 3 is chain-of-custody compromise. Each tier carries its own SLA and sign-off requirement, and misclassifying the tier misclassifies everything downstream — the SLA, the disposition options, and who must sign.

Classification is the first adjudication act and the most consequential. When the evidence is ambiguous, classify up, not down.
      `),
    ], assessment('scenario', 'C2 tier classification', 'scenarioPass', [
      choice('A lot\u2019s custody log has an unexplained 6-hour gap. This is…', [
        ['a', 'Tier 1 — minor variance'],
        ['b', 'Tier 2 — quality-identity risk'],
        ['c', 'Tier 3 — chain-of-custody compromise'],
        ['d', 'Not an exception'],
      ], 'c'),
      choice('When evidence is ambiguous between tiers, classify…', [
        ['a', 'Down — kinder to the supplier'],
        ['b', 'Up — the SLA and sign-off protect everyone'],
        ['c', 'By lot value'],
        ['d', 'By who is on shift'],
      ], 'b'),
    ])),
    module('C3 · The four dispositions', 'supplier-agreement§C', [
      lesson('Release, downgrade, reject & claim, re-verify & partition', 30, 'supplier-agreement§C', `
Four dispositions exist — release, downgrade, reject & claim, re-verify & partition — each with a defined trigger, outcome, timeline and supplier obligation. Choosing the disposition is choosing who bears the cost of the failure, so the choice must be traceable to evidence.

Re-verify & partition is the underused one: when part of a lot is sound, splitting preserves value that a blanket reject would destroy.
      `),
    ], assessment('knowledge_check', 'C3 dispositions check', 'knowledgeCheckPass', [
      choice('Which is NOT one of the four dispositions?', [
        ['a', 'Release'],
        ['b', 'Downgrade'],
        ['c', 'Destroy'],
        ['d', 'Re-verify & partition'],
      ], 'c'),
      choice('Re-verify & partition exists to…', [
        ['a', 'Delay the supplier claim'],
        ['b', 'Preserve the sound portion of a lot a blanket reject would destroy'],
        ['c', 'Avoid re-cupping'],
        ['d', 'Reduce warehouse fees'],
      ], 'b'),
    ])),
    module('C4 · The re-pricing model', 'supplier-agreement§D', [
      lesson('Degradation factor, ops cost, and the {{policy.repricingCapPct}} % cap', 30, 'supplier-agreement§D', `
Re-pricing is arithmetic, not negotiation: the degradation factor applied to the original price, plus the documented operational cost adjustment, bounded by a {{policy.repricingCapPct}} % cap that exists to prevent predatory re-pricing. The formula is in the agreement; your job is to apply it honestly and show the working.

The cap is doctrine. A re-pricing that claws back more than half the original value is not adjudication — it is punishment, and the contract forbids it.
      `),
    ], assessment('scenario', 'C4 re-pricing computation', 'scenarioPass', [
      numeric('Original $3.18/lb, downgrade grade $2.45/lb, ops adjustment $0.08/lb. Enter the adjusted price per lb.', '2.53', PASS_THRESHOLDS.repricingExactness),
      choice('The {{policy.repricingCapPct}} % re-pricing cap exists to…', [
        ['a', 'Speed up adjudication'],
        ['b', 'Prevent predatory re-pricing'],
        ['c', 'Simplify accounting'],
        ['d', 'Cap warehouse storage costs'],
      ], 'b'),
      choice('Re-pricing inputs are…', [
        ['a', 'Whatever the market did this week'],
        ['b', 'Degradation factor plus documented operational cost, within the cap'],
        ['c', 'The buyer\u2019s counter-offer'],
        ['d', 'The supplier\u2019s asking price'],
      ], 'b'),
    ])),
    module('C5 · Fault attribution', 'supplier-agreement§E', [
      lesson('Where the failure originated; the supplier\u2019s burden of proof', 25, 'supplier-agreement§E', `
Fault attribution asks where in the custody chain the failure originated — supplier, logistics, or platform. The burden of proof sits with the supplier, and the evidence that discharges it is specific: intact seals, complete logs, compliant environment records.

Attribution is not blame; it is cost assignment. Getting it wrong in either direction — absorbing supplier fault or pushing platform fault onto a farmer — is equally a breach of the doctrine.
      `),
    ], assessment('scenario', 'C5 fault attribution', 'scenarioPass', [
      choice('The burden of proof in fault attribution sits with…', [
        ['a', 'The platform'],
        ['b', 'The supplier'],
        ['c', 'The buyer'],
        ['d', 'The cupper'],
      ], 'b'),
      choice('Which evidence discharges the supplier\u2019s burden?', [
        ['a', 'A letter of apology'],
        ['b', 'Intact seals, complete custody logs, compliant environment records'],
        ['c', 'A discounted next shipment'],
        ['d', 'A phone call with the farm manager'],
      ], 'b'),
    ])),
    module('C6 · Claims and escalation', 'supplier-agreement§F', [
      lesson('Notice, response window, independent evaluation, arbitration', 25, 'supplier-agreement§F', `
Claims run on clocks: notice within {{policy.claimNoticeBusinessDays}} business days, a {{policy.claimResponseDays}}-day response window, independent evaluation at split cost when the parties disagree, and escalation from commercial negotiation to arbitration. Miss a clock and the claim weakens regardless of its merits.

The adjudicator\u2019s craft is keeping the clocks visible. The system records them; you must not let them lapse silently.
      `),
    ], assessment('knowledge_check', 'C6 claims clocks', 'knowledgeCheckPass', [
      choice('Claim notice must be issued within…', [
        ['a', '24 hours'], ['b', '2 business days'], ['c', '14 days'], ['d', '30 days'],
      ], 'b'),
      choice('When parties disagree on evaluation, the cost of an independent evaluator is…', [
        ['a', 'Borne by the supplier'],
        ['b', 'Borne by the platform'],
        ['c', 'Split between the parties'],
        ['d', 'Waived'],
      ], 'c'),
    ])),
    module('C7 · The producer-side asymmetry', 'supplier-agreement§G', [
      lesson('Floor payment is not clawed back absent confirmed fraud', 20, 'supplier-agreement§G', `
The floor payment is never clawed back absent confirmed fraud. A Tier 3 exception excludes a lot from revenue share, but it does not reverse subsistence — the farmer already delivered the coffee and already bore the risk of growing it.

This asymmetry is deliberate and it is the moral load-bearing wall of the whole structure. An adjudicator who treats the floor as recoverable has misunderstood the contract and the company.
      `),
    ], assessment('knowledge_check', 'C7 asymmetry check', 'knowledgeCheckPass', [
      choice('A Tier 3 exception on a lot means the producer\u2019s floor payment is…', [
        ['a', 'Clawed back in full'],
        ['b', 'Clawed back at 50 %'],
        ['c', 'Not clawed back — floor payment reverses only on confirmed fraud'],
        ['d', 'Converted to a loan'],
      ], 'c'),
      choice('Why does this asymmetry exist?', [
        ['a', 'Legal oversight'],
        ['b', 'It is deliberate — the farmer already bore the growing risk'],
        ['c', 'Accounting simplicity'],
        ['d', 'Marketing'],
      ], 'b'),
    ])),
    module('C8 · Counter-evidence and the appeal', 'supplier-agreement§H', [
      lesson('The {{policy.counterEvidenceHours}}-hour window and the Trust-delta suspension path', 20, 'supplier-agreement§H', `
The supplier gets {{policy.counterEvidenceHours}}-hour notification and a genuine opportunity to submit counter-evidence before disposition. An adjudication that skips the counter-evidence window is void regardless of its correctness — process is what makes the outcome defensible.

The appeal path and the Trust-delta suspension path are the lot\u2019s and the supplier\u2019s protections. This module closes with the capstone: three full adjudications graded against the key.
      `),
    ], assessment('scenario', 'C8 capstone adjudications', 'scenarioPass', [
      choice('Counter-evidence must be invited…', [
        ['a', 'After the disposition is signed'],
        ['b', 'Within the 24-hour notification window, before disposition'],
        ['c', 'Only for Tier 3'],
        ['d', 'Only if the supplier asks twice'],
      ], 'b'),
      choice('Skipping the counter-evidence window makes the adjudication…', [
        ['a', 'Faster'],
        ['b', 'Void regardless of correctness'],
        ['c', 'Cheaper'],
        ['d', 'Binding'],
      ], 'b'),
      numeric('Adjudication: original $4.12/lb, documented degradation factor 0.75, ops cost $0.06/lb. Enter the adjusted price per lb.', '3.15', PASS_THRESHOLDS.repricingExactness),
    ])),
  ],
};

// ---------------------------------------------------------------------------
// Track D — Producer & Collector (plain register, Vietnamese-first)
// ---------------------------------------------------------------------------

const trackD: CourseSeed = {
  id: eduUuid(0, 4),
  slug: 'track-d-producer-collector',
  track: 'D',
  title: 'Producer & Collector',
  audience: 'producer_collector',
  credentialType: 'PRODUCER_ONBOARDED',
  isGating: false, // advisory — never gates a floor payment (spec §3 hard rule)
  optional: false,
  modules: [
    module('D1 · You are paid twice', 'revenue-share§1', [
      lesson('Floor payment and revenue share are separate', 10, 'revenue-share§1', `
You are paid twice. The floor payment — \${{policy.floorPerLb}} per lb — arrives when your lot is verified at receiving. The revenue share arrives later, when the lot sells. Neither replaces the other, and a delay in the second never cancels the first.

If anyone — a collector, an agent, anyone — tells you the floor payment depends on the final sale, that is wrong. The floor is yours on verification.
      `),
    ], assessment('knowledge_check', 'D1 comprehension check', 'knowledgeCheckPass', [
      choice('When do you receive the floor payment?', [
        ['a', 'When the lot sells to a roaster'],
        ['b', 'When the lot is verified at receiving'],
        ['c', 'After 12 months'],
        ['d', 'When the collector decides'],
      ], 'b'),
      choice('The revenue share…', [
        ['a', 'Replaces the floor payment'],
        ['b', 'Is paid in addition to the floor payment when the lot sells'],
        ['c', 'Is only for collectors'],
        ['d', 'Is optional'],
      ], 'b'),
    ])),
    module('D2 · Reading your True Price Receipt', 'revenue-share§5.2', [
      lesson('Every line on the receipt, explained', 15, 'revenue-share§5.2', `
Your receipt shows every number used to pay you: net weight, cup score, tier, floor price, final sale price, each deduction listed one by one, your share percentage, and the final amount. Nothing is hidden inside a total.

This lesson walks your own most recent receipt line by line. By the end you can check our arithmetic against us — that is the point of the receipt.
      `),
    ], assessment('knowledge_check', 'D2 comprehension check', 'knowledgeCheckPass', [
      choice('Which of these appears as its own line on the receipt?', [
        ['a', 'Only the final amount'],
        ['b', 'Net weight, cup score, tier, deductions, share % and amount — each itemised'],
        ['c', 'Only the cup score'],
        ['d', 'Only the weight'],
      ], 'b'),
      choice('The receipt exists so that…', [
        ['a', 'You can check the company\u2019s arithmetic against the company'],
        ['b', 'The tax office is satisfied'],
        ['c', 'Collectors can charge fees'],
        ['d', 'Banks require it'],
      ], 'a'),
    ])),
    module('D3 · What a cup score is', 'revenue-share§4', [
      lesson('Ten attributes, three bowls, and why one decimal matters', 12, 'revenue-share§4', `
Trained tasters score your coffee on ten attributes — fragrance, flavour, aftertaste, acidity, body, balance, sweetness, uniformity, cleanliness, overall. Three bowls are tasted and the scores averaged. The result is one number with one decimal.

That decimal is money. A lot at {{policy.shareTier1Min}}.0 shares at {{policy.shareTier1Pct}} %; the same lot one tenth of a point lower shares at {{policy.shareTier2Pct}} %. Different tiers pay different shares, which is why the score is never rounded up or down.
      `),
    ], assessment('knowledge_check', 'D3 comprehension check', 'knowledgeCheckPass', [
      choice('How many bowls are tasted for a score?', [
        ['a', 'One'], ['b', 'Two'], ['c', 'Three, averaged'], ['d', 'Ten'],
      ], 'c'),
      choice('Why can one tenth of a point change what you are paid?', [
        ['a', 'It sounds better'],
        ['b', 'At a tier edge it moves the lot into a tier with a different revenue-share percentage'],
        ['c', 'It never changes anything'],
        ['d', 'Export rules'],
      ], 'b'),
    ])),
    module('D4 · The five tiers', 'revenue-share§5', [
      lesson('Score bands to share percentages, with worked arithmetic', 15, 'revenue-share§5', `
Five tiers map cup score to revenue-share percentage. Higher score, higher share: {{policy.shareTier1Min}} and above shares {{policy.shareTier1Pct}} %; from {{policy.shareTier2Min}}, {{policy.shareTier2Pct}} %; from {{policy.shareTier3Min}}, {{policy.shareTier3Pct}} %; from {{policy.shareTier4Min}}, {{policy.shareTier4Pct}} %; below that, no share.

The boundaries are exact: the same lot just below {{policy.shareTier2Min}} and at {{policy.shareTier2Min}} earns different money ({{policy.shareTier3Pct}} % against {{policy.shareTier2Pct}} %), and this lesson works that arithmetic with real numbers so you can see the boundary with your own figures.

Your tier is printed on your receipt. If the score on the receipt and the tier do not match the table, ask — that is what the receipt is for.
      `),
    ], assessment('knowledge_check', 'D4 comprehension check', 'knowledgeCheckPass', [
      choice('A lot scoring {{policy.shareTier2Min}} shares at a…', [
        ['a', 'Lower percentage than the same lot scoring just below it'],
        ['b', 'Higher percentage than the same lot scoring just below it'],
        ['c', 'Identical percentage to the lot just below it'],
        ['d', 'Zero percentage'],
      ], 'b'),
      choice('Where is your tier shown?', [
        ['a', 'Only at the warehouse'],
        ['b', 'On your True Price Receipt'],
        ['c', 'It is secret'],
        ['d', 'In the export contract only'],
      ], 'b'),
    ])),
    module('D5 · Moisture and drying', 'revenue-share§exhibit-a', [
      lesson('The target band and what both over- and under-drying cost', 12, 'revenue-share§exhibit-a', `
Moisture is measured at receiving, against the target band set by the agreement: {{policy.moistureMinPct}}–{{policy.moistureMaxPct}} %. Under-dried coffee risks mould and rejection; over-dried coffee loses weight you are paid on and can cost cup quality. Both directions cost you money.

Dry to the band, not below it. The receiving measurement is shown to you and printed on the receipt — you can check it.
      `),
    ], assessment('knowledge_check', 'D5 comprehension check', 'knowledgeCheckPass', [
      choice('Over-drying below the band costs you because…', [
        ['a', 'It does not cost anything'],
        ['b', 'You lose paid weight and can lose cup quality'],
        ['c', 'The coffee tastes better'],
        ['d', 'It speeds up shipping'],
      ], 'b'),
      choice('Where is the moisture measurement recorded?', [
        ['a', 'Nowhere'],
        ['b', 'On your receipt, measured at receiving'],
        ['c', 'Only in the collector\u2019s notebook'],
        ['d', 'Only if there is a dispute'],
      ], 'b'),
    ])),
    module('D6 · Disclosing a protocol deviation', 'revenue-share§7', [
      lesson('Disclosed deviation is not penalised; undisclosed is an exception', 12, 'revenue-share§7', `
If something went differently during processing — a drying delay, a rain event, a change in fermentation — tell us. A disclosed deviation is recorded and is not penalised. An undisclosed deviation discovered later is treated as a serious exception.

This distinction is worth money and is routinely misunderstood. Honesty at delivery is protected; silence discovered later is not.
      `),
    ], assessment('knowledge_check', 'D6 comprehension check', 'knowledgeCheckPass', [
      choice('You had a drying delay during processing. You should…', [
        ['a', 'Hide it and hope'],
        ['b', 'Disclose it at delivery — disclosed deviations are not penalised'],
        ['c', 'Blend the lot with another'],
        ['d', 'Wait for the cup score first'],
      ], 'b'),
      choice('An undisclosed deviation discovered later is…', [
        ['a', 'Also fine'],
        ['b', 'Treated as a serious exception'],
        ['c', 'Charged a small fee'],
        ['d', 'Ignored'],
      ], 'b'),
    ])),
    module('D7 · Your rights', 'revenue-share§9', [
      lesson('Scorecards, disputes, independent re-grade, exit, non-retaliation', 15, 'revenue-share§9', `
You may request a copy of every scorecard for your coffee. You may dispute a score. You may ask for an independent Q-Grader re-grade at the company\u2019s cost. If a floor payment is missed by {{policy.floorSlaMissDays}} days beyond its SLA, you may sell elsewhere. And no one may retaliate against you for using any of these rights.

These are contractual rights, not favours. Using them changes nothing about how your next lot is treated.
      `),
    ], assessment('knowledge_check', 'D7 comprehension check', 'knowledgeCheckPass', [
      choice('An independent Q-Grader re-grade for a farmer is paid by…', [
        ['a', 'The farmer'],
        ['b', 'The company'],
        ['c', 'The collector'],
        ['d', 'Nobody — it is not available'],
      ], 'b'),
      choice('If the floor payment SLA is missed by {{policy.floorSlaMissDays}} days, you may…', [
        ['a', 'Nothing'],
        ['b', 'Sell elsewhere'],
        ['c', 'Only complain'],
        ['d', 'Pay a penalty'],
      ], 'b'),
    ])),
    module('D8 · Collector obligations', 'revenue-share§exhibit-c', [
      lesson('Pass-through, remittance deadlines, and the audit right', 15, 'revenue-share§exhibit-c', `
Collectors carry obligations, not just margins: at least {{policy.collectorPassThroughPct}} % of the revenue share passes through to farmers, no more than {{policy.collectorRetainMaxPct}} % is retained, and the farmer\u2019s floor is remitted within {{policy.floorRemitBusinessDays}} business days. The schedule is Exhibit C of the agreement.

Farmers hold an audit right and a direct-to-farmer contact right. Collector status requires a signed pass-through attestation — an affirmation of these terms, retained as evidence, not a quiz.
      `),
    ]), // D8 is a signed attestation, not a quiz (spec §3) — attestation flow is a follow-up.
  ],
};

// ---------------------------------------------------------------------------
// Track E — Document Intake & Operator Calibration (closes scanner G-10)
// ---------------------------------------------------------------------------

const trackE: CourseSeed = {
  id: eduUuid(0, 5),
  slug: 'track-e-doc-intake-operator',
  track: 'E',
  title: 'Document Intake & Operator Calibration',
  audience: 'doc_intake_operator',
  credentialType: 'DOC_OPERATOR',
  isGating: true,
  optional: false,
  modules: [
    module('E1 · The queue discipline', 'scanner-plan§app-a.1', [
      lesson('Confidence-sorted, worked top-down', 15, 'scanner-plan§app-a.1', `
The review queue is sorted by OCR confidence and worked strictly top-down. Cherry-picking the easy documents makes the correction-rate metric lie — the metric exists to measure the model honestly, and it only measures honestly if operators do not select their own sample.

The discipline is the job. An operator who works the queue out of order is not being productive; they are corrupting the instrument.
      `),
    ], assessment('knowledge_check', 'E1 queue discipline check', 'knowledgeCheckPass', [
      choice('The review queue is worked…', [
        ['a', 'Easiest documents first'],
        ['b', 'Confidence-sorted, strictly top-down'],
        ['c', 'Newest first'],
        ['d', 'By supplier preference'],
      ], 'b'),
      choice('Why does cherry-picking corrupt the correction-rate metric?', [
        ['a', 'It does not'],
        ['b', 'The operator becomes the sampling method, so the metric no longer measures the model'],
        ['c', 'It slows the queue'],
        ['d', 'It uses more storage'],
      ], 'b'),
    ])),
    module('E2 · Accept-all-green, then the rest', 'scanner-plan§app-a.2', [
      lesson('What the bulk action covers — and what it does not', 12, 'scanner-plan§app-a.2', `
The accept-all-green bulk action accepts documents where every field is confidently extracted and nothing is flagged. It does not cover documents with any low-confidence field, any flag, or any unresolved match — those are reviewed one by one.

Bulk acceptance is a throughput tool, not a judgement. The judgement happens on the documents the bulk action leaves behind.
      `),
    ], assessment('knowledge_check', 'E2 bulk action check', 'knowledgeCheckPass', [
      choice('Accept-all-green covers documents where…', [
        ['a', 'Most fields look right'],
        ['b', 'Every field is confidently extracted and nothing is flagged'],
        ['c', 'The supplier is trusted'],
        ['d', 'The file is small'],
      ], 'b'),
      choice('A document with one low-confidence field is…', [
        ['a', 'Bulk-accepted'],
        ['b', 'Reviewed individually'],
        ['c', 'Deleted'],
        ['d', 'Auto-rejected'],
      ], 'b'),
    ])),
    module('E3 · Critical fields are read off the image, every time', 'scanner-plan§app-a.3', [
      lesson('A confident wrong number is the failure this process exists to catch', 15, 'scanner-plan§app-a.3', `
Critical fields — weights, dates, lot references, certificate numbers — are read off the document image with your eyes, every time, not glanced from the extraction panel. High OCR confidence is not correctness; a confident wrong number is precisely the failure this process exists to catch.

The moment you trust the green badge over the image, you have become the bug the queue was built to find.
      `),
    ], assessment('knowledge_check', 'E3 critical fields check', 'knowledgeCheckPass', [
      choice('Critical fields are verified by…', [
        ['a', 'Trusting high-confidence extraction'],
        ['b', 'Reading them off the document image, every time'],
        ['c', 'Spot-checking one in ten'],
        ['d', 'Asking the uploader'],
      ], 'b'),
      choice('The dangerous OCR failure is…', [
        ['a', 'Low confidence on a blurry scan'],
        ['b', 'A confident wrong number'],
        ['c', 'A missing page'],
        ['d', 'A slow upload'],
      ], 'b'),
    ])),
    module('E4 · Matching', 'scanner-plan§app-a.4', [
      lesson('Confirm or override; flag rather than force', 15, 'scanner-plan§app-a.4', `
Documents match to lots, shipments and counterparties. Confirm a match when the evidence supports it; override when it does not; and when neither is clean, flag rather than force. A wrongly linked document is worse than an unlinked one — the unlinked one is visible, the mislinked one poisons a lot record silently.

Force-matching to clear the queue is the one optimisation that costs more than it saves.
      `),
    ], assessment('knowledge_check', 'E4 matching check', 'knowledgeCheckPass', [
      choice('When a proposed match is uncertain you should…', [
        ['a', 'Force it to clear the queue'],
        ['b', 'Flag it rather than force it'],
        ['c', 'Accept and fix later'],
        ['d', 'Reject the document'],
      ], 'b'),
      choice('Why is a wrongly linked document worse than an unlinked one?', [
        ['a', 'It is not worse'],
        ['b', 'The unlinked one is visible; the mislinked one silently poisons a lot record'],
        ['c', 'It uses more disk space'],
        ['d', 'It breaks the scanner'],
      ], 'b'),
    ])),
    module('E5 · Rejection without penalty', 'scanner-plan§app-a.5', [
      lesson('Rejection carries no Trust penalty, deliberately', 10, 'scanner-plan§app-a.5', `
Rejecting a document carries no Trust penalty for the uploader. This is deliberate: if rejection punished the uploader, operators would hesitate to reject and uploaders would argue instead of fixing. Rejection is a request for a better document, nothing more.

Knowing this changes how you reject: promptly, with a clear reason, and without negotiation.
      `),
    ], assessment('knowledge_check', 'E5 rejection check', 'knowledgeCheckPass', [
      choice('Rejecting an uploader\u2019s document…', [
        ['a', 'Lowers their Trust score'],
        ['b', 'Carries no Trust penalty, deliberately'],
        ['c', 'Flags their account'],
        ['d', 'Charges a fee'],
      ], 'b'),
      choice('A good rejection is…', [
        ['a', 'Slow and cautious'],
        ['b', 'Prompt, with a clear reason'],
        ['c', 'Anonymous'],
        ['d', 'Rare'],
      ], 'b'),
    ])),
    module('E6 · Issuer class', 'scanner-plan§app-a.6', [
      lesson('Self-issued, counterparty, third-party, government', 12, 'scanner-plan§app-a.6', `
A document\u2019s weight depends on who issued it: self-issued documents carry the least evidential weight, counterparty-issued more, independent third-party more again, and government-issued the most. The weighting is not snobbery — it is incentive analysis.

When a self-issued document contradicts a government one, the contradiction is an exception, not a tie.
      `),
    ], assessment('knowledge_check', 'E6 issuer class check', 'knowledgeCheckPass', [
      choice('Which issuer class carries the most evidential weight?', [
        ['a', 'Self-issued'],
        ['b', 'Counterparty-issued'],
        ['c', 'Independent third party'],
        ['d', 'Government-issued'],
      ], 'd'),
      choice('A self-issued weight ticket contradicts a government phytosanitary certificate. This is…', [
        ['a', 'A tie — average them'],
        ['b', 'An exception — flag the contradiction'],
        ['c', 'Fine — self-issued wins'],
        ['d', 'Ignored'],
      ], 'b'),
    ])),
    module('E7 · Exceptions', 'scanner-plan§app-a.7', [
      lesson('Bundled PDFs, unsupported language, partial failure, contradictions', 15, 'scanner-plan§app-a.7', `
The four recurring exception shapes: bundled PDFs that must be split, unsupported languages that route to manual handling, partial page failures where only some pages extracted, and material contradictions between the document and lot data. Each has a defined handling path.

Calibration closes the track: every operator reviews the same {{policy.calibrationSetSize}} documents monthly, and inter-operator agreement is measured against the policy target — a recurring statistical assessment, not a one-time exam.
      `),
    ], assessment('knowledge_check', 'E7 exceptions check', 'knowledgeCheckPass', [
      choice('A bundled PDF containing three documents should be…', [
        ['a', 'Accepted as one'],
        ['b', 'Split and processed as separate documents'],
        ['c', 'Rejected'],
        ['d', 'Archived'],
      ], 'b'),
      choice('A material contradiction between a document and lot data is…', [
        ['a', 'Ignored if the document is government-issued'],
        ['b', 'An exception with a defined handling path'],
        ['c', 'Resolved in favour of the document always'],
        ['d', 'A Trust penalty'],
      ], 'b'),
    ])),
  ],
};

// Track E's recurring calibration assessment (spec §3: monthly calibration
// set, >90 % inter-operator agreement target from policy) attaches to module
// E7 alongside its knowledge check; exported separately and appended by
// flatAssessments().
export const TRACK_E_CALIBRATION: AssessmentSeed = assessment(
  'calibration',
  'E monthly calibration set (recurring)',
  'calibrationAgreementTarget',
  [],
);

// ---------------------------------------------------------------------------
// Track F — Buyer Literacy (optional, never gating; marketing that is true)
// ---------------------------------------------------------------------------

const trackF: CourseSeed = {
  id: eduUuid(0, 6),
  slug: 'track-f-buyer-literacy',
  track: 'F',
  title: 'Buyer Literacy',
  audience: 'roaster_buyer',
  credentialType: null,
  isGating: false,
  optional: true,
  modules: [
    module('F1 · Reading a verification record', 'buyer-education', [
      lesson('What the verification record tells you', 8, 'buyer-education', `
Every lot carries a verification record, and every bag's QR code opens it. Read it top to bottom:

- **The five badges** — origin verified, process documented, quality attested, logistics sealed, story published. A badge is green only when its evidence is on file; amber means in review; red means flagged. Tap one to read the evidence behind it.
- **The cup score as measured** — the three-cup average, with who cupped it and the tolerance band it was checked against.
- **Exceptions** — whether the lot ever sat inside an exception, and how it was disposed.
- **The receipt** — the floor the farmer was paid and the revenue share on top, line by line.

You do not have to trust the page: the Trust tab recomputes the proof in your browser and shows a forged record failing.
      `),
      lesson('Why nobody rounds a cup score up', 6, 'buyer-education', `
Cup scores are published unrounded because the decimal is where the truth lives. The score sets the farmer's revenue-share tier: {{policy.shareTier1Min}} and above shares {{policy.shareTier1Pct}} %, from {{policy.shareTier2Min}} it is {{policy.shareTier2Pct}} %, from {{policy.shareTier3Min}} it is {{policy.shareTier3Pct}} %, and from {{policy.shareTier4Min}} it is {{policy.shareTier4Pct}} %.

So a lot one tenth of a point below a tier edge and a lot on the edge pay the farmer different money. Rounding up would quietly move money; rounding down would take it. Publishing the decimal lets you see exactly which tier you paid into.
      `),
    ]),
    module('F2 · Samples and custody', 'buyer-education', [
      lesson('What a retained sample is — and why it still exists months later', 8, 'buyer-education', `
Auctum keeps a physical sample of your lot sealed in an evidence cabinet long after you bought the coffee. It is pulled from the middle of a full bag, sealed with tamper-evident tape, labelled, signed by two people, and logged every time the cabinet opens.

If quality is ever questioned — by you or by us — that sample is the reference both sides cup against, blind. It exists so a dispute has a fact to stand on rather than two memories. When a sample's seal is found broken, it is reported and never cupped.
      `),
      lesson('Sample-kit protocol', 6, 'buyer-education', `
Evaluation samples you receive follow the same custody discipline as evidence samples: sealed, labelled with the lot reference, and tracked from origin to your door. Check the seal and the label against the lot's verification record before you cup.

If the seal is broken or the label does not match, do not cup it — report it from the lot page. A sample that cannot be traced is not evidence, and the platform would rather send another than let you judge a lot on the wrong coffee.
      `),
    ]),
    module('F3 · Documentation', 'buyer-education', [
      lesson('EUDR documentation and what Auctum supplies', 8, 'buyer-education', `
For EU-bound coffee, the EU Deforestation Regulation (EUDR) requires the geolocation of every plot the coffee came from and evidence that the land was not deforested. Auctum supplies a documentation bundle with each lot: the plot polygons as GeoJSON, the harvest records that tie the lot to those plots, and the chain-of-custody log.

What Auctum supplies is the evidence; the due-diligence statement is filed by the operator placing the coffee on the EU market. Read the bundle before you file, and ask for anything missing before the coffee ships, not after.
      `),
    ]),
  ],
};

export const CURRICULUM: CourseSeed[] = [trackA, trackB, trackC, trackD, trackE, trackF];

/** Flattened views used by seeds, fixtures and routes. */
export interface FlatAssessment extends AssessmentSeed {
  moduleId: string;
  courseId: string;
}

export function flatAssessments(): FlatAssessment[] {
  const out: FlatAssessment[] = [];
  for (const course of CURRICULUM) {
    for (const mod of course.modules) {
      if (mod.assessment) out.push({ ...mod.assessment, moduleId: mod.id, courseId: course.id });
    }
  }
  // Track E recurring calibration (attaches to E7 alongside its check).
  const e7 = trackE.modules[6];
  out.push({ ...TRACK_E_CALIBRATION, moduleId: e7.id, courseId: trackE.id });
  return out;
}

/** Current (max) content version per course — seeds are all version 1. */
export function currentContentVersions(): Map<string, number> {
  const map = new Map<string, number>();
  for (const course of CURRICULUM) map.set(course.id, 1);
  return map;
}
