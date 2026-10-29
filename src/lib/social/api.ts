/**
 * Social layer client (HumHub model, rebuilt natively): spaces, streams, rich posts, reactions,
 * replies, follows, Commons, Cloudflare Stream video/live (through the `media` Edge Function)
 * and cupping groups. Every call goes through RLS-checked RPCs or tables.
 */
import { supabase } from "@/lib/supabase";

export interface MemberCard { id?: string; name: string; avatar?: string | null; persona?: string; profileId?: string; role?: string; submitted?: boolean }
export interface StreamRef { id: string; slug: string; name: string; description: string }
export interface SpaceSummary {
  id: string; slug: string; name: string; description: string; kind: "community" | "home" | "cupping"; scope: "all" | "trade" | "farmer";
  joinPolicy: "open" | "invite"; avatar: string | null; cover: string | null; homeOf: string | null; owner: MemberCard | null;
  lastActivityAt: string; memberCount: number; followerCount: number; postsThisWeek: number; memberPreview: MemberCard[];
  liveNow: { id: string; title: string } | null; myRole: "owner" | "moderator" | "member" | null; following: boolean; canRead: boolean;
  unread: number; streams: StreamRef[];
}
export type Reaction = "like" | "love" | "fire" | "clap" | "coffee" | "insight";
export interface LiveInfo { id: string; title: string; status: "idle" | "live" | "ended"; inputUid: string; host: string | null; replayUid: string | null; startedAt: string | null; endedAt: string | null; isHost: boolean }
export interface CuppingResult { cuppers: number; mean: number; median: number; min: number; max: number; sd: number; attributes: Record<string, number>; descriptors: string[] }
export interface PostDocument { path: string; name: string; size: number; mime: string }
export interface Post {
  id: string; spaceId: string; streamId: string | null; kind: "text" | "photo" | "video" | "live" | "cupping" | "document"; body: string; images: string[];
  documents: PostDocument[];
  tags: string[]; mentions: MemberCard[]; createdAt: string; editedAt: string | null; pinnedAt: string | null; hidden: boolean; hiddenReason: string | null;
  author: MemberCard; space: { id: string; slug: string; name: string; kind: string };
  reactions: Partial<Record<Reaction, number>>; reactionCount: number; recentReactors: string[]; myReaction: Reaction | null; commentCount: number;
  video: { id: string; uid: string; status: string; thumbnail: string | null; host: string | null; duration: number | null } | null;
  live: LiveInfo | null; lot: { id: string; name: string; origin: string | null; process: string | null } | null;
  cupping: { id: string; name: string; result: CuppingResult | null; lot: string } | null; mine: boolean; canModerate: boolean;
}
export interface Comment { id: string; parentId: string | null; body: string; createdAt: string; author: MemberCard; hidden: boolean; mine: boolean }
export interface CuppingGroup {
  id: string; name: string; protocol: "sca" | "cva"; sessionAt: string | null; location: string; notes: string; blind: boolean; maxCuppers: number;
  status: "open" | "scoring" | "closed"; result: CuppingResult | null; closedAt: string | null;
  lot: { id: string; name: string; origin: string | null; process: string | null; variety: string | null };
  space: { id: string; slug: string; name: string } | null; convener: MemberCard; farmer: MemberCard | null; roaster: MemberCard | null;
  members: MemberCard[]; links: { id: string; party: "farmer" | "roaster"; status: "pending" | "accepted" | "declined"; space: { slug: string; name: string }; canDecide: boolean }[];
  myRole: "convener" | "cupper" | "observer" | null; iAmCertified: boolean; myScore: Record<string, unknown> | null;
  scores: { cupper: string; total: number; descriptors: string[] }[] | null;
}

export const REACTIONS: { key: Reaction; glyph: string; label: string }[] = [
  { key: "like", glyph: "👍", label: "Like" },
  { key: "love", glyph: "❤️", label: "Love" },
  { key: "fire", glyph: "🔥", label: "Fire" },
  { key: "clap", glyph: "👏", label: "Bravo" },
  { key: "coffee", glyph: "☕", label: "Cheers" },
  { key: "insight", glyph: "💡", label: "Insightful" },
];

export const errText = (e: { message?: string } | null | undefined) => (e?.message ?? "unreachable").replace(/^.*?:\s*(?=[a-z])/i, "");

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(errText(error));
  return data as T;
}

/* ------------------------------------------------------------------ spaces */

