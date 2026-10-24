/**
 * Track C course seed (split from curriculum.ts; machinery lives in
 * curriculum.shared.ts). Imported only by curriculum.ts — never by the browser.
 */
import {
  PASS_THRESHOLDS,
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
// Track C — Exception Handling & Disposition (assessed hardest; touches money)
// ---------------------------------------------------------------------------

export function buildTrackC(): CourseSeed {
  return {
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
}
