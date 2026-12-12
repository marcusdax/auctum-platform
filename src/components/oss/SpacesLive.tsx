/**
 * FEED · Spaces, signed-in (humhub/humhub): real memberships, scoped streams
 * enforced by the database, comments, likes, images, owner moderation,
 * invite links and notifications (in-app; email when the member opts in).
 * ?space=<slug> selects a space; ?invite=<code> offers to join through a link.
 */
import { IMAGE_ACCEPT, PHOTO_PRESET, extFor, resizeImage } from "@/lib/imageResize";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { Btn, Cap, Err, In, Receipt, Sel, fmtDate } from "@/components/oss/kit";

interface LSpace { id: string; slug: string; name: string; persona_scope: "all" | "trade" | "farmer"; description: string; account_id: string | null; join_policy: "open" | "invite" }
interface LMember { id: string; space_id: string; member_label: string; role: "owner" | "moderator" | "member"; user_id: string | null }
interface LPost { id: string; space_id: string; author_id: string | null; author_label: string; body: string; image_path: string | null; hidden_at: string | null; hidden_reason: string | null; created_at: string }
interface LComment { id: string; post_id: string; author_id: string | null; author_label: string; body: string; hidden_at: string | null; hidden_reason: string | null; created_at: string }
interface LNote { id: string; kind: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string }

const errText = (e: { message?: string } | null) => e?.message?.replace(/^.*?:\s*/, "") ?? "unreachable";
const SCOPE = { all: "PUBLIC", trade: "TRADE", farmer: "FARMERS ONLY" } as const;

export function Notifications({ accent }: { accent: string }) {
  const [notes, setNotes] = useState<LNote[]>([]);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(false);
  const { user } = useAuth();
  const load = useCallback(async () => {
    const { data } = await supabase.from("notifications").select("id,kind,title,body,link,read_at,created_at").order("created_at", { ascending: false }).limit(30);
    setNotes((data as LNote[]) ?? []);
  }, []);
  useEffect(() => {
    if (!user) return;
    void load();
    void supabase.from("accounts").select("notify_email").eq("user_id", user.id).maybeSingle().then(({ data }) => setEmail(!!(data as { notify_email?: boolean } | null)?.notify_email));
  }, [user, load]);
  const unread = notes.filter((n) => !n.read_at).length;
  const markAll = async () => {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
    void load();
  };
  const toggleEmail = async () => {
    const { data } = await supabase.rpc("set_notify_email", { p_on: !email });
    setEmail(!!data);
  };
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} className="border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ borderColor: unread ? accent : "var(--hairline)", color: unread ? accent : "var(--slate)" }} aria-expanded={open}>
        NOTIFICATIONS{unread ? ` · ${unread}` : ""}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-1 w-[min(92vw,360px)] border border-[var(--hairline)] bg-[var(--parchment)] p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <Cap>LATEST</Cap>
            {unread > 0 && <button type="button" onClick={() => void markAll()} className="font-mono text-[10px] uppercase underline text-slate">MARK ALL READ</button>}
          </div>
          <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
            {notes.map((n) => (
              <li key={n.id} className="border-l-2 pl-2" style={{ borderColor: n.read_at ? "var(--hairline)" : accent }}>
                {n.link ? <a href={n.link} className="text-sm text-ink hover:underline">{n.title}</a> : <p className="text-sm text-ink">{n.title}</p>}
                {n.body && <p className="text-xs text-slate">{n.body.slice(0, 140)}</p>}
                <p className="font-mono text-[9px] uppercase text-slate">{fmtDate(n.created_at)}</p>
              </li>
            ))}
            {notes.length === 0 && <Cap>NOTHING YET.</Cap>}
          </ul>
          <label className="mt-3 flex items-center gap-2 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            <input type="checkbox" checked={email} onChange={() => void toggleEmail()} /> ALSO EMAIL ME (OFF BY DEFAULT)
          </label>
        </div>
      )}
    </div>
  );
}

