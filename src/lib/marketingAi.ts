/** Marketing Studio AI rules shared by the UI and tests. */
import type { AiStatus, MarketingAspect } from "@/lib/appearance-api";

/** Poster size → the closest generation aspect. */
export function aspectFor(size: { w: number; h: number }): MarketingAspect {
  const r = size.w / size.h;
  const options: [MarketingAspect, number][] = [["1:1", 1], ["3:4", 3 / 4], ["4:3", 4 / 3], ["2:3", 2 / 3], ["3:2", 3 / 2], ["9:16", 9 / 16], ["16:9", 16 / 9]];
  return options.reduce((best, o) => (Math.abs(Math.log(o[1] / r)) < Math.abs(Math.log(best[1] / r)) ? o : best))[0];
}

/** Video models take 16:9, 9:16 or 1:1. */
export function videoAspect(a: MarketingAspect): MarketingAspect {
  if (a === "1:1") return "1:1";
  return a === "9:16" || a === "2:3" || a === "3:4" ? "9:16" : "16:9";
}

/** Why generation is not offered here, in plain copy, or null when it is. Uploads always work. */
export function marketingAiBlocked(s: AiStatus | null, realData: boolean): string | null {
  if (realData) return "This layout uses real photos and real data only. Upload a photo.";
  if (!s) return "AI images are unavailable right now. Uploads still work.";
  if (s.reason === "sign_in") return "Sign in to generate images.";
  if (s.reason === "real_only") return "Patron pages use real photos only. Upload a photo.";
  if (s.reason === "off") return "AI images are switched off right now. Uploads still work.";
  if (s.reason === "paused") return "AI images are paused for everyone until next month (platform cap reached). Uploads still work.";
  if (s.reason === "upload_only") return "Your plan uses uploads. AI images come with paid plans and with Shop and Roaster accounts when an admin allows them.";
  if (s.ready === false) return "AI images are not set up yet. Uploads still work.";
  return null;
}
