/**
 * Profile appearance — custom backgrounds and AI-generated drafts. Pure rules shared by the public
 * profile (/p/:handle), Settings → Appearance, Space covers and the tests (scripts/appearance.test.ts).
 *
 * Stored in profiles.appearance (written only by update_profile_appearance and the profile-ai / media
 * Edge Functions). Approved AI images live under …/profile-backgrounds/ai/<user>/… or space-images ai/…,
 * which is how every page knows to show the AI-GENERATED label.
 */

export type Surface = "hero" | "storefront" | "space_cover";
export type Overlay = "auto" | "light" | "medium" | "strong";
export type Look = { url: string; ai?: boolean; overlay?: Overlay; tone?: number; focal?: { x: number; y: number } };
export type LoopVideo = { uid: string; ai?: boolean; host?: string | null; thumbnail?: string | null };
export type Appearance = { hero?: Look; storefront?: Look; video?: LoopVideo; hidden?: string[] };

/** Upload limits (the bucket enforces the same 5 MB and types server-side). */
export const BG_LIMITS = {
  maxBytes: 5 * 1024 * 1024,
  types: ["image/jpeg", "image/png", "image/webp"] as const,
  minWidth: 1600,
  minHeight: 600,
  loopSeconds: 15,
  loopMaxBytes: 50 * 1024 * 1024,
};

/** Crop frames per surface: aspect ratio and the exported size (webp, location data dropped by the re-encode). */
export const FRAMES: Record<Surface, { ratio: number; label: string; width: number; height: number }> = {
  hero: { ratio: 21 / 9, label: "21:9", width: 2400, height: 1029 },
  storefront: { ratio: 16 / 9, label: "16:9", width: 1920, height: 1080 },
  space_cover: { ratio: 3, label: "3:1", width: 1800, height: 600 },
};

/** Per-persona defaults in the AUCTUM style — real plates from the brand library, never generated. */
export const PERSONA_DEFAULTS: Record<string, { plate: string; caption: string }> = {
  farmer: { plate: "/plate-drying-beds.png", caption: "PLATE — RAISED BEDS, CENTRAL HIGHLANDS" },
  roaster: { plate: "/plate-roaster-cellar.png", caption: "PLATE — THE ROAST CELLAR" },
  shop: { plate: "/plate-shop-bar.png", caption: "PLATE — THE BAR" },
  consumer: { plate: "/plate-cupping-table.png", caption: "PLATE — THE CUPPING TABLE" },
  patron: { plate: "/plate-ledger-closeup.png", caption: "PLATE — THE LEDGER" },
  partner: { plate: "/plate-hero-sacks.png", caption: "PLATE — GREEN COFFEE, SACKED" },
};
export const defaultPlate = (persona: string | null | undefined) => PERSONA_DEFAULTS[persona ?? ""] ?? PERSONA_DEFAULTS.farmer;

/** Personas whose pages are real photos and real data only (no generation). */
export const REAL_ONLY_PERSONAS = ["patron"];

export const AI_LABEL = "AI-GENERATED";

