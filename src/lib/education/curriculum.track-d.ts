/**
 * Track D course seed (split from curriculum.ts; machinery lives in
 * curriculum.shared.ts). Imported only by curriculum.ts — never by the browser.
 */
import { EXPANDED_D } from './bodies.track-d.ts';
import {
  assessment,
  choice,
  lesson,
  module,
  eduUuid,
  type CourseSeed,
} from './curriculum.shared.ts';

// ---------------------------------------------------------------------------
// Track D — Producer & Collector (plain register, Vietnamese-first)
// ---------------------------------------------------------------------------

export function buildTrackD(): CourseSeed {
  return {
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
      lesson('Floor payment and revenue share are separate', 10, 'revenue-share§1', EXPANDED_D['Floor payment and revenue share are separate']),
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
      lesson('Every line on the receipt, explained', 15, 'revenue-share§5.2', EXPANDED_D['Every line on the receipt, explained']),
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
      lesson('Ten attributes, three bowls, and why one decimal matters', 12, 'revenue-share§4', EXPANDED_D['Ten attributes, three bowls, and why one decimal matters']),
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
      lesson('Score bands to share percentages, with worked arithmetic', 15, 'revenue-share§5', EXPANDED_D['Score bands to share percentages, with worked arithmetic']),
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
      lesson('The target band and what both over- and under-drying cost', 12, 'revenue-share§exhibit-a', EXPANDED_D['The target band and what both over- and under-drying cost']),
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
      lesson('Disclosed deviation is not penalised; undisclosed is an exception', 12, 'revenue-share§7', EXPANDED_D['Disclosed deviation is not penalised; undisclosed is an exception']),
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
      lesson('Scorecards, disputes, independent re-grade, exit, non-retaliation', 15, 'revenue-share§9', EXPANDED_D['Scorecards, disputes, independent re-grade, exit, non-retaliation']),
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
      lesson('Pass-through, remittance deadlines, and the audit right', 15, 'revenue-share§exhibit-c', EXPANDED_D['Pass-through, remittance deadlines, and the audit right']),
    ]), // D8 is a signed attestation, not a quiz (spec §3) — attestation flow is a follow-up.
  ],
};
}

