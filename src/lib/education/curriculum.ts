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

Follow one lot through the machine. The coffee arrives, is weighed, and is verified at receiving. Verification triggers the floor payment: the farmer is paid before anyone knows what the lot will finally earn. Later the lot is cupped, the average lands on a tier or clear of a boundary, and that tier fixes the share the farmer receives when the lot sells. Every figure lands on the True Price Receipt, line by line. Nothing in that chain is decorative. Change the score and you change the payment — which is why the score must be produced by a process you can put in front of an arbitrator without flinching.

That is why the platform treats cupping authority as a credentialed grant, not a job description. The credential is issued when the track, the knowledge checks and the witnessed practicals are complete; it renews on a fixed term; and it answers to measurement for as long as you hold it. Every scored cup writes a calibration point, and the trend matters more than any single sitting. Mean variance beyond {{policy.driftThreshold}} against the references is a breach; sustained breaches lapse the credential. The system stops trusting the instrument before the instrument can move more money.

Inconsistency is fraud liability. If two sittings of the same coffee produce materially different scores, one of them is wrong, and whichever one was attached to a payment decision is now evidence. This is what the SCA cupping protocol is for: a defined roast colour, a defined grind, a defined water, a defined vessel and a defined timetable — not because the industry loves paperwork, but because two competent people cupping the same coffee under the same protocol should land within a narrow band, not a chasm. The World Coffee Research Sensory Lexicon exists for the same reason: shared physical references make a word like "musty" mean one thing in Buôn Ma Thuột and the same thing in Hamburg.

Write it down. The room log, the roast log, the calibration log, the scorecard, the sample seal — each is boring on the day it is made and decisive on the day a score is questioned. The creed of this track is simple: numbers before adjectives, records before recollections. You are not here to learn how to taste coffee; you already know how to taste coffee. You are here to learn how to produce a measurement that a farmer, a buyer and an arbitrator can all stand on — and to understand exactly whose money moves when you write a number down.

Everyone downstream reads your number. The farmer reads it on the receipt. The buyer reads it on the verification record. The adjudicator reads it when a lot is disputed. The drift monitor reads it even when nobody else does. Write every score as if all four are watching, because all four are.

The modules that follow take this apart piece by piece: first the instrument itself — your nose and tongue, calibrated against references; then the shared vocabulary; then consistency over weeks; then the scorecard, the bands, the exception room, and the environment. Each module ends in an assessment that mirrors a real gate in the credential, because the credential is the point: when you hold it, your numbers move money, and the platform stands behind every one of them. Earn that by measuring, and the rest of this track is only practice.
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
Week 1 of the certification sequence is acuity: {{policy.aromaKitSize}} reference aroma compounds and the five basic tastes at varying concentrations. The work is physical — a real aroma kit, real dilution series, real water, real cups — and the application's role is to record results, not to administer them.

The aroma work is a naming drill against chemistry. Each vial in the kit is a single reference compound or a faithful preparation of one. You smell blind, you name it, you check, you record the hit or the miss. The classic confusions are the curriculum: medicinal against phenolic, pipe tobacco against smoky, lemon against citric acidity remembered from a cup. Vietnamese cuppers meet an extra twist — the kit's references were built around washed arabica, while the coffee in front of you most days is Central Highlands robusta: bolder, more bitter, heavier in body, with its own fault signatures. Learn the references as references, then learn how they show up in the coffees you will actually score.

The taste work is a concentration ladder. Sweet, sour, salty, bitter and umami are prepared as aqueous dilutions at several strengths, and you rank and identify them blind. The point is not that coffee tastes salty; the point is calibration of intensity — learning what "slight" and "pronounced" feel like on the tongue so that when the scorecard asks for an intensity judgement, yours is anchored to something physical rather than to mood.

The pass bar is {{policy.aromaRequired}} of {{policy.aromaKitSize}} aroma identifications, logged in-app against the session, with the measured values recorded by a credentialed assessor. One short of the bar is a fail even if everyone in the room liked you — policy decides, not the room. Below the bar, the rest of the track is premature: lexicon placement and consistency work assume a nose and a tongue that detect the references reliably.

Practical guidance from the people who run these sessions: smell in short sniffs, rest between vials, never chase a vial you have already fatigued on, and write your first impression before checking — the honest miss you record today is the calibration data that makes you pass next month.

