/** Browser-side calls for profile appearance: uploads, the update RPC, and the profile-ai / media Edge Functions. */
import { supabase } from "@/lib/supabase";
import { cropRect, FRAMES } from "@/lib/appearance";
import { BACKGROUND_PRESET, decodeImage, encodeRegion, fitWithin } from "@/lib/imageResize";
import type { Look, Surface } from "@/lib/appearance";

async function fn<T>(name: "profile-ai" | "media", body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let msg = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) msg = ((await ctx.json()) as { error?: string }).error ?? msg;
    } catch {
      /* keep message */
    }
    throw new Error(msg);
  }
  return data as T;
}

export type AiStatus = {
  enabled?: boolean; paused?: boolean; reason?: string | null; persona?: string | null; paid?: boolean;
  canImage?: boolean; canVideo?: boolean; videoTier?: boolean;
  imagesUsed?: number; imagesPerMonth?: number; videosUsed?: number; videosPerMonth?: number;
  resetsAt?: string; videoReady?: boolean; ready?: boolean;
};
export type AiDraft = {
  id: string; surface: Surface | "video" | "marketing" | "marketing_video"; aspect?: string | null; kind: "image" | "video"; status: string; prompt: string; spaceId: string | null;
  createdAt: string; error: string | null; publicUrl: string | null; streamUid: string | null; previewUrl: string | null; queue?: string;
};

export const ai = {
  status: () => fn<AiStatus>("profile-ai", { action: "status" }),
  list: () => fn<{ items: AiDraft[] }>("profile-ai", { action: "list" }).then((r) => r.items ?? []),
  generate: (surface: Surface | "video", prompt: string, spaceId?: string) => fn<AiDraft>("profile-ai", { action: "generate", surface, prompt, spaceId }),
  poll: (id: string) => fn<AiDraft>("profile-ai", { action: "poll", id }),
  approve: (id: string) => fn<AiDraft>("profile-ai", { action: "approve", id }),
  reject: (id: string) => fn<AiDraft>("profile-ai", { action: "reject", id }),
};

export type MarketingAspect = "1:1" | "3:4" | "4:3" | "2:3" | "3:2" | "9:16" | "16:9";
/** Marketing Studio drafts: same profile-ai function, same caps (20 images, 3 videos, $100 platform month). */
export const marketingAi = {
  list: () => fn<{ items: AiDraft[] }>("profile-ai", { action: "list", marketing: true }).then((r) => r.items ?? []),
  generate: (kind: "image" | "video", prompt: string, aspect: MarketingAspect) =>
    fn<AiDraft>("profile-ai", { action: "generate", surface: kind === "video" ? "marketing_video" : "marketing", prompt, aspect }),
};

export const loopVideo = {
  upload: () => fn<{ uploadURL: string; uid: string }>("media", { action: "profile_video_upload" }),
  save: (uid: string) => fn<{ ok: boolean }>("media", { action: "profile_video_save", uid }),
  remove: () => fn<{ ok: boolean }>("media", { action: "profile_video_delete" }),
};

export async function saveLook(surface: "hero" | "storefront", look: Omit<Look, "ai"> | null) {
  const { data, error } = await supabase.rpc("update_profile_appearance", { p_surface: surface, p_value: look });
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Normalise a picked background: decode (HEIC, EXIF orientation), downscale to 2560 px on the longest side and
 * re-encode under the bucket limit. Returns the original pixel size (for the minimum-size check) and the image.
 */
export async function normalizeBackground(file: File): Promise<{ img: HTMLImageElement; width: number; height: number; size: number; type: string }> {
  const src = await decodeImage(file);
  try {
    const t = fitWithin(src.width, src.height, BACKGROUND_PRESET.maxWidth, BACKGROUND_PRESET.maxHeight);
    const blob = await encodeRegion(src.el, { sx: 0, sy: 0, sw: src.width, sh: src.height }, t, BACKGROUND_PRESET.maxBytes);
    return { img: await loadImage(blob), width: src.width, height: src.height, size: blob.size, type: blob.type };
  } finally {
    src.close?.();
  }
}

/** Load a File as an image element. */
export function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("COULDN'T READ THAT IMAGE"));
    img.src = url;
  });
}

/**
 * Crop to the surface frame and re-encode as WebP. Drawing to a canvas drops EXIF and location data.
 * Returns the blob plus the frame's mean tone (0–1) for the readability scrim.
 */
export async function cropToWebp(img: HTMLImageElement, surface: Surface, focal: { x: number; y: number }, zoom: number) {
  const f = FRAMES[surface];
  const r = cropRect(img.naturalWidth, img.naturalHeight, f.ratio, focal, zoom);
  const width = Math.min(f.width, r.sw);
  const height = Math.round(width / f.ratio);
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("THIS BROWSER CAN'T CROP IMAGES");
  ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, width, height);
  const px = ctx.getImageData(0, 0, width, height).data;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < px.length; i += 4 * 97) {
    sum += (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
    n++;
  }
  // iterative quality/size reduction keeps the crop under the 5 MB profile-backgrounds bucket
  const blob = await encodeRegion(c, { sx: 0, sy: 0, sw: width, sh: height }, { width, height }, BACKGROUND_PRESET.maxBytes);
  return { blob, tone: n ? Math.round((sum / n) * 100) / 100 : 0.5 };
}

/** Upload to the member's own folder. Profile surfaces go to profile-backgrounds; Space covers to space-images. */
export async function uploadBackground(userId: string, surface: Surface, blob: Blob): Promise<{ url: string; path: string }> {
  const bucket = surface === "space_cover" ? "space-images" : "profile-backgrounds";
  const path = `${userId}/${surface}-${Date.now()}.webp`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: "image/webp", upsert: false, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return { url: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl, path };
}
