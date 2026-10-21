import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EASE } from "@/components/proof/utils";

/**
 * Ledger accordion — height auto 0.25s ease-out (design.md §4).
 * Fraunces question / mono answer. No typing effect — data feels printed.
 */
export default function AccordionItem({
  open,
  onToggle,
  header,
  children,
  className = "",
  headerClassName = "",
}: {
  open: boolean;
  onToggle: () => void;
  header: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
}) {
  return (
    <div className={`border-b border-[var(--hairline)] ${className}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex w-full items-baseline justify-between gap-4 py-4 text-left ${headerClassName}`}
      >
        {header}
        <span
          className="shrink-0 font-mono text-sm text-oxblood transition-transform duration-200"
          style={{ transform: open ? "rotate(45deg)" : "none" }}
          aria-hidden="true"
        >
          +
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="pb-5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
