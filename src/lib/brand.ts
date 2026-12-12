/**
 * The brand is a proper name. It is never translated, never made into an adjective, and never written in title case.
 *   BRAND       the name in prose, every language:  "Ask AUCTUM", "Hỏi AUCTUM", "Pregunta a AUCTUM".
 *   BRAND_MARK  the full mark, used where the brand stands on its own: logo lockups, headers, the footer,
 *               page titles, email headers and the certificate display.
 * The web address in a URL stays lowercase (auctum.coffee). Code identifiers (NewOnAuctum) are exempt.
 * docs/voice-and-terminology.md has the rule; scripts/voice.test.ts guards it.
 */
export const BRAND = "AUCTUM";
export const BRAND_MARK = "AUCTUM.COFFEE";
export const BRAND_DOMAIN = "auctum.coffee";

/** "AUCTUM.COFFEE — Your coffee business, in a box." */
export const pageTitle = (rest?: string): string => (rest ? `${BRAND_MARK} — ${rest}` : BRAND_MARK);

/** The line under a member's own brand on posters, signs and badges made with AUCTUM. */
export const BRAND_LINE = `${BRAND_MARK} · VERIFIED, FROM ORIGIN`;
