import { useEffect, useState } from "react";

const ANCHORS = [
  { id: "farmer", label: "01 FARMER", color: "var(--c-farmer)" },
  { id: "collector", label: "COLLECTOR DESK", color: "var(--c-farmer)" },
  { id: "roaster", label: "02 ROASTER", color: "var(--c-roaster)" },
  { id: "shop", label: "03 SHOP", color: "var(--c-shop)" },
  { id: "consumer", label: "04 CONSUMER", color: "var(--c-consumer)" },
  { id: "steward", label: "06 STEWARD", color: "var(--c-steward)" },
  { id: "warehouse", label: "WAREHOUSE DESK", color: "var(--c-steward)" },
  { id: "upgrade", label: "UPGRADE", color: "var(--oxblood)" },
] as const;

/**
 * doors.md — slim sticky anchor sub-nav under the MarketingNav.
 * Active anchor gets tier-color text. Scrolls horizontally on mobile.
 */
export default function DoorSubNav() {
  const [active, setActive] = useState<string>("");

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(e.target.id);
        }
      },
      { rootMargin: "-40% 0px -55% 0px" }
    );
    for (const a of ANCHORS) {
      const el = document.getElementById(a.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  const jump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="bg-fabric-parchment sticky top-16 z-40 border-b border-[var(--hairline)]">
      <nav
        aria-label="The doors and partner desks — sections"
        className="mx-auto flex max-w-[1296px] items-center gap-6 overflow-x-auto px-4 py-2.5 md:px-8"
      >
        {ANCHORS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => jump(a.id)}
            className="shrink-0 whitespace-nowrap font-mono text-[10px] font-medium uppercase tracking-[0.18em] transition-colors"
            style={{ color: active === a.id ? a.color : "var(--slate)" }}
          >
            {a.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
