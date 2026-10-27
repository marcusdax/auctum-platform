/**
 * Signed-out access (Phase 2, decisions 5–7). Pure so scripts/gate.test.ts can check it.
 *
 *   public previews (read-only, real data only): /market, /learn, /map (+ their /app/* twins)
 *   members only (gate screen when signed out):   everything else under /app
 */
export const PUBLIC_APP_ROUTES = ["/app/market", "/app/learn", "/app/map", "/app/feed"] as const;

/** Market tabs a signed-out visitor can browse (read-only). */
export const PUBLIC_MARKET_TABS = ["lots", "group", "cherry", "map"] as const;

export function isMembersOnly(pathname: string): boolean {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (p !== "/app" && !p.startsWith("/app/")) return false;
  return !PUBLIC_APP_ROUTES.some((r) => p === r || p.startsWith(`${r}/`));
}

/** Where a signed-out visitor goes to join, returning to `next` afterwards. */
export function signupHref(next?: string, mode: "signup" | "signin" = "signup"): string {
  const q = new URLSearchParams({ mode });
  if (next) q.set("next", next);
  return `/account?${q.toString()}`;
}

export interface GateCopy {
  title: string;
  what: string;
}

/** What each gated surface does — shown on the sign-in gate. */
export function gateCopyFor(pathname: string): GateCopy {
  const p = pathname.replace(/\/+$/, "");
  if (p.startsWith("/app/biz")) return { title: "Business tools", what: "Run your farm, roastery or café on the ledger: harvest and plot records, recipes and roast versions, menu costing, POS, loyalty, CRM, campaigns and trade — each entry written to your own account." };
  if (p.startsWith("/app/funnel")) return { title: "Sales funnel board", what: "See your attract → capture → nurture → convert → retain → referral numbers from your own records, with the tool that moves each stage." };
  if (p.startsWith("/app/circle")) return { title: "Circle console", what: "Start and run your circle: share one link or QR, see who joined, run the monthly house box and track referral credit." };
  if (p.startsWith("/app/settings")) return { title: "Settings", what: "Your business profile, map visibility, notifications, connected accounts and billing." };
  if (p.startsWith("/app/admin")) return { title: "Admin console", what: "Platform administration for AUCTUM staff." };
  return { title: "Your AUCTUM workspace", what: "Your Today page, tools and records — set up for your persona as soon as you sign in." };
}

/**
 * Where a member lands right after signing in or confirming their email (Phase 3).
 * A same-site /app `next` wins; a pending plan checkout or Stripe return keeps them on /account;
 * otherwise their persona home (/app), where the getting-started checklist sits.
 */
export function landingAfterAuth(params: URLSearchParams): string | null {
  const next = params.get("next");
  if (next && /^\/app(\/|\?|$)/.test(next)) return next;
  if (params.get("plan") || params.get("checkout")) return null;
  return "/app";
}
