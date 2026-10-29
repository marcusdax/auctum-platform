// profile-ai — AI-generated profile backgrounds (hero, storefront, Space cover) and short loop videos
// through sunra.ai. Server-side only: SUNRA_KEY never reaches the browser.
//
// Included in the plan under platform caps (no credit sales). Every request is reserved against the caps
// in the database first (profile_ai_reserve: on/off, $ monthly cap, per-member images / videos, model
// allowlist, eligibility, real-data-only surfaces). Results land as private drafts; nothing is public
// until the creator approves it, and approved images live under ai/… so every page labels them AI-GENERATED.
// Images: Supabase Storage. Videos: Cloudflare Stream (shared client with the media function).
import { admin, corsHeaders, json, userFromRequest } from "../_shared/billing.ts";
import { loadSettings, setting } from "../_shared/settings.ts";
import { originOf, stream } from "../_shared/stream.ts";
import { MARKETING, MARKETING_ASPECTS, MARKETING_STYLE, modelInput, shouldFallback, wanFallback } from "../_shared/marketingAi.ts";

const SUNRA = "https://api.sunra.ai/v1";
const DRAFTS = "profile-ai-drafts";

// the AUCTUM look: editorial, warm parchment and ink, room for type; never text, logos or real people
const STYLE =
  "Editorial photograph for a premium specialty coffee page. Warm parchment, deep ink and roasted-brown tones, " +
  "soft natural light, quiet composition with generous negative space on the left for a headline. " +
  "No text, no letters, no numbers, no logos, no watermarks, no recognizable people, no faces.";
const PERSONA_HINT: Record<string, string> = {
  farmer: "Setting: a coffee farm — cherries, raised drying beds, highland terraces.",
  roaster: "Setting: a roastery — drum roaster, green and roasted beans, cooling tray.",
  shop: "Setting: a café bar — espresso machine, ceramics, pour-over, morning light.",
  consumer: "Setting: a cupping table — bowls, spoons, fresh grounds.",
};
// kept short on purpose; sunra's own safety checker runs on every request as well
const BLOCKED = /\b(nude|naked|nsfw|sex|porn|gore|blood|weapon|gun|nazi|swastika|celebrity|trademark|logo of|in the style of [A-Z])/i;

type Gen = {
  id: string; user_id: string; surface: string; space_id: string | null; kind: "image" | "video"; model: string; prompt: string;
  status: string; sunra_request_id: string | null; est_cost_usd: number; cost_usd: number | null; draft_path: string | null;
  public_url: string | null; aspect?: string | null; stream_uid: string | null; error: string | null; created_at: string;
};

