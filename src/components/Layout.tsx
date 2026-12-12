import type { ReactNode } from "react";
import MarketingNav from "@/components/MarketingNav";
import OfflineSyncBar from "@/components/app/OfflineSyncBar";
import Footer from "@/components/Footer";
import ThemeStudioDrawer from "@/components/settings/ThemeStudioDrawer";
import { useAuth } from "@/lib/auth";

/**
 * Marketing layout: MarketingNav (sticky, in normal flow — no page offset
 * bookkeeping) + signed-in member OfflineSyncBar + content slot + Footer.
 * Non-subscribers never see internal GCP Workbench telemetry or Palette & Weave controls.
 */
export default function Layout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return (
    <div className="bg-fabric-parchment flex min-h-[100dvh] flex-col text-ink">
      <MarketingNav />
      {user && <OfflineSyncBar />}
      <main className="flex-1">{children}</main>
      <Footer />
      {user && <ThemeStudioDrawer />}
    </div>
  );
}
