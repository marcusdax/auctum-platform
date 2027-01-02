/**
 * Accounts and entitlements. There is one kind of member: someone with a Supabase session.
 *
 * Google sign-in used to go through Firebase alone. That made a member with no database session, so nothing
 * they entered was saved, and it unlocked paid tools. Google now goes through Supabase, and the button shows
 * only when the project has Google turned on.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { authProviders, supabase } from "@/lib/supabase";
import type { PersonaTier } from "@/lib/fallback-data";
import { FREE_FEATURES, type PlanCode } from "@/lib/plans";
import { getViewAsPlan, subscribeViewAs, viewAsEntitlements } from "@/lib/viewAs";
import { parseTier } from "@/lib/persona";

export interface Entitlements {
  mode: "demo" | "member" | "unavailable";
  persona: PersonaTier | null;
  plans: PlanCode[];
  features: Set<string>;
  subscription: { plan_code: PlanCode | null; status: string; current_period_end: string | null; cancel_at_period_end: boolean } | null;
}

interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  entitlements: Entitlements;
  isAdmin: boolean;
  viewAsPlan: PlanCode | null;
  profileId: string | null;
  refreshEntitlements: () => Promise<void>;
  /** True once the project accepts Google sign-in. */
  googleEnabled: boolean;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  getIdToken: () => Promise<string | null>;
  signUp: (input: { email: string; password: string; persona: PersonaTier; displayName: string; businessName?: string }) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  can: (feature: string) => boolean;
}

