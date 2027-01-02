import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import GhostButton from "@/components/GhostButton";
import { gateCopyFor, signupHref } from "@/lib/gate";

const PUBLIC_PREVIEWS = [
  { to: "/market", label: "LIVE MARKETPLACE" },
  { to: "/foundry", label: "FLAVOR FOUNDRY" },
  { to: "/learn", label: "FREE COURSES" },
  { to: "/trust", label: "TRUST LEDGER" },
];

/** Friendly gate for members-only routes when signed out (Phase 2). */
export default function SignInGate() {
  const { pathname, search } = useLocation();
  const { signInWithGoogle, googleEnabled } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const next = pathname + search;
  const copy = gateCopyFor(pathname);

  const handleGoogle = async () => {
    setBusy(true);
    setErr(null);
    const res = await signInWithGoogle();
    setBusy(false);
    if (res.error) setErr(res.error);
  };

  return (
    <div className="bg-fabric-parchment min-h-[60dvh]">
      <section className="mx-auto max-w-2xl px-6 py-20" data-testid="signin-gate">
        <p className="kicker text-oxblood">MEMBERS ONLY</p>
        <hr className="rule mt-4" />
        <h1 className="statement mt-8 text-[36px] leading-tight text-ink">{copy.title}</h1>
        <p className="mt-6 text-lg leading-relaxed text-ink">{copy.what}</p>
        <p className="mt-4 text-sm text-slate">An account is free. Your records are saved to your own account, and everything you add stays yours.</p>
        <div className="mt-10 flex flex-wrap gap-3">
          {googleEnabled && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogle()}
              className="border border-[var(--oxblood)] bg-[var(--oxblood)] px-5 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "OPENING GOOGLE…" : "CONTINUE WITH GOOGLE →"}
            </button>
          )}
          <GhostButton to={signupHref(next, "signup")}>SIGN UP WITH EMAIL</GhostButton>
          <GhostButton to={signupHref(next, "signin")}>SIGN IN</GhostButton>
        </div>
        {err && <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.1em] text-oxblood">{err}</p>}

        <div className="mt-12 border-t border-[var(--hairline)] pt-6">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
            OR EXPLORE PUBLIC PREVIEWS FIRST (NO SIGN-IN REQUIRED)
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {PUBLIC_PREVIEWS.map((p) => (
              <Link
                key={p.to}
                to={p.to}
                className="border border-[var(--hairline)] bg-[var(--parchment-deep)]/40 px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink transition-colors hover:border-[var(--oxblood)] hover:text-oxblood"
              >
                {p.label} →
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

/** Route wrapper: members see the page; signed-out visitors see the gate. */
export function RequireMember({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="px-6 py-20 text-center font-mono text-[11px] uppercase tracking-[0.14em] text-slate">Loading…</p>;
  return user ? <>{children}</> : <SignInGate />;
}