The session discipline is boring and decisive: the kit at room temperature, vials opened one at a time, no perfumed anything in the room, results logged before the next vial opens. When you miss, record what you called it — the confusion pairs (medicinal against phenolic, lemon against citric) are the map of what to re-drill.

Why so much weight on a week of smelling bottles? Because everything after this week is vocabulary built on detection. A cupper who cannot reliably detect the reference cannot be trusted to find it at low intensity in a scored cup, where it changes money. Acuity first; judgement later; recording always.

Expect the work to feel repetitive; that is the design. Detection thresholds drop with exposure — the compound you could not find on the first morning announces itself by the end of the week, and the difference is practice, not talent. Cuppers who have run this sequence before certification describe the same arc: confusion, then pattern, then the quiet confidence of knowing what you know. Trust the sequence, log every session, and let the numbers show the improvement your pride will want to claim early.
      `),
    ], assessment('practical', 'A2 aroma identification practical', 'sensoryAcuityPass', [])),
    module('A3 · The lexicon', 'cupping-sop§phase2-wk2-3', [
      lesson('Fifty descriptors against physical references', 60, 'cupping-sop§phase2-wk2-3', `
Weeks 2–3 build the shared vocabulary: fifty-plus World Coffee Research Sensory Lexicon descriptors, each learned against a physical reference standard, then drilled comparatively until placement is consistent. The lexicon exists so that "musty" means the same thing in Buôn Ma Thuột and in Hamburg.

The lexicon is descriptive, not poetic. Every entry pairs a name with a reference — a real preparation you can smell or taste — and an intensity note. "Blackberry" is not a mood; it is a specific reference at a specific strength. This is what separates the WCR system from marketing copy: two trained cuppers using the lexicon should independently write down overlapping descriptors for the same coffee, because both are matching the cup against the same physical anchors rather than against private memory.

Learn the families before the members. Fruity splits into berry, dried fruit, citrus and other fruit; the wheel runs from general to specific, and a placement drill asks first for the family, then for the exact term. The defects matter as much as the virtues. Over-fermentation is a chemistry story before it is a flavour: leave mucilage sugars with acetic acid bacteria too long and the cup tips toward vinegar; let mould into a slow drying bed and the cup turns musty; phenolic character reads as medicinal and antiseptic and never belongs in a clean lot. You will meet these words again in A6, where they stop being descriptors and start being escalation triggers.

Assessment is practical: {{policy.lexiconDescriptors}} or more descriptors placed consistently across drills, recorded by a credentialed assessor. "Consistently" is the operative word — placing a descriptor once is luck, placing it across repeated blind presentations is skill. The app stores the measured values and the assessor identity; the smelling happens in the room.

Drill honestly. When you miss, write the miss and the confusion pair — which two descriptors you mixed — because that pair is exactly what to re-drill. The lexicon is a shared instrument; every cupper who uses it loosely makes every score written with it less defensible.

The drills are comparative on purpose. You are not asked whether a coffee is "fruity" in the abstract; you are given references side by side and asked which family, then which member, and the drill repeats until your placements stop wandering. Vocabulary without anchors drifts within a month; vocabulary anchored to references survives.

Keep a personal reference map for the coffees this platform actually moves: the washed arabicas of the Central Highlands, the robustas that carry most Vietnamese volume, the pulped naturals and honeys from Brazil, the washed lots from Huila and Nariño. The lexicon term is the same everywhere; learning where each term shows up in these origins is the craft layer on top of it.

Two disciplines keep the lexicon honest in daily use. First, default to the driest true term: the lexicon rewards precision, and "ferment" written calmly and correctly protects a farmer better than "winey" written generously. Second, never borrow a descriptor you could not anchor — if you have not smelled the reference, you are guessing with someone else's word. The practical at the end of this module is graded by a credentialed assessor watching exactly these habits: placement against references, consistency across repetitions, and an honest record of the misses.
      `),
    ], assessment('practical', 'A3 lexicon placement practical', null, [])),
    module('A4 · Consistency', 'cupping-sop§phase3-wk4-6', [
      lesson('Same coffee, three sittings — variance is the signal', 60, 'cupping-sop§phase3-wk4-6', `
