/**
 * AUCTUM Supabase client + typed fetch helpers.
 * RULE: every fetch degrades gracefully — on error or empty result,
 * return the bundled fallback constant so pages never break.
 */
import { createClient } from "@supabase/supabase-js";
import {
  FALLBACK_PROFILES,
  FALLBACK_TOOLS,
  FALLBACK_LOTS,
  FALLBACK_TRUST_BADGES,
  FALLBACK_CUPPING_SCORES,
  FALLBACK_REVIEWS,
  FALLBACK_FEED_POSTS,
  FALLBACK_LISTINGS,
  FALLBACK_COURSES,
} from "@/lib/fallback-data";
import type {
  Profile,
  Tool,
  Lot,
  TrustBadge,
  CuppingScore,
  Review,
  FeedPost,
  Listing,
  Course,
  PersonaTier,
} from "@/lib/fallback-data";

// Override per environment with VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY (e.g. the local stack).
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || "https://mgibqeyjobhbuepxnoam.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_3QiLUqPT5x3Ec7bx7HFcbw_FNGKjCZ_";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

/** Which sign-in methods the project accepts right now, such as { email: true, google: false }. */
export async function authProviders(): Promise<Record<string, boolean>> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
    return ((await res.json()) as { external?: Record<string, boolean> }).external ?? {};
  } catch {
    return {};
  }
}

/**
 * Generic guarded table fetch. Returns fallback on error or empty rows.
 */
/**
 * Read a table, falling back to bundled fixtures when it is unreachable.
 * `emptyIsReal`: an empty live answer is the truth (e.g. demo rows hidden by RLS),
 * not a reason to show fixtures.
 */
async function guarded<T>(table: string, fallback: T[], opts: { emptyIsReal?: boolean } = {}): Promise<T[]> {
  try {
    const { data, error } = await supabase.from(table).select("*");
    if (error || !data || (data.length === 0 && !opts.emptyIsReal)) return fallback;
    return data as T[];
  } catch {
    return fallback;
  }
}

/** URL-safe handle: strips Vietnamese/Latin diacritics (đ → d) before slugging. */
export function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

interface LiveProfileRow {
  id: string;
  display_name: string;
  persona_tier: PersonaTier;
  tier_rank: number | null;
  business_name: string | null;
  bio: string | null;
  location: string | null;
  country: string | null;
  is_demo?: boolean | null;
}

/**
 * Live profiles have no `handle` column; derive one from the display name.
 * The bundled story profiles keep their handles (narrative pages link to
 * them); live rows are appended under their own derived handles.
 */
async function fetchLiveProfiles(): Promise<Profile[]> {
  // RLS hides is_demo profiles from everyone but admins (20261204000000); is_demo drives the admin DEMO label.
  let res = await supabase.from("profiles").select("id,display_name,persona_tier,tier_rank,business_name,bio,location,country,is_demo");
  if (res.error?.code === "42703") res = await supabase.from("profiles").select("id,display_name,persona_tier,tier_rank,business_name,bio,location,country"); // migration not applied yet
  const { data, error } = res;
  if (error || !data) throw error ?? new Error("profiles unavailable");
  return (data as LiveProfileRow[]).map((r) => ({
    id: r.id,
    handle: slugify(r.display_name),
    display_name: r.display_name,
    persona_tier: r.persona_tier,
    tier_rank: r.tier_rank ?? 1,
    region: [r.location, r.country].filter(Boolean).join(", ") || "—",
    bio: r.bio ?? r.business_name ?? "",
    is_demo: r.is_demo === true,
  }));
}

/**
 * profiles — the live table is the source of truth. The bundled story profiles
 * are an offline fallback only (database unreachable); they no longer override
 * or pad live rows, so hidden demo profiles stay hidden (Phase 1, decision 2).
 */
export async function fetchProfiles(): Promise<Profile[]> {
  try {
    return await fetchLiveProfiles();
  } catch {
    return FALLBACK_PROFILES;
  }
}

