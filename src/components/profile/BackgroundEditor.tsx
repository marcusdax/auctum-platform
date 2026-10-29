/**
 * Upload-or-generate editor for one background surface (profile hero, storefront, Space cover).
 * Uploads are cropped in the browser to the surface frame, re-encoded to WebP (EXIF and location
 * dropped) and published straight away. AI drafts (sunra.ai, server-side only) wait for approval.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Area, Btn, Cap, Err, Lbl, Receipt, Sel } from "@/components/oss/kit";
import { AI_LABEL, BG_LIMITS, FRAMES, aiBlockedCopy, checkUpload, contrastRatio, overlayAlpha, sniffImage } from "@/lib/appearance";
import type { Look, Overlay, Surface } from "@/lib/appearance";
import { ai, cropToWebp, loadImage, saveLook, uploadBackground } from "@/lib/appearance-api";
import type { AiDraft, AiStatus } from "@/lib/appearance-api";
import { useAuth } from "@/lib/auth";

const SURFACE_LABEL: Record<Surface, string> = { hero: "PROFILE COVER", storefront: "STOREFRONT BACKGROUND", space_cover: "SPACE COVER" };

export default function BackgroundEditor({ surface, current, accent, spaceId, aiAllowed = true, onSaved }: {
  surface: Surface;
  current?: Look | null;
  accent: string;
  spaceId?: string;
  /** false for real-photo-only surfaces (patron pages, Spaces tied to a lot or cupping) */
  aiAllowed?: boolean;
  onSaved: (r: { url: string | null; path?: string; look?: Look | null }) => void;
}) {
  const { user } = useAuth();
  const frame = FRAMES[surface];
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [focal, setFocal] = useState({ x: current?.focal?.x ?? 0.5, y: current?.focal?.y ?? 0.5 });
  const [zoom, setZoom] = useState(1);
  const [overlay, setOverlay] = useState<Overlay>(current?.overlay ?? "auto");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = async (file: File | undefined) => {
    setErr(null);
    setOk(null);
    if (!file) return;
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const real = sniffImage(head);
    const bad = checkUpload({ type: real ?? "x", size: file.size });
    if (bad) return setErr(bad);
    try {
      const el = await loadImage(file);
      const dimsBad = checkUpload({ type: real!, size: file.size }, { width: el.naturalWidth, height: el.naturalHeight });
      if (dimsBad) return setErr(dimsBad);
      setImg(el);
      setFocal({ x: 0.5, y: 0.5 });
      setZoom(1);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const publish = async () => {
    if (!img || !user) return;
    setBusy(true);
    setErr(null);
    try {
      const { blob, tone } = await cropToWebp(img, surface, focal, zoom);
      const { url, path } = await uploadBackground(user.id, surface, blob);
      if (surface === "space_cover") {
        onSaved({ url, path });
      } else {
        const look = { url, overlay, tone, focal: { x: 0.5, y: 0.5 } };
        await saveLook(surface, look);
        onSaved({ url, look: { ...look, ai: false } });
      }
      setImg(null);
      setOk("PUBLISHED");
    } catch (e) {
      setErr((e as Error).message.toUpperCase());
    } finally {
      setBusy(false);
    }
  };

  const saveOverlay = async (o: Overlay) => {
    setOverlay(o);
    if (!current || surface === "space_cover") return;
    try {
      await saveLook(surface, { url: current.url, overlay: o, tone: current.tone, focal: current.focal });
      onSaved({ url: current.url, look: { ...current, overlay: o } });
      setOk("SAVED");
    } catch (e) {
      setErr((e as Error).message.toUpperCase());
    }
  };

  const clear = async () => {
    setBusy(true);
    try {
      if (surface !== "space_cover") await saveLook(surface, null);
      onSaved({ url: null, path: undefined, look: null });
      setOk("BACK TO THE DEFAULT PLATE");
    } catch (e) {
      setErr((e as Error).message.toUpperCase());
    } finally {
      setBusy(false);
    }
  };

  const tone = current?.tone ?? 0.5;
  const alpha = overlayAlpha(tone, overlay);
  const ratio = contrastRatio(tone, alpha);

  return (
    <div className="space-y-4">
      <Cap>{SURFACE_LABEL[surface]} · {frame.label} · EXPORTED AT {frame.width} PX WIDE</Cap>

      {/* preview of the current or pending crop */}
      <div className="relative w-full overflow-hidden border border-[var(--hairline)] bg-[var(--parchment-deep,#e9e2d6)]" style={{ aspectRatio: String(frame.ratio) }}>
        {img ? (
          <CropPreview img={img} ratio={frame.ratio} focal={focal} zoom={zoom} onFocal={setFocal} />
        ) : current ? (
          <div className="absolute inset-0" style={{ backgroundImage: `url("${current.url}")`, backgroundSize: "cover", backgroundPosition: `${(current.focal?.x ?? 0.5) * 100}% ${(current.focal?.y ?? 0.5) * 100}%` }} />
        ) : (
          <div className="absolute inset-0 grid place-items-center"><Cap>DEFAULT PLATE</Cap></div>
        )}
        <div className="pointer-events-none absolute inset-0" style={{ background: `linear-gradient(90deg, rgba(20,17,15,${alpha}), rgba(20,17,15,0.1))` }} />
        <p className="pointer-events-none absolute bottom-3 left-3 font-display text-2xl text-[var(--parchment)]">Your name here</p>
        {current?.ai && !img && <span className="absolute right-2 top-2 bg-[rgba(20,17,15,0.7)] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--parchment)]">{AI_LABEL}</span>}
      </div>

      {img && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Lbl label="ZOOM">
            <input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full" aria-label="Zoom" />
          </Lbl>
          <Cap className="self-end">DRAG THE PREVIEW TO SET THE FOCAL POINT</Cap>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <input ref={fileRef} type="file" accept={BG_LIMITS.types.join(",")} className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        <Btn accent={accent} onClick={() => fileRef.current?.click()} disabled={busy}>{img ? "CHOOSE ANOTHER" : "UPLOAD A PHOTO"}</Btn>
        {img && <Btn accent={accent} solid onClick={() => void publish()} disabled={busy}>{busy ? "PUBLISHING…" : "CROP & PUBLISH"}</Btn>}
        {img && <Btn accent="var(--slate)" onClick={() => setImg(null)} disabled={busy}>CANCEL</Btn>}
        {current && !img && <Btn accent="var(--slate)" onClick={() => void clear()} disabled={busy}>REMOVE</Btn>}
        {surface !== "space_cover" && (
          <Lbl label="TEXT CONTRAST">
            <Sel value={overlay} onChange={(e) => void saveOverlay(e.target.value as Overlay)}>
              <option value="auto">AUTO</option>
              <option value="light">LIGHT</option>
              <option value="medium">MEDIUM</option>
              <option value="strong">STRONG</option>
            </Sel>
          </Lbl>
        )}
      </div>
      <Cap>JPEG, PNG OR WEBP · UP TO 5 MB · AT LEAST {BG_LIMITS.minWidth} × {BG_LIMITS.minHeight} PX · LOCATION DATA IS REMOVED{current ? ` · CONTRAST ${ratio.toFixed(1)}:1` : ""}</Cap>
      <Err msg={err} />
      <Receipt msg={ok} accent={accent} />

      {aiAllowed && <AiPanel surface={surface} accent={accent} spaceId={spaceId} onApproved={(d) => d.publicUrl && onSaved({ url: d.publicUrl, look: surface === "space_cover" ? undefined : { url: d.publicUrl, ai: true, overlay: "auto", tone: 0.5, focal: { x: 0.5, y: 0.5 } } })} />}
    </div>
  );
}

function CropPreview({ img, ratio, focal, zoom, onFocal }: { img: HTMLImageElement; ratio: number; focal: { x: number; y: number }; zoom: number; onFocal: (f: { x: number; y: number }) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const move = (e: React.PointerEvent) => {
    if (!drag.current || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    onFocal({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) });
  };
  void ratio;
  return (
    <div ref={ref} className="absolute inset-0 cursor-move touch-none"
      onPointerDown={(e) => { drag.current = true; (e.target as HTMLElement).setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move} onPointerUp={() => (drag.current = false)}
      style={{ backgroundImage: `url("${img.src}")`, backgroundSize: `${zoom * 100}% auto`, backgroundPosition: `${focal.x * 100}% ${focal.y * 100}%`, backgroundRepeat: "no-repeat" }}
      role="img" aria-label="Crop preview" />
  );
}

/** Generate → draft → approve. The creator approves every draft; unapproved drafts are deleted after 30 days. */
export function AiPanel({ surface, accent, spaceId, onApproved }: { surface: Surface | "video"; accent: string; spaceId?: string; onApproved: (d: AiDraft) => void }) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [drafts, setDrafts] = useState<AiDraft[]>([]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const timers = useRef<number[]>([]);

  const refresh = useCallback(async () => {
    try {
      const [s, l] = await Promise.all([ai.status(), ai.list()]);
      setStatus(s);
      setDrafts(l.filter((d) => d.surface === surface && (surface !== "space_cover" || d.spaceId === spaceId)));
    } catch (e) {
      setStatus({ reason: "error" });
      setErr((e as Error).message.toUpperCase());
    }
  }, [surface, spaceId]);

  useEffect(() => {
    void refresh();
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, [refresh]);

  const pollUntilDone = (id: string, tries = 0) => {
    const t = window.setTimeout(async () => {
      try {
        const d = await ai.poll(id);
        setDrafts((ds) => ds.map((x) => (x.id === id ? d : x)));
        if (["queued", "running"].includes(d.status) && tries < 60) pollUntilDone(id, tries + 1);
      } catch (e) {
        setErr((e as Error).message.toUpperCase());
      }
    }, tries < 5 ? 3000 : 6000);
    timers.current.push(t);
  };

  useEffect(() => {
    drafts.filter((d) => ["queued", "running"].includes(d.status)).forEach((d) => pollUntilDone(d.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drafts.length]);

  const generate = async () => {
    setBusy(true);
    setErr(null);
    try {
      const d = await ai.generate(surface, prompt, spaceId);
      setDrafts((ds) => [d, ...ds]);
      setPrompt("");
      void ai.status().then(setStatus);
    } catch (e) {
      setErr((e as Error).message.toUpperCase());
    } finally {
      setBusy(false);
    }
  };

  const decide = async (d: AiDraft, approve: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      const r = approve ? await ai.approve(d.id) : await ai.reject(d.id);
      setDrafts((ds) => ds.map((x) => (x.id === d.id ? r : x)));
      if (approve) onApproved(r);
    } catch (e) {
      setErr((e as Error).message.toUpperCase());
    } finally {
      setBusy(false);
    }
  };

  if (!status) return <Cap>CHECKING AI BACKGROUNDS…</Cap>;
  const isVideo = surface === "video";
  const blocked = isVideo
    ? (!status.videoTier ? "Loop videos come with paid plans." : !status.videoReady ? "Loop videos switch on once a platform admin connects video hosting." : aiBlockedCopy(status.reason))
    : aiBlockedCopy(status.reason);
  const used = isVideo ? status.videosUsed ?? 0 : status.imagesUsed ?? 0;
  const cap = isVideo ? status.videosPerMonth ?? 0 : status.imagesPerMonth ?? 0;
  const can = isVideo ? status.canVideo && status.videoReady : status.canImage;
  const open = drafts.filter((d) => ["queued", "running", "draft"].includes(d.status));

  return (
    <div className="space-y-3 border-t border-[var(--hairline)] pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Cap>{isVideo ? "GENERATE A 5-SECOND LOOP" : "OR GENERATE ONE"} · LABELED {AI_LABEL}</Cap>
        {cap > 0 && <Cap>{used} / {cap} THIS MONTH{status.resetsAt ? ` · RESETS ${status.resetsAt.slice(0, 10)}` : ""}</Cap>}
      </div>
      {blocked ? (
        <p className="text-[13px] text-slate">{blocked}</p>
      ) : (
        <>
          <Area rows={2} maxLength={400} value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder={isVideo ? "e.g. steam rising off a fresh pour, morning light" : "e.g. drying beds at dawn on a hillside farm, mist in the valley"} aria-label="Describe the background" />
          <div className="flex flex-wrap items-center gap-3">
            <Btn accent={accent} solid disabled={busy || !can || prompt.trim().length < 3} onClick={() => void generate()}>{busy ? "WORKING…" : "GENERATE DRAFT"}</Btn>
            {!can && <Cap>MONTHLY LIMIT REACHED</Cap>}
          </div>
          <p className="text-[12px] text-slate">Drafts stay private until you approve one. Unapproved drafts are deleted after 30 days and still count toward your month.</p>
        </>
      )}
      <Err msg={err} />
      {open.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {open.map((d) => (
            <div key={d.id} className="border border-[var(--hairline)] p-2">
              <div className="relative w-full overflow-hidden bg-[var(--ink)]" style={{ aspectRatio: isVideo ? "16 / 9" : String(FRAMES[surface as Surface]?.ratio ?? 2) }}>
                {d.previewUrl ? <img src={d.previewUrl} alt={`Draft: ${d.prompt}`} className="absolute inset-0 h-full w-full object-cover" /> : (
                  <div className="absolute inset-0 grid place-items-center"><span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--parchment)]">{d.status === "draft" ? "READY" : "GENERATING…"}</span></div>
                )}
                <span className="absolute right-1 top-1 bg-[rgba(20,17,15,0.7)] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--parchment)]">{AI_LABEL} · DRAFT</span>
              </div>
              <p className="mt-2 line-clamp-2 text-[12px] text-slate">{d.prompt}</p>
              <div className="mt-2 flex gap-2">
                <Btn accent={accent} solid disabled={busy || d.status !== "draft"} onClick={() => void decide(d, true)}>APPROVE</Btn>
                <Btn accent="var(--slate)" disabled={busy} onClick={() => void decide(d, false)}>DISCARD</Btn>
              </div>
            </div>
          ))}
        </div>
      )}
      {drafts.filter((d) => d.status === "failed").slice(0, 1).map((d) => <Err key={d.id} msg={`LAST DRAFT FAILED: ${(d.error ?? "TRY AGAIN").toUpperCase()}`} />)}
    </div>
  );
}
