/**
 * Track B course seed (split from curriculum.ts; machinery lives in
 * curriculum.shared.ts). Imported only by curriculum.ts — never by the browser.
 */
import {
  assessment,
  choice,
  lesson,
  module,
  eduUuid,
  type CourseSeed,
} from './curriculum.shared.ts';

// ---------------------------------------------------------------------------
// Track B — Retained Sample Custody
// ---------------------------------------------------------------------------

export function buildTrackB(): CourseSeed {
  return {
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
        ['c', 'Any bag, as long as it is labeled later'],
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

Assessment is practical: produce one compliant sealed sample under dual verification. The app records the result, the photos and the verifier — the bag itself is the artifact.
Assessment is practical: produce one compliant sealed sample under dual verification. The app records the result, the photos and the verifier — the bag itself is the artefact.
      `),
    ], assessment('practical', 'B3 compliant sealed sample', null, [])),
    module('B4 · Dual verification', 'sample-sop§4.3', [
      lesson('Supervisor and manager sign-off; what "intact" means', 20, 'sample-sop§4.3', `
No single person vouches for a sample. Supervisor and manager both sign, and "intact" has a precise meaning: seals unbroken, label fields complete and legible, no visual or olfactory anomaly. "Looks fine" is not intact.

The photo-judgment drill presents real seal photographs — some compliant, some not — graded against a key. It is cheap to run, genuinely hard, and directly transferable to the floor.
      `),
    ], assessment('knowledge_check', 'B4 photo-judgment drill', 'knowledgeCheckPass', [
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
}
