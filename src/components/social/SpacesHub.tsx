/**
 * SPACES tab (HumHub model, rebuilt natively): your spaces with unread counts and live badges,
 * Discover, new spaces, cupping tables, and a space's page with streams, composer and stream.
 * URL: ?tab=spaces&space=<slug>[&stream=<slug>][&tag=<topic>][&post=<id>][&invite=<code>][&cup=<lotId>]
 * — &cup= pre-tags the convene-a-cupping-table form with that lot (deep link from lot surfaces).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Bell, BellOff, Link2, Plus, Search, Settings2, Users } from "lucide-react";
import { useAuth } from "@/lib/auth";
import {
  imageUrl,
  updateSpace,
  addStream, createInvite, createSpace, cuppingForSpace, cuppingOpen, discoverSpaces, getPost, getSpace, homeSpace, joinSpace, leaveSpace, markSeen,
  mySpaces, removeStream, setFollowSpace, shareLink, spaceFeed, type CuppingGroup, type Post, type SpaceSummary,
} from "@/lib/social/api";
import PostCard from "@/components/social/PostCard";
import Composer from "@/components/social/Composer";
import { CuppingCard, NewCuppingGroup } from "@/components/social/CuppingGroups";
import { Avatar, AvatarStack, Pill } from "@/components/social/ui";
import { Notifications } from "@/components/oss/SpacesLive";
import { Btn, Cap, Err } from "@/components/oss/kit";
import LotSpace from "@/components/oss/LotSpace";
import SpaceInfluencerPanel from "@/components/social/SpaceInfluencerPanel";
import BackgroundEditor from "@/components/profile/BackgroundEditor";
import { AiBadge, ReportMedia } from "@/components/profile/ProfileHero";
import { isAiPath } from "@/lib/appearance";
import { isValidTrackingCode } from "@/lib/influencerEngine";
import { recordSpaceReferral } from "@/lib/spaceReferralTracker";

const SCOPE = { all: "PUBLIC", trade: "TRADE ONLY", farmer: "FARMERS ONLY" } as const;
const KIND = { community: "COMMUNITY", home: "MEMBER SPACE", cupping: "CUPPING TABLE" } as const;

const coverUrl = (c: string | null | undefined) => (!c ? null : /^https:\/\//.test(c) ? c : imageUrl(c));

function SpaceTile({ s, accent, onOpen }: { s: SpaceSummary; accent: string; onOpen: (slug: string) => void }) {
  const cover = coverUrl(s.cover);
  return (
    <motion.button type="button" onClick={() => onOpen(s.slug)} whileHover={{ y: -2 }} className="flex w-full flex-col border border-[var(--hairline)] bg-burlap-card p-3 text-left transition-colors hover:border-[var(--ink)]">
      {cover && (
        <div className="relative -mx-3 -mt-3 mb-3 aspect-[3/1] overflow-hidden bg-[var(--ink)]">
          <img src={cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          {isAiPath(s.cover) && <AiBadge className="absolute right-1 top-1" />}
        </div>
      )}
      <div className="flex items-center gap-2">
        <Avatar who={{ name: s.name, avatar: s.avatar ? s.avatar : s.owner?.avatar }} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-ink">{s.name}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate">{KIND[s.kind]} · {SCOPE[s.scope]}</p>
        </div>
        {s.liveNow && <Pill color="#c0392b" pulse>LIVE</Pill>}
      </div>
      {s.description && <p className="mt-2 line-clamp-2 text-sm text-slate">{s.description}</p>}
      <div className="mt-auto flex items-center gap-2 pt-3">
        <AvatarStack people={s.memberPreview} />
        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate">{s.memberCount} MEMBERS{s.postsThisWeek ? ` · ${s.postsThisWeek} POSTS THIS WEEK` : ""}</span>
      </div>
      {s.unread > 0 && <span className="mt-2 self-start rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold text-[var(--parchment)]" style={{ background: accent }}>{s.unread} NEW</span>}
    </motion.button>
  );
}

function NewSpace({ accent, onCreated }: { accent: string; onCreated: (slug: string) => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", description: "", scope: "all" as "all" | "trade" | "farmer", policy: "open" as "open" | "invite" });
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <Btn accent={accent} onClick={() => setOpen(true)}><span className="inline-flex items-center gap-1"><Plus size={12} /> NEW SPACE</span></Btn>;
  const field = "w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 text-[15px] text-ink outline-none";
  return (
    <form className="w-full space-y-3 border border-[var(--hairline)] bg-burlap-card p-3" onSubmit={(e) => { e.preventDefault(); setErr(null); createSpace(f).then((slug) => { setOpen(false); onCreated(slug); }).catch((x) => setErr(x.message)); }}>
      <Cap>NEW SPACE</Cap>
      <input required minLength={3} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Name (e.g. Da Lat Growers Circle)" className={field} />
      <textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={500} rows={2} placeholder="What is it for?" className="w-full border border-[var(--hairline)] bg-burlap-input p-2 text-[14px] text-ink" />
      <div className="flex flex-wrap gap-4 font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
        <label>WHO READS <select value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value as typeof f.scope })} className="ml-1 border border-[var(--hairline)] bg-burlap-input text-ink"><option value="all">EVERYONE</option><option value="trade">TRADE (NOT CONSUMERS)</option><option value="farmer">FARMERS ONLY</option></select></label>
        <label>WHO JOINS <select value={f.policy} onChange={(e) => setF({ ...f, policy: e.target.value as typeof f.policy })} className="ml-1 border border-[var(--hairline)] bg-burlap-input text-ink"><option value="open">ANYONE WHO CAN READ</option><option value="invite">INVITE LINK ONLY</option></select></label>
      </div>
      <div className="flex gap-2"><Btn type="submit" solid accent={accent}>CREATE</Btn><Btn onClick={() => setOpen(false)}>CANCEL</Btn></div>
      <Err msg={err} />
    </form>
  );
}

/** Infinite stream with a "new posts" pill; stops with a clear "caught up" marker. */
function SpaceStream({ space, accent, stream, tag, onTag }: { space: SpaceSummary; accent: string; stream: string | null; tag: string | null; onTag: (t: string | null) => void }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fresh, setFresh] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const streamId = space.streams.find((s) => s.slug === stream)?.id ?? null;

  const load = useCallback(async (reset: boolean) => {
    setLoading(true);
    setErr(null);
    try {
      const before = reset ? null : posts.filter((p) => !p.pinnedAt).at(-1)?.createdAt ?? null;
      const page = await spaceFeed(space.id, { stream: streamId, tag, before: reset ? null : before, limit: 15 });
      setPosts((xs) => {
        const merged = reset ? page : [...xs, ...page.filter((p) => !xs.some((x) => x.id === p.id))];
        return merged;
      });
      setDone(page.length < 15);
      if (reset) setFresh(0);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [space.id, streamId, tag, posts]);

  useEffect(() => { void load(true); void markSeen(space.id); }, [space.id, streamId, tag]); // eslint-disable-line react-hooks/exhaustive-deps

  // infinite scroll
  useEffect(() => {
    const el = sentinel.current;
    if (!el || done) return;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting && !loading) void load(false); }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [done, loading, load]);

  // new posts since the page opened
  useEffect(() => {
    const t = setInterval(async () => {
      const top = await spaceFeed(space.id, { stream: streamId, tag, limit: 10 }).catch(() => []);
      const known = new Set(posts.map((p) => p.id));
      setFresh(top.filter((p) => !known.has(p.id) && !p.pinnedAt).length);
    }, 30_000);
    return () => clearInterval(t);
  }, [space.id, streamId, tag, posts]);

  return (
    <div className="relative">
      {space.myRole && (
        <div className="mb-4">
          <Composer spaceId={space.id} streams={space.streams} defaultStream={streamId} accent={accent}
            placeholder={space.kind === "cupping" ? "Share the table: roast notes, photos, go live from the cupping…" : `Post in ${space.name}…`}
            onPosted={() => void load(true)} />
        </div>
      )}
      {fresh > 0 && (
        <button type="button" onClick={() => { void load(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          className="sticky top-20 z-20 mx-auto mb-2 block rounded-full px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--parchment)] shadow-md" style={{ background: accent }}>
          ↑ {fresh} NEW POST{fresh > 1 ? "S" : ""}
        </button>
      )}
      {tag && <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">SHOWING #{tag} · <button type="button" className="underline" onClick={() => onTag(null)}>CLEAR</button></p>}
      {posts.map((p) => <PostCard key={p.id} post={p} accent={accent} onTag={onTag} onRemoved={(id) => setPosts((xs) => xs.filter((x) => x.id !== id))} />)}
      {!loading && posts.length === 0 && (
        <div className="py-12 text-center">
          <p className="text-ink">{space.myRole ? "Nothing here yet — start the conversation." : "No posts yet."}</p>
          {space.myRole && <p className="mt-1 text-sm text-slate">A photo from your farm, roastery or bar is a great first post.</p>}
        </div>
      )}
      <div ref={sentinel} />
      {loading && <Cap className="py-6 text-center">LOADING…</Cap>}
      {done && posts.length > 0 && <p className="py-8 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-slate">YOU'RE ALL CAUGHT UP ✓</p>}
      <Err msg={err} />
    </div>
  );
}

function SpacePage({ slug, accent, onBack }: { slug: string; accent: string; onBack: () => void }) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [space, setSpace] = useState<SpaceSummary | null | undefined>(undefined);
  const [groups, setGroups] = useState<CuppingGroup[]>([]);
  const [focusPost, setFocusPost] = useState<Post | null>(null);
  const [manage, setManage] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [bump, setBump] = useState(0);
  const [newStream, setNewStream] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const stream = params.get("stream");
  const tag = params.get("tag");
  const invite = params.get("invite");
  const postId = params.get("post");
  const refCode = params.get("ref");
  const lotCode = params.get("lot");

  const reload = useCallback(async () => {
    const s = await getSpace(slug).catch(() => null);
    setSpace(s);
    if (s) setGroups(await cuppingForSpace(s.id).catch(() => []));
  }, [slug]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { if (postId) void getPost(postId).then(setFocusPost).catch(() => setFocusPost(null)); else setFocusPost(null); }, [postId]);
  useEffect(() => {
    if (!refCode || !isValidTrackingCode(refCode)) return;
    void recordSpaceReferral({
      trackingCode: refCode,
      spaceSlug: slug,
      lotCode,
      eventType: "space_visit",
    });
    if (lotCode && lotCode.trim()) {
      void recordSpaceReferral({
        trackingCode: refCode,
        spaceSlug: slug,
        lotCode,
        eventType: "lot_view",
      });
    }
  }, [refCode, slug, lotCode]);

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    if (k !== "post") next.delete("post");
    setParams(next, { replace: true });
  };
  const act = async (fn: () => Promise<unknown>, done?: string) => {
    setErr(null);
    try { await fn(); if (done) setNote(done); await reload(); } catch (e) { setErr((e as Error).message); }
  };

  const cupping = space && (groups.length > 0 || space.kind === "home" || space.kind === "cupping") ? (
    <section>
      <p className="kicker" style={{ color: accent }}>{space.kind === "cupping" ? "THE TABLE" : "CUPPING"}</p>
      <div className="mt-2 space-y-3">{groups.map((g) => <CuppingCard key={g.id} group={g} accent={accent} onChange={() => { void reload(); setBump((n) => n + 1); }} />)}</div>
      {groups.length === 0 && <Cap className="mt-2">NO CUPPING TABLES LINKED YET.</Cap>}
    </section>
  ) : null;

  if (space === undefined) return <Cap className="py-10 text-center">OPENING SPACE…</Cap>;
  if (space === null) return <div className="py-10 text-center"><p className="text-ink">This space doesn't exist or isn't visible to you.</p><Btn onClick={onBack}>BACK TO SPACES</Btn></div>;
  const isMod = space.myRole === "owner" || space.myRole === "moderator";
  const cover = coverUrl(space.cover);
  const realOnly = space.kind === "cupping" || groups.length > 0;

  return (
    <div>
      <button type="button" onClick={onBack} className="mb-3 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate hover:text-ink"><ArrowLeft size={14} /> ALL SPACES</button>
      {cover && (
        <div className="relative aspect-[3/1] w-full overflow-hidden border border-b-0 border-[var(--hairline)] bg-[var(--ink)]">
          <img src={cover} alt={`${space.name} — cover`} className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute bottom-2 right-2 flex items-center gap-2">
            {isAiPath(space.cover) && <AiBadge />}
            {user && !isMod && space.cover && <ReportMedia spaceId={space.id} target="space_cover" mediaRef={space.cover} />}
          </div>
        </div>
      )}
      <header className="border border-[var(--hairline)] p-4" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 10%, transparent), transparent 60%)` }}>
        <div className="flex flex-wrap items-start gap-3">
          <Avatar who={{ name: space.name, avatar: space.owner?.avatar }} size={56} />
          <div className="min-w-0 flex-1">
            <h2 className="statement text-2xl text-ink md:text-3xl">{space.name}</h2>
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{KIND[space.kind]} · {SCOPE[space.scope]}{space.joinPolicy === "invite" ? " · INVITE ONLY" : ""}</p>
            {space.description && <p className="mt-2 text-sm text-ink">{space.description}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <AvatarStack people={space.memberPreview} max={6} />
              <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-slate"><Users size={12} /> {space.memberCount} MEMBERS · {space.followerCount} FOLLOWING</span>
              {space.liveNow && <Pill color="#c0392b" pulse>LIVE: {space.liveNow.title}</Pill>}
              {refCode && isValidTrackingCode(refCode) && (
                <Pill color={accent}>REF: {refCode.trim()}</Pill>
              )}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {!user && <Link to="/account" className="border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em]" style={{ borderColor: accent, color: accent }}>SIGN IN TO JOIN</Link>}
          {user && !space.myRole && (invite || space.joinPolicy === "open") && space.canRead !== false && (
            <Btn solid accent={accent} onClick={() => void act(() => joinSpace(space.id, invite), "WELCOME IN")}>{invite ? "ACCEPT INVITE & JOIN" : "JOIN"}</Btn>
          )}
          {user && !space.myRole && space.joinPolicy === "invite" && !invite && <Cap>INVITE ONLY — ASK A MEMBER FOR A LINK.</Cap>}
          {user && space.myRole !== "owner" && (
            <Btn onClick={() => void act(() => setFollowSpace(space.id, !space.following, user.id))}>
              <span className="inline-flex items-center gap-1">{space.following ? <BellOff size={12} /> : <Bell size={12} />} {space.following ? "UNFOLLOW" : "FOLLOW"}</span>
            </Btn>
          )}
          {user && space.myRole && space.myRole !== "owner" && <Btn onClick={() => { if (confirm(`Leave ${space.name}?`)) void act(() => leaveSpace(space.id, user.id)); }}>LEAVE</Btn>}
          <Btn onClick={() => void shareLink(`/app/feed?tab=spaces&space=${space.slug}`, space.name).then((r) => setNote(r === "copied" ? "LINK COPIED" : "SHARED"))}>SHARE</Btn>
          {isMod && <Btn accent={accent} onClick={() => void act(async () => { const i = await createInvite(space.id); await navigator.clipboard?.writeText(`${window.location.origin}${i.link.replace("/app/feed?", "/app/feed?tab=spaces&")}`); }, "INVITE LINK COPIED (20 USES, 14 DAYS)")}><span className="inline-flex items-center gap-1"><Link2 size={12} /> INVITE</span></Btn>}
          {isMod && <Btn onClick={() => setCoverOpen((v) => !v)}>COVER</Btn>}
          {isMod && <Btn onClick={() => setManage((v) => !v)}><span className="inline-flex items-center gap-1"><Settings2 size={12} /> STREAMS</span></Btn>}
        </div>
        {note && <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: accent }}>{note}</p>}
        <Err msg={err} />
      </header>

      {coverOpen && isMod && (
        <div className="mt-3 border border-[var(--hairline)] p-3">
          <BackgroundEditor surface="space_cover" accent={accent} spaceId={space.id}
            current={cover ? { url: cover, ai: isAiPath(space.cover) } : null}
            aiAllowed={space.myRole === "owner" && !realOnly}
            onSaved={(r) => void act(async () => { if (r.path !== undefined || r.url === null) await updateSpace(space.id, { cover_path: r.path ?? null }); await reload(); }, r.url ? "COVER UPDATED" : "COVER REMOVED")} />
          {realOnly && <Cap className="mt-2">THIS SPACE IS LINKED TO A CUPPING TABLE OR LOT — REAL PHOTOS ONLY.</Cap>}
        </div>
      )}
      {manage && isMod && (
        <div className="mt-3 border border-[var(--hairline)] p-3">
          <Cap>STREAMS (TOPIC CHANNELS)</Cap>
          <ul className="mt-2 space-y-1">{space.streams.map((s) => <li key={s.id} className="flex items-center justify-between text-sm text-ink">{s.name}<button type="button" className="font-mono text-[10px] uppercase text-oxblood underline" onClick={() => void act(() => removeStream(s.id))}>REMOVE</button></li>)}</ul>
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void act(() => addStream(space.id, newStream)).then(() => setNewStream("")); }}>
            <input value={newStream} onChange={(e) => setNewStream(e.target.value)} maxLength={40} placeholder="e.g. Harvest updates" className="flex-1 border-b border-[var(--hairline)] bg-transparent py-1 text-[14px] text-ink outline-none" />
            <Btn type="submit" accent={accent} disabled={!newStream.trim()}>ADD</Btn>
          </form>
        </div>
      )}

      {/* stream chips */}
      <div className="sticky top-14 z-20 -mx-4 mt-4 flex gap-1 overflow-x-auto border-y border-[var(--hairline)] bg-fabric-parchment px-4 py-2 md:mx-0 md:px-0">
        {[{ slug: null as string | null, name: "All" }, ...space.streams.map((s) => ({ slug: s.slug as string | null, name: s.name }))].map((s) => {
          const on = (stream ?? null) === s.slug;
          return (
            <button key={s.slug ?? "all"} type="button" onClick={() => setParam("stream", s.slug)} className="shrink-0 rounded-full px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em]"
              style={on ? { background: accent, color: "var(--parchment)" } : { color: "var(--slate)", border: "1px solid var(--hairline)" }}>{s.name}</button>
          );
        })}
      </div>

      <div className={`mt-4 grid gap-8 ${space.kind === "cupping" ? "" : "lg:grid-cols-[minmax(0,1fr)_300px]"}`}>
        <div>
          {space.kind === "cupping" && <div className="mb-6">{cupping}</div>}
          {space.kind === "cupping" && (
            <div className="mb-6 space-y-4">
              <LotSpace desk={space.scope === "farmer" ? "farmer" : "roaster"} accent={accent} />
              <SpaceInfluencerPanel spaceSlug={space.slug} spaceName={space.name} accent={accent} isMod={isMod} />
            </div>
          )}
          {focusPost && (
            <div className="mb-4 border-l-2 pl-3" style={{ borderColor: accent }}>
              <Cap>LINKED POST · <button type="button" className="underline" onClick={() => setParam("post", null)}>CLOSE</button></Cap>
              <PostCard post={focusPost} accent={accent} onTag={(t) => setParam("tag", t)} />
            </div>
          )}
          {space.canRead ? <SpaceStream key={bump} space={space} accent={accent} stream={stream} tag={tag} onTag={(t) => setParam("tag", t)} />
            : <p className="py-10 text-center text-ink">This stream is for {space.scope === "trade" ? "trade accounts" : "farmers"}. Members always see it.</p>}
        </div>
        {space.kind !== "cupping" && (
          <aside className="space-y-4">
            {cupping}
            <LotSpace desk={space.scope === "farmer" ? "farmer" : space.scope === "trade" ? "roaster" : "shop"} accent={accent} />
            <SpaceInfluencerPanel spaceSlug={space.slug} spaceName={space.name} accent={accent} isMod={isMod} />
          </aside>
        )}
      </div>
    </div>
  );
}

export default function SpacesHub({ accent }: { accent: string }) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const slug = params.get("space");
  const cupLot = params.get("cup"); // deep link: pre-tag the convene form with this lot
  const [mine, setMine] = useState<SpaceSummary[]>([]);
  const [discover, setDiscover] = useState<SpaceSummary[]>([]);
  const [tables, setTables] = useState<CuppingGroup[]>([]);
  const [q, setQ] = useState("");
  const open = (s: string | null) => {
    const next = new URLSearchParams(params);
    next.set("tab", "spaces");
    if (s) next.set("space", s); else ["space", "stream", "tag", "post", "invite", "cup"].forEach((k) => next.delete(k));
    setParams(next);
    window.scrollTo({ top: 0 });
  };
  const load = useCallback(async () => {
    if (user) {
      await homeSpace().catch(() => null);
      setMine(await mySpaces().catch(() => []));
      setTables(await cuppingOpen().catch(() => []));
    }
  }, [user]);
  useEffect(() => { if (!slug) void load(); }, [slug, load]);
  useEffect(() => {
    if (slug) return;
    const t = setTimeout(() => discoverSpaces(q.trim() || undefined).then(setDiscover).catch(() => setDiscover([])), 200);
    return () => clearTimeout(t);
  }, [q, slug, user]);

  if (slug) return <SpacePage key={slug} slug={slug} accent={accent} onBack={() => open(null)} />;
  const home = mine.find((s) => s.kind === "home" && s.homeOf === user?.id);
  const live = [...mine, ...discover].filter((s, i, a) => s.liveNow && a.findIndex((x) => x.id === s.id) === i);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="kicker" style={{ color: accent }}>SPACES — FARMS, ROASTERIES, BARS AND CIRCLES</p>
        <div className="flex items-center gap-2">{user && <Notifications accent={accent} />}{user && <NewSpace accent={accent} onCreated={open} />}</div>
      </div>

      {live.length > 0 && (
        <section>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: "#c0392b" }}>● LIVE NOW</p>
          <div className="mt-2 flex gap-3 overflow-x-auto pb-1">
            {live.map((s) => (
              <button key={s.id} type="button" onClick={() => open(s.slug)} className="flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5" style={{ borderColor: "#c0392b" }}>
                <Avatar who={{ name: s.name, avatar: s.owner?.avatar }} size={24} /><span className="text-sm text-ink">{s.name}</span><span className="text-xs text-slate">{s.liveNow?.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {user && (
        <section>
          <div className="flex items-baseline justify-between">
            <p className="kicker">YOUR SPACES</p>
            {home && <button type="button" onClick={() => open(home.slug)} className="font-mono text-[10px] uppercase tracking-[0.12em] underline" style={{ color: accent }}>MY SPACE →</button>}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((s) => <SpaceTile key={s.id} s={s} accent={accent} onOpen={open} />)}
          </div>
          {mine.length <= 1 && <p className="mt-2 text-sm text-slate">Join or follow a few spaces below — their posts fill your Following feed.</p>}
        </section>
      )}

      {user && (
        <section>
          <p className="kicker">CUPPING TABLES</p>
          <p className="mt-1 text-sm text-slate">Certified cuppers score a lot together. Results go to the farmer's and roaster's spaces when they accept.</p>
          <div className="mt-3"><NewCuppingGroup accent={accent} presetLot={cupLot} onCreated={(g) => g.space && open(g.space.slug)} /></div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">{tables.map((g) => <CuppingCard key={g.id} group={g} accent={accent} onChange={() => void load()} />)}</div>
          {tables.length === 0 && <Cap className="mt-2">NO OPEN TABLES RIGHT NOW.</Cap>}
        </section>
      )}

      {!user && cupLot && (
        <section>
          <p className="kicker">CUPPING TABLES</p>
          <p className="mt-1 text-sm text-slate"><Link to="/account" className="underline">Sign in</Link> to convene a cupping table for this lot — certified cuppers score it together and the panel result joins the lot's public record.</p>
        </section>
      )}

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="kicker">DISCOVER</p>
          <label className="flex items-center gap-2 border-b border-[var(--hairline)] py-1">
            <Search size={14} className="text-slate" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search spaces" className="w-48 border border-[var(--hairline)] bg-burlap-input px-2.5 py-1 text-[15px] text-ink outline-none" aria-label="Search spaces" />
          </label>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {discover.map((s) => <SpaceTile key={s.id} s={s} accent={accent} onOpen={open} />)}
        </div>
        {discover.length === 0 && <Cap className="mt-2">NOTHING MATCHES.</Cap>}
        {!user && <p className="mt-4 text-sm text-slate"><Link to="/account" className="underline">Sign in</Link> to join spaces, post photos and videos, and go live.</p>}
      </section>
    </div>
  );
}
