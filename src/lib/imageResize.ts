/**
 * Client-side image normalisation before upload: decode (HEIC included, EXIF orientation applied),
 * downscale, and re-encode as WebP (JPEG fallback) until the file fits the Storage bucket limit.
 * Phone photos are routinely 4–12 MB and HEIC on iPhone; the buckets take 2–5 MB JPEG/PNG/WebP.
 * Pure helpers are exported for tests; the browser-only parts only run when called.
 */

export type ResizePreset = { maxWidth: number; maxHeight: number; maxBytes: number; square?: boolean };

/** Avatars: ~512 × 512, well under the 2 MB avatars bucket. */
export const AVATAR_PRESET: ResizePreset = { maxWidth: 512, maxHeight: 512, maxBytes: 1_900_000, square: true };
/** Logos keep their aspect ratio. */
export const LOGO_PRESET: ResizePreset = { maxWidth: 1024, maxHeight: 1024, maxBytes: 1_900_000 };
/** Backgrounds: 2560 px on the longest side, under the 5 MB profile-backgrounds bucket. */
export const BACKGROUND_PRESET: ResizePreset = { maxWidth: 2560, maxHeight: 2560, maxBytes: 4_800_000 };
/** Feed and Space photos: the 3 MB space-images bucket. */
export const PHOTO_PRESET: ResizePreset = { maxWidth: 2000, maxHeight: 2000, maxBytes: 2_900_000 };
/** Inline data URLs kept on the device (persona avatar, poster logo) stay small. */
export const INLINE_AVATAR_PRESET: ResizePreset = { maxWidth: 512, maxHeight: 512, maxBytes: 300_000, square: true };
export const INLINE_LOGO_PRESET: ResizePreset = { maxWidth: 800, maxHeight: 800, maxBytes: 400_000 };

export const QUALITY_STEPS = [0.9, 0.82, 0.74, 0.66, 0.58, 0.5, 0.42] as const;
export const SHRINK_STEP = 0.8;
export const MIN_SIDE = 256;

export const RESIZE_ERROR = "WE COULDN'T SHRINK THAT IMAGE ENOUGH. TRY A SMALLER PHOTO OR A SCREENSHOT OF IT.";
export const DECODE_ERROR = "WE COULDN'T READ THAT IMAGE. TRY A JPEG, PNG, WEBP OR HEIC PHOTO.";

/** Fit (w, h) inside the box without upscaling. */
export function fitWithin(w: number, h: number, maxW: number, maxH: number): { width: number; height: number } {
  const s = Math.min(1, maxW / w, maxH / h);
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
}

/** Centre square crop of the source, for avatars. */
export function squareCrop(w: number, h: number) {
  const side = Math.min(w, h);
  return { sx: Math.round((w - side) / 2), sy: Math.round((h - side) / 2), sw: side, sh: side };
}

/** HEIC/HEIF by MIME, extension, or the ftyp brand in the first bytes. */
export function isHeic(type: string, name: string, head?: Uint8Array): boolean {
  if (/image\/hei[cf]/i.test(type)) return true;
  if (/\.(heic|heif)$/i.test(name)) return true;
  if (head && head.length >= 12 && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70) {
    const brand = String.fromCharCode(head[8], head[9], head[10], head[11]);
    return /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand);
  }
  return false;
}

/**
 * The encode plan: every quality step at the current size, then shrink by SHRINK_STEP and repeat,
 * until the shorter side would fall under MIN_SIDE.
 */
export function encodePlan(width: number, height: number): { width: number; height: number; quality: number }[] {
  const out: { width: number; height: number; quality: number }[] = [];
  let w = width;
  let h = height;
  for (;;) {
    for (const q of QUALITY_STEPS) out.push({ width: w, height: h, quality: q });
    const nw = Math.round(w * SHRINK_STEP);
    const nh = Math.round(h * SHRINK_STEP);
    if (Math.min(nw, nh) < Math.min(MIN_SIDE, Math.min(width, height))) break;
    w = nw;
    h = nh;
  }
  return out;
}

/** Run the plan against an encoder; returns the first result under maxBytes, or null. */
export async function encodeUnder<T extends { size: number }>(
  width: number, height: number, maxBytes: number, encode: (w: number, h: number, q: number) => Promise<T | null>,
): Promise<T | null> {
  for (const step of encodePlan(width, height)) {
    const b = await encode(step.width, step.height, step.quality);
    if (b && b.size <= maxBytes) return b;
  }
  return null;
}

/* ------------------------------------------------------------- browser only */

type Source = { el: CanvasImageSource; width: number; height: number; close?: () => void };

async function decodeBlob(blob: Blob): Promise<Source> {
  if (typeof createImageBitmap === "function") {
    try {
      // imageOrientation "from-image" applies EXIF rotation (default in current browsers; explicit for older ones)
      const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" } as ImageBitmapOptions);
      return { el: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall through to <img> */
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve({ el: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(DECODE_ERROR)); };
    img.src = url;
  });
}

/** Decode any picked file. HEIC decodes natively in Safari; elsewhere it is converted with heic2any (loaded on demand). */
export async function decodeImage(file: Blob & { name?: string }): Promise<Source> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const heic = isHeic(file.type, file.name ?? "", head);
  try {
    return await decodeBlob(file);
  } catch (e) {
    if (!heic) throw e;
  }
  try {
    const { default: heic2any } = await import("heic2any");
    const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 });
    return await decodeBlob(Array.isArray(out) ? out[0] : out);
  } catch {
    throw new Error(DECODE_ERROR);
  }
}

let webpOk: boolean | null = null;
function supportsWebp(): boolean {
  if (webpOk === null) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    webpOk = c.toDataURL("image/webp").startsWith("data:image/webp");
  }
  return webpOk;
}

/** Draw a source region to a canvas and encode it, retrying smaller/lower quality until it fits. */
export async function encodeRegion(
  src: CanvasImageSource, region: { sx: number; sy: number; sw: number; sh: number }, target: { width: number; height: number }, maxBytes: number,
): Promise<Blob> {
  const type = supportsWebp() ? "image/webp" : "image/jpeg";
  const canvas = document.createElement("canvas");
  const blob = await encodeUnder(target.width, target.height, maxBytes, async (w, h, q) => {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("THIS BROWSER CAN'T RESIZE IMAGES");
    ctx.imageSmoothingQuality = "high";
    if (type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); }
    ctx.drawImage(src, region.sx, region.sy, region.sw, region.sh, 0, 0, w, h);
    return new Promise<Blob | null>((r) => canvas.toBlob(r, type, q));
  });
  if (!blob) throw new Error(RESIZE_ERROR);
  return blob;
}

/** Decode, orient, downscale and re-encode a picked image so it fits the preset. EXIF/location data is dropped. */
export async function resizeImage(file: Blob & { name?: string }, preset: ResizePreset): Promise<Blob> {
  const src = await decodeImage(file);
  try {
    const region = preset.square ? squareCrop(src.width, src.height) : { sx: 0, sy: 0, sw: src.width, sh: src.height };
    const target = fitWithin(region.sw, region.sh, preset.maxWidth, preset.maxHeight);
    return await encodeRegion(src.el, region, target, preset.maxBytes);
  } finally {
    src.close?.();
  }
}

export const extFor = (blob: Blob) => (blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg");

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(new Error(DECODE_ERROR));
    r.readAsDataURL(blob);
  });
}

/** Accept list for pickers: anything image-like, HEIC included (iPhone). */
export const IMAGE_ACCEPT = "image/*,.heic,.heif";
