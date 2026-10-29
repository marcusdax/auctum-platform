/** Settings → Appearance: profile cover, storefront background and an optional short loop video. */
import { useState } from "react";
import { Btn, Cap, Err, Receipt } from "@/components/oss/kit";
import BackgroundEditor, { AiPanel } from "@/components/profile/BackgroundEditor";
import { BG_LIMITS, REAL_ONLY_PERSONAS, readAppearance } from "@/lib/appearance";
import type { Appearance } from "@/lib/appearance";
import { loopVideo } from "@/lib/appearance-api";

const STOREFRONT_PERSONAS = ["farmer", "roaster", "shop"];

export default function AppearanceSettings({ accent, persona, raw, handle, reload }: {
  accent: string; persona: string; raw: unknown; handle: string | null; reload: () => void;
}) {
  const [app, setApp] = useState<Appearance>(() => readAppearance(raw));
  const realOnly = REAL_ONLY_PERSONAS.includes(persona);
  const set = (k: "hero" | "storefront") => (r: { look?: Appearance["hero"] | null }) => {
    setApp((a) => ({ ...a, [k]: r.look ?? undefined }));
    reload();
  };
  return (
    <div className="space-y-8">
      <p className="text-sm text-slate">
        Backgrounds publish straight away and anyone can report one. {realOnly
          ? "Patron pages show real photos only."
          : "AI drafts stay private until you approve them, and they always carry the AI-GENERATED label."}
        {handle && <> <a className="underline" href={`/p/${handle}`}>See your profile →</a></>}
      </p>
      <BackgroundEditor surface="hero" current={app.hero} accent={accent} aiAllowed={!realOnly} onSaved={set("hero")} />
      {STOREFRONT_PERSONAS.includes(persona) && (
        <div className="border-t border-[var(--hairline)] pt-6">
          <BackgroundEditor surface="storefront" current={app.storefront} accent={accent} aiAllowed={!realOnly} onSaved={set("storefront")} />
        </div>
      )}
      {!realOnly && <LoopVideo accent={accent} app={app} onChange={(video) => { setApp((a) => ({ ...a, video })); reload(); }} />}
    </div>
  );
}

function LoopVideo({ accent, app, onChange }: { accent: string; app: Appearance; onChange: (v: Appearance["video"]) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    if (!/^video\/(mp4|quicktime|webm)$/.test(file.type)) return setErr("MP4, MOV OR WEBM");
    if (file.size > BG_LIMITS.loopMaxBytes) return setErr("UP TO 50 MB");
    try {
      setBusy("UPLOADING…");
      const { uploadURL, uid } = await loopVideo.upload();
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch(uploadURL, { method: "POST", body: fd });
      if (!r.ok) throw new Error("UPLOAD FAILED");
      setBusy("PROCESSING…");
      for (let i = 0; i < 40; i++) {
        const s = (await loopVideo.save(uid)) as { ok?: boolean; status?: string; video?: Appearance["video"] };
        if (s.status !== "processing") {
          onChange(s.video ?? { uid });
          setOk("LOOP VIDEO PUBLISHED");
          return;
        }
        await new Promise((res) => setTimeout(res, 4000));
      }
      setErr("STILL PROCESSING — REFRESH IN A MINUTE");
    } catch (e) {
      setErr((e as Error).message.toUpperCase());
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3 border-t border-[var(--hairline)] pt-6">
      <Cap>LOOP VIDEO · UP TO {BG_LIMITS.loopSeconds} SECONDS · MUTED · PLAYS BEHIND YOUR COVER</Cap>
      <p className="text-[12px] text-slate">Visitors who prefer reduced motion, or are saving data, see your cover image instead.</p>
      <div className="flex flex-wrap gap-3">
        <label className="cursor-pointer border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ borderColor: accent, color: accent }}>
          {busy ?? (app.video ? "REPLACE VIDEO" : "UPLOAD A VIDEO")}
          <input type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" disabled={!!busy} onChange={(e) => void upload(e.target.files?.[0])} />
        </label>
        {app.video && <Btn accent="var(--slate)" disabled={!!busy} onClick={() => void loopVideo.remove().then(() => { onChange(undefined); setOk("VIDEO REMOVED"); }).catch((e: Error) => setErr(e.message.toUpperCase()))}>REMOVE VIDEO</Btn>}
      </div>
      <Err msg={err} />
      <Receipt msg={ok} accent={accent} />
      <AiPanel surface="video" accent={accent} onApproved={() => { setOk("LOOP VIDEO PUBLISHED"); onChange(app.video); }} />
    </div>
  );
}