/** A handle that matches nothing returns null — never someone else's profile, never a fixture over a live row. */
export async function fetchProfileByHandle(handle: string): Promise<Profile | null> {
  const h = slugify(handle);
  try {
    return (await fetchLiveProfiles()).find((p) => p.handle === h) ?? null;
  } catch {
    return FALLBACK_PROFILES.find((p) => p.handle === h) ?? null;
  }
}

/** tools (drives Biz tool grids and inheritance) */
export async function fetchTools(): Promise<Tool[]> {
  return guarded<Tool>("tools", FALLBACK_TOOLS);
}

export async function fetchToolsByTier(tier: PersonaTier): Promise<Tool[]> {
  try {
    const { data, error } = await supabase.from("tools").select("*").eq("owner_tier", tier);
    if (error || !data || data.length === 0) {
      return FALLBACK_TOOLS.filter((t) => t.owner_tier === tier);
    }
    return data as Tool[];
  } catch {
    return FALLBACK_TOOLS.filter((t) => t.owner_tier === tier);
  }
}

/** lots — bundled story lots + every live lot, mapped to the Lot shape */
export async function fetchLots(): Promise<Lot[]> {
  try {
    const { data, error } = await supabase.from("lots").select("id,name");
    if (error || !data) return FALLBACK_LOTS;
    const live = await Promise.all((data as { id: string }[]).map((r) => fetchLiveLot(r.id)));
    return [...FALLBACK_LOTS, ...live.filter((l): l is Lot => l !== null)];
  } catch {
    return FALLBACK_LOTS;
  }
}

/** "LOT 26-007 · Vương Family Java Arabica" → { code: "26-007", title: "Vương Family Java Arabica" } */
function splitLotName(name: string): { code: string | null; title: string } {
  const m = name.match(/^(?:LOT\s+)?([\w-]+)\s*[·—-]\s*(.+)$/i);
  return m ? { code: m[1], title: m[2].trim() } : { code: null, title: name };
}

const shortHex = (h: string | null | undefined) => {
  const c = (h ?? "").replace(/[^a-zA-Z0-9]/g, "");
  return c.length >= 8 ? `${c.slice(0, 4).toUpperCase()}…${c.slice(-4).toUpperCase()}` : "0000…0000";
};

const fmtMonth = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).toUpperCase();
};

interface LiveLotRow {
  id: string;
  owner_id: string | null;
  name: string;
  origin: string | null;
  variety: string | null;
  process: string | null;
  harvest_date: string | null;
  altitude_m: number | null;
}

/**
 * Resolve a scanned lot code against the LIVE lots table (codes live inside
 * the lot name, e.g. "LOT 26-007 · …"), assembling producer, cup score,
 * realized farmgate ((floor + share) ÷ lb from farmer_payouts) and chain head.
 * Only codes with no live match fall back to the bundled demo lots.
 */
