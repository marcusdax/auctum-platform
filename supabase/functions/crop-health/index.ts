// crop-health — the Crop Health farmer tool (HealthyCropping pattern, reimplemented).
//
//   POST { photo_path: string, plot_id?: string }   (signed-in members only)
//   → { observation: { id, status, class, severity, confidence, notes } }   on success
//   → { observation: { id, status: "error" }, error }                       on a Claude failure
//   → 401 / 403 / 429 / 503 for auth, ownership, rate-limit and configuration problems
//
// The farmer uploads a leaf photo to the private `field-photos` storage bucket (their own
// {auth.uid()}/crop-health/... folder — enforced by storage RLS) and sends this function the
// path. This function downloads it with the service-role key (storage RLS does not apply to
// the server), asks Claude's vision model for a single best classification among the five most
// common coffee leaf diseases/pests plus severity and confidence, and writes the result as a
// crop_observations row owned by the caller's own profile — never another account's.
//
// Secrets: ANTHROPIC_API_KEY (required; without it the function answers 503).
// Optional: CROP_HEALTH_MODEL (default claude-sonnet-5-5), CROP_HEALTH_DAILY_LIMIT (per member
// per UTC day, default 20 — a vision call costs real money per photo).
import Anthropic from "npm:@anthropic-ai/sdk@0.132.1";
import { admin, corsHeaders, json, userFromRequest } from "../_shared/billing.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

const MODEL = Deno.env.get("CROP_HEALTH_MODEL") ?? "claude-sonnet-5-5";
const DAILY_LIMIT = Number(Deno.env.get("CROP_HEALTH_DAILY_LIMIT") ?? 20) || 20;

const CLASS_VALUES = ["healthy", "leaf_rust", "leaf_miner", "cercospora", "brown_leaf_spot", "red_spider_mite", "other_unclear"] as const;
const SEVERITY_VALUES = ["none", "low", "moderate", "high", "severe"] as const;

// tool_choice cannot be forced on claude-sonnet-5-5 (400) — steer with the prompt instead and
// keep the schema guarantee with strict: true (requires additionalProperties: false). Left
// un-annotated (no `: Anthropic.Tool`) so the `strict` field type-checks structurally.
const DIAGNOSIS_TOOL = {
  name: "report_diagnosis",
  description: "Report the coffee leaf diagnosis read from the photo.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      class: { type: "string", enum: [...CLASS_VALUES], description: "The single best-matching class." },
      severity: { type: "string", enum: [...SEVERITY_VALUES], description: "'none' only when class is healthy." },
      confidence: { type: "number", minimum: 0, maximum: 1, description: "0-1 confidence in this classification." },
      notes: { type: "string", description: "One short, practical sentence for the farmer — what to do next." },
    },
    required: ["class", "severity", "confidence", "notes"],
    additionalProperties: false,
  },
};

const PROMPT = `This is a photo of a coffee plant leaf from a smallholder farm, taken for disease/pest screening. Classify it against the five most common problems:
- leaf_rust (Hemileia vastatrix): orange-yellow powdery pustules, usually on the underside
- leaf_miner: pale, winding serpentine trails inside the leaf
- cercospora (brown eye spot): small round brown spots with a lighter center, often a yellow halo
- brown_leaf_spot: irregular brown lesions, not ringed like Cercospora
- red_spider_mite: fine stippling/bronzing, sometimes faint webbing on the underside
If none of these are visible, classify as healthy. If the photo is too blurry, too dark, or not a coffee leaf, use other_unclear and say why in notes. You must call the report_diagnosis tool with exactly one class, its severity, your confidence, and one short actionable note — do not answer in plain text.`;

