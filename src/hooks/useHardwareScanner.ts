import { useEffect, useRef } from "react";

/**
 * Keyboard-wedge listener for Bluetooth ring/glove and USB handheld barcode scanners
 * (e.g., ProGlove, Zebra DS3678 / TC53 in HID mode).
 *
 * Scanners emit rapid bursts (<55 ms between characters) terminated by Enter or Tab.
 * Normal human typing is ignored, and active text inputs are never hijacked.
 */
export function useHardwareScanner(
  onScan: (rawCode: string) => void,
  options: { enabled?: boolean; maxInterKeyMs?: number; minLength?: number } = {},
) {
  const { enabled = true, maxInterKeyMs = 55, minLength = 4 } = options;
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    let buffer = "";
    let lastTs = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }

      const now = performance.now();
      if (lastTs > 0 && now - lastTs > maxInterKeyMs) {
        buffer = "";
      }
      lastTs = now;

      if (e.key === "Enter" || e.key === "Tab") {
        const candidate = buffer.trim();
        buffer = "";
        lastTs = 0;
        if (candidate.length >= minLength) {
          e.preventDefault();
          onScanRef.current(candidate);
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, maxInterKeyMs, minLength]);
}