export default function SpacesLive({ accent }: { accent: string }) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [spaces, setSpaces] = useState<LSpace[]>([]);
  const [members, setMembers] = useState<LMember[]>([]);
  const [posts, setPosts] = useState<LPost[]>([]);
  const [comments, setComments] = useState<LComment[]>([]);
  const [likes, setLikes] = useState<{ post_id: string; user_id: string }[]>([]);
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [reply, setReply] = useState<Record<string, string>>({});
  const [nf, setNf] = useState({ name: "", slug: "", scope: "all", policy: "open", description: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const invite = params.get("invite");

  const loadSpaces = useCallback(async () => {
    const [s, m] = await Promise.all([
      supabase.from("spaces").select("id,slug,name,persona_scope,description,account_id,join_policy").order("created_at"),
      supabase.from("space_members").select("id,space_id,member_label,role,user_id"),
    ]);
    setSpaces((s.data as LSpace[]) ?? []);
    setMembers((m.data as LMember[]) ?? []);
  }, []);
  useEffect(() => {
    void loadSpaces();
  }, [loadSpaces]);

  const space = spaces.find((s) => s.slug === params.get("space")) ?? spaces[0];
  const select = (slug: string) => {
    const next = new URLSearchParams(params);
    next.set("space", slug);
    next.delete("invite");
    setParams(next, { replace: true });
  };

  const loadStream = useCallback(async () => {
    if (!space) return;
    const { data: ps } = await supabase.from("space_posts").select("id,space_id,author_id,author_label,body,image_path,hidden_at,hidden_reason,created_at").eq("space_id", space.id).order("created_at", { ascending: false }).limit(50);
    const list = (ps as LPost[]) ?? [];
    setPosts(list);
    const ids = list.map((p) => p.id);
    if (!ids.length) return (setComments([]), setLikes([]));
    const [c, l] = await Promise.all([
      supabase.from("space_comments").select("id,post_id,author_id,author_label,body,hidden_at,hidden_reason,created_at").in("post_id", ids).order("created_at"),
      supabase.from("space_likes").select("post_id,user_id").in("post_id", ids),
    ]);
    setComments((c.data as LComment[]) ?? []);
    setLikes((l.data as { post_id: string; user_id: string }[]) ?? []);
  }, [space]);
  useEffect(() => {
    void loadStream();
  }, [loadStream]);

  const mem = useMemo(() => members.filter((m) => m.space_id === space?.id), [members, space]);
  const myRole = mem.find((m) => m.user_id === user?.id)?.role ?? null;
  const isMod = myRole === "owner" || myRole === "moderator";

  const run = async (fn: () => Promise<{ error: { message?: string } | null }>, ok?: string) => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    if (error) return setErr(errText(error)), false;
    if (ok) setMsg(ok);
    return true;
  };

  const join = async () => {
    if (!space) return;
    if (await run(async () => await supabase.rpc("space_join", { p_space: space.id, p_code: invite }), `JOINED ${space.name.toUpperCase()}`)) {
      if (invite) select(space.slug);
      void loadSpaces();
      void loadStream();
    }
  };
  const leave = async () => {
    const m = mem.find((x) => x.user_id === user?.id);
    if (m && (await run(async () => await supabase.from("space_members").delete().eq("id", m.id), "LEFT THE SPACE"))) void loadSpaces();
  };

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!space || !user) return;
    const text = body.trim();
    if (!text || text.length > 2000) return setErr("POSTS ARE 1–2,000 CHARACTERS.");
    let image_path: string | null = null;
    if (file) {
      let blob: Blob;
      try { blob = await resizeImage(file, PHOTO_PRESET); } catch (e) { return setErr((e as Error).message); }
      const path = `${user.id}/${crypto.randomUUID()}.${extFor(blob)}`;
      const up = await supabase.storage.from("space-images").upload(path, blob, { contentType: blob.type });
      if (up.error) return setErr(`IMAGE UPLOAD FAILED — ${up.error.message.toUpperCase()}`);
      image_path = supabase.storage.from("space-images").getPublicUrl(path).data.publicUrl;
    }
    if (await run(async () => await supabase.from("space_posts").insert({ space_id: space.id, author_label: "", body: text, image_path }))) {
      setBody("");
      setFile(null);
      void loadStream();
    }
  };
  const comment = async (postId: string) => {
    const text = (reply[postId] ?? "").trim();
    if (!text) return;
    if (await run(async () => await supabase.from("space_comments").insert({ post_id: postId, author_label: "", body: text }))) {
      setReply({ ...reply, [postId]: "" });
      void loadStream();
    }
  };
  const like = async (postId: string) => {
    if (!user) return;
    const mine = likes.some((l) => l.post_id === postId && l.user_id === user.id);
    await run(async () => (mine ? await supabase.from("space_likes").delete().eq("post_id", postId).eq("user_id", user.id) : await supabase.from("space_likes").insert({ post_id: postId, user_id: user.id })));
    void loadStream();
  };
  const moderate = async (kind: "post" | "comment", id: string, hide: boolean) => {
    const reason = hide ? window.prompt("Why is this hidden? The author sees the reason.") : "";
    if (hide && !reason) return;
    if (await run(async () => await supabase.rpc("space_moderate", { p_kind: kind, p_id: id, p_reason: reason ?? "", p_hide: hide }), hide ? "HIDDEN — THE AUTHOR WAS TOLD WHY" : "RESTORED")) void loadStream();
  };
  const makeInvite = async () => {
    if (!space) return;
    setErr(null);
    const { data, error } = await supabase.rpc("space_invite", { p_space: space.id, p_max_uses: 20, p_days: 14 });
    if (error) return setErr(errText(error));
    const link = `${location.origin}${(data as { link: string }).link}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      /* clipboard blocked — the link is shown */
    }
    setMsg(`INVITE LINK (20 USES · 14 DAYS): ${link}`);
  };
  const setRole = async (userId: string, role: "member" | "moderator") => {
    if (!space) return;
    if (await run(async () => await supabase.rpc("space_set_role", { p_space: space.id, p_user: userId, p_role: role }), `ROLE SET — ${role.toUpperCase()}`)) void loadSpaces();
  };
  const remove = async (m: LMember) => {
    if (await run(async () => await supabase.from("space_members").delete().eq("id", m.id), `${m.member_label.toUpperCase()} REMOVED`)) void loadSpaces();
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = (nf.slug || nf.name).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    if (nf.name.trim().length < 3 || slug.length < 3) return setErr("NAME THE SPACE (3+ CHARACTERS).");
    if (await run(async () => await supabase.from("spaces").insert({ slug, name: nf.name.trim(), persona_scope: nf.scope, join_policy: nf.policy, description: nf.description.trim(), owner_profile_id: null }), "SPACE CREATED — YOU ARE ITS OWNER")) {
      setNf({ name: "", slug: "", scope: "all", policy: "open", description: "" });
      await loadSpaces();
      select(slug);
    }
  };

  const comms = (postId: string) => comments.filter((c) => c.post_id === postId);

  return (
    <section aria-label="Spaces">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="kicker" style={{ color: accent }}>SPACES — {spaces.length} VISIBLE TO YOUR ACCOUNT</p>
        <Notifications accent={accent} />
      </div>
      {invite && space && !myRole && (
        <p className="mt-3 border px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ borderColor: accent, color: accent }}>
          YOU WERE INVITED TO {space.name.toUpperCase()} —{" "}
          <button type="button" className="underline" onClick={() => void join()} disabled={busy}>JOIN WITH THIS LINK</button>
        </p>
      )}
      <div className="mt-3 grid gap-4 md:grid-cols-[260px_1fr]">
        <div>
          <ul className="border-y border-[var(--hairline)]">
            {spaces.map((s) => {
              const n = members.filter((m) => m.space_id === s.id).length;
              const joined = members.some((m) => m.space_id === s.id && m.user_id === user?.id);
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => select(s.slug)} className="w-full px-1 py-2 text-left hover:bg-[var(--parchment-deep)]" style={s.id === space?.id ? { background: `color-mix(in srgb, ${accent} 8%, transparent)` } : undefined}>
                    <span className="block font-display text-base text-ink">{s.name}</span>
                    <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                      {n} MEMBER{n === 1 ? "" : "S"} · {SCOPE[s.persona_scope]}{s.join_policy === "invite" ? " · INVITE-ONLY" : ""}{joined ? " · JOINED" : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <form onSubmit={create} className="mt-4 space-y-2">
            <Cap>START A SPACE</Cap>
            <In placeholder="Name — e.g. Ea Tam harvest circle" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} />
            <In placeholder="One-line description" value={nf.description} onChange={(e) => setNf({ ...nf, description: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Sel value={nf.scope} onChange={(e) => setNf({ ...nf, scope: e.target.value })} aria-label="Who reads the stream">
                <option value="all">PUBLIC</option>
                <option value="trade">TRADE</option>
                <option value="farmer">FARMERS ONLY</option>
              </Sel>
              <Sel value={nf.policy} onChange={(e) => setNf({ ...nf, policy: e.target.value })} aria-label="Who may join">
                <option value="open">OPEN JOIN</option>
                <option value="invite">INVITE-ONLY</option>
              </Sel>
            </div>
            <Btn type="submit" accent={accent} disabled={busy}>CREATE SPACE</Btn>
          </form>
        </div>

        {space && (
          <div className="border border-[var(--hairline)] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-2xl text-ink">{space.name}</h3>
                <p className="mt-1 text-sm text-slate">{space.description}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isMod && <Btn accent={accent} onClick={() => void makeInvite()}>INVITE LINK</Btn>}
                {myRole && myRole !== "owner" && <Btn accent="var(--oxblood)" onClick={() => void leave()}>LEAVE</Btn>}
                {!myRole && <Btn accent={accent} solid disabled={busy} onClick={() => void join()}>{space.join_policy === "invite" && !invite ? "INVITE-ONLY" : "JOIN"}</Btn>}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
              MEMBERS —
              {mem.map((m) => (
                <span key={m.id}>
                  {m.member_label}
                  {m.role !== "member" ? ` (${m.role})` : ""}
                  {myRole === "owner" && m.user_id && m.role !== "owner" && (
                    <>
                      {" "}
                      <button type="button" className="underline" onClick={() => void setRole(m.user_id!, m.role === "moderator" ? "member" : "moderator")}>{m.role === "moderator" ? "DEMOTE" : "MAKE MOD"}</button>{" "}
                      <button type="button" className="underline text-oxblood" onClick={() => void remove(m)}>REMOVE</button>
                    </>
                  )}
                </span>
              ))}
            </div>
            <Receipt msg={msg} accent={accent} />
            <Err msg={err} />
            {myRole && (
              <form onSubmit={post} className="mt-4 space-y-2">
                <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} placeholder={`Post to ${space.name}`} className="w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 text-sm text-ink" />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    PHOTO <input type="file" accept={IMAGE_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="ml-1 text-xs" />
                  </label>
                  <Btn type="submit" accent={accent} disabled={busy}>POST</Btn>
                </div>
              </form>
            )}
            {posts.length === 0 && !myRole && space.persona_scope !== "all" ? (
              <Cap className="mt-4">THIS STREAM IS FOR {SCOPE[space.persona_scope]} ACCOUNTS AND MEMBERS — YOU SEE THE DESCRIPTION, NOT THE CONVERSATION.</Cap>
            ) : (
              <ol className="mt-4 space-y-4">
                {posts.map((p) => {
                  const n = likes.filter((l) => l.post_id === p.id).length;
                  const liked = likes.some((l) => l.post_id === p.id && l.user_id === user?.id);
                  return (
                    <li key={p.id} className="border-l-2 pl-3" style={{ borderColor: p.hidden_at ? "var(--oxblood)" : accent, opacity: p.hidden_at ? 0.7 : 1 }}>
                      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{p.author_label} · {fmtDate(p.created_at)}</p>
                      {p.hidden_at && <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-oxblood">HIDDEN BY A MODERATOR — {p.hidden_reason}</p>}
                      <p className="whitespace-pre-wrap text-sm text-ink">{p.body}</p>
                      {p.image_path && <img src={p.image_path} alt="" loading="lazy" className="mt-2 max-h-72 border border-[var(--hairline)]" />}
                      <div className="mt-1 flex flex-wrap gap-3 font-mono text-[10px] uppercase tracking-[0.12em]">
                        <button type="button" onClick={() => void like(p.id)} style={{ color: liked ? accent : "var(--slate)" }} disabled={!!p.hidden_at}>
                          {liked ? "♥" : "♡"} {n}
                        </button>
                        {isMod && <button type="button" className="text-slate underline" onClick={() => void moderate("post", p.id, !p.hidden_at)}>{p.hidden_at ? "RESTORE" : "HIDE"}</button>}
                      </div>
                      <ul className="mt-2 space-y-1">
                        {comms(p.id).map((c) => (
                          <li key={c.id} className="text-sm" style={{ opacity: c.hidden_at ? 0.6 : 1 }}>
                            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{c.author_label} · </span>
                            {c.hidden_at ? <span className="font-mono text-[9px] uppercase text-oxblood">HIDDEN — {c.hidden_reason} · </span> : null}
                            <span className="text-ink">{c.body}</span>
                            {isMod && <button type="button" className="ml-2 font-mono text-[9px] uppercase text-slate underline" onClick={() => void moderate("comment", c.id, !c.hidden_at)}>{c.hidden_at ? "RESTORE" : "HIDE"}</button>}
                          </li>
                        ))}
                      </ul>
                      {myRole && !p.hidden_at && (
                        <div className="mt-1 flex gap-2">
                          <In value={reply[p.id] ?? ""} onChange={(e) => setReply({ ...reply, [p.id]: e.target.value })} placeholder="Reply" aria-label="Reply" />
                          <Btn accent={accent} disabled={!(reply[p.id] ?? "").trim()} onClick={() => void comment(p.id)}>REPLY</Btn>
                        </div>
                      )}
                    </li>
                  );
                })}
                {posts.length === 0 && <Cap>NO POSTS YET.</Cap>}
              </ol>
            )}
          </div>
        )}
      </div>
      <p className="mt-4 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        MEMBERSHIP · SCOPED STREAMS · COMMENTS · MODERATION · INVITES · NOTIFICATIONS
      </p>
    </section>
  );
}