async function sunra(method: string, path: string, body?: unknown) {
  const key = setting("SUNRA_KEY");
  if (!key) throw Object.assign(new Error("AI backgrounds are not set up yet"), { status: 503 });
  const r = await fetch(`${SUNRA}${path}`, {
    method,
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = data?.error?.message ?? data?.message ?? `the image service answered ${r.status}`;
    throw Object.assign(new Error(String(msg)), { status: r.status });
  }
  return data;
}

/** The request body for each allowlisted model family, always at the fixed size and length (1K images; 720p, 5 s video). */
/** The request body for each allowlisted model family, always at the fixed size and length (1K images; 720p, 5 s video). */
/** first http(s) URL in a sunra output (images[0].url, video.url, …) */
function firstUrl(o: unknown): string | null {
  if (!o || typeof o !== "object") return null;
  const rec = o as Record<string, unknown>;
  if (typeof rec.url === "string" && /^https?:\/\//.test(rec.url)) return rec.url;
  for (const v of Object.values(rec)) {
    const u = Array.isArray(v) ? v.map(firstUrl).find(Boolean) ?? null : firstUrl(v);
    if (u) return u;
  }
  return null;
}

/** what the request actually cost, when sunra reports it */
function actualCost(res: Record<string, unknown>): number | null {
  const billing = res.billing as { amount?: string | number } | undefined;
  if (billing?.amount != null && !Number.isNaN(Number(billing.amount))) return Number(billing.amount);
  const out = (res.output ?? res) as { units?: number };
  if (typeof out?.units === "number") return out.units / 1000;
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  await loadSettings();
  const user = await userFromRequest(req);
  if (!user) return json({ error: "sign in" }, 401);
  const db = admin();
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  const signed = async (path: string | null) =>
    path ? (await db.storage.from(DRAFTS).createSignedUrl(path, 3600)).data?.signedUrl ?? null : null;
  const view = async (g: Gen) => ({
    id: g.id, surface: g.surface, kind: g.kind, status: g.status, prompt: g.prompt, spaceId: g.space_id, aspect: g.aspect ?? null, createdAt: g.created_at,
    error: g.error, publicUrl: g.public_url, streamUid: g.stream_uid,
    previewUrl: g.status === "draft" && g.kind === "image" ? await signed(g.draft_path) : null,
  });
  const mine = async (id: string) => {
    const { data } = await db.from("profile_ai_generations").select("*").eq("id", id).maybeSingle();
    return data && (data as Gen).user_id === user.id ? (data as Gen) : null;
  };
  const patch = (id: string, p: Record<string, unknown>) =>
    db.from("profile_ai_generations").update({ ...p, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();

  // expired drafts (pg_cron marks them) lose their files here; rows stay so the month's count is honest
  const purgeExpired = async () => {
    const { data } = await db.from("profile_ai_generations").select("id,draft_path,stream_uid").eq("status", "expired").limit(50);
    const cf = stream();
    for (const g of (data ?? []) as Gen[]) {
      if (g.draft_path) await db.storage.from(DRAFTS).remove([g.draft_path]).catch(() => null);
      if (g.stream_uid && cf) await cf.call("DELETE", `/${g.stream_uid}`).catch(() => null);
      await patch(g.id, { status: "deleted", draft_path: null });
    }
  };

  try {
    switch (action) {
      case "status": {
        const { data } = await db.rpc("profile_ai_eligibility", { p_user: user.id });
        return json({ ...(data ?? {}), videoReady: !!stream(), ready: !!setting("SUNRA_KEY") });
      }

      case "list": {
        await purgeExpired();
        const { data } = await db.from("profile_ai_generations").select("*").eq("user_id", user.id)
          .in("status", body.marketing ? ["queued", "running", "draft", "failed", "approved"] : ["queued", "running", "draft", "failed"])
          .in("surface", body.marketing ? MARKETING : ["hero", "storefront", "space_cover", "video"]).order("created_at", { ascending: false }).limit(20);
        return json({ items: await Promise.all(((data ?? []) as Gen[]).map(view)) });
      }

      case "generate": {
        await purgeExpired();
        const surface = String(body.surface ?? "");
        if (!["hero", "storefront", "space_cover", "video", ...MARKETING].includes(surface)) return json({ error: "pick hero, storefront, Space cover, video or a Marketing Studio format" }, 400);
        const isMarketing = MARKETING.includes(surface);
        const isVideo = surface === "video" || surface === "marketing_video";
        const aspect = isMarketing ? String(body.aspect ?? "") : null;
        if (isMarketing && !(MARKETING_ASPECTS as readonly string[]).includes(aspect!)) return json({ error: "pick a Marketing Studio format" }, 400);
        // real-data layouts (Patron, Foundry provenance, Cupper scores) never get generated imagery
        if (isMarketing && body.realData === true) return json({ error: "this layout uses real photos and real data only" }, 403);
        const idea = String(body.prompt ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
        if (idea.length < 3) return json({ error: "describe the scene in a few words" }, 400);
        if (BLOCKED.test(idea)) return json({ error: "that description isn't allowed — keep it to your coffee, place and craft" }, 400);
        if (isVideo && !stream()) return json({ error: "loop videos are not switched on yet — a platform admin adds the Cloudflare Stream keys" }, 503);
        const { data: s } = await db.from("profile_ai_settings").select("image_model,video_model,model_allowlist,model_prices").eq("id", 1).single();
        if (!s) return json({ error: "AI settings are missing" }, 503);
        const { data: acct } = await db.from("accounts").select("persona_tier").eq("user_id", user.id).maybeSingle();
        const { data: prof } = await db.from("profiles").select("appearance").eq("user_id", user.id).order("created_at").limit(1).maybeSingle();
        const hero = prof?.appearance?.hero?.url ?? null;
        let model = isVideo ? String(s.video_model) : String(s.image_model);
        // Marketing videos are text-to-video: they do not start from the profile cover
        if (isVideo && (isMarketing || !hero) && model.endsWith("/image-to-video")) {
          const t2v = model.replace(/\/image-to-video$/, "/text-to-video");
          if ((s.model_allowlist as string[]).includes(t2v)) model = t2v;
          else return json({ error: "set a hero image first — the loop video starts from it" }, 400);
        }
        const prompt = `${isMarketing ? MARKETING_STYLE : STYLE} ${PERSONA_HINT[acct?.persona_tier ?? ""] ?? ""} Scene: ${idea}${isVideo ? " Slow, subtle, seamless looping motion; locked-off camera." : ""}`;
        const { data: id, error: re } = await db.rpc("profile_ai_reserve", {
          p_user: user.id, p_surface: surface, p_space: body.spaceId ?? null, p_model: model, p_prompt: idea,
        });
        if (re) return json({ error: re.message }, re.code === "42501" ? 403 : 409);
        if (aspect) await patch(String(id), { aspect });
        try {
          const submit = (m: string) => sunra("POST", `/queue/${m}`, modelInput(m, prompt, surface, m.endsWith("/image-to-video") ? hero : null, aspect));
          let sub;
          try {
            sub = await submit(model);
          } catch (e) {
            // Seedance Pro Fast failed for a reason other than balance or policy: try Wan 3.0 once
            const alt = isVideo ? wanFallback(s.model_allowlist as string[], model) : null;
            if (!alt || !shouldFallback(e as { message?: string; status?: number })) throw e;
            sub = await submit(alt);
            const est = Number((s as { model_prices?: Record<string, number> }).model_prices?.[alt] ?? 0.5);
            await patch(String(id), { model: alt, est_cost_usd: est });
          }
          const { data: g } = await patch(String(id), { status: "running", sunra_request_id: sub.request_id });
          return json(await view(g as Gen));
        } catch (e) {
          // never submitted: release the reservation so it does not count
          // the provider's detail stays on the row for admins; members get plain copy and nothing is counted
          await patch(String(id), { status: "failed", cost_usd: 0, error: (e as Error).message.slice(0, 300) });
          console.error("profile-ai submit failed", (e as Error).message.slice(0, 300));
          return json({ error: "AI backgrounds are unavailable right now and nothing was counted. Uploads still work." }, 503);
        }
      }

      case "poll": {
        const g = await mine(String(body.id ?? ""));
        if (!g) return json({ error: "not your draft" }, 404);
        if (g.status !== "running" || !g.sunra_request_id) return json(await view(g));
        const st = await sunra("GET", `/queue/requests/${g.sunra_request_id}/status`);
        if (st.status !== "COMPLETED" && st.status !== "CANCELED") return json({ ...(await view(g)), queue: st.status });
        const res = await sunra("GET", `/queue/requests/${g.sunra_request_id}`).catch(() => ({}));
        const cost = actualCost(res);
        const url = firstUrl(res.output ?? res);
        if (st.status === "CANCELED" || st.success === false || !url) {
          const msg = st.error?.message ?? res.error?.message ?? "the image service could not make this one";
          const { data } = await patch(g.id, { status: "failed", cost_usd: cost ?? 0, error: String(msg).slice(0, 300) });
          return json(await view(data as Gen));
        }
        if (g.kind === "image") {
          const img = await fetch(url);
          if (!img.ok) throw new Error("could not fetch the generated image");
          const type = img.headers.get("content-type")?.includes("png") ? "image/png" : "image/jpeg";
          const path = `${user.id}/${g.id}.${type === "image/png" ? "png" : "jpg"}`;
          const up = await db.storage.from(DRAFTS).upload(path, new Uint8Array(await img.arrayBuffer()), { contentType: type, upsert: true });
          if (up.error) throw up.error;
          const { data } = await patch(g.id, { status: "draft", draft_path: path, cost_usd: cost ?? g.est_cost_usd });
          return json(await view(data as Gen));
        }
        const cf = stream();
        if (!cf) throw new Error("loop videos are not switched on yet");
        const v = await cf.call("POST", "/copy", { url, creator: user.id, meta: { name: "AUCTUM AI loop (draft)", kind: "profile_loop_ai", gen: g.id } });
        const { data } = await patch(g.id, { status: "draft", stream_uid: v.uid, cost_usd: cost ?? g.est_cost_usd });
        return json({ ...(await view(data as Gen)), streamHost: originOf(v?.preview ?? v?.playback?.hls) });
      }

      case "approve": {
        const g = await mine(String(body.id ?? ""));
        if (!g || g.status !== "draft") return json({ error: "nothing to approve" }, 404);
        const { data: prof } = await db.from("profiles").select("id,appearance").eq("user_id", user.id).order("created_at").limit(1).maybeSingle();
        if (!prof && g.surface !== "space_cover" && !MARKETING.includes(g.surface)) return json({ error: "no profile yet" }, 404);
        if (g.surface === "marketing_video") {
          // stays in Stream for the Studio to use; never written onto the profile
          const cf = stream();
          const v = cf ? await cf.call("GET", `/${g.stream_uid}`).catch(() => null) : null;
          if (!v?.readyToStream) return json({ error: "the video is still processing — try again in a minute" }, 409);
          const { data } = await patch(g.id, { status: "approved", decided_at: new Date().toISOString() });
          return json({ ...(await view(data as Gen)), streamHost: originOf(v?.preview ?? v?.playback?.hls) });
        }
        if (g.kind === "video") {
          const cf = stream();
          const v = cf ? await cf.call("GET", `/${g.stream_uid}`).catch(() => null) : null;
          if (!v?.readyToStream) return json({ error: "the video is still processing — try again in a minute" }, 409);
          const video = { uid: g.stream_uid, ai: true, host: originOf(v?.preview ?? v?.playback?.hls), thumbnail: v?.thumbnail ?? null, at: new Date().toISOString() };
          await db.from("profiles").update({ appearance: { ...(prof!.appearance ?? {}), video } }).eq("id", prof!.id);
          const { data } = await patch(g.id, { status: "approved", decided_at: new Date().toISOString() });
          return json(await view(data as Gen));
        }
        const file = await db.storage.from(DRAFTS).download(g.draft_path!);
        if (file.error) throw file.error;
        const ext = g.draft_path!.split(".").pop();
        const path = `ai/${user.id}/${g.id}.${ext}`;
        const contentType = ext === "png" ? "image/png" : "image/jpeg";
        if (g.surface === "space_cover") {
          const { data: sp } = await db.from("spaces").select("id,account_id").eq("id", g.space_id).maybeSingle();
          if (!sp || sp.account_id !== user.id) return json({ error: "only the Space owner can set its cover" }, 403);
          const { data: real } = await db.rpc("space_real_only", { p_space: sp.id });
          if (real) return json({ error: "this Space shows real photos only" }, 403);
          const up = await db.storage.from("space-images").upload(path, file.data, { contentType, upsert: true });
          if (up.error) throw up.error;
          await db.from("spaces").update({ cover_path: path }).eq("id", sp.id);
          const publicUrl = db.storage.from("space-images").getPublicUrl(path).data.publicUrl;
          await db.storage.from(DRAFTS).remove([g.draft_path!]);
          const { data } = await patch(g.id, { status: "approved", public_url: publicUrl, draft_path: null, decided_at: new Date().toISOString() });
          return json(await view(data as Gen));
        }
        if (g.surface === "marketing") {
          // approved Marketing Studio images live under ai/… (members cannot write there), so they stay labeled AI-GENERATED
          const mpath = `ai/${user.id}/marketing-${g.id}.${ext}`;
          const mu = await db.storage.from("profile-backgrounds").upload(mpath, file.data, { contentType, upsert: true });
          if (mu.error) throw mu.error;
          const publicUrl = db.storage.from("profile-backgrounds").getPublicUrl(mpath).data.publicUrl;
          await db.storage.from(DRAFTS).remove([g.draft_path!]);
          const { data } = await patch(g.id, { status: "approved", public_url: publicUrl, draft_path: null, decided_at: new Date().toISOString() });
          return json(await view(data as Gen));
        }
        const up = await db.storage.from("profile-backgrounds").upload(path, file.data, { contentType, upsert: true });
        if (up.error) throw up.error;
        const publicUrl = db.storage.from("profile-backgrounds").getPublicUrl(path).data.publicUrl;
        const look = { url: publicUrl, ai: true, overlay: "auto", tone: 0.45, focal: { x: 0.5, y: 0.5 }, at: new Date().toISOString() };
        await db.from("profiles").update({ appearance: { ...(prof!.appearance ?? {}), [g.surface]: look } }).eq("id", prof!.id);
        await db.storage.from(DRAFTS).remove([g.draft_path!]);
        const { data } = await patch(g.id, { status: "approved", public_url: publicUrl, draft_path: null, decided_at: new Date().toISOString() });
        return json(await view(data as Gen));
      }

      case "reject": {
        // the creator says no: the draft file goes, the row stays (it still counts toward the month)
        const g = await mine(String(body.id ?? ""));
        if (!g || !["draft", "failed", "running", "queued"].includes(g.status)) return json({ error: "nothing to discard" }, 404);
        if (g.status === "running" && g.sunra_request_id) await sunra("PUT", `/queue/requests/${g.sunra_request_id}/cancel`).catch(() => null);
        if (g.draft_path) await db.storage.from(DRAFTS).remove([g.draft_path]).catch(() => null);
        const cf = stream();
        if (g.stream_uid && cf) await cf.call("DELETE", `/${g.stream_uid}`).catch(() => null);
        const { data } = await patch(g.id, { status: g.status === "failed" ? "failed" : "rejected", draft_path: null, decided_at: new Date().toISOString() });
        return json(await view(data as Gen));
      }

      default:
        return json({ error: "unknown action" }, 400);
    }
  } catch (e) {
    const status = (e as { status?: number }).status;
    return json({ error: (e as Error).message }, status && status >= 400 && status < 600 ? (status === 503 ? 503 : 502) : 500);
  }
});
