import type { ReactNode } from "react";
import AppNav, { PillarWatermark } from "@/components/AppNav";
import WaxSeal from "@/components/WaxSeal";
import PersonaSwitcher from "@/components/app/PersonaSwitcher";
import ViewAsBanner from "@/components/app/ViewAsBanner";
import { usePersona, TIER_COLORS } from "@/components/app/persona";

type Primitive = "feed" | "trust" | "biz" | "market" | "learn" | "funnel";

/** Global app footer (app.md S6) — hairline, mono colophon, slow seal. */
function AppFooter() {
  return (
    <footer className="border-t border-[var(--hairline)]">
      <div className="mx-auto flex max-w-[1296px] items-center justify-between gap-4 px-4 py-4 md:px-12">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-slate">
          AUCTUM PLATFORM · FOLIO 05 · VERIFIED, FROM ORIGIN
        </p>
        <WaxSeal variant="light" size={16} />
      </div>
    </footer>
  );
}

/**
 * App chrome for /app/* pages: shared <AppNav /> (untouched), canvas offset
 * for the 72px rail (desktop) / 56px bottom bar (mobile), pillar watermark,
 * demo persona switcher, and the minimal app footer. Native scroll — app
 * surfaces keep tool feel (design.md §4).
 */
export default function AppScaffold({
  primitive,
  children,
}: {
  primitive: Primitive;
  children: ReactNode;
}) {
  const [tier] = usePersona();
  return (
    <div className="relative bg-[var(--parchment)]">
      <AppNav />
      <PillarWatermark primitive={primitive} />
      <PersonaSwitcher className="absolute right-4 top-4 md:right-6 md:top-5" />
      {/* accent swap on persona change — layout stays identical (app.md S0) */}
      <div
        className="pb-20 md:pb-0 md:pl-[72px]"
        style={{ ["--tier-accent" as string]: TIER_COLORS[tier] }}
      >
        <ViewAsBanner />
        {children}
        <AppFooter />
      </div>
    </div>
  );
}