async function fetchLiveLot(code: string): Promise<Lot | null> {
  const want = code.toLowerCase();
  const { data, error } = await supabase.from("lots").select("id,owner_id,name,origin,variety,process,harvest_date,altitude_m");
  if (error || !data) return null;
  const row = (data as LiveLotRow[]).find((l) => l.id === code || splitLotName(l.name).code?.toLowerCase() === want);
  if (!row) return null;
  const { code: lotCode, title } = splitLotName(row.name);
  const [owner, cups, payouts, badges] = await Promise.all([
    row.owner_id
      ? supabase.from("profiles").select("display_name,business_name").eq("id", row.owner_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("cupping_scores").select("total_score").eq("lot_id", row.id),
    row.owner_id
      ? supabase.from("farmer_payouts").select("kind,amount_usd,lb,memo").eq("farmer_id", row.owner_id)
      : Promise.resolve({ data: null }),
    supabase.from("trust_badges").select("hash,prev_hash,created_at").eq("entity_id", row.id).order("created_at", { ascending: false }),
  ]);
  const o = owner.data as { display_name: string; business_name: string | null } | null;
  const cupRows = (cups.data ?? []) as { total_score: number }[];
  const cup = cupRows.length ? Math.round((cupRows.reduce((a, c) => a + Number(c.total_score), 0) / cupRows.length) * 100) / 100 : null;
  const lotPays = ((payouts.data ?? []) as { kind: string; amount_usd: number; lb: number | null; memo: string | null }[]).filter(
    (p) => (p.kind === "floor" || p.kind === "share") && lotCode != null && (p.memo ?? "").includes(lotCode)
  );
  const floorLb = lotPays.find((p) => p.kind === "floor")?.lb ?? null;
  const paid = lotPays.reduce((a, p) => a + Number(p.amount_usd), 0);
  const head = ((badges.data ?? []) as { hash: string | null; prev_hash: string | null }[])[0];
  return {
    id: row.id,
    lot_code: lotCode ?? row.id.slice(0, 8),
    name: title,
    producer: o?.display_name ?? "Producer on file",
    region: row.origin ?? "—",
    species: row.variety ?? "—",
    process: row.process ?? "—",
    altitude: row.altitude_m != null ? `${Number(row.altitude_m).toLocaleString("en-US")} masl` : "—",
    harvest_window: fmtMonth(row.harvest_date),
    farmgate_per_lb: floorLb && Number(floorLb) > 0 ? Math.round((paid / Number(floorLb)) * 100) / 100 : null,
    cup_score: cup,
    hash: shortHex(head?.hash),
    prev_hash: head?.prev_hash === "0x0" ? "GENESIS" : shortHex(head?.prev_hash),
  };
}

export async function fetchLotByCode(lotCode: string): Promise<Lot | null> {
  try {
    const live = await fetchLiveLot(lotCode);
    if (live) return live;
  } catch {
    /* unreachable — bundled lots below */
  }
  // an unknown code is not found — a scan must never show a different lot
  return FALLBACK_LOTS.find((l) => l.lot_code.toLowerCase() === lotCode.toLowerCase()) ?? null;
}

const LIVE_BADGE_TYPE: Record<string, TrustBadge["badge_type"]> = {
  origin_verified: "origin",
  process_documented: "process",
  quality_attested: "quality",
  logistics_sealed: "logistics",
  story_published: "story",
};

/** trust_badges (drives TrustStrip + HashChainBlock) */
/** True for a database row id. Demo records ("lot-002", "p-001") are bundled, never queried. */
export function isRowId(id: string | null | undefined): id is string {
  return !!id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export async function fetchTrustBadges(lotId?: string): Promise<TrustBadge[]> {
  if (!lotId) {
    // bundled story badges + live badges, live rows mapped from entity_id
    try {
      const { data: lots } = await supabase.from("lots").select("id");
      const live = await Promise.all(((lots ?? []) as { id: string }[]).map((l) => fetchTrustBadges(l.id)));
      return [...FALLBACK_TRUST_BADGES, ...live.flat().filter((b) => !FALLBACK_TRUST_BADGES.some((f) => f.id === b.id))];
    } catch {
      return FALLBACK_TRUST_BADGES;
    }
  }
  if (!isRowId(lotId)) return FALLBACK_TRUST_BADGES.filter((b) => b.lot_id === lotId);
  try {
    const { data, error } = await supabase
      .from("trust_badges")
      .select("id,entity_id,badge_type,status,evidence_note,hash,prev_hash,created_at")
      .eq("entity_id", lotId)
      .order("created_at", { ascending: true });
    if (error || !data || data.length === 0) {
      return FALLBACK_TRUST_BADGES.filter((b) => b.lot_id === lotId);
    }
    return (
      data as { id: string; entity_id: string; badge_type: string; status: string; evidence_note: string | null; hash: string | null; prev_hash: string | null }[]
    ).map((b) => ({
      id: b.id,
      lot_id: b.entity_id,
      badge_type: LIVE_BADGE_TYPE[b.badge_type] ?? "origin",
      status: b.status === "verified" || b.status === "flagged" ? b.status : "in_review",
      hash: shortHex(b.hash),
      prev_hash: b.prev_hash === "0x0" ? "GENESIS" : shortHex(b.prev_hash),
      evidence: b.evidence_note ?? "Evidence on file",
    }));
  } catch {
    return FALLBACK_TRUST_BADGES.filter((b) => b.lot_id === lotId);
  }
}

/** cupping_scores */
interface LiveCuppingRow {
  id: string;
  lot_id: string;
  panelist_id: string | null;
  total_score: number | string;
  notes: string | null;
  created_at: string;
}

const mapCupping = (r: LiveCuppingRow): CuppingScore => ({
  id: r.id,
  lot_id: r.lot_id,
  panelist: r.panelist_id ? `Panelist ${r.panelist_id.slice(0, 4).toUpperCase()}` : "Panel",
  score: Number(r.total_score),
  notes: r.notes ?? "",
  scored_at: r.created_at,
});

/** cupping_scores — live rows carry total_score; mapped to the CuppingScore shape */
export async function fetchCuppingScores(lotId?: string): Promise<CuppingScore[]> {
  if (lotId && !isRowId(lotId)) return FALLBACK_CUPPING_SCORES.filter((s) => s.lot_id === lotId);
  try {
    let q = supabase.from("cupping_scores").select("id,lot_id,panelist_id,total_score,notes,created_at");
    if (lotId) q = q.eq("lot_id", lotId);
    const { data, error } = await q;
    const live = !error && data ? (data as LiveCuppingRow[]).map(mapCupping).filter((s) => Number.isFinite(s.score)) : [];
    if (lotId) return live.length ? live : FALLBACK_CUPPING_SCORES.filter((s) => s.lot_id === lotId);
    return [...FALLBACK_CUPPING_SCORES, ...live];
  } catch {
    return lotId ? FALLBACK_CUPPING_SCORES.filter((s) => s.lot_id === lotId) : FALLBACK_CUPPING_SCORES;
  }
}

interface LiveReviewRow {
  id: string;
  reviewer_id: string | null;
  target_profile_id: string | null;
  rating: number;
  body: string | null;
  source: string | null;
}

/** reviews — bundled story reviews + live reviews (handles resolved from live profiles) */
export async function fetchReviews(subjectHandle?: string): Promise<Review[]> {
  const story = subjectHandle ? FALLBACK_REVIEWS.filter((r) => r.subject_handle === subjectHandle) : FALLBACK_REVIEWS;
  try {
    const [{ data, error }, profiles] = await Promise.all([
      supabase.from("reviews").select("id,reviewer_id,target_profile_id,rating,body,source"),
      fetchLiveProfiles(),
    ]);
    if (error || !data) return story;
    const handleOf = (id: string | null) => profiles.find((p) => p.id === id)?.handle ?? "auctum-member";
    const live = (data as LiveReviewRow[])
      .map((r) => ({
        id: r.id,
        subject_handle: handleOf(r.target_profile_id),
        author_handle: r.source === "google" ? "google-reviewer" : handleOf(r.reviewer_id),
        rating: Number(r.rating),
        body: r.body ?? "",
        verified_transaction: r.source !== "google",
      }))
      .filter((r) => !subjectHandle || r.subject_handle === subjectHandle);
    return [...story, ...live];
  } catch {
    return story;
  }
}

/** feed_posts */
export async function fetchFeedPosts(): Promise<FeedPost[]> {
  return guarded<FeedPost>("feed_posts", FALLBACK_FEED_POSTS, { emptyIsReal: true });
}

/** listings (lot / group_buy / cherry_bulk / custom_lot) */
export async function fetchListings(): Promise<Listing[]> {
  return guarded<Listing>("listings", FALLBACK_LISTINGS, { emptyIsReal: true });
}

/** courses */
export async function fetchCourses(): Promise<Course[]> {
  return guarded<Course>("courses", FALLBACK_COURSES);
}