Weeks 4–6 are the heart of certification: the same coffee cupped in three sittings, ten panel cups against Q-Graders, and daily reference-coffee calibration across the phase. The measured quantities are self-variance, distance from the panel average, and reference drift over time.

Self-variance is the honest measure of an instrument: cup the identical coffee on separate occasions and ask how far your scores spread. The platform expects your sittings to hold inside {{policy.selfVarianceLimit}} of each other. Nobody is perfectly repeatable; everybody is measurable. What the certification asks is not that you never move, but that you move inside a band the business can price around.

Panel distance is the social half of the same measurement. You cup alongside Q-Graders and your score is compared with the panel average, which must stay inside {{policy.panelConsistency}}. A cupper who is self-consistent but consistently far above the panel is not a fine palate — they are a miscalibrated instrument, and their scores would systematically overpay or underpay farmers against the market's reference frame.

Reference drift is the slow failure. You cup the same reference coffee daily, and the reference keeps you honest because it cannot change much; if your score on it wanders beyond {{policy.referenceDriftLimit}}, the instrument is drifting — fatigue, illness, a changed grinder, a changed water. Drift is not a moral failing; ignoring it is.

Every scored cup writes a calibration data point, and the credential responds to the trend, not to a single sitting. Mean variance beyond {{policy.driftThreshold}} against the references is a breach: the credential goes to probation and the gates warn. Sustained breaches — {{policy.driftSustainedBreaches}} in a row — lapse it entirely, and only an in-band calibration reinstates it. A quiz never reinstates a drifted cupper, because the problem was never knowledge.

Practical discipline: cup at the same time of day, never cup hungry or straight after a meal or a cigarette, retire from the table when your palate is fatigued, and record the sitting even when it went badly. The dashboard generalises the cupper-performance record the industry has always kept on paper; it is what later drives drift flagging, and it is only as honest as the points you feed it.

When a sitting goes wrong — illness, a missed calibration, a room that was off — say so in the record rather than averaging the bad day into silence. A labelled bad sitting is data; a hidden one is contamination. And when you disagree with the panel, the right response is curiosity, not defence: re-cup the reference, check the room, then argue if the numbers still say you are right.

It helps to name what the three measurements catch. Self-variance catches an unstable instrument. Panel distance catches a biased one. Reference drift catches an instrument that was fine last month and is quietly leaving. A cupper can pass any single day and fail the trend; the certification is built on the trend because the money moves on the trend. When you eventually cup a lot whose score sets a farmer's tier, the number will carry your name and your calibration history at once — this phase is where that history is made.
      `),
    ], assessment('calibration', 'A4 consistency calibration', null, [])),
    module('A5 · The scorecard', 'cupping-sop§4.2-4.3', [
      lesson('Ten attributes, three-cup average, half-point precision', 40, 'cupping-sop§5.3', `
The scorecard has ten attributes; the lot score is the average of three cups, scored to half-point precision. Learn the form cold before you touch a production scorecard, because every number you write moves money.

The ten attributes: fragrance and aroma, flavour, aftertaste, acidity, body, balance, sweetness, uniformity, clean cup, and overall. The first seven are scaled judgements of quality and intensity. Uniformity, clean cup and sweetness behave differently — each is assessed across the cups of the set as a presence-or-absence judgement, so a single defective cup drags the attribute down for the whole set. Overall is the cupper's holistic call, and it is where a coffee whose parts read ordinary but whose ensemble sings earns its due — and where a technically clean but hollow coffee is marked down.

The arithmetic is fixed. Each attribute is scored, the attributes sum to the cup score, and the lot score is the average of the three cups at half-point precision. Work the example the assessment uses: cups at 84.00, 85.00 and 84.50 average to 84.50. That is the number that attaches to the lot, and it is kept to its decimal because the decimal is where the tiers live. A lot at {{policy.shareTier1Min}} and above shares at {{policy.shareTier1Pct}} %; from {{policy.shareTier2Min}} the share is {{policy.shareTier2Pct}} %. Rounding an 85.9 up to 86 would move the lot across a tier boundary and quietly hand the farmer money the coffee did not earn; rounding down takes money away. Both are falsification, not courtesy.