const DEMO: Entitlements = { mode: "demo", persona: null, plans: [], features: new Set(), subscription: null };

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [sbReady, setSbReady] = useState(false);
  const [realEntitlements, setRealEntitlements] = useState<Entitlements>(DEMO);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);

  const loadEntitlements = useCallback(async (s: Session | null) => {
    if (!s) {
      setRealEntitlements(DEMO);
      setIsAdmin(false);
      setProfileId(null);
      return;
    }

    void supabase.rpc("is_platform_admin").then(
      ({ data }) => setIsAdmin(data === true),
      () => setIsAdmin(false)
    );
    void supabase
      .from("accounts")
      .select("profile_id")
      .eq("user_id", s.user.id)
      .maybeSingle()
      .then(
        ({ data }) => setProfileId((data as { profile_id: string | null } | null)?.profile_id ?? null),
        () => setProfileId(null)
      );
    try {
      const { data, error } = await supabase.rpc("my_entitlements");
      if (error || !data) throw error ?? new Error("no data");
      const d = data as { persona_tier: PersonaTier | null; plans: PlanCode[]; features: string[]; subscription: Entitlements["subscription"] };
      setRealEntitlements({ mode: "member", persona: d.persona_tier, plans: d.plans ?? [], features: new Set(d.features ?? []), subscription: d.subscription ?? null });
    } catch {
      const meta = s.user.user_metadata as { persona_tier?: PersonaTier };
      setRealEntitlements({ mode: "unavailable", persona: meta.persona_tier ?? null, plans: [], features: new Set(FREE_FEATURES), subscription: null });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!alive) return;
        setSession(data.session);
        setSbReady(true);
      })
      .catch(() => {
        if (alive) setSbReady(true);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    void loadEntitlements(session);
  }, [session, loadEntitlements]);

  useEffect(() => {
    let alive = true;
    void authProviders().then((p) => {
      if (alive) setGoogleEnabled(p.google === true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const loading = !sbReady;
  const effectiveUser = session?.user ?? null;

  const location = useLocation();
  const storedPlan = useSyncExternalStore(subscribeViewAs, getViewAsPlan, () => null);
  const urlTier = new URLSearchParams(location.search).get("tier");
  const ownPersona = realEntitlements.persona;
  const viewedTier = parseTier(urlTier) ?? parseTier(ownPersona);
  const override = useMemo(
    () => (isAdmin && storedPlan ? viewAsEntitlements(storedPlan, viewedTier) : null),
    [isAdmin, storedPlan, viewedTier]
  );
  const viewAsPlan = override ? storedPlan : null;
  const entitlements = useMemo<Entitlements>(
    () => (override ? { ...realEntitlements, mode: "member", persona: viewedTier as PersonaTier, plans: override.plans, features: override.features } : realEntitlements),
    [realEntitlements, override, viewedTier]
  );

  const value = useMemo<AuthState>(
    () => ({
      user: effectiveUser,
      session,
      loading,
      entitlements,
      isAdmin,
      viewAsPlan,
      profileId,
      refreshEntitlements: () => loadEntitlements(session),
      googleEnabled,
      async signInWithGoogle() {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: window.location.href },
        });
        return { error: error?.message ?? null };
      },
      async getIdToken() {
        return (await supabase.auth.getSession()).data.session?.access_token ?? null;
      },
      async signUp({ email, password, persona, displayName, businessName }) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { persona_tier: persona, display_name: displayName, business_name: businessName ?? null },
            emailRedirectTo: `${window.location.origin}/account?welcome=1`,
          },
        });
        return { error: error?.message ?? null, needsConfirmation: !error && !data.session };
      },
      async signIn(email, password) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return { error: error?.message ?? null };
      },
      async signOut() {
        await supabase.auth.signOut();
      },
      async resetPassword(email) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/account` });
        return { error: error?.message ?? null };
      },
      can(feature: string) {
        if (entitlements.mode === "demo") return true;
        const biz = feature.startsWith("shop:") ? `biz:${feature.slice(5)}` : null;
        return FREE_FEATURES.has(feature) || entitlements.features.has(feature) || (biz !== null && entitlements.features.has(biz));
      },
    }),
    [effectiveUser, session, loading, entitlements, isAdmin, viewAsPlan, profileId, googleEnabled, loadEntitlements]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

export async function billingRedirect(fn: "create-checkout-session" | "customer-portal", body: Record<string, unknown> = {}): Promise<{ url: string | null; error: string | null }> {
  try {
    const { data, error } = await supabase.functions.invoke(fn, { body: { ...body, origin: window.location.origin } });
    if (error) {
      let code = error.message;
      try {
        const ctx = (error as { context?: Response }).context;
        if (ctx) code = ((await ctx.json()) as { error?: string }).error ?? code;
      } catch {
        /* keep message */
      }
      return { url: null, error: code };
    }
    return { url: (data as { url?: string })?.url ?? null, error: null };
  } catch (e) {
    return { url: null, error: (e as Error).message };
  }
}

export async function paymentsRedirect<T>(fn: "connect-onboarding" | "create-payment-intent", body: Record<string, unknown> = {}): Promise<{ data: T | null; error: string | null }> {
  try {
    const { data, error } = await supabase.functions.invoke(fn, { body: { ...body, origin: window.location.origin } });
    if (error) {
      let code = error.message;
      try {
        const ctx = (error as { context?: Response }).context;
        if (ctx) code = ((await ctx.json()) as { error?: string }).error ?? code;
      } catch {
        /* keep message */
      }
      return { data: null, error: code };
    }
    return { data: data as T, error: null };
  } catch (e) {
    return { data: null, error: (e as Error).message };
  }
}

export const BILLING_ERRORS: Record<string, string> = {
  billing_not_configured: "Checkout isn't switched on for this site yet — the operator needs to connect Stripe (see the Ops Manual).",
  sign_in_required: "Sign in first.",
  already_subscribed: "You already have a plan for this persona — use Manage billing to change it.",
  no_billing_account: "No billing account yet — subscribe to a plan first.",
  unknown_plan: "That plan isn't available.",
  founding_full: "All 50 founding seats are taken — the standing plans are open.",
  price_mismatch: "Checkout for this plan is being updated to the new price — try again shortly.",
  arl_consent_required: "Please confirm the recurring billing and 1-click cancellation terms before continuing to checkout.",
};
