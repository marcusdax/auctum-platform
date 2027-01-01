/** Pure QR payload parsing + camera error copy, shared by the pickup console and the feed composer. */
export type QrPayload =
  | { kind: "box"; code: string }
  | { kind: "warehouse_receipt"; wrNumber: string }
  | { kind: "split_pack"; splitCode: string }
  | { kind: "bay_location"; bayCode: string }
  | { kind: "sscc18"; sscc: string }
  | { kind: "circle"; slug: string; path: string }
  | { kind: "lot"; lot: string; path: string }
  | { kind: "profile"; handle: string; path: string }
  | { kind: "link"; url: string; internal: boolean; path: string | null }
  | { kind: "text"; text: string };

const HOSTS = ["auctum.coffee", "www.auctum.coffee"];

export function parseQrPayload(raw: string | null | undefined, origin?: string): QrPayload | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  const box = /^AUCTUM-BOX:\s*([A-Za-z0-9-]{6,8})$/i.exec(s);
  if (box) return { kind: "box", code: box[1].replace(/-/g, "").toUpperCase() };
  const wr = /^AUCTUM-WR:\s*([A-Za-z0-9._-]{3,40})$/i.exec(s);
  if (wr) return { kind: "warehouse_receipt", wrNumber: wr[1].toUpperCase() };
  const split = /^AUCTUM-SPLIT:\s*([A-Za-z0-9._-]{3,48})$/i.exec(s);
  if (split) return { kind: "split_pack", splitCode: split[1].toUpperCase() };
  const bay = /^AUCTUM-BAY:\s*([A-Za-z0-9._-]{2,24})$/i.exec(s);
  if (bay) return { kind: "bay_location", bayCode: bay[1].toUpperCase() };
  const sscc = /^(?:\(00\)|00)?(\d{18})$/.exec(s.replace(/\s+/g, ""));
  if (sscc) return { kind: "sscc18", sscc: sscc[1] };
  let u: URL | null = null;
  try { u = new URL(s); } catch { u = null; }
  if (!u || !/^https?:$/.test(u.protocol)) return { kind: "text", text: s.slice(0, 500) };
  const originHost = origin ? (() => { try { return new URL(origin).host; } catch { return ""; } })() : "";
  const internal = HOSTS.includes(u.host) || (!!originHost && u.host === originHost);
  if (!internal) return u.protocol === "https:" ? { kind: "link", url: u.href, internal: false, path: null } : { kind: "text", text: s.slice(0, 500) };
  const path = u.pathname + u.search;
  let m: RegExpExecArray | null;
  if ((m = /^\/c\/([a-z0-9-]{3,40})\/?$/.exec(u.pathname))) return { kind: "circle", slug: m[1], path };
  if ((m = /^\/scan\/([^/]{1,80})\/?$/.exec(u.pathname))) return { kind: "lot", lot: decodeURIComponent(m[1]), path };
  if ((m = /^\/p\/([^/]{1,60})\/?$/.exec(u.pathname))) return { kind: "profile", handle: decodeURIComponent(m[1]), path };
  return { kind: "link", url: u.href, internal: true, path };
}

/** Text to add to a post for a scanned code; null when it should not go in a post (pickup and warehouse floor codes are private). */
export function qrPostText(p: QrPayload, origin = "https://auctum.coffee"): string | null {
  switch (p.kind) {
    case "box":
    case "warehouse_receipt":
    case "split_pack":
    case "bay_location":
    case "sscc18":
      return null;
    case "circle": case "lot": case "profile": return `${origin.replace(/\/$/, "")}${p.path}`;
    case "link": return p.url;
    case "text": return p.text;
  }
}

export type CameraProblem = "insecure" | "unsupported" | "denied" | "no_camera" | "busy" | "unknown";
export function cameraProblem(e: { name?: string } | null, env: { secure: boolean; hasMedia: boolean }): CameraProblem {
  if (!env.secure) return "insecure";
  if (!env.hasMedia) return "unsupported";
  switch (e?.name) {
    case "NotAllowedError": case "SecurityError": case "PermissionDeniedError": return "denied";
    case "NotFoundError": case "OverconstrainedError": case "DevicesNotFoundError": return "no_camera";
    case "NotReadableError": case "TrackStartError": case "AbortError": return "busy";
    default: return "unknown";
  }
}
export const CAMERA_MESSAGE: Record<CameraProblem, string> = {
  insecure: "The camera needs a secure (https) page. Type the code instead.",
  unsupported: "This browser cannot open the camera. Type the code instead.",
  denied: "Camera permission was denied. Allow camera access in your browser settings, or type the code.",
  no_camera: "No camera was found on this device. Type the code instead.",
  busy: "The camera is in use by another app. Close it and try again.",
  unknown: "The camera could not start. Type the code instead.",
};
