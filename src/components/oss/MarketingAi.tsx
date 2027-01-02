/**
 * Marketing Studio backgrounds: upload a photo (resized on the device),
 * generate a new visual with Gemini Nano Banana 2.1 (gemini-nano-banana-2.1),
 * or edit the current uploaded/generated background via natural language.
 */
import { deskFetch } from "@/lib/deskServer";
import { useState } from "react";
import { Btn, Cap, In, Lbl } from "@/components/oss/kit";
import type { MarketingAspect } from "@/lib/appearance-api";
import { BACKGROUND_PRESET, IMAGE_ACCEPT, blobToDataUrl, resizeImage } from "@/lib/imageResize";

export type PosterBackground = { src: string; ai: boolean } | null;

function mapAspect(aspect: MarketingAspect): string {
  const s = String(aspect);
  if (s === "4:5" || s === "portrait") return "3:4";
  if (s === "1:1" || s === "9:16" || s === "16:9" || s === "4:3" || s === "3:4") return s;
  return "4:3";
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return null;
  return { mimeType: m[1], data: m[2] };
}

export function MarketingAiPanel({
  aspect,
  realData,
  value,
  onChange,
}: {
  aspect: MarketingAspect;
  realData: boolean;
  value: PosterBackground;
  onChange: (b: PosterBackground) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [editCurrent, setEditCurrent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<{ src: string; prompt: string }[]>([]);

  const onUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setMsg(null);
    void resizeImage(f, BACKGROUND_PRESET)
      .then(blobToDataUrl)
      .then((src) => onChange({ src, ai: false }))
      .catch((err: Error) => setMsg(err.message));
  };

  const generate = async () => {
    if (prompt.trim().length < 3) return;
    setBusy(true);
    setMsg(null);
    try {
      const sourceImage = editCurrent && value?.src ? parseDataUrl(value.src) : null;
      const res = await deskFetch("/api/ai/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          aspectRatio: mapAspect(aspect),
          imageSize: "1K",
          sourceImage: sourceImage ?? undefined,
        }),
      });
      const json = (await res.json()) as { dataUrl?: string; error?: string };
      if (!res.ok || !json.dataUrl) {
        throw new Error(json.error || "Image generation failed.");
      }
      onChange({ src: json.dataUrl, ai: true });
      setHistory((prev) => [{ src: json.dataUrl!, prompt: prompt.trim() }, ...prev].slice(0, 6));
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border border-[var(--hairline)] p-3">
      <Cap>BACKGROUND (GEMINI VISUAL STUDIO)</Cap>
      <div className="mt-3 space-y-3">
        <Lbl label="UPLOAD A PHOTO">
          <input type="file" accept={IMAGE_ACCEPT} onChange={onUpload} className="text-xs" />
        </Lbl>
        {value && (
          <div className="flex flex-wrap items-center gap-2">
            <img src={value.src} alt="Poster background" className="h-16 w-24 border object-cover" />
            {value.ai && (
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                AI-GENERATED · GEMINI NANO BANANA 2.1
              </span>
            )}
            <Btn accent="var(--slate)" onClick={() => onChange(null)}>
              REMOVE
            </Btn>
          </div>
        )}
        {realData ? (
          <p className="text-xs text-slate">
            Verified provenance &amp; cupping score layouts stay strictly photographic — upload a real origin photo above.
          </p>
        ) : (
          <>
            <Lbl label={editCurrent && value ? "EDIT CURRENT IMAGE WITH GEMINI" : "GENERATE A SCENE WITH GEMINI"}>
              <In
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  editCurrent && value
                    ? "Warm morning sunlight through linen curtains, archival film grain"
                    : "Morning light on a ceramic pour-over dripper on dark oak counter, editorial coffee photography"
                }
                maxLength={400}
              />
            </Lbl>
            <div className="flex flex-wrap items-center gap-3">
              <Btn accent="var(--c-shop)" onClick={() => void generate()} disabled={busy || prompt.trim().length < 3}>
                {busy ? "RENDERING…" : editCurrent && value ? "EDIT IMAGE" : "GENERATE IMAGE"}
              </Btn>
              {value && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
                  <input
                    type="checkbox"
                    checked={editCurrent}
                    onChange={(e) => setEditCurrent(e.target.checked)}
                  />
                  EDIT CURRENT PHOTO
                </label>
              )}
            </div>
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
              POWERED BY GEMINI NANO BANANA 2.1 · ASPECT {mapAspect(aspect)} · 1K STUDIO OUTPUT
            </p>
          </>
        )}
        {history.length > 0 && (
          <ul className="space-y-2">
            {history.map((d, i) => (
              <li key={i} className="flex items-center gap-2 text-xs">
                <img src={d.src} alt="" className="h-12 w-16 border object-cover" />
                <span className="min-w-0 flex-1 truncate">{d.prompt}</span>
                <Btn accent="var(--c-shop)" onClick={() => onChange({ src: d.src, ai: true })}>
                  USE
                </Btn>
              </li>
            ))}
          </ul>
        )}
        {msg && <p className="font-mono text-[10px] uppercase text-oxblood">{msg}</p>}
      </div>
    </div>
  );
}
