import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import GhostButton from "@/components/GhostButton";
import { gateCopyFor, signupHref } from "@/lib/gate";

/** Friendly gate for members-only routes when signed out (Phase 2). */
export default function SignInGate() {
  const { pathname, search } = useLocation();
  const next = pathname + search;
  const copy = gateCopyFor(pathname);
  return (
    <div className="bg-[var(--parchment)]">
      <section className="mx-auto max-w-2xl px-6 py-20" data-testid="signin-gate">
        <p className="kicker text-oxblood">MEMBERS ONLY</p>
        <hr className="rule mt-4" />
        <h1 className="statement mt-8 text-[36px] leading-tight text-ink">{copy.title}</h1>
        <p className="mt-6 text-lg leading-relaxed text-ink">{copy.what}</p>
        <p className="mt-4 text-sm text-slate">An account is free. Your tools start empty and everything you add stays yours.</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <GhostButton to={signupHref(next, "signup")}>SIGN UP FREE →</GhostButton>
          <GhostButton to={signupHref(next, "signin")}>SIGN IN</GhostButton>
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