export const homeSpace = () => rpc<{ id: string; slug: string; name: string }>("home_space");
export const mySpaces = () => rpc<SpaceSummary[]>("my_spaces");
export const discoverSpaces = (q?: string) => rpc<SpaceSummary[]>("discover_spaces", { p_q: q || null });
export const getSpace = (slug: string) => rpc<SpaceSummary | null>("space_get", { p_slug: slug });
export const markSeen = (spaceId: string) => rpc<void>("space_mark_seen", { p_space: spaceId }).catch(() => undefined);
export const joinSpace = (spaceId: string, code?: string | null) => rpc<string>("space_join", { p_space: spaceId, p_code: code ?? null });
export async function leaveSpace(spaceId: string, userId: string) {
  const { error } = await supabase.from("space_members").delete().eq("space_id", spaceId).eq("user_id", userId);
  if (error) throw new Error(errText(error));
}
export async function setFollowSpace(spaceId: string, on: boolean, userId: string) {
  const q = on
    ? supabase.from("space_follows").insert({ space_id: spaceId })
    : supabase.from("space_follows").delete().eq("space_id", spaceId).eq("user_id", userId);
  const { error } = await q;
  if (error && !/duplicate/.test(error.message)) throw new Error(errText(error));
}
export async function createSpace(input: { name: string; description: string; scope: "all" | "trade" | "farmer"; policy: "open" | "invite" }) {
  const slug = `${input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "space"}-${Math.random().toString(36).slice(2, 6)}`;
  // the owner is the creating member's own profile (accounts.profile_id, same resolution as
  // GoogleSync / farmertools) — never a placeholder uuid; the space_stamp trigger re-derives it
  // server-side from the account, so a missing profile fails loudly instead of writing a wrong owner
  const { data: auth } = await supabase.auth.getUser();
  const ownerProfileId = auth.user
    ? ((await supabase.from("accounts").select("profile_id").eq("user_id", auth.user.id).maybeSingle()).data as { profile_id: string | null } | null)?.profile_id ?? null
    : null;
  const { data, error } = await supabase.from("spaces")
    .insert({ slug, name: input.name.trim(), description: input.description.trim(), persona_scope: input.scope, join_policy: input.policy, owner_profile_id: ownerProfileId })
    .select("slug").single();
  if (error) throw new Error(errText(error));
  return (data as { slug: string }).slug;
}
export async function updateSpace(spaceId: string, patch: { name?: string; description?: string; avatar_path?: string | null; cover_path?: string | null }) {
  const { error } = await supabase.from("spaces").update(patch).eq("id", spaceId);
  if (error) throw new Error(errText(error));
}
export async function addStream(spaceId: string, name: string, description = "") {
  const { error } = await supabase.from("space_streams").insert({ space_id: spaceId, name: name.trim(), description });
  if (error) throw new Error(errText(error));
}
export async function removeStream(streamId: string) {
  const { error } = await supabase.from("space_streams").delete().eq("id", streamId);
  if (error) throw new Error(errText(error));
}
export const createInvite = (spaceId: string) => rpc<{ code: string; link: string }>("space_invite", { p_space: spaceId });
export async function spaceMembers(spaceId: string) {
  const { data } = await supabase.from("space_members").select("user_id,member_label,role").eq("space_id", spaceId).order("created_at");
  return (data as { user_id: string | null; member_label: string; role: string }[]) ?? [];
}
export const setRole = (spaceId: string, userId: string, role: "moderator" | "member") => rpc<string>("space_set_role", { p_space: spaceId, p_user: userId, p_role: role });

/* ------------------------------------------------------------------ posts */

export const spaceFeed = (spaceId: string, opts: { stream?: string | null; before?: string | null; tag?: string | null; limit?: number } = {}) =>
  rpc<Post[]>("space_feed", { p_space: spaceId, p_stream: opts.stream ?? null, p_before: opts.before ?? null, p_limit: opts.limit ?? 15, p_tag: opts.tag ?? null });
export type CommonsMode = "top" | "latest" | "following";
export const commonsFeed = (mode: CommonsMode, opts: { before?: string | null; offset?: number; tag?: string | null; limit?: number } = {}) =>
  rpc<Post[]>("commons_feed", { p_mode: mode, p_before: opts.before ?? null, p_offset: opts.offset ?? 0, p_limit: opts.limit ?? 15, p_tag: opts.tag ?? null });
export const getPost = (id: string) => rpc<Post | null>("space_post_get", { p_post: id });
export const trendingTags = () => rpc<{ tag: string; posts: number }[]>("trending_tags", { p_limit: 12 });

