import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { animate, motion, useInView } from "framer-motion";
import type { Variants } from "framer-motion";
import { EASE } from "@/components/proof/utils";

const wordContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
const wordVariant: Variants = {
  hidden: { y: 24, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { duration: 0.7, ease: EASE } },
};

/** §4 headline reveal — word-by-word spans, translateY 24px → 0, on scroll. */
export function WordReveal({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(" ");
  return (
    <motion.span
      className={className}
      variants={wordContainer}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.8 }}
    >
      <span className="sr-only">{text}</span>
      {words.map((w, i) => (
        <motion.span key={i} variants={wordVariant} className="inline-block will-change-transform" aria-hidden="true">
          {w}
          {i < words.length - 1 ? "\u00A0" : ""}
        </motion.span>
      ))}
    </motion.span>
  );
}

/** Fade-up on scroll into view (once). */
export function FadeUp({
  children,
  delay = 0,
  y = 24,
  duration = 0.7,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  duration?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.4 }}
      transition={{ duration, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/**
 * §4 counters — mono numbers count up on first reveal.
 * Renders through `format` so callers control decimals, prefixes, suffixes.
 */
export function CountUp({
  to,
  duration = 1.2,
  format = (v: number) => String(Math.round(v)),
  className = "",
}: {
  to: number;
  duration?: number;
  format?: (v: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const [display, setDisplay] = useState(() => format(0));

  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, to, {
      duration,
      ease: "easeOut",
      onUpdate: (v) => setDisplay(format(v)),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, to, duration]);

  return (
    <span ref={ref} className={className}>
      {display}
    </span>
  );
}