Discipline at the table: score each attribute before moving to the next, never revise an earlier attribute to make the total land somewhere, and never compute the sum in your head before the form is complete — anchoring on the total is how scores stop being measurements. If a cup in the set behaves oddly, the form has a place to say so; use it rather than smoothing the oddity into the numbers.

This module's check drills exactly these mechanics — attribute scoring, averaging, and what rounding silently does to a farmer's payment — before you are allowed to score a lot that pays someone.

Learn what each attribute is asking. Fragrance and aroma: the dry grounds, then the wet crust — the promise the cup makes. Flavour and aftertaste: the delivery and how long it stays. Acidity: quality, not quantity — lively and structured against sour and sharp; a fine robusta and a fine arabica both earn their acidity scores on their own terms. Body: the weight and texture of the liquor. Balance: whether the attributes cooperate. Sweetness, uniformity, clean cup: the hygiene attributes, judged across the whole set of cups. Overall: the cupper's synthesis, where a coffee is rewarded or marked down for how its parts come together.

A word on why the average is of three cups rather than five or one: one cup can hide a defective bean or exaggerate a lucky pour; a larger set multiplies cost and fatigue without buying much more truth. The set is sized so that a single off cup moves the average enough to notice but not enough to convict, and the uniformity attribute is where a genuinely inconsistent lot is caught instead. Respect the form's design before you wish it different — every field on it is a scar from a past dispute.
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
Verification is scored against tolerance bands that tighten as consequence rises: the same variance that is noise on a routine check is a dispute on a chain-of-custody question. The bands are policy values — {{policy.tolerance.tier1}}, {{policy.tolerance.tier2}} and {{policy.tolerance.tier3}} for the three tiers — read from the platform policy module. This lesson teaches the concept; the policy module owns the numbers.

The logic of tightening is the logic of evidence. A routine intake check exists to catch gross error, so its band is the widest. A verification that decides money gets a tighter band, because the cost of a wrong answer is a wrong payment. A cupping that will be quoted in a dispute gets the tightest band, because it must survive hostile scrutiny. When you record a verification, the system knows which band applies; your job is to know which band you are working under before you write the number, and to treat anything outside the band as a finding, not as a rounding opportunity.

Then there are the defects that bypass scoring entirely. Musty character — mould, earth, damp cellar — points at water where water should never have been: slow drying, a wet storage floor, a re-wetted bag. Phenolic character — medicinal, antiseptic, bandage — is a taint, not a style. Over-fermented character — vinegar, bruised fruit gone to rot — is the signature of fermentation left to acetic acid bacteria past the point of return. On the green-grading side, the SCA defect tables carry the same doctrine: full blacks, full sours and fungus damage are category defects that define the grade rather than dent it.

These are automatic escalations. A cupper who tastes a red-flag defect and scores around it has failed the procedure regardless of the number written down, because the score implies the lot is sound and the lot is not sound. Escalate, and let the exception process — tiers, panels, counter-evidence — do its work.

The scenario check for this module adjudicates exactly these calls: a variance inside the band that should be recorded and released, and a phenolic note that must escalate no matter how good the rest of the cup tastes.

Escalation is not an accusation; it is routing. The escalated lot enters the exception process, where the hold, the panel cupping and the counter-evidence window take over — Track C territory. Your contribution ends with a clean record: what you tasted, at what intensity, in which cup of the set. Write it while the cup is in front of you.

The red-flag list is deliberately short. If you find yourself wanting to extend it — "this is merely earthy, not musty" — that is exactly the moment to escalate and let the panel decide. The band tolerates disagreement about numbers; it never tolerates silence about defects.

Where do the bands come from? They are the same tolerance constants the platform uses everywhere a measurement is checked against a reference — intake arithmetic, verification cupping, re-pricing exactness — owned by the policy module so that a contract change updates content, assessments and grading in one move. That is why this lesson contains tokens instead of numbers: the concept you are learning is stable, and the policy values it references are one edit away from changing. Learn to read the band you are under, every time, from the system — never from memory.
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

Why blind? Because the strongest contaminant in sensory work is expectation. If you know which cup is the retained sample and which is the disputed coffee, you are no longer measuring — you are confirming. Blind presentation strips the label off both cups so the comparison answers the only question that matters: do these two coffees taste like the same lot? The triangle-test tradition in sensory science exists for the same reason — force the difference to announce itself rather than be assigned.

