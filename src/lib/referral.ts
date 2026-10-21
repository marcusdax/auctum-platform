/**
 * Referral capture (refref pattern). A share link carries ?ref=CODE; whichever
 * page it lands on, the code is kept on this device (localStorage + a 30-day
 * first-party cookie) until the visitor claims it with their phone. Conversion
 * happens on the server at their first stamp — see 20261025000000_referrals.sql.
 */
const KEY = "auctum:ref";
const CODE_RE = /^[A-Z0-9-]{3,40}$/;

export interface StoredRef {
  code: string;
  at: string;
  path: string;
  claimed?: boolean;
}

export function captureRef(search: string, path: string): StoredRef | null {
  const raw = new URLSearchParams(search).get("ref");
  const code = raw?.trim().toUpperCase();
  if (!code || !CODE_RE.test(code)) return readRef();
  const prev = readRef();
  if (prev?.code === code) return prev;
  const ref: StoredRef = { code, at: new Date().toISOString(), path };
  try {
    localStorage.setItem(KEY, JSON.stringify(ref));
  } catch {
    /* storage blocked — the cookie below still holds it */
  }
  document.cookie = `auctum_ref=${encodeURIComponent(code)}; Max-Age=${30 * 86400}; Path=/; SameSite=Lax`;
  return ref;
}

export function readRef(): StoredRef | null {
  try {
    const v = localStorage.getItem(KEY);
    if (v) return JSON.parse(v) as StoredRef;
  } catch {
    /* fall through to the cookie */
  }
  const m = typeof document === "undefined" ? null : document.cookie.match(/(?:^|; )auctum_ref=([^;]+)/);
  return m ? { code: decodeURIComponent(m[1]), at: "", path: "/" } : null;
}

export function markClaimed() {
  const r = readRef();
  if (!r) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...r, claimed: true }));
  } catch {
    /* ignore */
  }
}
