/**
 * Track E course seed (split from curriculum.ts; machinery lives in
 * curriculum.shared.ts). Imported only by curriculum.ts — never by the browser.
 */
import {
  assessment,
  choice,
  lesson,
  module,
  eduUuid,
  type CourseSeed,
  type AssessmentSeed,
} from './curriculum.shared.ts';

// ---------------------------------------------------------------------------
// Track E — Document Intake & Operator Calibration (closes scanner G-10)
// ---------------------------------------------------------------------------

export function buildTrackE(): CourseSeed {
  return {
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

Bulk acceptance is a throughput tool, not a judgment. The judgment happens on the documents the bulk action leaves behind.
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

Force-matching to clear the queue is the one optimization that costs more than it saves.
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
        ['c', 'Resolved in favor of the document always'],
        ['c', 'Resolved in favour of the document always'],
        ['d', 'A Trust penalty'],
      ], 'b'),
    ])),
  ],
};
}

// Track E's recurring calibration assessment (spec §3: monthly calibration
// set, >90 % inter-operator agreement target from policy) attaches to module
// E7 alongside its knowledge check; exported separately and appended by
// flatAssessments().
export function buildTrackECalibration(): AssessmentSeed {
  return assessment(
    'calibration',
    'E monthly calibration set (recurring)',
    'calibrationAgreementTarget',
    [],
  );
}
