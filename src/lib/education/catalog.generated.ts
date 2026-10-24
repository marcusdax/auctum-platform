/**
 * Generated education catalog (6 courses, 27 modules, 27 lessons, 25 assessments).
 * Produced by scripts/gen-education-catalog.mjs from the curriculum seed.
 * Regenerate after any curriculum/policy change: npm run gen:education.
 */
import type { CourseSeed } from './curriculum.ts';

export interface CatalogAssessment {
  id: string;
  kind: string;
  title: string;
  policyRef: string | null;
  itemCount: number;
  recurring: boolean;
}

export interface CatalogLesson {
  id: string;
  title: string;
  bodyMd: string;
  estMinutes: number;
  sourceRef: string;
  contentVersion: number;
  legalReviewRequired: boolean;
  vi?: { title: string; bodyMd: string };
}

export interface CatalogModule {
  id: string;
  code: string;
  titleKey: string;
  title: string;
  sourceRef: string;
  lessons: CatalogLesson[];
  assessments: CatalogAssessment[];
}

export interface CatalogCourse {
  id: string;
  slug: string;
  track: string;
  titleKey: string;
  title: string;
  credentialType: string | null;
  isGating: boolean;
  optional: boolean;
  contentVersion: number;
  modules: CatalogModule[];
}

