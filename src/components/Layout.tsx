import type { ReactNode } from "react";
import MarketingNav from "@/components/MarketingNav";
import Footer from "@/components/Footer";

/**
 * Marketing layout: MarketingNav (sticky, in normal flow — no page offset
 * bookkeeping) + content slot + Footer. Children pattern — App.tsx wraps
 * <Layout><Routes>…</Routes></Layout>.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--parchment)] text-ink">
      <MarketingNav />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