export async function createPost(input: { spaceId: string; streamId?: string | null; body: string; images?: string[]; documents?: PostDocument[]; videoId?: string | null; lotId?: string | null; mentions?: string[] }) {
  const { data, error } = await supabase.from("space_posts")
    .insert({ space_id: input.spaceId, stream_id: input.streamId ?? null, author_label: "", body: input.body, images: input.images ?? [],
              documents: input.documents ?? [], video_id: input.videoId ?? null, lot_id: input.lotId ?? null, mentions: input.mentions ?? [] })
    .select("id").single();
  if (error) throw new Error(errText(error));
  return (data as { id: string }).id;
}
export async function editPost(id: string, body: string) {
  const { error } = await supabase.from("space_posts").update({ body }).eq("id", id);
  if (error) throw new Error(errText(error));
}
export async function deletePost(id: string) {
  const { error } = await supabase.from("space_posts").delete().eq("id", id);
  if (error) throw new Error(errText(error));
}
export const pinPost = (id: string, on: boolean) => rpc<boolean>("space_pin", { p_post: id, p_on: on });
export const moderate = (kind: "post" | "comment", id: string, reason: string, hide: boolean) => rpc<string>("space_moderate", { p_kind: kind, p_id: id, p_reason: reason, p_hide: hide });
export const report = (kind: "post" | "comment", id: string, reason: string) => rpc<boolean>("space_report", { p_kind: kind, p_id: id, p_reason: reason });

export async function react(postId: string, userId: string, reaction: Reaction | null, previous: Reaction | null) {
  let error;
  if (reaction === null) ({ error } = await supabase.from("space_likes").delete().eq("post_id", postId).eq("user_id", userId));
  else if (previous) ({ error } = await supabase.from("space_likes").update({ reaction }).eq("post_id", postId).eq("user_id", userId));
  else ({ error } = await supabase.from("space_likes").insert({ post_id: postId, user_id: userId, reaction }));
  if (error) throw new Error(errText(error));
}

export const comments = (postId: string) => rpc<Comment[]>("space_comments_for", { p_post: postId });
export async function addComment(postId: string, body: string, parentId?: string | null) {
  const { error } = await supabase.from("space_comments").insert({ post_id: postId, body, author_label: "", parent_id: parentId ?? null });
  if (error) throw new Error(errText(error));
}
export async function deleteComment(id: string) {
  const { error } = await supabase.from("space_comments").delete().eq("id", id);
  if (error) throw new Error(errText(error));
}

export const searchMembers = (q: string) => rpc<MemberCard[]>("member_search", { p_q: q, p_limit: 6 });

/* ------------------------------------------------------------------ photos */

export const imageUrl = (path: string) => supabase.storage.from("space-images").getPublicUrl(path).data.publicUrl;

/** Downscale to ≤2000px and re-encode so phone photos fit the 3 MB bucket limit. */
async function shrink(file: File): Promise<Blob> {
  if (file.size < 1_500_000 && /image\/(jpeg|webp)/.test(file.type)) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size < 2_900_000) return blob;
  }
  throw new Error("that photo is too large even after compressing");
}
export async function uploadImage(file: File, userId: string): Promise<string> {
  const blob = await shrink(file);
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("space-images").upload(path, blob, { contentType: blob.type || "image/jpeg", upsert: false });
  if (error) throw new Error(errText(error));
  return path;
}

/* ------------------------------------------------------------------ documents (HumHub pattern) */

export const DOCUMENT_MIME_TYPES = [
  "application/pdf", "text/plain", "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/msword", "application/vnd.ms-excel",
] as const;
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Space documents live in a private bucket: a short-lived signed URL, issued only to a reader the Space allows. */
export async function documentUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from("space-documents").createSignedUrl(path, 300);
  if (error || !data) throw new Error("This document is only open to members of its Space.");
  return data.signedUrl;
}

export async function uploadDocument(file: File, userId: string): Promise<PostDocument> {
  if (!(DOCUMENT_MIME_TYPES as readonly string[]).includes(file.type)) throw new Error("PDF, Word, Excel, CSV or plain text only.");
  if (file.size > DOCUMENT_MAX_BYTES) throw new Error("documents are limited to 10 MB.");
  const ext = file.name.split(".").pop() ?? "pdf";
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("space-documents").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(errText(error));
  return { path, name: file.name.slice(0, 200), size: file.size, mime: file.type };
}

/* ------------------------------------------------------------------ video and live (Cloudflare Stream) */

async function media<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("media", { body });
  if (error) {
    const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(detail?.error ?? errText(error));
  }
  return data as T;
}
export const mediaConfig = () => media<{ enabled: boolean; maxVideoSeconds: number; maxUploadBytes: number }>({ action: "config" }).catch(() => ({ enabled: false, maxVideoSeconds: 0, maxUploadBytes: 0 }));

