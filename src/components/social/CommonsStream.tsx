/**
 * The Commons, live: posts from every public space. TOP ranks the last two weeks by engagement with
 * time decay, LATEST is newest first, FOLLOWING is the spaces you joined or follow and the people you
 * follow. Your composer posts to your own space. Infinite scroll ends with a clear "caught up".
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { commonsFeed, homeSpace, trendingTags, type CommonsMode, type Post } from "@/lib/social/api";
import PostCard from "@/components/social/PostCard";
import Composer from "@/components/social/Composer";
import { Cap, Err } from "@/components/oss/kit";

const MODES: [CommonsMode, string][] = [["top", "TOP"], ["latest", "LATEST"], ["following", "FOLLOWING"]];
const PAGE = 15;

export default function CommonsStream({ accent }: { accent: string }) {
  const { user } = useAuth();
  const [mode, setMode] = useState<CommonsMode>("top");
  const [tag, setTag] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [home, setHome] = useState<{ id: string; slug: string } | null>(null);
  const [tags, setTags] = useState<{ tag: string; posts: number }[]>([]);
  const [fresh, setFresh] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  // /app/feed?mention=<handle> (from a profile) starts a post addressed to that member
  const mention = (() => {
    const m = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("mention");
    return m && /^[\p{L}\p{N} ._'-]{2,64}$/u.test(m) ? `@${m} ` : "";
  })();

  useEffect(() => { if (user) void homeSpace().then(setHome).catch(() => setHome(null)); }, [user]);
  useEffect(() => { void trendingTags().then(setTags).catch(() => setTags([])); }, []);

  const load = useCallback(async (reset: boolean) => {
    setLoading(true);
    setErr(null);
    try {
      const page = await commonsFeed(mode, mode === "top"
        ? { offset: reset ? 0 : posts.length, tag, limit: PAGE }
        : { before: reset ? null : posts.at(-1)?.createdAt ?? null, tag, limit: PAGE });
      setPosts((xs) => (reset ? page : [...xs, ...page.filter((p) => !xs.some((x) => x.id === p.id))]));
      setDone(page.length < PAGE);
      if (reset) setFresh(0);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [mode, tag, posts]);

  useEffect(() => { void load(true); }, [mode, tag, user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = sentinel.current;
    if (!el || done) return;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting && !loading) void load(false); }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [done, loading, load]);

  useEffect(() => {
    const t = setInterval(async () => {
      const top = await commonsFeed("latest", { limit: 10, tag }).catch(() => []);
      const newest = posts.reduce((m, p) => (p.createdAt > m ? p.createdAt : m), "");
      setFresh(top.filter((p) => p.createdAt > newest && !posts.some((x) => x.id === p.id)).length);
    }, 30_000);
    return () => clearInterval(t);
  }, [posts, tag]);

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,680px)_280px] lg:justify-between">
      <div>
        {home && <Composer spaceId={home.id} accent={accent} initialText={mention} placeholder="What's happening at your farm, roastery or bar?" onPosted={() => { setMode("latest"); void load(true); }} />}
        <div className="sticky top-14 z-20 -mx-4 mt-4 flex items-center gap-1 overflow-x-auto border-y border-[var(--hairline)] bg-[var(--parchment)] px-4 py-2 md:mx-0 md:px-0" role="tablist" aria-label="Sort the Commons">
          {MODES.filter(([m]) => m !== "following" || user).map(([m, label]) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className="shrink-0 rounded-full px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
              style={mode === m ? { background: accent, color: "var(--parchment)" } : { color: "var(--slate)" }}>{label}</button>
          ))}
          {tag && <button type="button" onClick={() => setTag(null)} className="ml-2 shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">#{tag} ✕</button>}
        </div>
        {fresh > 0 && (
          <button type="button" onClick={() => { setMode("latest"); void load(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}
            className="sticky top-28 z-20 mx-auto mt-2 block rounded-full px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--parchment)] shadow-md" style={{ background: accent }}>
            ↑ {fresh} NEW POST{fresh > 1 ? "S" : ""}
          </button>
        )}
        {posts.map((p) => <PostCard key={p.id} post={p} accent={accent} showSpace onTag={setTag} onRemoved={(id) => setPosts((xs) => xs.filter((x) => x.id !== id))} />)}
        {!loading && posts.length === 0 && (
          <p className="py-12 text-center text-ink">{mode === "following" ? "Follow or join a few spaces in the SPACES tab and their posts land here." : "No posts yet — be the first."}</p>
        )}
        <div ref={sentinel} />
        {loading && <Cap className="py-6 text-center">LOADING…</Cap>}
        {done && posts.length > 0 && <p className="py-8 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-slate">YOU'RE ALL CAUGHT UP ✓</p>}
        <Err msg={err} />
      </div>
      <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
        {tags.length > 0 && (
          <section>
            <p className="kicker" style={{ color: accent }}>TRENDING TOPICS</p>
            <ul className="mt-3 space-y-2">
              {tags.map((t) => (
                <li key={t.tag}><button type="button" onClick={() => setTag(t.tag)} className="flex w-full items-baseline justify-between text-left">
                  <span className="text-[15px] font-medium text-ink">#{t.tag}</span><span className="font-mono text-[10px] text-slate">{t.posts} POSTS</span>
                </button></li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
