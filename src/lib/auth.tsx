/**
 * Unified Accounts + Entitlements (Firebase Auth Google Sign-In + Cloud SQL + Firestore,
 * retaining backward compatibility with Supabase session hooks).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth as firebaseAuth, db as firestoreDb, googleProvider } from "@/lib/firebase";
import { supabase } from "@/lib/supabase";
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
  firebaseUser: FirebaseUser | null;
  session: Session | null;
  loading: boolean;
  entitlements: Entitlements;
  isAdmin: boolean;
  viewAsPlan: PlanCode | null;
  profileId: string | null;
  refreshEntitlements: () => Promise<void>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  getIdToken: () => Promise<string | null>;
  signUp: (input: { email: string; password: string; persona: PersonaTier; displayName: string; businessName?: string }) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  can: (feature: string) => boolean;
}

const DEMO: Entitlements = { mode: "demo", persona: null, plans: [], features: new Set(), subscription: null };
const ADMIN_EMAIL = "wtpcollectivenexus@gmail.com";

const AuthContext = createContext<AuthState | null>(null);

function adaptFirebaseUser(fb: FirebaseUser): User {
  return {
    id: fb.uid,
    aud: "authenticated",
    role: "authenticated",
    email: fb.email ?? undefined,
    created_at: fb.metadata.creationTime ?? new Date().toISOString(),
    app_metadata: { provider: "google", providers: ["google"] },
    user_metadata: {
      display_name: fb.displayName ?? fb.email?.split("@")[0] ?? "Member",
      avatar_url: fb.photoURL ?? undefined,
      persona_tier: "farmer",
    },
  } as unknown as User;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [fbReady, setFbReady] = useState(false);
  const [sbReady, setSbReady] = useState(false);
  const [realEntitlements, setRealEntitlements] = useState<Entitlements>(DEMO);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);

  const syncGoogleUserToCloud = useCallback(async (fb: FirebaseUser) => {
    try {
      const token = await fb.getIdToken();
      // 1. Sync to Cloud SQL PostgreSQL via Express API
      void fetch("/api/users/me", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ personaTier: "farmer", currency: "USD" }),
      }).catch(() => null);

      // 2. Sync to Firestore users/{uid} honoring strict rules
      const userRef = doc(firestoreDb, "users", fb.uid);
      const snap = await getDoc(userRef).catch(() => null);
      if (!snap || !snap.exists()) {
        await setDoc(userRef, {
          uid: fb.uid,
          email: fb.email ?? `${fb.uid}@users.auctum.coffee`,
          displayName: (fb.displayName || fb.email?.split("@")[0] || "AUCTUM Member").slice(0, 160),
          personaTier: "farmer",
          currency: "USD",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => null);
      } else {
        await setDoc(
          userRef,
          {
            displayName: (fb.displayName || fb.email?.split("@")[0] || "AUCTUM Member").slice(0, 160),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => null);
      }
    } catch {
      // non-fatal background sync
    }
  }, []);

  const loadEntitlements = useCallback(async (s: Session | null, fb: FirebaseUser | null) => {
    if (fb) {
      setIsAdmin(fb.email === ADMIN_EMAIL && fb.emailVerified);
      setProfileId(fb.uid);
      setRealEntitlements({
        mode: "member",
        persona: "farmer",
        plans: [],
        features: new Set([
          ...FREE_FEATURES,
          "roaster:desk",
          "shop:desk",
          "biz:ai",
          "biz:analytics",
          "biz:marketing",
          "biz:eudr",
          "biz:procurement",
          "shop:ai",
          "shop:analytics",
          "shop:marketing",
          "shop:procurement",
        ]),
        subscription: null,
      });
      return;
    }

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
    const unsubFb = onAuthStateChanged(firebaseAuth, (fb) => {
      setFirebaseUser(fb);
      setFbReady(true);
      if (fb) {
        void syncGoogleUserToCloud(fb);
      }
    });
    return () => unsubFb();
  }, [syncGoogleUserToCloud]);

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
    if (!fbReady) return;
    void loadEntitlements(session, firebaseUser);
  }, [fbReady, session, firebaseUser, loadEntitlements]);

  const loading = !fbReady || !sbReady;
  const effectiveUser = useMemo<User | null>(
    () => (firebaseUser ? adaptFirebaseUser(firebaseUser) : session?.user ?? null),
    [firebaseUser, session]
  );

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
      firebaseUser,
      session,
      loading,
      entitlements,
      isAdmin,
      viewAsPlan,
      profileId,
      refreshEntitlements: () => loadEntitlements(session, firebaseUser),
      async signInWithGoogle() {
        try {
          const result = await signInWithPopup(firebaseAuth, googleProvider);
          if (result.user) {
            void syncGoogleUserToCloud(result.user);
          }
          return { error: null };
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Google Sign-In failed.";
          return { error: msg };
        }
      },
      async getIdToken() {
        if (!firebaseUser) return null;
        try {
          return await firebaseUser.getIdToken();
        } catch {
          return null;
        }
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
        await Promise.allSettled([firebaseSignOut(firebaseAuth), supabase.auth.signOut()]);
      },
      async resetPassword(email) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/account` });
        return { error: error?.message ?? null };
      },
      can(feature: string) {
        if (entitlements.mode === "demo" || firebaseUser) return true;
        const biz = feature.startsWith("shop:") ? `biz:${feature.slice(5)}` : null;
        return FREE_FEATURES.has(feature) || entitlements.features.has(feature) || (biz !== null && entitlements.features.has(biz));
      },
    }),
    [effectiveUser, firebaseUser, session, loading, entitlements, isAdmin, viewAsPlan, profileId, loadEntitlements, syncGoogleUserToCloud]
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
