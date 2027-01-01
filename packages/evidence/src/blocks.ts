/** House Rule 4: every blocked state carries a code, a plain reason and a remedy. */
export interface Block {
  code: string;
  reason: string;
  remedy: string;
}
export const block = (code: string, reason: string, remedy: string): Block => ({ code, reason, remedy });

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]{2,}/;
const PHONE = /(?:\+?\d[\s().-]?){9,}\d/;
const COORD = /-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}/;

/** House Rule 7. Catches contact details and raw coordinates in free text. It does not catch a bare personal name. */
export function findPii(text: string): "email" | "phone" | "coordinates" | null {
  if (EMAIL.test(text)) return "email";
  if (COORD.test(text)) return "coordinates";
  if (PHONE.test(text)) return "phone";
  return null;
}

const OVERCLAIM = /\b(guarantee[ds]?|certified|EUDR[- ]compliant|deforestation[- ]free|risk[- ]free|immutable proof)\b/i;
export const findOverclaim = (text: string): string | null => OVERCLAIM.exec(text)?.[0] ?? null;
