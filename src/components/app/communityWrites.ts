/**
 * Community & consumer write helpers — real Supabase INSERTs with graceful
 * local-only degradation. Every helper returns a result object instead of
 * throwing; pages render the optimistic UI first and stamp a mono note when
 * the ledger write lands (or fails over to local-only).
 *
 * Patterns implemented natively:
 *  - HumHub      → feed_posts composer + follows graph (Feed, Profile)
 *  - Kolibri/Frappe LMS → enrollments with progress + completion (Learn)
 *  - Open Food Facts  → scan_events page-view pings + live daily count (Scan)
 *  - Tips        → mobile-money rail tips with chained receipt total (Scan)
 */
import { supabase } from "@/lib/supabase";

export interface WriteResult {
  /** true when the row landed in Supabase */
  ok: boolean;
  /** mono note for the UI — stamp on success, explanation on failure */
  note: string;
}

const ok = (note: string): WriteResult => ({ ok: true, note });
const localOnly = (note: string): WriteResult => ({ ok: false, note });

async function insert(table: string, row: Record<string, unknown>): Promise<WriteResult> {
  try {
    const { error } = await supabase.from(table).insert(row);
    if (error) return localOnly(`LEDGER UNREACHABLE — KEPT LOCAL (${error.code ?? "ERR"})`);
    return ok("WRITTEN TO THE LEDGER ✓");
  } catch {
    return localOnly("OFFLINE — KEPT LOCAL, WILL NOT VANISH");
  }
}

/* ---------------- profiles (demo persona resolution) ---------------- */

/** Resolve a profile id by display-name fragment; falls back to the first
 *  farmer profile, then null. Used for demo author / tip recipient. */
export async function resolveProfileId(nameFragment?: string): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, display_name, persona_tier");
    if (error || !data || data.length === 0) return null;
    const rows = data as { id: string; display_name: string; persona_tier: string }[];
    if (nameFragment) {
      const frag = nameFragment.toLowerCase();
      const hit = rows.find((r) => frag.includes(r.display_name.toLowerCase()) || r.display_name.toLowerCase().includes(frag));
      if (hit) return hit.id;
      /* partial-token match (e.g. "Vuong" inside "Hiếu Vương" is diacritic-folded below) */
      const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").toLowerCase();
      const hit2 = rows.find((r) => fold(frag).includes(fold(r.display_name)) || fold(r.display_name).includes(fold(frag)));
      if (hit2) return hit2.id;
    }
    return rows.find((r) => r.persona_tier === "farmer")?.id ?? rows[0]?.id ?? null;
  } catch {
    return null;
  }
}

/* ---------------- Feed — HumHub pattern, native ---------------- */

export async function postFeedPost(input: {
  title: string;
  content: string;
  postType: string;
  personaScope: string;
  authorId: string | null;
}): Promise<WriteResult> {
  if (!input.title.trim() || !input.content.trim()) {
    return localOnly("EMPTY ENTRY — THE LEDGER ONLY HOLDS WHAT IS WRITTEN DOWN");
  }
  const res = await insert("feed_posts", {
    author_id: input.authorId,
    post_type: input.postType,
    persona_scope: input.personaScope,
    title: input.title.trim().slice(0, 180),
    content: input.content.trim().slice(0, 2000),
    like_count: 0,
  });
  if (res.ok) return ok(`POSTED TO THE LEDGER — ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`);
  return res;
}

export async function followProfile(followedId: string | null): Promise<WriteResult> {
  if (!followedId) return localOnly("FOLLOWED LOCALLY — PARTY NOT ON THE LEDGER");
  return insert("follows", { follower_id: null, followed_id: followedId });
}

/* ---------------- Learn — Kolibri / Frappe LMS pattern, native -------- */

export async function enrollCourse(input: {
  profileId: string | null;
  courseId: string;
  progress: number;
}): Promise<WriteResult> {
  const progress = Math.max(0, Math.min(100, Math.round(input.progress)));
  const row: Record<string, unknown> = {
    profile_id: input.profileId,
    course_id: input.courseId,
    progress,
  };
  if (progress >= 100) row.completed_at = new Date().toISOString();
  return insert("enrollments", row);
}

/** Resolve the course row for a curriculum lesson id (e.g. "A1"). */
export async function resolveCourseId(lessonId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.from("courses").select("id, title");
    if (error || !data || data.length === 0) return null;
    const rows = data as { id: string; title: string }[];
    const hit = rows.find((r) => r.title.toUpperCase().startsWith(lessonId.toUpperCase()));
    return (hit ?? rows[0])?.id ?? null;
  } catch {
    return null;
  }
}

/* ---------------- Scan — Open Food Facts pattern, native --------------- */

/** One row per page mount — the scan ping. */
export async function recordScanEvent(qrCode: string, listingId?: string | null): Promise<WriteResult> {
  const row: Record<string, unknown> = { qr_code: qrCode, scanned_at: new Date().toISOString() };
  if (listingId) row.listing_id = listingId;
  return insert("scan_events", row);
}

/** Live "verified N times today" — rows for this qr_code since day start.
 *  Returns null when unreachable so the caller falls back to 14 + local. */
export async function scansToday(qrCode: string): Promise<number | null> {
  try {
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const { count, error } = await supabase
      .from("scan_events")
      .select("id", { count: "exact", head: true })
      .eq("qr_code", qrCode)
      .gte("scanned_at", dayStart.toISOString());
    if (error || count == null) return null;
    return count;
  } catch {
    return null;
  }
}

/* ---------------- Tips — mobile-money rails ---------------------------- */

export type TipRail = "momo" | "zalopay" | "mpesa" | "telebirr";

export async function sendTip(input: {
  toProfileId: string | null;
  amountUsd: number;
  rail: TipRail;
}): Promise<WriteResult> {
  if (!(input.amountUsd > 0)) return localOnly("AMOUNT MUST BE A NUMBER ABOVE ZERO");
  if (!input.toProfileId) return localOnly("RECEIPT KEPT LOCAL — FARMER NOT RESOLVED ON THE LEDGER");
  const res = await insert("tips", {
    from_profile_id: null,
    to_profile_id: input.toProfileId,
    amount_usd: Math.round(input.amountUsd * 100) / 100,
    rail: input.rail,
  });
  if (res.ok) return ok("TIP CHAINED TO THE LEDGER ✓");
  return res;
}

/** Running tip total for a farmer, straight from the table. */
export async function tipTotalFor(toProfileId: string): Promise<number | null> {
  try {
    const { data, error } = await supabase
      .from("tips")
      .select("amount_usd")
      .eq("to_profile_id", toProfileId);
    if (error || !data) return null;
    return (data as { amount_usd: number }[]).reduce((s, r) => s + Number(r.amount_usd ?? 0), 0);
  } catch {
    return null;
  }
}

/* ---------------- session persistence (local layer) ------------------- */

export function readSessionJSON<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeSessionJSON(key: string, value: unknown): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode — session persistence unavailable */
  }
}
