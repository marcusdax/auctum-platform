/**
 * REVIEW AGGREGATION · Google sync + embeddable widget
 *
 *  Connect: Google OAuth (scope business.manage, offline) → the google-reviews
 *    Edge Function exchanges the code and keeps the refresh token server-side;
 *    pg_cron pulls every 6 hours, deduped on Google's review id.
 *  Widget: the review-widget Edge Function serves an iframe / script / JSON
 *    for the shop's own website (no AggregateRating markup).
 * Needs VITE_GOOGLE_CLIENT_ID in the browser build and GOOGLE_CLIENT_ID /
 * GOOGLE_CLIENT_SECRET as function secrets; without them the panel says so.
 */
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SUPABASE_URL, supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { Btn, Cap, Err, In, Receipt, fmtDate } from "@/components/oss/kit";

const SHOP = "var(--c-shop)";
const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? "";
const LOC_KEY = "auctum:google-location";

interface Conn { location_name: string | null; status: string; auto_sync: boolean; last_sync_at: string | null; last_error: string | null; reviews_imported: number }

const redirectUri = () => `${location.origin}/app/biz`;

export function GoogleSync() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [conn, setConn] = useState<Conn | null>(null);
  const [loc, setLoc] = useState(() => {
    try {
      return localStorage.getItem(LOC_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [profile, setProfile] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const [{ data }, { data: a }] = await Promise.all([
      supabase.from("google_connections").select("location_name,status,auto_sync,last_sync_at,last_error,reviews_imported").maybeSingle(),
      supabase.from("accounts").select("profile_id").eq("user_id", user.id).maybeSingle(),
    ]);
    setConn((data as Conn | null) ?? null);
    setProfile((a as { profile_id: string | null } | null)?.profile_id ?? null);
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);

  const call = useCallback(async (body: Record<string, unknown>) => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("google-reviews", { body });
    setBusy(false);
    if (error) {
      const ctx = (error as { context?: Response }).context;
      const detail = ctx ? ((await ctx.json().catch(() => null)) as { error?: string } | null)?.error : null;
      setErr((detail ?? error.message).toUpperCase());
      return null;
    }
    return data as Record<string, number | string | boolean>;
  }, []);

  // back from Google with ?code=…&state=google-reviews
  useEffect(() => {
    const code = params.get("code");
    if (!code || params.get("state") !== "google-reviews" || !user) return;
    const next = new URLSearchParams(params);
    next.delete("code");
    next.delete("state");
    next.delete("scope");
    next.set("tier", "shop");
    next.set("tool", "review-aggregation");
    setParams(next, { replace: true });
    void call({ action: "connect", code, redirectUri: redirectUri(), location: loc }).then((r) => {
      if (r) setMsg(`GOOGLE CONNECTED — ${r.imported ?? 0} REVIEWS IMPORTED, ${r.duplicates ?? 0} ALREADY HERE`);
      void load();
    });
  }, [params, user, loc, call, load, setParams]);

  if (!user) return <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SIGN IN TO CONNECT GOOGLE AND GET A REVIEW WIDGET.</p>;

  const connect = () => {
    if (!/^accounts\/\d+\/locations\/\d+$/.test(loc.trim())) return setErr("ENTER THE LOCATION NAME FIRST — accounts/<id>/locations/<id> (BUSINESS PROFILE → SETTINGS → ADVANCED).");
    try {
      localStorage.setItem(LOC_KEY, loc.trim());
    } catch {
      /* storage blocked — the location is still in this form */
    }
    const q = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: redirectUri(), response_type: "code", scope: "https://www.googleapis.com/auth/business.manage", access_type: "offline", prompt: "consent", state: "google-reviews" });
    location.href = `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  };
  const sync = async () => {
    const r = await call({ action: "sync" });
    if (r) setMsg(`PULLED ${r.fetched} — ${r.imported} NEW, ${r.duplicates} ALREADY HERE`);
    void load();
  };
  const disconnect = async () => {
    if (await call({ action: "disconnect" })) setMsg("DISCONNECTED — THE TOKEN WAS DELETED; IMPORTED REVIEWS STAY");
    void load();
  };
  const toggleAuto = async () => {
    if (!conn) return;
    await supabase.from("google_connections").update({ auto_sync: !conn.auto_sync }).eq("account_id", user.id);
    void load();
  };

  const widget = profile ? `${SUPABASE_URL}/functions/v1/review-widget?profile=${profile}` : null;
  const copy = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s);
      setMsg("COPIED");
    } catch {
      setMsg(s);
    }
  };

  return (
    <div className="space-y-5">
      <section>
        <Cap>GOOGLE BUSINESS PROFILE — AUTOMATIC PULL EVERY 6 HOURS</Cap>
        {conn && conn.status !== "revoked" ? (
          <div className="mt-2 border border-[var(--hairline)] p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
              {conn.status.toUpperCase()} · {conn.location_name} · {conn.reviews_imported} IMPORTED · LAST PULL {fmtDate(conn.last_sync_at)}
            </p>
            {conn.last_error && <p className="mt-1 font-mono text-[10px] uppercase text-oxblood">LAST ERROR — {conn.last_error}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Btn accent={SHOP} solid disabled={busy} onClick={() => void sync()}>PULL NOW</Btn>
              <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                <input type="checkbox" checked={conn.auto_sync} onChange={() => void toggleAuto()} /> AUTOMATIC
              </label>
              <Btn accent="var(--oxblood)" disabled={busy} onClick={() => void disconnect()}>DISCONNECT</Btn>
            </div>
          </div>
        ) : !CLIENT_ID ? (
          <p className="mt-2 text-sm text-slate">Google sign-in is not configured on this deployment (VITE_GOOGLE_CLIENT_ID). Use GOOGLE IMPORT with an export file meanwhile.</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            <In value={loc} onChange={(e) => setLoc(e.target.value)} placeholder="accounts/123/locations/456" aria-label="Business Profile location name" className="max-w-sm" />
            <Btn accent={SHOP} solid onClick={connect}>CONNECT GOOGLE</Btn>
          </div>
        )}
        <Cap className="mt-2">THE REFRESH TOKEN STAYS ON THE SERVER. IMPORTED REVIEWS ARE LABELLED GOOGLE AND KEPT OUT OF YOUR AGGREGATERATING MARKUP.</Cap>
      </section>

      <section>
        <Cap>REVIEW WIDGET FOR YOUR WEBSITE</Cap>
        {!widget ? (
          <p className="mt-2 text-sm text-slate">Your account has no public profile yet — finish onboarding to get a widget.</p>
        ) : (
          <>
            <iframe src={widget} title="Review widget preview" loading="lazy" className="mt-2 h-[320px] w-full max-w-[420px] border border-[var(--hairline)]" />
            <div className="mt-2 space-y-1 font-mono text-[10px]">
              {[
                ["SCRIPT", `<script src="${widget}&format=js" async></script>`],
                ["IFRAME", `<iframe src="${widget}" title="Reviews" width="420" height="360" style="border:0"></iframe>`],
                ["JSON", `${widget}&format=json`],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center gap-2">
                  <span className="w-12 text-slate">{k}</span>
                  <code tabIndex={0} className="flex-1 overflow-x-auto whitespace-nowrap border border-[var(--hairline)] px-2 py-1 text-ink">{v}</code>
                  <button type="button" onClick={() => void copy(v)} className="uppercase underline" style={{ color: SHOP }}>COPY</button>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
      <Receipt msg={msg} accent={SHOP} />
      <Err msg={err} />
    </div>
  );
}
