/** Post composer: text with @mentions and #topics, up to 10 photos, one video, up to 5 documents, in-app camera (photo or QR scan), go live, attach a lot, convene a cupping table. */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Coffee, FileText, ImagePlus, Radio, Video, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import {
  createPost, deleteVideo, imageUrl, liveCreate, mediaConfig, searchMembers, uploadImage, uploadVideo, uploadDocument,
  type CuppingGroup, type MemberCard, type StreamRef, type PostDocument,
/** Post composer: text with @mentions and #topics, up to 10 photos, one video, go live, attach a lot, convene a cupping table. */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Coffee, ImagePlus, Radio, Video, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import {
  createPost, deleteVideo, imageUrl, liveCreate, mediaConfig, searchMembers, uploadImage, uploadVideo, type CuppingGroup, type MemberCard, type StreamRef,
} from "@/lib/social/api";
import { Avatar } from "@/components/social/ui";
import { Err } from "@/components/oss/kit";
import { NewCuppingGroup } from "@/components/social/CuppingGroups";
import { parseQrPayload, qrPostText } from "@/lib/qr";

const CameraCapture = lazy(() => import("@/components/camera/CameraCapture"));

type Lot = { id: string; name: string; origin: string | null };

export default function Composer({ spaceId, streams = [], defaultStream = null, accent, placeholder, initialText = "", onPosted }: {
  spaceId: string; streams?: StreamRef[]; defaultStream?: string | null; accent: string; placeholder?: string; initialText?: string; onPosted: (postId: string) => void;
}) {
  const { user } = useAuth();
  const [text, setText] = useState(initialText);
  const [focus, setFocus] = useState(!!initialText);
  const [images, setImages] = useState<string[]>([]);
  const [documents, setDocuments] = useState<PostDocument[]>([]);
  const [uploading, setUploading] = useState(0);
  const [docUploading, setDocUploading] = useState(0);
  const [video, setVideo] = useState<{ id: string; name: string } | null>(null);
  const [videoPct, setVideoPct] = useState<number | null>(null);
  const [videoOn, setVideoOn] = useState(false);
  const [stream, setStream] = useState<string | null>(defaultStream);
  const [lots, setLots] = useState<Lot[]>([]);
  const [lot, setLot] = useState<string>("");
  const [camera, setCamera] = useState(false);
  const [mentions, setMentions] = useState<MemberCard[]>([]);
  const [suggest, setSuggest] = useState<MemberCard[]>([]);
  const [liveTitle, setLiveTitle] = useState<string | null>(null);
  const [cupping, setCupping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const docInput = useRef<HTMLInputElement>(null);

  useEffect(() => setStream(defaultStream), [defaultStream]);
  useEffect(() => { void mediaConfig().then((c) => setVideoOn(c.enabled)); }, []);
  useEffect(() => {
    if (!focus || lots.length) return;
    void supabase.from("lots").select("id,name,origin").order("created_at", { ascending: false }).limit(60).then(({ data }) => setLots((data as Lot[]) ?? []));
  }, [focus, lots.length]);

  // @mention autocomplete on the word being typed
  useEffect(() => {
    const el = area.current;
    const upto = text.slice(0, el?.selectionStart ?? text.length);
    const m = upto.match(/@([\p{L}\p{N}_.' -]{1,30})$/u);
    if (!m || m[1].includes("  ")) return setSuggest([]);
    const q = m[1].trim();
    if (!q) return setSuggest([]);
    const t = setTimeout(() => searchMembers(q).then(setSuggest).catch(() => setSuggest([])), 180);
    return () => clearTimeout(t);
  }, [text]);
  const pickMention = (m: MemberCard) => {
    const el = area.current;
    const pos = el?.selectionStart ?? text.length;
    const before = text.slice(0, pos).replace(/@[^@]*$/, `@${m.name} `);
    setText(before + text.slice(pos));
    setMentions((xs) => (xs.some((x) => x.id === m.id) ? xs : [...xs, m]));
    setSuggest([]);
    setTimeout(() => el?.focus(), 0);
  };

  // grow the textarea with its content
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, [text, focus]);

  if (!user) {
    return (
      <div className="border border-[var(--hairline)] p-4 text-center">
        <p className="text-sm text-ink">Share photos, videos and live sessions with the coffee chain.</p>
        <Link to="/account" className="mt-2 inline-block font-mono text-[10px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>SIGN IN TO POST</Link>
      </div>
    );
  }

  // a scanned AUCTUM lot QR attaches the lot; circle/profile/links are added to the text; pickup codes are private
  const onScanned = (raw: string) => {
    const p = parseQrPayload(raw, window.location.origin);
    if (!p) return;
    if (p.kind === "box") return setErr("That is a private circle pickup code — it is not added to posts.");
    if (p.kind === "lot" && lots.some((l) => l.id === p.lot)) { setLot(p.lot); setErr(null); return; }
    const t = qrPostText(p, window.location.origin);
    if (t) setText((x) => (x.trim() ? `${x.trimEnd()} ${t}` : t));
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    setErr(null);
    const list = Array.from(files).slice(0, 10 - images.length);
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const path = await uploadImage(f, user.id);
        setImages((xs) => [...xs, path].slice(0, 10));
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };
  const addVideo = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    if (file.size > 200 * 1024 * 1024) return setErr("videos up to 200 MB — trim it or lower the resolution");
    setVideoPct(0);
    try {
      const id = await uploadVideo(file, spaceId, setVideoPct);
      setVideo({ id, name: file.name });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setVideoPct(null);
    }
  };
  const removeVideo = () => {
    if (video) void deleteVideo(video.id).catch(() => undefined);
    setVideo(null);
  };
  const addDocuments = async (files: FileList | null) => {
    if (!files) return;
    setErr(null);
    const list = Array.from(files).slice(0, 5 - documents.length);
    setDocUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const doc = await uploadDocument(f, user.id);
        setDocuments((xs) => [...xs, doc].slice(0, 5));
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        setDocUploading((n) => n - 1);
      }
    }
  };
  const removeDocument = (path: string) => setDocuments((xs) => xs.filter((d) => d.path !== path));
  const reset = () => {
    setText(""); setImages([]); setDocuments([]); setVideo(null); setLot(""); setMentions([]); setFocus(false); setLiveTitle(null); setCupping(false);
    setText(""); setImages([]); setVideo(null); setLot(""); setMentions([]); setFocus(false); setLiveTitle(null); setCupping(false);
  };

  const submit = async () => {
    setErr(null);
    setBusy(true);
    try {
      const used = mentions.filter((m) => text.includes(`@${m.name}`)).map((m) => m.id!).filter(Boolean);
      const id = await createPost({ spaceId, streamId: stream, body: text.trim(), images, documents, videoId: video?.id ?? null, lotId: lot || null, mentions: used });
      reset();
      onPosted(id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const goLive = async () => {
    if (!liveTitle?.trim()) return setErr("give your broadcast a title");
    setBusy(true);
    setErr(null);
    try {
      const r = await liveCreate(spaceId, liveTitle.trim(), stream);
      reset();
      onPosted(r.postId);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // the table is convened with the attached lot (if any); the announcement post carries the lot —
  // true "cupping"-kind posts stay system-published when the table closes (space_post_check trigger)
  const cupped = async (g: CuppingGroup) => {
    setErr(null);
    setBusy(true);
    try {
      const id = await createPost({ spaceId, streamId: stream, body: `Convened a cupping table for ${g.lot.name}: ${g.name} — certified cuppers, take a seat.`, lotId: g.lot.id });
      reset();
      onPosted(id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const canPost = !busy && uploading === 0 && videoPct === null && (text.trim().length > 0 || images.length > 0 || !!video);
  const name = user.user_metadata?.display_name as string | undefined;

  return (
    <div className="border border-[var(--hairline)] p-3 md:p-4">
      <div className="flex gap-3">
        <Avatar who={{ name: name ?? user.email ?? "You" }} size={40} />
        <div className="relative min-w-0 flex-1">
          <textarea ref={area} value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setFocus(true)} rows={focus ? 3 : 1} maxLength={5000}
            placeholder={placeholder ?? "Share a harvest update, a recipe, a photo…"} aria-label="Write a post"
            className="w-full resize-none bg-transparent py-2 text-[16px] leading-relaxed text-ink outline-none placeholder:text-slate" />
          {suggest.length > 0 && (
            <ul className="absolute left-0 top-full z-30 w-64 border border-[var(--hairline)] bg-[var(--parchment)] py-1 shadow-md">
              {suggest.map((m) => (
                <li key={m.id}><button type="button" onClick={() => pickMention(m)} className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm text-ink hover:bg-[var(--hairline)]"><Avatar who={m} size={22} />{m.name}</button></li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {(images.length > 0 || uploading > 0) && (
        <div className="mt-2 flex flex-wrap gap-2">
          {images.map((p) => (
            <span key={p} className="relative h-20 w-20 overflow-hidden rounded-[2px] border border-[var(--hairline)]">
              <img src={imageUrl(p)} alt="" className="h-full w-full object-cover" />
              <button type="button" onClick={() => setImages((xs) => xs.filter((x) => x !== p))} className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white" aria-label="Remove photo"><X size={12} /></button>
            </span>
          ))}
          {Array.from({ length: uploading }).map((_, i) => <span key={i} className="h-20 w-20 animate-pulse rounded-[2px] bg-[var(--hairline)]" />)}
        </div>
      )}
      {videoPct !== null && (
        <div className="mt-2"><div className="h-1 bg-[var(--hairline)]"><div className="h-1 transition-all" style={{ width: `${Math.round(videoPct * 100)}%`, background: accent }} /></div>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">UPLOADING VIDEO · {Math.round(videoPct * 100)}%</p></div>
      )}
      {video && (
        <p className="mt-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
          <Video size={14} /> {video.name} — READY TO POST (PROCESSING CONTINUES AFTER YOU POST)
          <button type="button" onClick={removeVideo} className="text-slate underline">REMOVE</button>
        </p>
      )}
      {(documents.length > 0 || docUploading > 0) && (
        <div className="mt-2 space-y-1">
          {documents.map((d) => (
            <p key={d.path} className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
              <FileText size={14} /> {d.name} ({Math.round(d.size / 1024)} KB)
              <button type="button" onClick={() => removeDocument(d.path)} className="text-slate underline">REMOVE</button>
            </p>
          ))}
          {Array.from({ length: docUploading }).map((_, i) => (
            <p key={i} className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">UPLOADING…</p>
          ))}
        </div>
      )}
      {liveTitle !== null && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input value={liveTitle} onChange={(e) => setLiveTitle(e.target.value)} maxLength={120} placeholder="What's the broadcast about?" autoFocus
            className="min-w-0 flex-1 border-b border-[var(--hairline)] bg-transparent py-1 text-[15px] text-ink outline-none" />
          <button type="button" disabled={busy} onClick={() => void goLive()} className="rounded-full px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-white disabled:opacity-50" style={{ background: "#c0392b" }}>
            {busy ? "SETTING UP…" : "CREATE BROADCAST"}
          </button>
          <button type="button" onClick={() => setLiveTitle(null)} className="font-mono text-[10px] uppercase text-slate underline">CANCEL</button>
        </div>
      )}
      {cupping && (
        <div className="mt-2 space-y-2">
          {/* the existing cupping flow — convene form, certified-cupper gate and lot picker included */}
          <NewCuppingGroup accent={accent} presetLot={lot || null} startOpen onCreated={(g) => void cupped(g)} />
          <button type="button" onClick={() => setCupping(false)} className="font-mono text-[10px] uppercase text-slate underline">CANCEL</button>
        </div>
      )}

      {focus && (
        <div className="mt-2 flex flex-wrap gap-3">
          {streams.length > 0 && (
            <select value={stream ?? ""} onChange={(e) => setStream(e.target.value || null)} aria-label="Stream"
              className="border border-[var(--hairline)] bg-transparent px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink">
              <option value="">GENERAL</option>
              {streams.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          {lots.length > 0 && (
            <select value={lot} onChange={(e) => setLot(e.target.value)} aria-label="Attach a lot"
              className="max-w-[60vw] border border-[var(--hairline)] bg-transparent px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink">
              <option value="">ATTACH A LOT…</option>
              {lots.map((l) => <option key={l.id} value={l.id}>{l.name}{l.origin ? ` · ${l.origin}` : ""}</option>)}
            </select>
          )}
        </div>
      )}

      {camera && (
        <Suspense fallback={<p className="mt-2 text-sm text-slate">Opening camera…</p>}>
          <CameraCapture title="CAMERA · TAKE A PHOTO OR SCAN A QR" onClose={() => setCamera(false)}
            onPhoto={(b) => { setCamera(false); const dt = new DataTransfer(); dt.items.add(new File([b], `camera-${Date.now()}.jpg`, { type: "image/jpeg" })); void addPhotos(dt.files); }}
            onCode={(raw) => { setCamera(false); onScanned(raw); }} />
        </Suspense>
      )}

      <div className="mt-3 flex items-center gap-1 border-t border-[var(--hairline)] pt-2">
        <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} />
        <input ref={videoInput} type="file" accept="video/*" hidden onChange={(e) => { void addVideo(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={docInput} type="file" accept=".pdf,.txt,.csv,.doc,.docx,.xls,.xlsx" multiple hidden onChange={(e) => { void addDocuments(e.target.files); e.target.value = ""; }} />
        <button type="button" onClick={() => { setFocus(true); photoInput.current?.click(); }} disabled={images.length >= 10}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate hover:bg-[var(--hairline)] hover:text-ink disabled:opacity-40">
          <ImagePlus size={16} style={{ color: "#3f7d4e" }} /> PHOTO
        </button>
        <button type="button" onClick={() => { setFocus(true); docInput.current?.click(); }} disabled={documents.length >= 5}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate hover:bg-[var(--hairline)] hover:text-ink disabled:opacity-40">
          <FileText size={16} style={{ color: "#8a6d1e" }} /> DOCUMENT
        </button>
        <button type="button" onClick={() => { setFocus(true); setCamera((v) => !v); }} disabled={images.length >= 10}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate hover:bg-[var(--hairline)] hover:text-ink disabled:opacity-40">
          <Camera size={16} style={{ color: "#3f7d4e" }} /> CAMERA
        </button>
        <button type="button" onClick={() => { setFocus(true); if (videoOn) videoInput.current?.click(); else setErr("video is not switched on yet — a platform admin adds the Cloudflare Stream keys in Settings"); }}
          disabled={!!video || videoPct !== null}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate hover:bg-[var(--hairline)] hover:text-ink disabled:opacity-40">
          <Video size={16} style={{ color: "#2f5d73" }} /> VIDEO
        </button>
        <button type="button" onClick={() => { setFocus(true); if (videoOn) setLiveTitle(""); else setErr("live video is not switched on yet — a platform admin adds the Cloudflare Stream keys in Settings"); }}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate hover:bg-[var(--hairline)] hover:text-ink">
          <Radio size={16} style={{ color: "#c0392b" }} /> LIVE
        </button>
        <button type="button" onClick={() => { setFocus(true); setCupping((v) => !v); }}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate hover:bg-[var(--hairline)] hover:text-ink">
          <Coffee size={16} style={{ color: "#8a5a2b" }} /> CUPPING
        </button>
        <button type="button" onClick={() => void submit()} disabled={!canPost}
          className="ml-auto rounded-full px-5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--parchment)] transition-opacity disabled:opacity-40" style={{ background: accent }}>
          {busy ? "POSTING…" : "POST"}
        </button>
      </div>
      <Err msg={err} />
    </div>
  );
}
