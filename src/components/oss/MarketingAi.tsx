/**
 * Marketing Studio backgrounds: upload a photo (resized on the device) or generate one with sunra.ai.
 * Generation runs only through the profile-ai Edge Function (marketing surfaces); the browser never calls sunra.ai.
 * Same caps as AI backgrounds: 20 images per member a month, 3 videos per paid member a month, a $100 platform
 * month that pauses generation for everyone (uploads keep working). Drafts are private until approved and are
 * deleted after 30 days. Real-data layouts (Patron, Foundry provenance, Cupper scores) never offer generation.
 */
import { useCallback, useEffect, useState } from "react";
import { Btn, Cap, In, Lbl } from "@/components/oss/kit";
import { ai, marketingAi, type AiDraft, type AiStatus, type MarketingAspect } from "@/lib/appearance-api";
import { BACKGROUND_PRESET, IMAGE_ACCEPT, blobToDataUrl, resizeImage } from "@/lib/imageResize";
import { marketingAiBlocked, videoAspect } from "@/lib/marketingAi";

export type PosterBackground = { src: string; ai: boolean } | null;

export function MarketingAiPanel({ aspect, realData, value, onChange }: {
  aspect: MarketingAspect; realData: boolean; value: PosterBackground; onChange: (b: PosterBackground) => void;
}) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [drafts, setDrafts] = useState<AiDraft[]>([]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [s, items] = await Promise.all([ai.status(), marketingAi.list()]);
      setStatus(s);
      setDrafts(items);
    } catch {
      setStatus(null);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  // poll running drafts
  useEffect(() => {
    const running = drafts.filter((d) => d.status === "running" || d.status === "queued");
    if (!running.length) return;
    const t = setTimeout(() => {
      void Promise.all(running.map((d) => ai.poll(d.id).catch(() => d))).then((done) =>
        setDrafts((all) => all.map((d) => done.find((x) => x.id === d.id) ?? d)));
    }, 4000);
    return () => clearTimeout(t);
  }, [drafts]);

  const onUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setMsg(null);
    void resizeImage(f, BACKGROUND_PRESET).then(blobToDataUrl).then((src) => onChange({ src, ai: false })).catch((err: Error) => setMsg(err.message));
  };

  const generate = async (kind: "image" | "video") => {
    setBusy(true);
    setMsg(null);
    try {
      const d = await marketingAi.generate(kind, prompt, kind === "video" ? videoAspect(aspect) : aspect);
      setDrafts((all) => [d, ...all]);
      void ai.status().then(setStatus).catch(() => null);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const decide = async (d: AiDraft, approve: boolean) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = approve ? await ai.approve(d.id) : await ai.reject(d.id);
      setDrafts((all) => all.map((x) => (x.id === d.id ? r : x)).filter((x) => x.status !== "rejected"));
      if (approve && r.kind === "image" && r.publicUrl) onChange({ src: r.publicUrl, ai: true });
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const blocked = marketingAiBlocked(status, realData);
  return (
    <div className="border border-[var(--hairline)] p-3">
      <Cap>BACKGROUND</Cap>
      <div className="mt-3 space-y-3">
        <Lbl label="UPLOAD A PHOTO">
          <input type="file" accept={IMAGE_ACCEPT} onChange={onUpload} className="text-xs" />
        </Lbl>
        {value && (
          <div className="flex items-center gap-2">
            <img src={value.src} alt="Poster background" className="h-16 w-24 border object-cover" />
            {value.ai && <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">AI-GENERATED</span>}
            <Btn accent="var(--slate)" onClick={() => onChange(null)}>REMOVE</Btn>
          </div>
        )}
        {blocked ? (
          <p className="text-xs text-slate">{blocked}</p>
        ) : (
          <>
            <Lbl label="OR DESCRIBE A SCENE (AI)">
              <In value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Morning light on a pour-over at the counter" maxLength={400} />
            </Lbl>
            <div className="flex flex-wrap items-center gap-2">
              <Btn accent="var(--c-shop)" onClick={() => void generate("image")} disabled={busy || prompt.trim().length < 3 || !status?.canImage}>GENERATE IMAGE</Btn>
              {status?.videoTier && (
                <Btn accent="var(--c-shop)" onClick={() => void generate("video")} disabled={busy || prompt.trim().length < 3 || !status?.canVideo || !status?.videoReady}>GENERATE 5 S VIDEO</Btn>
              )}
            </div>
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
              {status?.imagesUsed ?? 0}/{status?.imagesPerMonth ?? 20} IMAGES
              {status?.videoTier ? ` · ${status?.videosUsed ?? 0}/${status?.videosPerMonth ?? 3} VIDEOS` : ""} THIS MONTH · DRAFTS ARE PRIVATE AND DELETED AFTER 30 DAYS
              {status?.videoTier && !status?.videoReady ? " · VIDEO IS NOT SWITCHED ON YET" : ""}
            </p>
          </>
        )}
        {drafts.length > 0 && (
          <ul className="space-y-2">
            {drafts.slice(0, 6).map((d) => (
              <li key={d.id} className="flex items-center gap-2 text-xs">
                {d.previewUrl || d.publicUrl ? <img src={(d.previewUrl ?? d.publicUrl)!} alt="" className="h-12 w-16 border object-cover" /> : <span className="inline-block h-12 w-16 border bg-[var(--parchment-deep)]" />}
                <span className="min-w-0 flex-1 truncate">{d.kind === "video" ? "VIDEO · " : ""}{d.status.toUpperCase()} · {d.prompt}</span>
                {d.status === "draft" && <Btn accent="var(--c-shop)" onClick={() => void decide(d, true)} disabled={busy}>USE</Btn>}
                {d.status === "approved" && d.kind === "image" && d.publicUrl && <Btn accent="var(--c-shop)" onClick={() => onChange({ src: d.publicUrl!, ai: true })}>USE</Btn>}
                {["draft", "running", "queued", "failed"].includes(d.status) && <Btn accent="var(--slate)" onClick={() => void decide(d, false)} disabled={busy}>DISCARD</Btn>}
              </li>
            ))}
          </ul>
        )}
        {msg && <p className="font-mono text-[10px] uppercase text-oxblood">{msg}</p>}
      </div>
    </div>
  );
}