/** Only our own Storage URLs render as backgrounds (never arbitrary links saved into metadata). */
export function safeStorageUrl(url: unknown, bucket = "profile-backgrounds"): string | null {
  if (typeof url !== "string" || url.length > 600 || /[\s"'<>]/.test(url)) return null;
  return new RegExp(`^https://[a-z0-9]+\\.supabase\\.co/storage/v1/object/public/${bucket}/`).test(url) ? url : null;
}

/** Any https image (avatars, logos saved by older tools); data: and javascript: URLs are refused. */
export function safeImageUrl(url: unknown): string | null {
  if (typeof url !== "string" || url.length > 800 || /[\s"'<>]/.test(url)) return null;
  return /^https:\/\//.test(url) || /^\/[a-z0-9-]+\.(png|jpe?g|webp)$/i.test(url) ? url : null;
}

export const isAiPath = (urlOrPath: string | null | undefined) =>
  !!urlOrPath && (/\/(profile-backgrounds|space-images)\/ai\//.test(urlOrPath) || /^ai\//.test(urlOrPath));

export const safeHex = (c: unknown, fallback: string) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : fallback);

/** Rec. 709 relative luminance of an sRGB pixel average (0 dark … 1 light). */
export function luminance(r: number, g: number, b: number): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * How dark the readability scrim must be so parchment type (#F4EFE6) on the image meets WCAG AA (4.5:1).
 * The scrim is ink (#14110F) at alpha a over the image's mean luminance; returns the alpha to use.
 */
export function overlayAlpha(tone: number, overlay: Overlay = "auto"): number {
  if (overlay === "light") return 0.3;
  if (overlay === "medium") return 0.5;
  if (overlay === "strong") return 0.7;
  const text = luminance(0xf4, 0xef, 0xe6);
  const ink = luminance(0x14, 0x11, 0x0f);
  for (let a = 0.25; a <= 0.85; a += 0.05) {
    const under = (1 - a) * Math.max(0, Math.min(1, tone)) + a * ink;
    if ((text + 0.05) / (under + 0.05) >= 4.5) return Math.round(a * 100) / 100;
  }
  return 0.85;
}

export function contrastRatio(tone: number, alpha: number): number {
  const text = luminance(0xf4, 0xef, 0xe6);
  const under = (1 - alpha) * tone + alpha * luminance(0x14, 0x11, 0x0f);
  return (text + 0.05) / (under + 0.05);
}

/** Client-side check before upload; the bucket re-checks size and type. Returns an error in UI voice, or null. */
export function checkUpload(file: { type: string; size: number }, dims?: { width: number; height: number }): string | null {
  if (!(BG_LIMITS.types as readonly string[]).includes(file.type)) return "JPEG, PNG OR WEBP ONLY";
  if (file.size > BG_LIMITS.maxBytes) return "UP TO 5 MB";
  if (dims && (dims.width < BG_LIMITS.minWidth || dims.height < BG_LIMITS.minHeight)) return `AT LEAST ${BG_LIMITS.minWidth} × ${BG_LIMITS.minHeight} PX`;
  return null;
}

/** File signature check: what the bytes say, not what the name or the browser claims. */
export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}

/**
 * The source rectangle for a crop: the largest frame of `ratio` that fits the image at `zoom` (1 = fit),
 * centered on the focal point and kept inside the image.
 */
export function cropRect(w: number, h: number, ratio: number, focal: { x: number; y: number }, zoom = 1) {
  let cw = w;
  let ch = w / ratio;
  if (ch > h) {
    ch = h;
    cw = h * ratio;
  }
  cw /= Math.max(1, zoom);
  ch /= Math.max(1, zoom);
  const sx = Math.min(Math.max(focal.x * w - cw / 2, 0), w - cw);
  const sy = Math.min(Math.max(focal.y * h - ch / 2, 0), h - ch);
  return { sx: Math.round(sx), sy: Math.round(sy), sw: Math.round(cw), sh: Math.round(ch) };
}

/** Read profiles.appearance defensively (anything not ours is dropped). */
export function readAppearance(raw: unknown): Appearance {
  const a = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const hidden = Array.isArray(a.hidden) ? (a.hidden.filter((x) => typeof x === "string") as string[]) : [];
  const look = (v: unknown): Look | undefined => {
    const o = (v && typeof v === "object" ? v : null) as Record<string, unknown> | null;
    const url = safeStorageUrl(o?.url);
    if (!o || !url || hidden.includes(url)) return undefined;
    const overlay = ["auto", "light", "medium", "strong"].includes(String(o.overlay)) ? (o.overlay as Overlay) : "auto";
    const f = (o.focal ?? {}) as { x?: number; y?: number };
    const clamp = (n: unknown) => (typeof n === "number" && n >= 0 && n <= 1 ? n : 0.5);
    return { url, ai: isAiPath(url), overlay, tone: typeof o.tone === "number" ? Math.max(0, Math.min(1, o.tone)) : 0.5, focal: { x: clamp(f.x), y: clamp(f.y) } };
  };
  const v = (a.video && typeof a.video === "object" ? a.video : null) as Record<string, unknown> | null;
  const video = v && typeof v.uid === "string" && /^[a-f0-9]{32}$/.test(v.uid) && !hidden.includes(v.uid)
    ? { uid: v.uid, ai: v.ai === true, host: typeof v.host === "string" && /^https:\/\/[a-z0-9.-]+$/.test(v.host) ? v.host : null, thumbnail: safeImageUrl(v.thumbnail) }
    : undefined;
  return { hero: look(a.hero), storefront: look(a.storefront), video, hidden };
}

/** What the generate panel says when a member cannot generate (reason from profile_ai_my_status). */
export function aiBlockedCopy(reason: string | null | undefined): string | null {
  switch (reason) {
    case "off": return "AI backgrounds are switched off right now. Uploads still work.";
    case "paused": return "AI backgrounds are paused until next month. Uploads still work.";
    case "real_only": return "Patron pages show real photos only.";
    case "upload_only": return "Your plan uses uploads. AI backgrounds come with paid plans and every Shop and Roaster account.";
    case "sign_in": return "Sign in to create backgrounds.";
    default: return null;
  }
}

/** The public parts of profiles.metadata saved by Persona brand (persona_profile) and Brand kit (brand_kit). */
export type PersonaExtras = {
  displayName: string | null; bio: string | null; avatar: string | null; accent: string | null;
  favoriteOrigin: string | null; cuppingNotes: string | null;
  logo: string | null; primary: string | null; brandAccent: string | null; business: string | null;
};
export function readPersonaExtras(metadata: unknown): PersonaExtras {
  const m = (metadata && typeof metadata === "object" ? metadata : {}) as Record<string, unknown>;
  const pp = (m.persona_profile && typeof m.persona_profile === "object" ? m.persona_profile : {}) as Record<string, unknown>;
  const bk = (m.brand_kit && typeof m.brand_kit === "object" ? m.brand_kit : {}) as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const hex = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : null);
  return {
    displayName: text(pp.displayName, 80), bio: text(pp.bio, 600), avatar: safeImageUrl(pp.avatar), accent: hex(pp.accent),
    favoriteOrigin: text(pp.favoriteOrigin, 80), cuppingNotes: text(pp.cuppingNotes, 300),
    logo: safeImageUrl(bk.logo), primary: hex(bk.primary), brandAccent: hex(bk.accent), business: text(bk.business, 120),
  };
}
