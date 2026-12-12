import type { ReactNode } from "react";
import MarketingNav from "@/components/MarketingNav";
import OfflineSyncBar from "@/components/app/OfflineSyncBar";
import Footer from "@/components/Footer";

/**
 * Marketing layout: MarketingNav (sticky, in normal flow — no page offset
 * bookkeeping) + persistent OfflineSyncBar + content slot + Footer.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-fabric-parchment flex min-h-[100dvh] flex-col text-ink">
      <MarketingNav />
      <OfflineSyncBar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