/** Upload straight to Cloudflare Stream with a one-time URL; reports progress 0–1. */
export async function uploadVideo(file: File, spaceId: string, onProgress: (p: number) => void): Promise<string> {
  const { mediaId, uploadURL } = await media<{ mediaId: string; uploadURL: string }>({ action: "video_upload", spaceId, name: file.name });
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", uploadURL);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("upload failed — check your connection"));
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
  return mediaId;
}
export const videoStatus = (mediaId: string) => media<{ status: string; thumbnail: string | null; playback_host: string | null }>({ action: "video_status", mediaId });
export const deleteVideo = (mediaId: string) => media<{ deleted: boolean }>({ action: "video_delete", mediaId });
export const liveCreate = (spaceId: string, title: string, streamId?: string | null) =>
  media<{ live: { id: string }; postId: string; whipUrl: string | null; rtmps: { url: string; streamKey: string } | null }>({ action: "live_create", spaceId, title, streamId: streamId ?? null });
export const liveCredentials = (liveId: string) => media<{ whipUrl: string | null; rtmps: { url: string; streamKey: string } | null }>({ action: "live_credentials", liveId });
export const liveStatus = (liveId: string) => media<{ status: LiveInfo["status"]; replay_uid: string | null }>({ action: "live_status", liveId });
export const liveEnd = (liveId: string) => media<{ status: string }>({ action: "live_end", liveId });

/** Cloudflare's player handles HLS, LL-HLS and WebRTC (WHEP) automatically. */
export const playerUrl = (host: string | null, uid: string) => (host ? `${host}/${uid}/iframe` : `https://iframe.videodelivery.net/${uid}`);

/* ------------------------------------------------------------------ cupping groups */

export const cuppingForSpace = (spaceId: string) => rpc<CuppingGroup[]>("cupping_groups_for_space", { p_space: spaceId });
/** Closed public cupping panels for a lot, newest first — the score cards on /scan/:lot. Anon-readable. */
export const cuppingForLot = (lotId: string) => rpc<CuppingGroup[]>("cupping_groups_for_lot", { p_lot: lotId });
export const cuppingOpen = () => rpc<CuppingGroup[]>("cupping_groups_open");
export const cuppingDetail = (id: string) => rpc<CuppingGroup | null>("cupping_group_detail", { p_group: id });
export const isCertifiedCupper = (userId: string) => rpc<boolean>("is_certified_cupper", { p_user: userId });
export const cuppingCreate = (a: { lot: string; name: string; sessionAt?: string | null; location?: string; roaster?: string | null; blind?: boolean; max?: number; notes?: string }) =>
  rpc<CuppingGroup>("cupping_group_create", { p_lot: a.lot, p_name: a.name, p_session_at: a.sessionAt || null, p_location: a.location ?? "", p_protocol: "sca",
    p_roaster: a.roaster || null, p_blind: a.blind ?? true, p_max: a.max ?? 8, p_notes: a.notes ?? "" });
export const cuppingJoin = (id: string) => rpc<string>("cupping_group_join", { p_group: id });
export const cuppingAdd = (id: string, userId: string, role: "cupper" | "observer") => rpc<string>("cupping_group_add", { p_group: id, p_user: userId, p_role: role });
export const cuppingStart = (id: string) => rpc<string>("cupping_group_start", { p_group: id });
export const cuppingSubmit = (id: string, scores: Record<string, number>, descriptors: string[], notes: string) =>
  rpc<{ total: number }>("cupping_submit", { p_group: id, p_scores: scores, p_descriptors: descriptors, p_notes: notes });
export const cuppingClose = (id: string) => rpc<CuppingResult>("cupping_group_close", { p_group: id });
/** A certified cupper's own solo score, logged and closed in one step (convene → start → submit → close
 *  chained server-side with max 1 seat) — the "CUPPING SCORE" ledger option and anywhere else a quick
 *  score belongs. Same consequences as a full panel: lands on the lot's public ledger, gets its own space,
 *  offered to the farmer's and roaster's spaces. Returns the closed group (ready for CuppingScoreCard). */
export const cuppingQuickScore = (a: { lot: string; scores: Record<string, number>; descriptors?: string[]; notes?: string; name?: string }) =>
  rpc<CuppingGroup>("cupping_quick_score", { p_lot: a.lot, p_scores: a.scores, p_descriptors: a.descriptors ?? [], p_notes: a.notes ?? "", p_name: a.name ?? null });
export const cuppingDecide = (linkId: string, accept: boolean) => rpc<string>("cupping_link_decide", { p_link: linkId, p_accept: accept });
export const roasterSearch = (q: string) => rpc<MemberCard[]>("roaster_search", { p_q: q });

/* ------------------------------------------------------------------ helpers */

export function timeAgo(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "A";

/** Share a link with the phone's share sheet, or copy it. */
export async function shareLink(path: string, title: string): Promise<"shared" | "copied"> {
  const url = `${window.location.origin}${path}`;
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch {
      /* fall back to copying */
    }
  }
  await navigator.clipboard?.writeText(url);
  return "copied";
}
