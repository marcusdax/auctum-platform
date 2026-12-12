/** Small shared pieces for the social layer: avatars, rich text, photo grid and lightbox. */
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { imageUrl, initials, type MemberCard } from "@/lib/social/api";

const PERSONA_DOT: Record<string, string> = { farmer: "#5f7a3a", roaster: "#8a4b2a", shop: "#2f5d73", consumer: "#7a4f8a" };

export function Avatar({ who, size = 36 }: { who: Pick<MemberCard, "name" | "avatar" | "persona"> | null | undefined; size?: number }) {
  const name = who?.name ?? "AUCTUM member";
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      {who?.avatar ? (
        <img src={who.avatar} alt="" className="h-full w-full rounded-full border border-[var(--hairline)] object-cover" loading="lazy" />
      ) : (
        <span className="flex h-full w-full items-center justify-center rounded-full border border-[var(--hairline)] bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] font-mono text-ink"
          style={{ fontSize: Math.max(9, size * 0.34) }}>{initials(name)}</span>
      )}
      {who?.persona && (
        <span className="absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-[var(--parchment)]"
          style={{ width: Math.max(8, size * 0.3), height: Math.max(8, size * 0.3), background: PERSONA_DOT[who.persona] ?? "var(--slate)" }}
          title={who.persona} role="img" aria-label={who.persona} />
      )}
    </span>
  );
}

export function AvatarStack({ people, max = 4 }: { people: MemberCard[]; max?: number }) {
  return (
    <span className="flex -space-x-2">
      {people.slice(0, max).map((p, i) => <Avatar key={p.id ?? i} who={p} size={22} />)}
    </span>
  );
}

/** Body text with #topics and @mentions made tappable; URLs become links. */
export function RichText({ text, mentions = [], onTag }: { text: string; mentions?: MemberCard[]; onTag?: (tag: string) => void }) {
  const names = mentions.map((m) => m.name).filter(Boolean).sort((a, b) => b.length - a.length);
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(https?://[^\\s]+|#[\\p{L}\\p{N}_]{2,40}${names.length ? `|@(?:${names.map(esc).join("|")})` : ""})`, "gu");
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    const i = m.index ?? 0;
    if (i > last) parts.push(text.slice(last, i));
    const t = m[0];
    if (t.startsWith("#")) {
      parts.push(<button key={i} type="button" onClick={() => onTag?.(t.slice(1).toLowerCase())} className="font-medium text-[var(--accent,inherit)] underline-offset-2 hover:underline" style={{ color: "var(--tag, #8a4b2a)" }}>{t}</button>);
    } else if (t.startsWith("@")) {
      parts.push(<span key={i} className="font-medium" style={{ color: "var(--tag, #8a4b2a)" }}>{t}</span>);
    } else {
      parts.push(<a key={i} href={t} target="_blank" rel="noopener noreferrer nofollow" className="underline break-all">{t}</a>);
    }
    last = i + t.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink">{parts}</p>;
}

export function PhotoGrid({ paths }: { paths: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!paths.length) return null;
  const shown = paths.slice(0, 4);
  const cols = shown.length === 1 ? "grid-cols-1" : "grid-cols-2";
  return (
    <>
      <div className={`mt-3 grid gap-1 overflow-hidden rounded-[2px] ${cols}`}>
        {shown.map((p, i) => (
          <button key={p} type="button" onClick={() => setOpen(i)} className={`relative block overflow-hidden bg-[var(--hairline)] ${shown.length === 3 && i === 0 ? "row-span-2" : ""}`}
            style={{ aspectRatio: shown.length === 1 ? "4 / 3" : "1 / 1" }} aria-label={`Open photo ${i + 1} of ${paths.length}`}>
            <img src={imageUrl(p)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]" onError={(e) => { (e.currentTarget.closest("button") as HTMLElement | null)?.style.setProperty("display", "none"); }} />
            {i === 3 && paths.length > 4 && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/50 font-mono text-lg text-white">+{paths.length - 4}</span>
            )}
          </button>
        ))}
      </div>
      <Lightbox paths={paths} index={open} onIndex={setOpen} />
    </>
  );
}

export function Lightbox({ paths, index, onIndex }: { paths: string[]; index: number | null; onIndex: (i: number | null) => void }) {
  useEffect(() => {
    if (index === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onIndex(null);
      if (e.key === "ArrowRight") onIndex((index + 1) % paths.length);
      if (e.key === "ArrowLeft") onIndex((index - 1 + paths.length) % paths.length);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [index, paths.length, onIndex]);
  return (
    <AnimatePresence>
      {index !== null && (
        <motion.div className="fixed inset-0 z-[80] flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={() => onIndex(null)} data-lenis-prevent role="dialog" aria-modal="true" aria-label="Photo viewer">
          <div className="bg-fabric-parchment fixed inset-0 opacity-90 backdrop-blur-[2px]" aria-hidden="true" />
          <div className="bg-fabric-parchment relative z-10 flex items-center justify-center border border-[var(--ink)]/25 p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <motion.img key={paths[index]} src={imageUrl(paths[index])} alt="" className="max-h-[86dvh] max-w-[90vw] object-contain"
              initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              drag="x" dragConstraints={{ left: 0, right: 0 }}
              onDragEnd={(_, info) => { if (Math.abs(info.offset.x) > 60) onIndex((index + (info.offset.x < 0 ? 1 : -1) + paths.length) % paths.length); }} />
          </div>
          <button type="button" className="bg-fabric-parchment absolute right-4 top-4 z-20 border border-[var(--ink)]/25 p-2 text-ink shadow-sm" aria-label="Close" onClick={() => onIndex(null)}><X size={20} /></button>
          {paths.length > 1 && (
            <>
              <button type="button" className="bg-fabric-parchment absolute left-3 z-20 border border-[var(--ink)]/25 p-2 text-ink shadow-sm" aria-label="Previous" onClick={(e) => { e.stopPropagation(); onIndex((index - 1 + paths.length) % paths.length); }}><ChevronLeft size={22} /></button>
              <button type="button" className="bg-fabric-parchment absolute right-3 z-20 border border-[var(--ink)]/25 p-2 text-ink shadow-sm" aria-label="Next" onClick={(e) => { e.stopPropagation(); onIndex((index + 1) % paths.length); }}><ChevronRight size={22} /></button>
              <p className="bg-fabric-parchment absolute bottom-4 z-20 border border-[var(--hairline)] px-2.5 py-0.5 font-mono text-xs tabular-nums text-ink">{index + 1} / {paths.length}</p>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** A Cloudflare Stream player in a responsive 16:9 frame. */
export function StreamPlayer({ src, title }: { src: string; title: string }) {
  return (
    <div className="relative mt-3 w-full overflow-hidden rounded-[2px] bg-black" style={{ aspectRatio: "16 / 9" }}>
      <iframe src={src} title={title} loading="lazy" className="absolute inset-0 h-full w-full border-0"
        allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
    </div>
  );
}

export function Pill({ children, color = "var(--slate)", pulse }: { children: ReactNode; color?: string; pulse?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.12em]" style={{ borderColor: color, color }}>
      {pulse && <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ background: color }} /><span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: color }} /></span>}
      {children}
    </span>
  );
}
