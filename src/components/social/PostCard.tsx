/** One post in a space stream or the Commons: media, live, cupping result, reactions, replies. */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { FileText, MessageCircle, MoreHorizontal, Pin, Share2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import {
  REACTIONS, addComment, comments as loadComments, deleteComment, deletePost, documentUrl, editPost, liveStatus, moderate, pinPost, playerUrl, react, report,
  shareLink, timeAgo, videoStatus, type Comment, type Post, type PostDocument, type Reaction,
} from "@/lib/social/api";
import { Avatar, PhotoGrid, Pill, RichText, StreamPlayer } from "@/components/social/ui";
import GoLive from "@/components/social/GoLive";
import { Cap, Err } from "@/components/oss/kit";
import { LocationLink } from "@/components/map/Location";

const glyph = (r: Reaction) => REACTIONS.find((x) => x.key === r)?.glyph ?? "👍";

function Reactions({ post, accent, onChange }: { post: Post; accent: string; onChange: (p: Post) => void }) {
  const { user } = useAuth();
  const [picker, setPicker] = useState(false);
  const [burst, setBurst] = useState<string | null>(null);
  const press = useRef<number | null>(null);
  const choose = async (r: Reaction | null) => {
    setPicker(false);
    if (!user) return void (window.location.href = "/account");
    const prev = post.myReaction;
    const next: Post = { ...post, myReaction: r, reactions: { ...post.reactions } };
    if (prev) next.reactions[prev] = Math.max(0, (next.reactions[prev] ?? 1) - 1);
    if (r) next.reactions[r] = (next.reactions[r] ?? 0) + 1;
    next.reactionCount = post.reactionCount + (r ? 1 : 0) - (prev ? 1 : 0);
    if (r) setBurst(glyph(r) + Date.now());
    onChange(next); // optimistic
    try {
      await react(post.id, user.id, r, prev);
    } catch {
      onChange(post);
    }
  };
  const top = (Object.entries(post.reactions) as [Reaction, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return (
    <div className="relative flex items-center gap-2">
      <button type="button"
        onPointerDown={() => { press.current = window.setTimeout(() => setPicker(true), 380); }}
        onPointerUp={() => { if (press.current) clearTimeout(press.current); }}
        onPointerLeave={() => { if (press.current) clearTimeout(press.current); }}
        onClick={() => { if (!picker) void choose(post.myReaction ? null : "like"); }}
        onContextMenu={(e) => { e.preventDefault(); setPicker(true); }}
        onMouseEnter={() => window.matchMedia("(hover: hover)").matches && setPicker(true)}
        className="relative inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors"
        style={post.myReaction ? { borderColor: accent, color: accent, background: `color-mix(in srgb, ${accent} 10%, transparent)` } : { borderColor: "var(--hairline)", color: "var(--slate)" }}
        aria-label={post.myReaction ? "Remove your reaction (hold for more)" : "React (hold for more)"}>
        <span className="text-base leading-none">{post.myReaction ? glyph(post.myReaction) : "👍"}</span>
        {post.myReaction ? REACTIONS.find((x) => x.key === post.myReaction)?.label : "React"}
        <AnimatePresence>
          {burst && (
            <motion.span key={burst} className="pointer-events-none absolute -top-2 left-3 text-xl" initial={{ y: 0, opacity: 1, scale: 0.6 }}
              animate={{ y: -28, opacity: 0, scale: 1.4 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }} onAnimationComplete={() => setBurst(null)}>
              {burst.replace(/\d+$/, "")}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <AnimatePresence>
        {picker && (
          <motion.div className="absolute bottom-11 left-0 z-30 flex gap-1 rounded-full border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 shadow-md"
            initial={{ opacity: 0, y: 8, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }} onMouseLeave={() => setPicker(false)}>
            {REACTIONS.map((r, i) => (
              <motion.button key={r.key} type="button" title={r.label} aria-label={r.label} onClick={() => void choose(r.key)}
                initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.03 }} whileHover={{ scale: 1.35, y: -4 }}
                className="p-1 text-2xl leading-none">{r.glyph}</motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      {post.reactionCount > 0 && (
        <span className="flex items-center gap-1 text-xs text-slate">
          <span className="flex">{top.map(([r]) => <span key={r} className="-ml-0.5 text-sm first:ml-0">{glyph(r)}</span>)}</span>
          {post.recentReactors.length > 0 && post.reactionCount > 1
            ? `${post.recentReactors[0]} and ${post.reactionCount - 1} other${post.reactionCount > 2 ? "s" : ""}`
            : post.recentReactors[0] ?? post.reactionCount}
        </span>
      )}
    </div>
  );
}

function Thread({ post, accent, onCount }: { post: Post; accent: string; onCount: (n: number) => void }) {
  const { user } = useAuth();
  const [list, setList] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => loadComments(post.id).then((c) => { setList(c); onCount(c.filter((x) => !x.hidden).length); }).catch(() => setList([]));
  useEffect(() => { void load(); }, [post.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setErr(null);
    try {
      await addComment(post.id, text.trim(), replyTo?.id ?? null);
      setText("");
      setReplyTo(null);
      await load();
    } catch (x) {
      setErr((x as Error).message);
    }
  };
  const roots = (list ?? []).filter((c) => !c.parentId);
  const kids = (id: string) => (list ?? []).filter((c) => c.parentId === id);
  const row = (c: Comment, child = false) => (
    <li key={c.id} className={`flex gap-2 ${child ? "ml-9" : ""}`}>
      <Avatar who={c.author} size={child ? 24 : 28} />
      <div className="min-w-0 flex-1">
        <div className="rounded-[10px] bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] px-3 py-2">
          <p className="text-[13px] font-semibold text-ink">{c.author.name}</p>
          <p className={`whitespace-pre-wrap break-words text-[14px] ${c.hidden ? "italic text-slate" : "text-ink"}`}>{c.hidden ? "Hidden by a moderator." : c.body}</p>
        </div>
        <div className="mt-0.5 flex gap-3 px-2 font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
          <span>{timeAgo(c.createdAt)}</span>
          {user && !child && <button type="button" onClick={() => setReplyTo(c)} className="hover:text-ink">REPLY</button>}
          {(c.mine || post.canModerate) && <button type="button" onClick={() => void deleteComment(c.id).then(load)} className="hover:text-oxblood">DELETE</button>}
          {user && !c.mine && <button type="button" onClick={() => { const r = prompt("Why are you reporting this comment?"); if (r) void report("comment", c.id, r); }} className="hover:text-ink">REPORT</button>}
        </div>
      </div>
    </li>
  );
  return (
    <div className="mt-3 border-t border-[var(--hairline)] pt-3">
      {list === null ? <Cap>LOADING…</Cap> : (
        <ul className="space-y-3">
          {roots.map((c) => [row(c), ...kids(c.id).map((k) => row(k, true))])}
          {roots.length === 0 && <Cap>BE THE FIRST TO REPLY.</Cap>}
        </ul>
      )}
      {user ? (
        <form onSubmit={send} className="mt-3">
          {replyTo && <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.1em] text-slate">REPLYING TO {replyTo.author.name} · <button type="button" className="underline" onClick={() => setReplyTo(null)}>CANCEL</button></p>}
          <div className="flex items-end gap-2">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={1000} placeholder="Write a reply…"
              className="min-h-[40px] flex-1 resize-none rounded-[18px] border border-[var(--hairline)] bg-transparent px-3 py-2 text-[14px] text-ink outline-none focus:border-[var(--ink)]"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(e as unknown as React.FormEvent); } }} />
            <button type="submit" disabled={!text.trim()} className="rounded-full px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--parchment)] disabled:opacity-40" style={{ background: accent }}>SEND</button>
          </div>
          <Err msg={err} />
        </form>
      ) : (
        <Cap className="mt-3"><Link to="/account" className="underline">SIGN IN</Link> TO JOIN THE CONVERSATION.</Cap>
      )}
    </div>
  );
}

function DocumentList({ documents }: { documents: PostDocument[] }) {
  if (!documents.length) return null;
  return (
    <div className="mt-2 space-y-1">
      {documents.map((d) => (
        <button type="button" key={d.path}
          onClick={() => {
            const w = window.open("", "_blank");
            if (w) w.opener = null;
            documentUrl(d.path)
              .then((u) => { if (w) w.location.href = u; else window.location.assign(u); })
              .catch((e: Error) => { w?.close(); window.alert(e.message); });
          }}
          className="flex w-full items-center text-left gap-2 border border-[var(--hairline)] px-2 py-1.5 font-mono text-[11px] text-ink hover:border-ink">
          <FileText size={14} className="shrink-0 text-slate" />
          <span className="truncate">{d.name}</span>
          <span className="ml-auto shrink-0 font-mono text-[9px] uppercase tracking-[0.1em] text-slate">{Math.round(d.size / 1024)} KB</span>
        </button>
      ))}
    </div>
  );
}

function VideoBlock({ post }: { post: Post }) {
  const [v, setV] = useState(post.video);
  useEffect(() => {
    if (!v || v.status === "ready" || !post.mine) return;
    const t = setInterval(() => videoStatus(v.id).then((s) => setV({ ...v, status: s.status, thumbnail: s.thumbnail, host: s.playback_host })).catch(() => undefined), 6000);
    return () => clearInterval(t);
  }, [v, post.mine]);
  if (!v) return null;
  if (v.status !== "ready") return <div className="mt-3 flex aspect-video items-center justify-center rounded-[2px] bg-[color-mix(in_srgb,var(--ink)_6%,transparent)]"><Cap>{v.status === "error" ? "THIS VIDEO COULD NOT BE PROCESSED." : "PROCESSING YOUR VIDEO — ONLY YOU SEE THIS UNTIL IT'S READY."}</Cap></div>;
  return <StreamPlayer src={playerUrl(v.host, v.uid)} title={post.body || "Video"} />;
}

function LiveBlock({ post, accent, onRefresh }: { post: Post; accent: string; onRefresh: () => void }) {
  const l = post.live!;
  const [status, setStatus] = useState(l.status);
  useEffect(() => {
    if (status === "ended" || l.isHost) return;
    const t = setInterval(() => liveStatus(l.id).then((s) => setStatus(s.status)).catch(() => undefined), 15_000);
    return () => clearInterval(t);
  }, [status, l.id, l.isHost]);
  return (
    <div>
      <div className="mt-2 flex items-center gap-2">
        {status === "live" ? <Pill color="#c0392b" pulse>LIVE NOW</Pill> : status === "ended" ? <Pill>{l.replayUid ? "REPLAY" : "ENDED"}</Pill> : <Pill>STARTING SOON</Pill>}
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{l.title}</span>
      </div>
      {status === "ended" ? (l.replayUid ? <StreamPlayer src={playerUrl(l.host, l.replayUid)} title={`${l.title} (replay)`} /> : null)
        : <StreamPlayer src={playerUrl(l.host, l.inputUid)} title={l.title} />}
      {l.isHost && status !== "ended" && <GoLive liveId={l.id} accent={accent} onChange={onRefresh} />}
    </div>
  );
}

function CuppingBlock({ post, accent }: { post: Post; accent: string }) {
  const c = post.cupping!;
  const r = c.result;
  return (
    <div className="mt-3 border p-3" style={{ borderColor: accent }}>
      <p className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: accent }}>CUPPING PANEL · {c.lot}</p>
      {r ? (
        <>
          <p className="mt-1 font-serif text-4xl text-ink">{Number(r.mean).toFixed(2)}</p>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{r.cuppers} CUPPERS · MEDIAN {Number(r.median).toFixed(2)} · RANGE {r.min}–{r.max}</p>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
            {Object.entries(r.attributes).filter(([k]) => k !== "defects").map(([k, v]) => (
              <div key={k} className="flex items-center gap-2">
                <span className="w-20 font-mono text-[9px] uppercase tracking-[0.1em] text-slate">{k.replace("_", " ")}</span>
                <span className="h-1 flex-1 bg-[var(--hairline)]"><span className="block h-1" style={{ width: `${(Number(v) / 10) * 100}%`, background: accent }} /></span>
                <span className="font-mono text-[10px] text-ink">{Number(v).toFixed(2)}</span>
              </div>
            ))}
          </div>
          {r.descriptors.length > 0 && <p className="mt-2 text-sm text-ink">{r.descriptors.join(" · ")}</p>}
        </>
      ) : <Cap>RESULT PENDING.</Cap>}
    </div>
  );
}

export default function PostCard({ post: initial, accent, onTag, onRemoved, showSpace = false }: {
  post: Post; accent: string; onTag?: (t: string) => void; onRemoved?: (id: string) => void; showSpace?: boolean;
}) {
  const { user } = useAuth();
  const [post, setPost] = useState(initial);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setPost(initial), [initial]);
  const link = `/app/feed?tab=spaces&space=${post.space.slug}&post=${post.id}`;
  const act = async (fn: () => Promise<unknown>, done?: string) => {
    setMenu(false);
    setErr(null);
    try { await fn(); if (done) setNote(done); } catch (e) { setErr((e as Error).message); }
  };
  if (post.hidden && !post.mine && !post.canModerate) return null;

  return (
    <article className="border-b border-[var(--hairline)] py-5" style={{ ["--tag" as string]: accent }}>
      <header className="flex items-start gap-3">
        <Avatar who={post.author} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-tight text-ink">{post.author.name}</p>
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
            {showSpace && <><Link to={`/app/feed?tab=spaces&space=${post.space.slug}`} className="hover:text-ink">{post.space.name}</Link> · </>}
            <Link to={link} className="hover:text-ink">{timeAgo(post.createdAt)}</Link>{post.editedAt ? " · EDITED" : ""}
          </p>
        </div>
        {post.pinnedAt && !showSpace && <span className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em]" style={{ color: accent }}><Pin size={11} /> PINNED</span>}
        {user && (
          <div className="relative">
            <button type="button" onClick={() => setMenu((v) => !v)} className="rounded-full p-1.5 text-slate hover:bg-[var(--hairline)]" aria-label="Post options"><MoreHorizontal size={18} /></button>
            {menu && (
              <div className="absolute right-0 z-30 mt-1 w-44 border border-[var(--hairline)] bg-[var(--parchment)] py-1 shadow-md" onMouseLeave={() => setMenu(false)}>
                {[
                  post.mine && post.kind !== "cupping" && ["EDIT", () => { setMenu(false); setEditing(post.body); }],
                  post.canModerate && [post.pinnedAt ? "UNPIN" : "PIN TO TOP", () => act(() => pinPost(post.id, !post.pinnedAt).then((on) => setPost({ ...post, pinnedAt: on ? new Date().toISOString() : null })))],
                  post.canModerate && !post.mine && [post.hidden ? "UNHIDE" : "HIDE", () => act(async () => { const r = post.hidden ? "restored" : prompt("Reason shown to the author:"); if (r) { await moderate("post", post.id, r, !post.hidden); setPost({ ...post, hidden: !post.hidden }); } })],
                  !post.mine && ["REPORT", () => act(async () => { const r = prompt("Why are you reporting this post?"); if (r) await report("post", post.id, r); }, "REPORTED — THE MODERATORS WILL LOOK.")],
                  (post.mine || post.canModerate) && ["DELETE", () => act(async () => { if (confirm("Delete this post?")) { await deletePost(post.id); onRemoved?.(post.id); } })],
                ].filter(Boolean).map((x) => {
                  const [label, fn] = x as [string, () => void];
                  return <button key={label} type="button" onClick={fn} className={`block w-full px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.12em] hover:bg-[var(--hairline)] ${label === "DELETE" ? "text-oxblood" : "text-ink"}`}>{label}</button>;
                })}
              </div>
            )}
          </div>
        )}
      </header>

      <div className="mt-3">
        {post.hidden && <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood">HIDDEN BY A MODERATOR{post.hiddenReason ? ` — ${post.hiddenReason}` : ""}</p>}
        {editing !== null ? (
          <form onSubmit={(e) => { e.preventDefault(); void act(async () => { await editPost(post.id, editing); setPost({ ...post, body: editing, editedAt: new Date().toISOString() }); setEditing(null); }); }}>
            <textarea value={editing} onChange={(e) => setEditing(e.target.value)} rows={4} maxLength={5000} className="w-full border border-[var(--hairline)] bg-transparent p-2 text-[15px] text-ink" />
            <div className="mt-1 flex gap-2"><button type="submit" className="font-mono text-[10px] uppercase underline">SAVE</button><button type="button" onClick={() => setEditing(null)} className="font-mono text-[10px] uppercase text-slate underline">CANCEL</button></div>
          </form>
        ) : post.body && <RichText text={post.body} mentions={post.mentions} onTag={onTag} />}
        {post.lot && (
          <Link to={`/scan/${post.lot.id}`} className="mt-2 inline-flex items-center gap-2 border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ borderColor: accent, color: accent }}>
            LOT · {post.lot.name}{post.lot.process ? ` · ${post.lot.process}` : ""}
          </Link>
        )}
        {post.lot?.origin && (
          <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            <LocationLink focus={{ kind: "lot", value: post.lot.id }}>{post.lot.origin}</LocationLink>
          </span>
        )}
        <PhotoGrid paths={post.images} />
        <DocumentList documents={post.documents} />
        {post.kind === "video" && <VideoBlock post={post} />}
        {post.kind === "live" && post.live && <LiveBlock post={post} accent={accent} onRefresh={() => undefined} />}
        {post.kind === "cupping" && post.cupping && <CuppingBlock post={post} accent={accent} />}
      </div>

      <footer className="mt-3 flex flex-wrap items-center gap-2">
        <Reactions post={post} accent={accent} onChange={setPost} />
        <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--hairline)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.1em] text-slate hover:text-ink" aria-expanded={open}>
          <MessageCircle size={14} /> {post.commentCount > 0 ? post.commentCount : ""} {post.commentCount === 1 ? "REPLY" : "REPLIES"}
        </button>
        <button type="button" onClick={() => void shareLink(link, post.body.slice(0, 60) || post.space.name).then((r) => setNote(r === "copied" ? "LINK COPIED" : "SHARED"))}
          className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-[0.1em] text-slate hover:text-ink" aria-label="Share">
          <Share2 size={14} /> SHARE
        </button>
      </footer>
      {post.tags.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-2">{post.tags.map((t) => <button key={t} type="button" onClick={() => onTag?.(t)} className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate hover:text-ink">#{t}</button>)}</p>
      )}
      {note && <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: accent }}>{note}</p>}
      <Err msg={err} />
      {open && <Thread post={post} accent={accent} onCount={(n) => setPost((p) => ({ ...p, commentCount: n }))} />}
    </article>
  );
}
