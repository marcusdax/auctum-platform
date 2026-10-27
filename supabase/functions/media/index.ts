// media — videos and live broadcasts for Spaces, on Cloudflare Stream.
// The browser never sees the Stream token: this function hands out one-time upload URLs and, to
// the host only, a live input's broadcast credentials. Rows in space_media / space_lives are
// written here with the service role; members' permissions are checked as the member.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { admin, corsHeaders, json, userFromRequest } from "../_shared/billing.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

const MAX_VIDEO_SECONDS = 1800;
const LIVE_RECHECK_MS = 10_000;

function stream() {
  const account = setting("CLOUDFLARE_ACCOUNT_ID");
  const token = setting("CLOUDFLARE_STREAM_TOKEN");
  if (!account || !token) return null;
  // CLOUDFLARE_API_BASE exists only for the local mock; never set it on a hosted project
  const base = (Deno.env.get("CLOUDFLARE_API_BASE") ?? "https://api.cloudflare.com/client/v4").replace(/\/$/, "");
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(`${base}/accounts/${account}/stream${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data?.success === false) {
      const msg = data?.errors?.[0]?.message ?? `Cloudflare Stream answered ${r.status}`;
      throw Object.assign(new Error(msg), { status: r.status });
    }
    return data?.result ?? data;
  };
  return { call, token };
}

const originOf = (url: string | undefined | null) => {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  await loadSettings();
  const user = await userFromRequest(req);
  if (!user) return json({ error: "sign in" }, 401);
  const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: `Bearer ${bearer}` } },
    auth: { persistSession: false },
  });
  const db = admin();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const cf = stream();

  if (action === "config") return json({ enabled: !!cf, maxVideoSeconds: MAX_VIDEO_SECONDS, maxUploadBytes: 200 * 1024 * 1024 });
  if (!cf) return json({ error: "video is not switched on yet — a platform admin adds the Cloudflare Stream keys in Settings" }, 503);

  const canPost = async (spaceId: string) => {
    const { data } = await asUser.rpc("space_can_post", { p_space: spaceId });
    return data === true;
  };

  try {
    switch (action) {
      case "video_upload": {
        const spaceId = String(body.spaceId ?? "");
        if (!(await canPost(spaceId))) return json({ error: "join the space to post a video" }, 403);
        const seconds = Math.max(10, Math.min(Number(body.maxDurationSeconds) || MAX_VIDEO_SECONDS, MAX_VIDEO_SECONDS));
        const r = await cf.call("POST", "/direct_upload", {
          maxDurationSeconds: seconds,
          creator: user.id,
          meta: { name: String(body.name ?? "AUCTUM video").slice(0, 120), space: spaceId },
        });
        const { data: row, error } = await db.from("space_media")
          .insert({ uid: r.uid, owner_id: user.id, space_id: spaceId, status: "uploading" }).select("id").single();
        if (error) throw error;
        return json({ mediaId: row.id, uid: r.uid, uploadURL: r.uploadURL });
      }

      case "video_status": {
        const { data: m } = await db.from("space_media").select("*").eq("id", String(body.mediaId ?? "")).maybeSingle();
        if (!m || m.owner_id !== user.id) return json({ error: "not your video" }, 404);
        const v = await cf.call("GET", `/${m.uid}`);
        const state = String(v?.status?.state ?? "");
        const status = v?.readyToStream ? "ready" : state === "error" ? "error" : state === "pendingupload" ? "uploading" : "processing";
        const patch = {
          status,
          duration_s: typeof v?.duration === "number" && v.duration > 0 ? v.duration : null,
          thumbnail: v?.thumbnail ?? null,
          playback_host: originOf(v?.preview ?? v?.playback?.hls) ?? m.playback_host,
          error: status === "error" ? String(v?.status?.errorReasonText ?? "processing failed") : null,
          updated_at: new Date().toISOString(),
        };
        await db.from("space_media").update(patch).eq("id", m.id);
        return json({ mediaId: m.id, uid: m.uid, ...patch });
      }

      case "video_delete": {
        const { data: m } = await db.from("space_media").select("*").eq("id", String(body.mediaId ?? "")).maybeSingle();
        if (!m || m.owner_id !== user.id) return json({ error: "not your video" }, 404);
        await cf.call("DELETE", `/${m.uid}`).catch(() => null);
        await db.from("space_media").delete().eq("id", m.id);
        return json({ deleted: true });
      }

      case "live_create": {
        const spaceId = String(body.spaceId ?? "");
        const title = String(body.title ?? "").trim().slice(0, 120);
        if (!title) return json({ error: "give the broadcast a title" }, 400);
        if (!(await canPost(spaceId))) return json({ error: "join the space to go live" }, 403);
        const input = await cf.call("POST", "/live_inputs", {
          meta: { name: title, space: spaceId, host: user.id },
          recording: { mode: "automatic", timeoutSeconds: 60 },
        });
        const host = originOf(input?.webRTCPlayback?.url) ?? originOf(input?.webRTC?.url);
        const { data: live, error } = await db.from("space_lives")
          .insert({ space_id: spaceId, host_id: user.id, title, input_uid: input.uid, playback_host: host, status: "idle" })
          .select("*").single();
        if (error) throw error;
        await db.from("space_live_secrets").insert({
          live_id: live.id, whip_url: input?.webRTC?.url ?? null, rtmps_url: input?.rtmps?.url ?? null, rtmps_key: input?.rtmps?.streamKey ?? null,
        });
        // the announcement post, as the host (RLS and the post trigger check membership and ownership)
        const { data: post, error: pe } = await asUser.from("space_posts")
          .insert({ space_id: spaceId, author_label: "", body: title, live_id: live.id, stream_id: body.streamId ?? null }).select("id").single();
        if (pe) throw pe;
        return json({ live, postId: post.id, whipUrl: input?.webRTC?.url ?? null, rtmps: input?.rtmps ?? null });
      }

      case "live_credentials": {
        const { data: live } = await db.from("space_lives").select("*").eq("id", String(body.liveId ?? "")).maybeSingle();
        if (!live || live.host_id !== user.id) return json({ error: "only the host sees the broadcast keys" }, 403);
        const { data: s } = await db.from("space_live_secrets").select("*").eq("live_id", live.id).maybeSingle();
        return json({ whipUrl: s?.whip_url ?? null, rtmps: s ? { url: s.rtmps_url, streamKey: s.rtmps_key } : null });
      }

      case "live_status": {
        // anyone who can read the space may refresh; the database decides (RLS as the member)
        const { data: visible } = await asUser.from("space_lives").select("id").eq("id", String(body.liveId ?? "")).maybeSingle();
        if (!visible) return json({ error: "unknown broadcast" }, 404);
        const { data: live } = await db.from("space_lives").select("*").eq("id", visible.id).single();
        const fresh = live.last_checked_at && Date.now() - new Date(live.last_checked_at).getTime() < LIVE_RECHECK_MS;
        if (fresh || (live.status === "ended" && live.replay_uid)) return json(live);
        const lc = await fetch(`${live.playback_host}/${live.input_uid}/lifecycle`, { headers: { Authorization: `Bearer ${cf.token}` } })
          .then((r) => r.json()).catch(() => null);
        const patch: Record<string, unknown> = { last_checked_at: new Date().toISOString() };
        if (lc?.live && live.status !== "ended") {
          patch.status = "live";
          if (!live.started_at) patch.started_at = new Date().toISOString();
        } else if (live.status === "live") {
          patch.status = "ended";
          patch.ended_at = new Date().toISOString();
        }
        if ((patch.status ?? live.status) === "ended" && !live.replay_uid) {
          const videos = await cf.call("GET", `/live_inputs/${live.input_uid}/videos`).catch(() => []);
          const ready = (Array.isArray(videos) ? videos : []).find((v: { readyToStream?: boolean }) => v.readyToStream);
          if (ready) patch.replay_uid = ready.uid;
        }
        const { data: updated } = await db.from("space_lives").update(patch).eq("id", live.id).select("*").single();
        return json(updated);
      }

      case "live_end": {
        const { data: live } = await db.from("space_lives").select("*").eq("id", String(body.liveId ?? "")).maybeSingle();
        if (!live || live.host_id !== user.id) return json({ error: "only the host ends the broadcast" }, 403);
        await cf.call("PUT", `/live_inputs/${live.input_uid}`, { enabled: false }).catch(() => null);
        const { data: updated } = await db.from("space_lives")
          .update({ status: "ended", ended_at: live.ended_at ?? new Date().toISOString(), last_checked_at: null })
          .eq("id", live.id).select("*").single();
        return json(updated);
      }

      default:
        return json({ error: "unknown action" }, 400);
    }
  } catch (e) {
    const status = (e as { status?: number }).status;
    return json({ error: (e as Error).message }, status && status >= 400 && status < 500 ? 502 : 500);
  }
});
