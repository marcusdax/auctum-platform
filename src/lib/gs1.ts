/**
 * GS1 Digital Link (GS1 standard; reference toolkit github.com/gs1, Apache-2.0) — just the parts a
 * coffee bag needs: GTIN validation (GTIN-8/12/13/14, mod-10 check digit) and the canonical web URI
 *   https://<domain>/01/<GTIN-14>[/10/<batch/lot>]
 * so one printed QR code is read by retail and GS1 scanner apps as GTIN + lot, and by any phone
 * camera as the Auctum scan page (the app resolves /01/… itself, on every host).
 */

/** GS1 mod-10 check digit for the digits before the check digit. */
export function gs1CheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const d = Number(body[body.length - 1 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

/** True for a GTIN-8, -12 (UPC-A), -13 (EAN) or -14 with a correct check digit. */
export function isGtin(raw: string | null | undefined): boolean {
  const s = (raw ?? "").replace(/\s|-/g, "");
  if (!/^\d+$/.test(s) || ![8, 12, 13, 14].includes(s.length)) return false;
  return gs1CheckDigit(s.slice(0, -1)) === Number(s[s.length - 1]);
}

/** GTIN as the 14 digits GS1 Digital Link uses (left-padded with zeros). */
export function gtin14(raw: string): string {
  const s = raw.replace(/\s|-/g, "");
  if (!isGtin(s)) throw new Error("not a valid GTIN");
  return s.padStart(14, "0");
}

/** A lot code may only use GS1 AI (10) characters (CSET 82), up to 20 of them. */
export const isGs1Lot = (lot: string) => /^[!"%&'()*+,\-./0-9:;<=>?A-Z_a-z]{1,20}$/.test(lot);

/** The canonical GS1 Digital Link URI for a product (and its lot, when known). */
export function digitalLink(origin: string, gtin: string, lot?: string | null): string {
  const base = `${origin.replace(/\/$/, "")}/01/${gtin14(gtin)}`;
  return lot && isGs1Lot(lot) ? `${base}/10/${encodeURIComponent(lot)}` : base;
}

/** Parse a Digital Link path ("/01/<gtin>[/10/<lot>][/21/<serial>]…"); null when it is not one. */
export function parseDigitalLink(path: string): { gtin: string; lot: string | null } | null {
  const m = path.match(/^\/01\/(\d{8,14})(?:\/(.*))?$/);
  if (!m || !isGtin(m[1])) return null;
  const rest = (m[2] ?? "").split("/").filter(Boolean);
  let lot: string | null = null;
  for (let i = 0; i + 1 < rest.length; i += 2) if (rest[i] === "10") lot = decodeURIComponent(rest[i + 1]);
  return { gtin: m[1].padStart(14, "0"), lot };
}
