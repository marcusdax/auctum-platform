/**
 * /account — create account, sign in, reset password; when signed in: the
 * member's persona, plan, subscribe / manage billing, sign out.
 *
 * Query params: ?mode=signup|signin  ?persona=<tier>  ?plan=<plan_code>
 * (continue straight to checkout after sign-in)  ?checkout=success|cancelled
 * ?next=/app/... (return there after signing in, e.g. from a Learn assessment)
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { BILLING_ERRORS, billingRedirect, useAuth } from "@/lib/auth";
import { FOUNDING, PLANS, fmtPlanPrice, fmtPrice, paidPlansFor, planByCode } from "@/lib/plans";
import { supabase } from "@/lib/supabase";
import type { PersonaTier } from "@/lib/fallback-data";
import PartnerPanel from "@/components/billing/PartnerPanel";
import { landingAfterAuth } from "@/lib/gate";
import { PERSONA_DESKS, deskById, setActiveDesk, useActiveDesk, type PersonaDeskId } from "@/lib/personaDesks";

const SIGNUP_DESK_IDS: PersonaDeskId[] = ["farmer", "collector", "roaster", "shop", "consumer", "steward"];

const TIERS: { key: PersonaTier; label: string; color: string; promise: string }[] = [
  { key: "farmer", label: "Farmer", color: "var(--c-farmer)", promise: "Grow more, sell higher, learn free" },
  { key: "roaster", label: "Roaster / Distiller", color: "var(--c-roaster)", promise: "Source with proof, roast with confidence" },
  { key: "shop", label: "Shop / Bar", color: "var(--c-shop)", promise: "Buy verified, tell the story, keep the margin" },
  { key: "consumer", label: "Coffee drinker", color: "var(--c-consumer)", promise: "Know where it came from" },
];

// Stripe isn't connected yet (see Settings → Platform Keys → STRIPE). Flip this once a plan's
// first live checkout has been rehearsed — nothing else about the plan cards needs to change.
const PAID_PLANS_LIVE = false;

const input = "bg-burlap-input w-full border border-[var(--hairline)] px-3 py-2 text-sm text-ink focus:border-[var(--ink)] focus:outline-none";
const label = "font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate";
const btn = "bg-burlap-card border px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] transition-colors disabled:cursor-not-allowed disabled:opacity-40";

function isTier(v: string | null): v is PersonaTier {
  return v === "farmer" || v === "roaster" || v === "shop" || v === "consumer";
}

function initialDesk(params: URLSearchParams, planPersona?: PersonaTier): PersonaDeskId {
  const desk = params.get("desk");
  if (desk === "collector" || desk === "steward" || desk === "warehouse") return desk;
  const p = params.get("persona");
  if (isTier(p)) return p;
  if (planPersona && isTier(planPersona)) return planPersona;
  return "farmer";
}

function AuthForms() {
  const { signIn, signUp, resetPassword, signInWithGoogle, googleEnabled } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "reset">(params.get("mode") === "signup" ? "signup" : "signin");
  const plan = planByCode(params.get("plan") ?? "");
  const [selectedDeskId, setSelectedDeskId] = useState<PersonaDeskId>(() => initialDesk(params, plan?.persona_tier));
  const selectedDesk = deskById(selectedDeskId);
  const persona: PersonaTier = selectedDesk.baseTier;
  const [f, setF] = useState({ email: "", password: "", name: "", business: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    if (mode === "signup") setActiveDesk(selectedDesk.specialistDesk);
    const r = await signInWithGoogle();
    setBusy(false);
    if (r.error) return setErr(r.error);
    const landing = landingAfterAuth(params);
    if (landing) navigate(landing, { replace: true });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const email = f.email.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErr("Enter a valid email address.");
    if (mode === "reset") {
      setBusy(true);
      const r = await resetPassword(email);
      setBusy(false);
      return r.error ? setErr(r.error) : setMsg("If that email has an account, a reset link is on its way.");
    }
    if (f.password.length < 8) return setErr("Passwords are at least 8 characters.");
    setBusy(true);
    if (mode === "signup") {
      if (!f.name.trim()) {
        setBusy(false);
        return setErr("Tell us your name (or your business's).");
      }
      setActiveDesk(selectedDesk.specialistDesk);
      const r = await signUp({ email, password: f.password, persona, displayName: f.name.trim(), businessName: f.business.trim() || undefined });
      setBusy(false);
      if (r.error) return setErr(r.error);
      if (r.needsConfirmation) setMsg("Check your email to confirm your account, then sign in.");
      return;
    }
    const r = await signIn(email, f.password);
    setBusy(false);
    if (r.error) return setErr(r.error === "Invalid login credentials" ? "Email or password is incorrect." : r.error);
    const landing = landingAfterAuth(params);
    if (landing) navigate(landing, { replace: true });
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hairline)] pb-5">
        <img
          src="/brand/auctum-lockup-horizontal.svg"
          alt="AUCTUM.COFFEE — Verified, from origin"
          width={240}
          height={52}
          className="h-12 w-auto"
        />
        <Link to="/guides" className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate underline underline-offset-4 hover:text-oxblood">
          User Guides (PDF) →
        </Link>
      </div>
      {googleEnabled && (
        <div className="bg-fabric-deep mb-6 border border-[var(--hairline)] p-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            USE YOUR GOOGLE ACCOUNT
          </p>
          <p className="mt-1 text-xs text-slate">
            No extra password. Your records are saved to the same AUCTUM account on every device.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
            className="mt-4 w-full border border-[var(--oxblood)] bg-[var(--oxblood)] px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? "CONNECTING TO GOOGLE…" : "CONTINUE WITH GOOGLE →"}
          </button>
        </div>
      )}

      <div className="flex gap-1 border-b border-[var(--hairline)]" role="tablist">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            type="button"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setErr(null);
              setMsg(null);
            }}
            className="-mb-px border-b-2 px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em]"
            style={mode === m ? { borderColor: "var(--oxblood)", color: "var(--oxblood)" } : { borderColor: "transparent", color: "var(--slate)" }}
          >
            {m === "signin" ? "Sign in" : "Sign up"}
          </button>
        ))}
      </div>
      {plan && (
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-ink">
          AFTER YOU {mode === "signup" ? "CREATE YOUR ACCOUNT" : "SIGN IN"} YOU'LL CONTINUE TO CHECKOUT FOR {plan.name.toUpperCase()} — {fmtPrice(plan.amount_cents)}
        </p>
      )}
      <form onSubmit={submit} className="mt-6 grid gap-4" noValidate>
        {mode === "signup" && (
          <fieldset>
            <legend className={label}>Select your primary ledger desk…</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {SIGNUP_DESK_IDS.map((deskId) => {
                const d = deskById(deskId);
                const checked = selectedDeskId === d.id;
                return (
                  <label
                    key={d.id}
                    className="bg-burlap-card flex cursor-pointer flex-col gap-1 border p-3.5 transition-colors"
                    style={{
                      borderColor: checked ? d.accent : "var(--hairline)",
                      boxShadow: checked ? `inset 0 2px 0 ${d.accent}` : undefined,
                    }}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="persona_desk"
                          value={d.id}
                          checked={checked}
                          onChange={() => setSelectedDeskId(d.id)}
                        />
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: d.accent }}>
                          {d.name}
                        </span>
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate">
                        {d.doorCode}
                      </span>
                    </span>
                    <span className="text-xs font-medium text-ink">{d.tagline}</span>
                    <span className="text-[11px] leading-snug text-slate">{d.audience} · {d.pricingLine}</span>
                  </label>
                );
              })}
            </div>
            <div className="bg-fabric-deep mt-3 border border-[var(--hairline)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: selectedDesk.accent }}>
                  {selectedDesk.doorCode} · {selectedDesk.name.toUpperCase()} OVERVIEW
                </p>
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                  {selectedDesk.inheritsFrom}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink">{selectedDesk.description}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedDesk.keyTools.map((tool) => (
                  <span key={tool} className="bg-fabric-parchment border border-[var(--hairline)] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-slate">
                    {tool}
                  </span>
                ))}
              </div>
            </div>
            <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              Commissioning single Foundry lots as a Patron buyer? <Link to="/patron" className="text-oxblood underline underline-offset-2">Apply for Door 05 Patron access →</Link>
            </p>
          </fieldset>
        )}
        {mode === "signup" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className={label}>Your name</span>
              <input className={`${input} mt-1`} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </label>
            <label className="block">
              <span className={label}>Farm / mill / company (optional)</span>
              <input className={`${input} mt-1`} autoComplete="organization" value={f.business} onChange={(e) => setF({ ...f, business: e.target.value })} />
            </label>
          </div>
        )}
        <label className="block">
          <span className={label}>Email</span>
          <input className={`${input} mt-1`} type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </label>
        {mode !== "reset" && (
          <label className="block">
            <span className={label}>Password</span>
            <input className={`${input} mt-1`} type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </label>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={busy} className={btn} style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }}>
            {busy ? "WORKING…" : mode === "signup" ? `SIGN UP AS ${selectedDesk.shortLabel.toUpperCase()} →` : mode === "signin" ? "SIGN IN →" : "SEND RESET LINK →"}
          </button>
          {mode === "signin" && (
            <button type="button" onClick={() => setMode("reset")} className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate underline underline-offset-2">
              Forgot password?
            </button>
          )}
          {mode === "reset" && (
            <button type="button" onClick={() => setMode("signin")} className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate underline underline-offset-2">
              Back to sign in
            </button>
          )}
        </div>
        {err && <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-oxblood">{err}</p>}
        {msg && <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--status-verified)]">{msg}</p>}
      </form>
    </div>
  );
}

function MemberPanel() {
  const { user, entitlements, signOut, refreshEntitlements } = useAuth();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState<string | null>(null);
  const [reserved, setReserved] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState<string | null>(null);
  const [activeDesk, setDeskPref] = useActiveDesk();
  const autoStarted = useRef(false);
  const persona: PersonaTier = entitlements.persona ?? ((user?.user_metadata as { persona_tier?: PersonaTier })?.persona_tier ?? "consumer");
  const tier = TIERS.find((t) => t.key === persona) ?? TIERS[3];
  const offers = useMemo(() => paidPlansFor(persona), [persona]);
  const current = entitlements.subscription;
  const checkout = params.get("checkout");

  const reservePlan = async (planCode: string, planName: string) => {
    setErr(null);
    setBusy(`reserve:${planCode}`);
    const { error } = await supabase.rpc("join_brand_waitlist", {
      p_email: user?.email ?? "",
      p_organization: `${planName} (${persona})`,
      p_role: planCode,
    });
    setBusy(null);
    if (error) {
      setErr(error.message.toUpperCase());
      return;
    }
    setReserved((prev) => ({ ...prev, [planCode]: true }));
  };

  const go = async (fn: "create-checkout-session" | "customer-portal", body: Record<string, unknown> = {}, key: string = fn) => {
    setErr(null);
    setBusy(key);
    const r = await billingRedirect(fn, body);
    setBusy(null);
    if (r.url) window.location.assign(r.url);
    else setErr(BILLING_ERRORS[r.error ?? ""] ?? r.error ?? "Something went wrong.");
  };

  // ?plan=… after sign-in/up → continue to checkout once
  useEffect(() => {
    const plan = planByCode(params.get("plan") ?? "");
    if (!plan || autoStarted.current || entitlements.mode !== "member") return;
    autoStarted.current = true;
    const next = new URLSearchParams(params);
    next.delete("plan");
    next.delete("mode");
    next.delete("persona");
    setParams(next, { replace: true });
    if (PAID_PLANS_LIVE && plan.persona_tier === persona && !entitlements.plans.includes(plan.code)) {
      const t = setTimeout(() => {
        void go("create-checkout-session", { plan_code: plan.code }, plan.code);
      }, 0);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entitlements.mode, persona]);

  // the webhook may land a moment after Stripe redirects back: re-read a few times
  useEffect(() => {
    if (checkout !== "success") return;
    let n = 0;
    const t = setInterval(() => {
      n += 1;
      void refreshEntitlements();
      if (n >= 6) clearInterval(t);
    }, 2500);
    return () => clearInterval(t);
  }, [checkout, refreshEntitlements]);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
      <section className="bg-fabric-parchment border border-[var(--hairline)] p-6" aria-label="Your account">
        <p className="kicker" style={{ color: tier.color }}>
          {tier.label.toUpperCase()}
        </p>
        <h2 className="mt-2 font-display text-3xl text-ink">{(user?.user_metadata as { display_name?: string })?.display_name || user?.email}</h2>
        <p className="mt-1 font-mono text-xs text-slate">{user?.email}</p>
        <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 font-mono text-[11px] uppercase tracking-[0.1em]">
          <dt className="text-slate">Plan</dt>
          <dd className="text-ink">{current?.plan_code ? `${planByCode(current.plan_code)?.name ?? current.plan_code} · ${current.status}` : persona === "farmer" || persona === "consumer" ? "Free forever" : persona === "patron" ? "By approval, no plan" : "No plan yet"}</dd>
          <dt className="text-slate">Active desk</dt>
          <dd className="text-ink">
            {activeDesk === "collector"
              ? "Origin Collector Partner Desk"
              : activeDesk === "steward"
                ? "Door 06: The Steward"
                : activeDesk === "warehouse"
                  ? "Partner Desk: Warehouse Operator"
                  : `${tier.label} Standard`}
          </dd>
          {current?.current_period_end && (
            <>
              <dt className="text-slate">{current.cancel_at_period_end ? "Ends" : "Renews"}</dt>
              <dd className="text-ink">{current.current_period_end.slice(0, 10)}</dd>
            </>
          )}
        </dl>
        {entitlements.mode === "unavailable" && (
          <p className="mt-4 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-oxblood">Billing is not available yet. Please try again shortly.</p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to={activeDesk === "collector" ? "/app/collector" : activeDesk === "steward" ? "/app/steward" : activeDesk === "warehouse" ? "/app/warehouse" : "/app/biz"} className={btn} style={{ borderColor: tier.color, color: tier.color }}>
            OPEN MY DESK →
          </Link>
          <Link to="/app/settings" className={btn} style={{ borderColor: "var(--ink)", color: "var(--ink)" }}>
            SETTINGS
          </Link>
          {current && (
            <button type="button" onClick={() => void go("customer-portal")} disabled={busy !== null} className={btn} style={{ borderColor: "var(--ink)", color: "var(--ink)" }}>
              {busy === "customer-portal" ? "OPENING…" : "MANAGE BILLING"}
            </button>
          )}
          <button type="button" onClick={() => void signOut()} className={btn} style={{ borderColor: "var(--hairline)", color: "var(--slate)" }}>
            SIGN OUT
          </button>
        </div>

        <div className="bg-fabric-deep mt-6 border border-[var(--hairline)] p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            SPECIALIST DESK LENS &amp; WORKBENCHES
          </p>
          <p className="mt-1 text-xs text-slate">
            Switch your local workspace lens or open specialist field, import/export, warehouse, and AI workbenches directly.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(
              [
                ["standard", "Standard Persona"],
                ["collector", "Collector Desk"],
                ["steward", "Door 06 Steward"],
                ["warehouse", "Warehouse Partner Desk"],
              ] as const
            ).map(([id, text]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDeskPref(id)}
                className="cursor-pointer border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em]"
                style={{
                  borderColor: activeDesk === id ? "var(--oxblood)" : "var(--hairline)",
                  backgroundColor: activeDesk === id ? "var(--oxblood)" : "transparent",
                  color: activeDesk === id ? "var(--parchment)" : "var(--ink)",
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {PERSONA_DESKS.filter((d) => d.id === "collector" || d.id === "steward" || d.id === "warehouse" || d.id === "patron").map((d) => (
              <Link
                key={d.id}
                to={d.route}
                className="bg-burlap-card border border-[var(--hairline)] px-3 py-2 text-left transition-colors hover:border-[var(--ink)]"
              >
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: d.accent }}>
                  {d.doorCode} · {d.shortLabel} →
                </p>
                <p className="mt-0.5 text-[11px] text-slate">{d.tagline}</p>
              </Link>
            ))}
            <Link
              to="/app/cloud"
              className="bg-burlap-card border border-[var(--hairline)] px-3 py-2 text-left transition-colors hover:border-[var(--ink)]"
            >
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">
                CLOUD AI WORKBENCH →
              </p>
              <p className="mt-0.5 text-[11px] text-slate">Sentinel Map, K-Dense Lab &amp; 56-Tool Registry</p>
            </Link>
          </div>
        </div>
      </section>

      <section aria-label="Plans">
        {checkout === "success" && (
          <p className="mb-4 border border-[var(--status-verified)] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--status-verified)]">
            Payment received — your plan activates as soon as Stripe confirms it (usually seconds).
          </p>
        )}
        {checkout === "cancelled" && <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.12em] text-slate">Checkout canceled — nothing was charged.</p>}
        {offers.length === 0 ? (
          <div className="bg-fabric-parchment border border-[var(--hairline)] p-6">
            <h3 className="font-display text-2xl text-ink">Nothing to pay.</h3>
            <p className="mt-2 text-sm text-slate">
              {persona === "farmer" ? "Every farmer tool, Learn, Feed and Trust are free forever — and floor payments are never gated." : "Trust, scan-to-story, following and Learn are free."}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {offers.map((p) => {
              const mine = entitlements.plans.includes(p.code);
              return (
                <div key={p.code} className="bg-fabric-parchment flex flex-col gap-2 border p-5" style={{ borderColor: mine ? tier.color : "var(--hairline)" }}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">{p.name}</p>
                    {p.founding && (
                      <span className="font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-oxblood">
                        FIRST {FOUNDING.seats} · {FOUNDING.lockMonths} MO LOCK
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-3xl text-ink tabular-nums">{fmtPlanPrice(p)}</p>
                  <p className="text-sm leading-relaxed text-slate">{p.blurb}</p>
                  {mine ? (
                    <p className="mt-auto font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: tier.color }}>
                      YOUR PLAN ✓
                    </p>
                  ) : !PAID_PLANS_LIVE ? (
                    reserved[p.code] ? (
                      <p className="mt-auto border border-[var(--status-verified)] px-3 py-2 text-center font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--status-verified)]">
                        SEAT RESERVED ✓ — NOTIFIED BEFORE BILLING OPENS
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void reservePlan(p.code, p.name)}
                        disabled={busy !== null}
                        className={`${btn} mt-auto`}
                        style={{ borderColor: tier.color, color: tier.color }}
                      >
                        {busy === `reserve:${p.code}` ? "RESERVING…" : "RESERVE PLAN / LAUNCH QUEUE →"}
                      </button>
                    )
                  ) : current ? (
                    <button type="button" onClick={() => void go("customer-portal")} disabled={busy !== null} className={`${btn} mt-auto`} style={{ borderColor: tier.color, color: tier.color }}>
                      SWITCH TO {p.name.toUpperCase()} →
                    </button>
                  ) : (
                    <button type="button" onClick={() => void go("create-checkout-session", { plan_code: p.code }, p.code)} disabled={busy !== null} className={`${btn} mt-auto`} style={{ borderColor: tier.color, color: tier.color }}>
                      {busy === p.code ? "OPENING CHECKOUT…" : `SUBSCRIBE →`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {err && <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.1em] text-oxblood">{err}</p>}
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          Payments are processed by Stripe. Cancel any time from Manage billing. All plans: {PLANS.filter((p) => p.amount_cents > 0).map((p) => `${p.name} ${fmtPrice(p.amount_cents)}`).join(" · ")}
        </p>
      </section>
    </div>
  );
}

export default function Account() {
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  // only same-site app paths — never an absolute URL from the query string.
  // Fresh sign-in / email confirmation (?welcome=1) → persona home with the checklist (Phase 3).
  const fresh = params.has("next") || params.get("welcome") === "1";
  const landing = fresh ? landingAfterAuth(params) : null;
  useEffect(() => {
    if (user && landing) navigate(landing, { replace: true });
  }, [user, landing, navigate]);
  return (
    <main className="mx-auto max-w-[1296px] px-4 pb-24 pt-28 md:px-8">
      <p className="kicker">YOUR ACCOUNT</p>
      <hr className="rule mt-4 mb-8" />
      <h1 className="statement mb-10 text-4xl text-ink md:text-6xl">{user ? "Your desk, your plan." : "One account. Every tier."}</h1>
      {loading ? <p className="font-mono text-xs uppercase tracking-[0.18em] text-slate">OPENING…</p> : user ? (
        <>
          <MemberPanel />
          <PartnerPanel />
        </>
      ) : <AuthForms />}
    </main>
  );
}