function mediaTypeFor(path: string): "image/png" | "image/webp" | "image/jpeg" {
  const ext = path.toLowerCase().split(".").pop();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  await loadSettings();
  const hasClaude = Boolean(setting("ANTHROPIC_API_KEY"));
  const geminiKey = setting("GEMINI_API_KEY");
  if (!hasClaude && !geminiKey) return json({ error: "Crop Health is not switched on for this server yet (GEMINI_API_KEY or ANTHROPIC_API_KEY)." }, 503);

  const user = await userFromRequest(req);
  if (!user) return json({ error: "Sign in to use Crop Health." }, 401);

  const body = (await req.json().catch(() => ({}))) as { photo_path?: unknown; plot_id?: unknown };
  const photoPath = typeof body.photo_path === "string" ? body.photo_path : "";
  const plotId = typeof body.plot_id === "string" && body.plot_id ? body.plot_id : null;
  if (!photoPath) return json({ error: "photo_path is required" }, 400);
  // the field-photos bucket's own RLS already enforces this at upload time; re-checked here so a
  // forged photo_path can never make this server-role function read or attribute another account's photo
  if (!photoPath.startsWith(`${user.id}/`)) return json({ error: "That photo does not belong to your account." }, 403);

  const db = admin();
  const { data: account } = await db.from("accounts").select("profile_id").eq("user_id", user.id).maybeSingle();
  const profileId = (account as { profile_id: string | null } | null)?.profile_id ?? null;
  if (!profileId) return json({ error: "Finish Settings → Profile before using Crop Health." }, 403);

  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count, error: countErr } = await db
    .from("crop_observations")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", profileId)
    .gte("created_at", dayStart.toISOString());
  if (countErr) return json({ error: countErr.message }, 500);
  if ((count ?? 0) >= DAILY_LIMIT) return json({ error: `Today's Crop Health limit (${DAILY_LIMIT} photos) is reached — it resets at 00:00 UTC.` }, 429);

  if (plotId) {
    const { data: plot } = await db.from("plots").select("id").eq("id", plotId).eq("owner_id", profileId).maybeSingle();
    if (!plot) return json({ error: "That plot is not yours." }, 403);
  }

  const { data: inserted, error: insertErr } = await db
    .from("crop_observations")
    .insert({ owner_id: profileId, plot_id: plotId, photo_path: photoPath, status: "pending" })
    .select("id")
    .single();
  if (insertErr || !inserted) return json({ error: insertErr?.message ?? "Could not record the observation." }, 500);
  const observationId = (inserted as { id: string }).id;

  const { data: photo, error: dlErr } = await db.storage.from("field-photos").download(photoPath);
  if (dlErr || !photo) {
    await db.from("crop_observations").update({ status: "error", error: "Could not read the uploaded photo." }).eq("id", observationId);
    return json({ observation: { id: observationId, status: "error" }, error: "Could not read the uploaded photo." }, 500);
  }
  const bytes = new Uint8Array(await photo.arrayBuffer());
  let base64 = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) base64 += String.fromCharCode(...bytes.subarray(i, i + chunk));
  base64 = btoa(base64);

  try {
    let diag: { class?: string; severity?: string; confidence?: number; notes?: string } | undefined;
    if (hasClaude) {
      const client = new Anthropic({ apiKey: setting("ANTHROPIC_API_KEY"), baseURL: Deno.env.get("ANTHROPIC_BASE_URL") || undefined });
      const msg = await client.messages.create({
        model: MODEL,
        max_tokens: 500,
        tools: [DIAGNOSIS_TOOL],
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: mediaTypeFor(photoPath), data: base64 } },
              { type: "text", text: PROMPT },
            ],
          },
        ],
      });
      const call = msg.content.find((b) => b.type === "tool_use") as Anthropic.ToolUseBlock | undefined;
      diag = call?.input as { class?: string; severity?: string; confidence?: number; notes?: string } | undefined;
    } else if (geminiKey) {
      const geminiModel = setting("GEMINI_MODEL") ?? "gemini-2.5-flash";
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
            contents: [
              {
                role: "user",
                parts: [
                  { inline_data: { mime_type: mediaTypeFor(photoPath), data: base64 } },
                  {
                    text: `${PROMPT}\nReturn ONLY valid JSON with keys: {"class":"${CLASS_VALUES.join("|")}","severity":"${SEVERITY_VALUES.join("|")}","confidence":0.0,"notes":"..."}`,
                  },
                ],
              },
            ],
          }),
        },
      );
      if (!gRes.ok) throw new Error(`Gemini vision error (${gRes.status})`);
      const gJson = (await gRes.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      const rawText = gJson.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      diag = JSON.parse(rawText) as { class?: string; severity?: string; confidence?: number; notes?: string };
    }
    if (!diag || !CLASS_VALUES.includes(diag.class as (typeof CLASS_VALUES)[number]) || !SEVERITY_VALUES.includes(diag.severity as (typeof SEVERITY_VALUES)[number])) {
      await db.from("crop_observations").update({ status: "error", error: "The model did not return a usable diagnosis." }).eq("id", observationId);
      return json({ observation: { id: observationId, status: "error" }, error: "The model did not return a usable diagnosis — try another photo." }, 502);
    }
    const confidence = Math.max(0, Math.min(1, Number(diag.confidence) || 0));
    const notes = String(diag.notes ?? "").slice(0, 500);
    const { data: updated } = await db
      .from("crop_observations")
      .update({ status: "analyzed", class: diag.class, severity: diag.severity, confidence, notes })
      .eq("id", observationId)
      .select("id, plot_id, photo_path, status, class, severity, confidence, notes, created_at")
      .single();
    return json({ observation: updated ?? { id: observationId, status: "analyzed", class: diag.class, severity: diag.severity, confidence, notes } });
  } catch (e) {
    const status = e instanceof Anthropic.APIError ? e.status : undefined;
    const message = (e as Error).message ?? "unknown error";
    await db.from("crop_observations").update({ status: "error", error: `${status ?? "network"}: ${message.slice(0, 200)}` }).eq("id", observationId);
    return json({ observation: { id: observationId, status: "error" }, error: "The Crop Health model is unavailable right now — try again shortly." }, 502);
  }
});
