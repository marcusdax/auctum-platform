/**
 * The cover band on a public profile (/p/:handle) and the storefront backdrop: the member's own
 * background (upload or an approved AI image), an optional short loop video, or the persona's AUCTUM
 * plate. A readability scrim keeps type at WCAG AA, and every AI image or video carries AI-GENERATED.
 */
import { useState } from "react";
import type { ReactNode } from "react";
import { AI_LABEL, defaultPlate, overlayAlpha } from "@/lib/appearance";
import type { Appearance, Look } from "@/lib/appearance";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

function useCalmMotion() {
  const [calm] = useState(() => {
    if (typeof window === "undefined") return true;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    return !!mq?.matches || saveData;
  });
  return calm;
}

export function AiBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center border border-[var(--parchment)]/60 bg-[rgba(20,17,15,0.6)] px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--parchment)] ${className}`}>
      {AI_LABEL}
    </span>
  );
}

/** Report a background or video (members), feeding Admin → Platform settings → reports. */
export function ReportMedia({ profileId, spaceId, target, mediaRef }: { profileId?: string; spaceId?: string; target: string; mediaRef: string }) {
  const { user } = useAuth();
  const [state, setState] = useState<"idle" | "open" | "sent" | "error">("idle");
  const [reason, setReason] = useState("");
  if (!user) return null;
  const send = async () => {
    const { error } = await supabase.rpc("report_profile_media", { p_profile: profileId ?? null, p_space: spaceId ?? null, p_target: target, p_ref: mediaRef, p_reason: reason });
    setState(error ? "error" : "sent");
  };
  if (state === "sent") return <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--parchment)]">REPORTED — THANK YOU</span>;
  if (state === "idle") {
    return <button type="button" onClick={() => setState("open")} className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--parchment)]/80 underline underline-offset-2">REPORT IMAGE</button>;
  }
  return (
    <span className="inline-flex items-center gap-2 bg-[rgba(20,17,15,0.7)] px-2 py-1">
      <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="What is wrong with it?" aria-label="Reason for the report"
        className="w-48 border-b border-[var(--parchment)]/50 bg-transparent text-[12px] text-[var(--parchment)] outline-none placeholder:text-[var(--parchment)]/60" />
      <button type="button" disabled={reason.trim().length < 3} onClick={() => void send()} className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--parchment)] underline disabled:opacity-40">SEND</button>
      {state === "error" && <span className="font-mono text-[9px] uppercase text-[var(--parchment)]">TRY AGAIN</span>}
    </span>
  );
}

const bgStyle = (look: Look) => ({
  backgroundImage: `url("${look.url}")`,
  backgroundSize: "cover",
  backgroundPosition: `${Math.round((look.focal?.x ?? 0.5) * 100)}% ${Math.round((look.focal?.y ?? 0.5) * 100)}%`,
});

/** Full-width cover band above the profile header. */
export default function ProfileHero({ appearance, persona, profileId, name, children }: {
  appearance: Appearance; persona: string; profileId: string; name: string; children?: ReactNode;
}) {
  const calm = useCalmMotion();
  const look = appearance.hero;
  const video = appearance.video;
  const plate = defaultPlate(persona);
  const alpha = look ? overlayAlpha(look.tone ?? 0.5, look.overlay) : 0.45;
  const showVideo = !!video?.host && !calm;
  const isAi = (look?.ai ?? false) || (showVideo && video?.ai);
  return (
    <section className="relative isolate overflow-hidden border-b border-[var(--hairline)]" aria-label={`${name} — cover`}>
      <div className="relative aspect-[16/9] w-full md:aspect-[21/9] md:max-h-[460px]">
        {look ? (
          <div className="absolute inset-0" style={bgStyle(look)} role="img" aria-label={`${name} — cover image`} />
        ) : (
          <img src={plate.plate} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        {showVideo && video && (
          <iframe
            title={`${name} — loop video`}
            src={`${video.host}/${video.uid}/iframe?muted=true&loop=true&autoplay=true&controls=false&preload=auto`}
            className="pointer-events-none absolute inset-0 h-full w-full scale-[1.35] border-0"
            allow="autoplay; encrypted-media"
            loading="lazy"
          />
        )}
        {/* readability scrim: strongest where the type sits */}
        <div className="absolute inset-0" aria-hidden="true"
          style={{ background: `linear-gradient(90deg, rgba(20,17,15,${alpha}) 0%, rgba(20,17,15,${Math.max(0.15, alpha - 0.25)}) 55%, rgba(20,17,15,0.1) 100%), linear-gradient(0deg, rgba(20,17,15,${Math.min(0.8, alpha)}) 0%, transparent 45%)` }} />
        <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[1296px] flex-wrap items-end justify-between gap-3 px-4 pb-4 md:px-8 md:pb-6">
          <div className="min-w-0">{children}</div>
          <div className="flex flex-col items-end gap-1">
            {isAi && <AiBadge />}
            {!look && !showVideo && <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--parchment)]/80">{plate.caption}</span>}
            {look && <ReportMedia profileId={profileId} target="hero" mediaRef={look.url} />}
            {showVideo && video && !look && <ReportMedia profileId={profileId} target="video" mediaRef={video.uid} />}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Storefront backdrop: wraps the shop / producer sections with the member's storefront background. */
export function StorefrontBackdrop({ look, profileId, children }: { look: Look | undefined; profileId: string; children: ReactNode }) {
  if (!look) return <>{children}</>;
  const alpha = Math.max(0.55, overlayAlpha(1 - (look.tone ?? 0.5), look.overlay));
  return (
    <div className="relative isolate">
      <div className="absolute inset-0 -z-10" style={bgStyle(look)} aria-hidden="true" />
      {/* parchment veil so product cards stay readable on any image */}
      <div className="absolute inset-0 -z-10" style={{ background: `rgba(244,239,230,${Math.min(0.92, alpha + 0.2)})` }} aria-hidden="true" />
      <div className="mx-auto flex max-w-[1296px] justify-end gap-3 px-4 pt-3 md:px-8">
        {look.ai && <AiBadge />}
        <span className="[&_*]:!text-slate"><ReportMedia profileId={profileId} target="storefront" mediaRef={look.url} /></span>
      </div>
      {children}
    </div>
  );
}
