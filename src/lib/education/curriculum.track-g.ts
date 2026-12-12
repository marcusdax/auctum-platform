/**
 * Track G course seed — Fermentation Processing (Fermentation Lab + ledger QC verification).
 * Imported only by curriculum.ts — never by the browser.
 */
import { EXPANDED_G } from './bodies.track-g.ts';
import { assessment, choice, lesson, module, eduUuid, type CourseSeed } from './curriculum.shared.ts';

export function buildTrackG(): CourseSeed {
  return {
    id: eduUuid(0, 7),
    slug: 'track-g-fermentation-processing',
    track: 'G',
    title: 'Fermentation Processing',
    audience: 'producer_collector',
    credentialType: null,
    isGating: false,
    optional: true,
    modules: [
      module('G1 · Reading a Field Manual process', 'flavor-foundry-menu§field-manual', [
        lesson('How a Field Manual recipe card is built', 8, 'flavor-foundry-menu§field-manual', EXPANDED_G['How a Field Manual recipe card is built']),
      ], assessment('knowledge_check', 'G1 comprehension check', 'knowledgeCheckPass', [
        choice('Every QC check in the Fermentation Lab is measured against…', [
          ['a', 'Whatever the farmer expects that day'],
          ['b', 'The target table on the recipe card'],
          ['c', 'The previous harvest'],
          ['d', 'The buyer\'s request'],
        ], 'b'),
        choice('Your reading lands outside the card\'s target. You…', [
          ['a', 'Change the target to match'],
          ['b', 'Record what you measured and let the check fail'],
          ['c', 'Skip the reading'],
          ['d', 'Round it toward the target'],
        ], 'b'),
      ])),
      module('G2 · Readings: pH, Brix, temperature, time', 'flavor-foundry-menu§field-manual', [
        lesson('Taking a reading the ledger can trust', 8, 'flavor-foundry-menu§field-manual', EXPANDED_G['Taking a reading the ledger can trust']),
      ], assessment('knowledge_check', 'G2 comprehension check', 'knowledgeCheckPass', [
        choice('You re-check pH an hour after your last entry. You…', [
          ['a', 'Edit the earlier entry'],
          ['b', 'Log a new entry'],
          ['c', 'Average the two in your head'],
          ['d', 'Wait for the next day'],
        ], 'b'),
        choice('Which belongs with every Fermentation Lab reading?', [
          ['a', 'Nothing else — the number is enough'],
          ['b', 'Elapsed time, a photo and a short note'],
          ['c', 'The buyer\'s name'],
          ['d', 'The price per kilo'],
        ], 'b'),
      ])),
      module('G3 · Endpoints', 'flavor-foundry-menu§field-manual', [
        lesson('Endpoints and what ends a lot early', 8, 'flavor-foundry-menu§field-manual', EXPANDED_G['Endpoints and what ends a lot early']),
      ], assessment('knowledge_check', 'G3 comprehension check', 'knowledgeCheckPass', [
        choice('Per the Classic Washed card, the most common cause of vinegar or onion off-notes is…', [
          ['a', 'Over-fermenting past the endpoint window'],
          ['b', 'Washing too soon'],
          ['c', 'Picking ripe cherry'],
          ['d', 'Drying in the shade'],
        ], 'a'),
        choice('Readings have stalled short of the endpoint. The cards point you first to…', [
          ['a', 'Waiting longer without checking'],
          ['b', 'Checking temperature'],
          ['c', 'Adding sugar'],
          ['d', 'Ending the ferment now'],
        ], 'b'),
      ])),
      module('G4 · QC SOP check forms', 'fermentation-lab§qc', [
        lesson('Filling in a QC SOP check', 6, 'fermentation-lab§qc', EXPANDED_G['Filling in a QC SOP check']),
      ], assessment('knowledge_check', 'G4 comprehension check', 'knowledgeCheckPass', [
        choice('A QC check cannot be submitted without…', [
          ['a', 'A buyer\'s approval'],
          ['b', 'A photo'],
          ['c', 'A passing result'],
          ['d', 'A Feed post'],
        ], 'b'),
        choice('A check failed and you fixed the cause. You…', [
          ['a', 'Delete the failed check'],
          ['b', 'Sign a new check; both stay on the record'],
          ['c', 'Edit the failed check to pass'],
          ['d', 'Ask the platform to remove it'],
        ], 'b'),
      ])),
      module('G5 · Ledger QC verification', 'fermentation-lab§ledger', [
        lesson('How QC checks verify on the ledger', 8, 'fermentation-lab§ledger', EXPANDED_G['How QC checks verify on the ledger']),
      ], assessment('knowledge_check', 'G5 comprehension check', 'knowledgeCheckPass', [
        choice('A custom lot can move from fermentation to drying when…', [
          ['a', 'The farmer decides, whatever the checks say'],
          ['b', 'At least one fermentation check is on file and every check passes'],
          ['c', 'A roaster commits'],
          ['d', 'The harvest date passes'],
        ], 'b'),
        choice('Once a QC check is on the transparency log…', [
          ['a', 'The platform can edit it'],
          ['b', 'It can never be edited or removed'],
          ['c', 'It expires after the sale'],
          ['d', 'Only the signer can delete it'],
        ], 'b'),
      ])),
    ],
  };
}