export const EDUCATION_CATALOG: CatalogCourse[] = [
 {
  "id": "ed000000-0000-4000-8000-000000000001",
  "slug": "track-a-cupper-certification",
  "track": "A",
  "titleKey": "track.A",
  "title": "Cupper Certification",
  "credentialType": "CUPPER_TIER_2",
  "isGating": true,
  "optional": false,
  "contentVersion": 1,
  "modules": [
   {
    "id": "ed100000-0000-4000-8000-000000000001",
    "code": "A1",
    "titleKey": "module.A1",
    "title": "Why cupping is not an art",
    "sourceRef": "cupping-sop-governance",
    "lessons": [
     {
      "id": "ed200000-0000-4000-8000-000000000001",
      "title": "Governance: cup scores as financial instruments",
      "bodyMd": "Cupping at Auctum is governance, not craft theatre. A cup score is a financial instrument: it sets the tier, the tier sets the revenue-share percentage, and the percentage moves real money between the company and the farmer. A score that cannot be defended is not an opinion — it is a liability.\n\nFollow one lot through the machine. The coffee arrives, is weighed, and is verified at receiving. Verification triggers the floor payment: the farmer is paid before anyone knows what the lot will finally earn. Later the lot is cupped, the average lands on a tier or clear of a boundary, and that tier fixes the share the farmer receives when the lot sells. Every figure lands on the True Price Receipt, line by line. Nothing in that chain is decorative. Change the score and you change the payment — which is why the score must be produced by a process you can put in front of an arbitrator without flinching.\n\nThat is why the platform treats cupping authority as a credentialed grant, not a job description. The credential is issued when the track, the knowledge checks and the witnessed practicals are complete; it renews on a fixed term; and it answers to measurement for as long as you hold it. Every scored cup writes a calibration point, and the trend matters more than any single sitting. Mean variance beyond {{policy.driftThreshold}} against the references is a breach; sustained breaches lapse the credential. The system stops trusting the instrument before the instrument can move more money.\n\nInconsistency is fraud liability. If two sittings of the same coffee produce materially different scores, one of them is wrong, and whichever one was attached to a payment decision is now evidence. This is what the SCA cupping protocol is for: a defined roast colour, a defined grind, a defined water, a defined vessel and a defined timetable — not because the industry loves paperwork, but because two competent people cupping the same coffee under the same protocol should land within a narrow band, not a chasm. The World Coffee Research Sensory Lexicon exists for the same reason: shared physical references make a word like \"musty\" mean one thing in Buôn Ma Thuột and the same thing in Hamburg.\n\nWrite it down. The room log, the roast log, the calibration log, the scorecard, the sample seal — each is boring on the day it is made and decisive on the day a score is questioned. The creed of this track is simple: numbers before adjectives, records before recollections. You are not here to learn how to taste coffee; you already know how to taste coffee. You are here to learn how to produce a measurement that a farmer, a buyer and an arbitrator can all stand on — and to understand exactly whose money moves when you write a number down.\n\nEveryone downstream reads your number. The farmer reads it on the receipt. The buyer reads it on the verification record. The adjudicator reads it when a lot is disputed. The drift monitor reads it even when nobody else does. Write every score as if all four are watching, because all four are.\n\nThe modules that follow take this apart piece by piece: first the instrument itself — your nose and tongue, calibrated against references; then the shared vocabulary; then consistency over weeks; then the scorecard, the bands, the exception room, and the environment. Each module ends in an assessment that mirrors a real gate in the credential, because the credential is the point: when you hold it, your numbers move money, and the platform stands behind every one of them. Earn that by measuring, and the rest of this track is only practice.",
      "estMinutes": 25,
      "sourceRef": "cupping-sop-governance",
      "contentVersion": 1,
      "legalReviewRequired": false
     }
    ],
    "assessments": [
     {
      "id": "ed300000-0000-4000-8000-000000000001",
      "kind": "knowledge_check",
      "title": "A1 knowledge check",
      "policyRef": "knowledgeCheckPass",
      "itemCount": 3,
      "recurring": false
     }
    ]
   },
   {
    "id": "ed100000-0000-4000-8000-000000000002",
    "code": "A2",
    "titleKey": "module.A2",
    "title": "Sensory acuity",
    "sourceRef": "cupping-sop§phase1-wk1",
    "lessons": [
     {
      "id": "ed200000-0000-4000-8000-000000000002",
      "title": "Twenty reference aromas and five basic tastes",
      "bodyMd": "Week 1 of the certification sequence is acuity: {{policy.aromaKitSize}} reference aroma compounds and the five basic tastes at varying concentrations. The work is physical — a real aroma kit, real dilution series, real water, real cups — and the application's role is to record results, not to administer them.\n\nThe aroma work is a naming drill against chemistry. Each vial in the kit is a single reference compound or a faithful preparation of one. You smell blind, you name it, you check, you record the hit or the miss. The classic confusions are the curriculum: medicinal against phenolic, pipe tobacco against smoky, lemon against citric acidity remembered from a cup. Vietnamese cuppers meet an extra twist — the kit's references were built around washed arabica, while the coffee in front of you most days is Central Highlands robusta: bolder, more bitter, heavier in body, with its own fault signatures. Learn the references as references, then learn how they show up in the coffees you will actually score.\n\nThe taste work is a concentration ladder. Sweet, sour, salty, bitter and umami are prepared as aqueous dilutions at several strengths, and you rank and identify them blind. The point is not that coffee tastes salty; the point is calibration of intensity — learning what \"slight\" and \"pronounced\" feel like on the tongue so that when the scorecard asks for an intensity judgement, yours is anchored to something physical rather than to mood.\n\nThe pass bar is {{policy.aromaRequired}} of {{policy.aromaKitSize}} aroma identifications, logged in-app against the session, with the measured values recorded by a credentialed assessor. One short of the bar is a fail even if everyone in the room liked you — policy decides, not the room. Below the bar, the rest of the track is premature: lexicon placement and consistency work assume a nose and a tongue that detect the references reliably.\n\nPractical guidance from the people who run these sessions: smell in short sniffs, rest between vials, never chase a vial you have already fatigued on, and write your first impression before checking — the honest miss you record today is the calibration data that makes you pass next month.\n\nThe session discipline is boring and decisive: the kit at room temperature, vials opened one at a time, no perfumed anything in the room, results logged before the next vial opens. When you miss, record what you called it — the confusion pairs (medicinal against phenolic, lemon against citric) are the map of what to re-drill.\n\nWhy so much weight on a week of smelling bottles? Because everything after this week is vocabulary built on detection. A cupper who cannot reliably detect the reference cannot be trusted to find it at low intensity in a scored cup, where it changes money. Acuity first; judgement later; recording always.\n\nExpect the work to feel repetitive; that is the design. Detection thresholds drop with exposure — the compound you could not find on the first morning announces itself by the end of the week, and the difference is practice, not talent. Cuppers who have run this sequence before certification describe the same arc: confusion, then pattern, then the quiet confidence of knowing what you know. Trust the sequence, log every session, and let the numbers show the improvement your pride will want to claim early.",
      "estMinutes": 45,
      "sourceRef": "cupping-sop§phase1-wk1",
      "contentVersion": 1,
      "legalReviewRequired": false
     }
    ],
    "assessments": [
     {
      "id": "ed300000-0000-4000-8000-000000000002",
      "kind": "practical",
      "title": "A2 aroma identification practical",
      "policyRef": "sensoryAcuityPass",
      "itemCount": 0,
      "recurring": false
     }
    ]
   }
  ]
 }
];
