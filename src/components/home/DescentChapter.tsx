import { useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import HashChainBlock from "@/components/HashChainBlock";
import GhostButton from "@/components/GhostButton";
import WaxSeal from "@/components/WaxSeal";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * Home S6 — The Descent (GSAP-isolated). Full-bleed background scrubs
 * parchment → #0f2244 over 60vh; waterline readout ticks with scroll;
 * hash-chain blocks draw their connectors on entry.
 */
export default function DescentChapter() {
  const root = useRef<HTMLElement>(null);
  const [depth, setDepth] = useState(0);

  useGSAP(
    () => {
      gsap.fromTo(
        root.current,
        { backgroundColor: "#F1F2EA" },
        {
          backgroundColor: "#0f2244",
          ease: "none",
          scrollTrigger: {
            trigger: root.current,
            start: "top 80%",
            end: "top 20%",
            scrub: true,
            onUpdate: (self) => setDepth(Math.round(self.progress * 100)),
          },
        }
      );
      gsap.utils.toArray<HTMLElement>(".descent-fade").forEach((el, i) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 28 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            ease: "power2.out",
            delay: i * 0.08,
            scrollTrigger: { trigger: el, start: "top 80%" },
          }
        );
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} className="py-24 md:py-40" aria-label="The Trust hub — descent">
      <div className="mx-auto grid max-w-[1296px] gap-16 px-4 md:px-8 lg:grid-cols-2">
        {/* left: iceberg + depth readout */}
        <div className="descent-fade relative">
          <div className="mx-auto max-w-[380px] text-parchment">
            <img src="/iceberg-line.svg" alt="Coffee cup above the waterline; the ledger below" className="w-full" style={{ filter: "invert(0.92) sepia(0.08)" }} />
          </div>
          <p className="mt-6 text-center font-mono text-xs uppercase tracking-[0.18em] text-[var(--sage)]">
            BELOW THE WATERLINE — {depth}%
          </p>
        </div>

        {/* right: statement + chain */}
        <div>
          <div className="descent-fade">
            <p className="kicker kicker-dark">THE HUB</p>
            <hr className="rule rule-dark mt-4 mb-8" />
            <h2 className="statement text-4xl md:text-6xl text-parchment">Built Together, Benefits For All.</h2>
            <p className="deck mt-6 max-w-xl text-xl md:text-2xl !text-[var(--sage)]">
              Trust is not a feature tier. It sits below all four personas and feeds them all — a verification strip
              on every lot, a public profile with receipts for every party, a reputation ledger chained in hashes.
            </p>
          </div>

          <div className="descent-fade mt-10 max-w-md">
            <HashChainBlock label="LOT 24-017" hash="9F3A…C21B" prevHash="7D04…A98E" chained />
            <HashChainBlock label="CUPPING PANEL 3/3 — 82.75" hash="44BE…07F1" prevHash="9F3A…C21B" chained />
            <HashChainBlock label="HANDOFF SEALED — PHOTO + TIMESTAMP" hash="B702…55D9" prevHash="44BE…07F1" />
          </div>

          <div className="descent-fade mt-10 flex items-center gap-6">
            <GhostButton to="/trust" variant="dark">
              DESCEND INTO TRUST
            </GhostButton>
            <WaxSeal variant="dark" size={48} />
          </div>
        </div>
      </div>
    </section>
  );
}
