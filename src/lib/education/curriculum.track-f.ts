/**
 * Track F course seed (split from curriculum.ts; machinery lives in
 * curriculum.shared.ts). Imported only by curriculum.ts — never by the browser.
 */
import { EXPANDED_F } from './bodies.track-f.ts';
import {
  lesson,
  module,
  eduUuid,
  type CourseSeed,
} from './curriculum.shared.ts';

// ---------------------------------------------------------------------------
// Track F — Buyer Literacy (optional, never gating; marketing that is true)
// ---------------------------------------------------------------------------

export function buildTrackF(): CourseSeed {
  return {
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
      lesson('What the verification record tells you', 8, 'buyer-education', EXPANDED_F['What the verification record tells you']),
      lesson('Why nobody rounds a cup score up', 6, 'buyer-education', EXPANDED_F['Why nobody rounds a cup score up']),
    ]),
    module('F2 · Samples and custody', 'buyer-education', [
      lesson('What a retained sample is — and why it still exists months later', 8, 'buyer-education', EXPANDED_F['What a retained sample is — and why it still exists months later']),
      lesson('Sample-kit protocol', 6, 'buyer-education', EXPANDED_F['Sample-kit protocol']),
    ]),
    module('F3 · Documentation', 'buyer-education', [
      lesson('EUDR documentation and what AUCTUM supplies', 8, 'buyer-education', EXPANDED_F['EUDR documentation and what AUCTUM supplies']),
      lesson('EUDR documentation and what Auctum supplies', 8, 'buyer-education', EXPANDED_F['EUDR documentation and what Auctum supplies']),
    ]),
  ],
};
}
