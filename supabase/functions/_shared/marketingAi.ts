// Marketing Studio AI helpers for the profile-ai Edge Function (pure; unit-tested in scripts/marketingAi.test.ts).
export const ASPECT: Record<string, string> = { hero: "21:9", storefront: "16:9", space_cover: "21:9", marketing: "3:4" };
// Marketing Studio formats (poster, sign, lot card, story, square listing)
export const MARKETING_ASPECTS = ["1:1", "3:4", "4:3", "2:3", "3:2", "9:16", "16:9"] as const;
export const MARKETING = ["marketing", "marketing_video"];
export const MARKETING_STYLE =
  "Editorial photograph for a specialty coffee poster or social card. Warm, natural light, honest textures, " +
  "a calm area of plain background for a headline, logo and QR code to be placed over it later. " +
  "No text, no letters, no numbers, no logos, no watermarks, no recognizable people, no faces.";
/** a submit failure worth retrying on the fallback model (not balance, auth or a refused prompt) */
export function shouldFallback(e: { message?: string; status?: number }): boolean {
  const m = String(e.message ?? "");
  if (/balance|funds|billing|unauthori[sz]ed|forbidden|safety|nsfw|content policy/i.test(m)) return false;
  return !e.status || e.status >= 500 || e.status === 404 || e.status === 422 || e.status === 429;
}
/** the Wan 3.0 text-to-video model on the allowlist, if any */
export function wanFallback(allowlist: string[], model: string): string | null {
  if (model.startsWith("alibaba/wan-")) return null;
  return allowlist.find((m) => m.startsWith("alibaba/wan-3.0/") && m.endsWith("/text-to-video")) ?? null;
}

export function modelInput(model: string, prompt: string, surface: string, startImage: string | null, aspect?: string | null) {
  if (model.endsWith("/text-to-image")) {
    return { prompt, aspect_ratio: aspect ?? ASPECT[surface] ?? "16:9", resolution: "1K", output_format: "jpeg", enable_safety_checker: true };
  }
  const wan = model.startsWith("alibaba/wan-");
  const base: Record<string, unknown> = wan
    ? { prompt, duration: 5, resolution: "720p", audio: false, aspect_ratio: startImage ? "adaptive" : (aspect ?? "16:9") }
    : { prompt, duration: 5, resolution: "720p", camera_fixed: true, ...(startImage ? {} : { ratio: aspect ?? "16:9" }) };
  if (startImage && model.endsWith("/image-to-video")) base.start_image = startImage;
  return base;
}

