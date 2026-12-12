import { useEffect, useState } from "react";

/**
 * "Install app" prompt for the PWA.
 *  - Android / desktop Chromium: captures `beforeinstallprompt` and shows an
 *    Install button that triggers the native dialog.
 *  - iOS Safari (no install API): shows a "Share → Add to Home Screen" hint.
 *  - Hidden when already running standalone, or once dismissed
 *    (remembered in localStorage).
 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const KEY = "auctum.install.dismissed";
let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    try { localStorage.setItem(KEY, "installed"); } catch { /* ignore */ }
    listeners.forEach((l) => l());
  });
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIOSSafari(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

export default function InstallPrompt({ tone = "light" }: { tone?: "light" | "dark" }) {
  const [, tick] = useState(0);
  const [dismissed, setDismissed] = useState(() => {
    try { return !!localStorage.getItem(KEY); } catch { return false; }
  });
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);

  if (dismissed || isStandalone()) return null;
  const ios = !deferred && isIOSSafari();
  if (!deferred && !ios) return null;

  const dismiss = () => {
    try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ }
    setDismissed(true);
  };
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    if (outcome === "accepted") dismiss(); else tick((n) => n + 1);
  };

  const dark = tone === "dark";
  return (
    <div
      role="region"
      aria-label="Install AUCTUM"
      className={`my-4 flex items-center gap-3 border px-4 py-3 font-mono text-xs ${dark ? "border-[var(--sage)] text-parchment" : "border-[var(--hairline)] bg-[var(--parchment-deep)] text-[var(--ink)]"}`}
    >
      <span className="flex-1">
        {ios ? (
          <>INSTALL AUCTUM — tap <b>Share</b> → <b>Add to Home Screen</b>.</>
        ) : (
          <>INSTALL AUCTUM — open it like an app, works offline.</>
        )}
      </span>
      {!ios && (
        <button type="button" onClick={install} className={`border px-3 py-1 uppercase tracking-[0.12em] ${dark ? "border-parchment" : "border-[var(--ink)]"}`}>
          Install app
        </button>
      )}
      <button type="button" onClick={dismiss} aria-label="Dismiss install prompt" className="px-1 text-base leading-none">×</button>
    </div>
  );
}

/** Bare PWA "Install app" button (same captured prompt as above), for the /download page.
 *  Renders nothing when the browser has not offered an install prompt or the app is already installed. */
export function InstallAppButton({ className = "" }: { className?: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  if (!deferred || isStandalone()) return null;
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    tick((n) => n + 1);
  };
  return (
    <button type="button" onClick={install} className={`border border-[var(--ink)] px-4 py-2 font-mono text-xs uppercase tracking-[0.12em] ${className}`}>
      Install app
    </button>
  );
}
