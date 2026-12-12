/**
 * Track A course seed (split from curriculum.ts; machinery lives in
 * curriculum.shared.ts). Imported only by curriculum.ts — never by the browser.
 */
import { EXPANDED_A } from './bodies.track-a.ts';
import {
  PASS_THRESHOLDS,
  TOLERANCE_BANDS,
} from './policy.ts';
import {
  assessment,
  choice,
  lesson,
  module,
  numeric,
  eduUuid,
  type CourseSeed,
} from './curriculum.shared.ts';

// ---------------------------------------------------------------------------
// Track A — Cupper Certification (flagship; SOP §1.2 seven-week sequence)
// ---------------------------------------------------------------------------

export function buildTrackA(): CourseSeed {
  return {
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
      lesson('Governance: cup scores as financial instruments', 25, 'cupping-sop-governance', EXPANDED_A['Governance: cup scores as financial instruments']),
    ], assessment('knowledge_check', 'A1 knowledge check', 'knowledgeCheckPass', [
      choice('A cup score at AUCTUM is best described as…', [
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
      lesson('Twenty reference aromas and five basic tastes', 45, 'cupping-sop§phase1-wk1', EXPANDED_A['Twenty reference aromas and five basic tastes']),
    ], assessment('practical', 'A2 aroma identification practical', 'sensoryAcuityPass', [])),
    module('A3 · The lexicon', 'cupping-sop§phase2-wk2-3', [
      lesson('Fifty descriptors against physical references', 60, 'cupping-sop§phase2-wk2-3', EXPANDED_A['Fifty descriptors against physical references']),
    ], assessment('practical', 'A3 lexicon placement practical', null, [])),
    module('A4 · Consistency', 'cupping-sop§phase3-wk4-6', [
      lesson('Same coffee, three sittings — variance is the signal', 60, 'cupping-sop§phase3-wk4-6', EXPANDED_A['Same coffee, three sittings — variance is the signal']),
    ], assessment('calibration', 'A4 consistency calibration', null, [])),
    module('A5 · The scorecard', 'cupping-sop§4.2-4.3', [
      lesson('Ten attributes, three-cup average, half-point precision', 40, 'cupping-sop§5.3', EXPANDED_A['Ten attributes, three-cup average, half-point precision']),
    ], assessment('knowledge_check', 'A5 scorecard check', 'knowledgeCheckPass', [
      choice('The lot score on an AUCTUM scorecard is…', [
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
      lesson('Tier bands and automatic escalation defects', 35, 'cupping-sop§5.1-5.2', EXPANDED_A['Tier bands and automatic escalation defects']),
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
        ['c', 'Escalate automatically — red-flag defects are not scoring judgments'],
        ['c', 'Escalate automatically — red-flag defects are not scoring judgements'],
        ['d', 'Ask the supplier to confirm the note'],
      ], 'c'),
      numeric('Reference 86.50, observed 84.00. Enter the absolute delta.', '2.50', PASS_THRESHOLDS.repricingExactness),
    ])),
    module('A7 · Cupping inside an exception', 'cupping-sop§6', [
      lesson('Single vs. panel, blind against the retained sample', 35, 'cupping-sop§6', EXPANDED_A['Single vs. panel, blind against the retained sample']),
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
      lesson('Environmental checklist and equipment calibration', 30, 'cupping-sop§app-b', EXPANDED_A['Environmental checklist and equipment calibration']),
    ], assessment('knowledge_check', 'A8 environment checklist', 'knowledgeCheckPass', [
      choice('The sample roast color target for cupping is…', [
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
}
