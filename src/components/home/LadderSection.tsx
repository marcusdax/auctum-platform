import { useRef } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const BANDS = [
  {
    id: "farmer",
    index: "01",
    name: "Farmer",
    descriptor: "PRODUCERS & GROWERS — 15 NATIVE TOOLS",
    strips: ["var(--c-farmer)"],
    to: "/doors#farmer",
  },
  {
    id: "roaster",
    index: "02",
    name: "Roaster / Distiller",
    descriptor: "PROCESSORS & PRODUCERS — 15 INHERITED + 8 NATIVE",
    strips: ["var(--c-farmer)", "var(--c-roaster)"],
    to: "/doors#roaster",
  },
  {
    id: "shop",
    index: "03",
    name: "Shop / Bar",
    descriptor: "RETAILERS & RESELLERS — 23 INHERITED + 12 NATIVE",
    strips: ["var(--c-farmer)", "var(--c-roaster)", "var(--c-shop)"],
    to: "/doors#shop",
  },
  {
    id: "consumer",
    index: "04",
    name: "Consumer",
    descriptor: "END USERS & COMMUNITY — TRUST INHERITED",
    strips: ["var(--c-farmer)", "var(--c-roaster)", "var(--c-shop)", "var(--c-consumer)"],
    to: "/doors#consumer",
  },
];

/**
 * Home S4 — The Ladder (GSAP-isolated, scroll-driven, pinned).
 * Bands reveal top→down; each band's accumulating color strip wipes L→R;
 * the final Trust band tints the viewport toward #0f2244 before release.
 */
export default function LadderSection() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const bands = gsap.utils.toArray<HTMLElement>(".ladder-band");
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: root.current,
          start: "top top",
          end: "+=120%",
          pin: true,
          scrub: 0.6,
        },
      });
      bands.forEach((band, i) => {
        tl.fromTo(
          band,
          { opacity: 0, y: 32 },
          { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" },
          i * 0.55
        );
        tl.fromTo(
          band.querySelectorAll(".ladder-strip"),
          { scaleX: 0 },
          { scaleX: 1, duration: 0.5, ease: "none", stagger: 0.08 },
          i * 0.55 + 0.1
        );
      });
      tl.fromTo(
        ".ladder-trust",
        { opacity: 0, y: 32 },
        { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" },
        bands.length * 0.55
      );
      tl.to(root.current, { backgroundColor: "rgba(15,34,68,0.08)", duration: 0.5 }, bands.length * 0.55 + 0.2);
    },
    { scope: root }
  );

  return (
    <section ref={root} className="bg-[var(--parchment)] py-24 md:py-32" aria-label="The four doors — persona ladder">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <p className="kicker">THE FOUR DOORS</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement text-4xl md:text-6xl text-ink">Four personas. One chain of custody.</h2>
        <p className="deck mt-4 max-w-2xl text-xl md:text-2xl">
          Each tier inherits everything below it — and adds. Value compounds, it doesn't replace.
        </p>

        <div className="mt-12 border-t border-[var(--hairline)]">
          {BANDS.map((b) => (
            <Link
              key={b.id}
              to={b.to}
              className="ladder-band group flex h-24 items-center border-b border-[var(--hairline)] transition-colors duration-200 hover:bg-[var(--parchment-deep)]"
            >
              {/* accumulating tier-color strips */}
              <span className="flex h-full self-stretch" aria-hidden="true">
                {b.strips.map((c, i) => (
                  <span
                    key={i}
                    className="ladder-strip block h-full w-[3px] origin-left"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </span>
              <span className="w-12 shrink-0 pl-4 font-mono text-xs tracking-[0.14em] text-slate">{b.index}</span>
              <span className="font-display text-2xl md:text-3xl text-ink">{b.name}</span>
              <span className="ml-auto hidden pr-4 text-right font-mono text-[10px] md:text-[11px] uppercase tracking-[0.14em] text-slate sm:block">
                {b.descriptor}
              </span>
              <span className="px-4 font-mono text-sm text-ink transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true">
                →
              </span>
            </Link>
          ))}

          {/* fifth band — TRUST, the hub, full dark */}
          <Link
            to="/trust"
            className="ladder-trust group mt-4 flex h-24 items-center bg-[var(--c-trust)] transition-colors duration-200 hover:bg-[#16305c]"
          >
            <span className="flex h-full self-stretch" aria-hidden="true">
              <span className="block h-full w-[3px] bg-[var(--gold)]" />
            </span>
            <span className="w-12 shrink-0 pl-4 font-mono text-xs tracking-[0.14em] text-[var(--sage)]">05</span>
            <span className="font-display text-2xl md:text-3xl text-parchment">Trust — The Hub</span>
            <span className="ml-auto hidden pr-4 text-right font-mono text-[10px] md:text-[11px] uppercase tracking-[0.14em] text-[var(--sage)] sm:block">
              BUILT TOGETHER, BENEFITS FOR ALL
            </span>
            <span className="px-4 font-mono text-sm text-parchment transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true">
              →
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