Why the retained sample? Because it is the only physical record of what the lot was when it arrived: pulled from the middle of a full bag, sealed on the floor, dual-signed, and logged every time the cabinet opens since. A cupping that does not present blind against it is a tasting, not a verification, and its score carries no weight in a disposition. If the retained sample's own custody is in question, that is a separate, more serious exception — you do not cup around it.

Why a panel for the higher tiers? Because a Tier 2 or Tier 3 finding moves large money or alleges a broken chain, and no single palate — however credentialed — should carry that alone. The panel averages out individual bias; the blind presentation removes shared bias; the retained sample anchors the comparison to fact.

Your duties inside the room: confirm the presentation is blind before you lift a spoon, score exactly as the scorecard teaches, record any red-flag defect as an escalation rather than a number, and write the session up the same day. Memory is not evidence; the written record is.

The scenarios in this module's assessment put you at both decisions — what a Tier 2 cupping requires, and when your score binds — because in an exception the procedure is the finding.

Document the session as if it will be read in arbitration, because it may be: who sat on the panel, how the cups were coded, what the retained sample's custody record showed, what each cupper scored before any discussion, and what was agreed after. The supplier's counter-evidence window runs on this record; a thin record weakens a correct finding, and a thick one survives an appeal.

One practical rule separates professionals from tasters here: no score talk until every scorecard is closed. The first spoken number anchors the room, and an anchored panel is a single cupper with extra mouths.

A note on your own state of mind inside an exception: someone in the building already wants an outcome — release, downgrade, reject — and you will feel which before anyone says it. The blind presentation protects you from the room as much as it protects the finding. Score what is in the cup, write what you scored, and let the disposition belong to the adjudicators. The moment a cupper starts steering toward a disposition, the evidence is contaminated and the exception has acquired a second problem.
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

Roast first, because the roast is the loudest variable you control. The sample roast is deliberately light and deliberately uniform: light enough that origin character is not roasted away, uniform enough that two samples of the same coffee cannot differ because the roaster had a morning. The rest window after roasting lets the coffee de-gas and settle; cupped too fresh it reads sharp and hollow, cupped too late it reads tired. The window is a policy value because consistency, not preference, is the goal.

Water is the solvent and therefore half the extraction. It must be clean, odour-free and consistent in mineral content — the same water every day, because a water change is a calibration change. It is heated to just off the boil and poured at a fixed point in the timetable. The grind is set slightly coarser than filter and checked: too fine and every cup over-extracts, too coarse and every cup thins out. The grinder is purged between samples so yesterday's coffee is not in today's cup.

The room itself is specified because perception is fragile: quiet, free of odours — no perfume, no lunch, no cleaning agents — with neutral light and enough space that cuppers do not hear each other's verdicts. Vessels are identical in size and material, because cup shape changes cooling and aroma delivery.

None of this is fussiness. Each check exists because a past dispute was lost or nearly lost on it. The daily checklist is the discipline, and the calibration log is the proof: when a farmer or a supplier questions a score months later, the log is what lets you say the instrument was in specification on the day, with the entry to show it.

The check for this module is a checklist competency — the roast colour window, the rest window, and why the log matters — the things you must run, not recite.

The timetable is fixed for the same reason: pour, break the crust, skim, and taste as the cups cool, at the same marks every session, because extraction does not pause while conversation happens. A cup judged hot and a cup judged cool are two different measurements; the timetable makes them one.

Run the checklist before the first pour, not after the first surprise: roast colour in the window, rest inside the window, water from the logged source, grinder purged and set, vessels matched, room quiet and odour-free, log open. Ten checks, every day, in writing. The day the log is missing is the day every score that touched the room gets weaker.

Origin reality belongs in this lesson too, because much of this platform's cupping happens in Đắk Lắk, not in a purpose-built lab: a borrowed room above a dry mill, a grinder shared with production, water that changes with the season. The checklist is what travels. Where a condition cannot be met — a generator humming next door, a water source that smells — the honest move is to record the deviation and postpone, not to cup through it. A score produced in a compromised room is compromised evidence, and nobody's tier should rest on it.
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
