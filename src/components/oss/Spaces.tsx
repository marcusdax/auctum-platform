/**
 * FEED · Spaces (humhub/humhub): a space per farm, roaster or circle, with
 * membership, a space-scoped stream, and visibility scopes —
 *   all     anyone may read; members post
 *   trade   producers & trade read; consumers see the description only
 *   farmer  farmer-only (consumers and trade never see the stream)
 */
import { useMemo, useState } from "react";
import { useTable } from "@/lib/store";
import { SEED_SPACES, SEED_SPACE_MEMBERS, SEED_SPACE_POSTS, type Space, type SpaceMember, type SpacePost } from "@/lib/oss-seeds";
import type { PersonaTier } from "@/lib/fallback-data";
import { Btn, Cap, Err, ModeNote, fmtDate } from "@/components/oss/kit";
import { useAuth } from "@/lib/auth";
import SpacesLive from "@/components/oss/SpacesLive";

/** The member identity each demo persona acts as. */
const ME: Record<PersonaTier, string> = {
  farmer: "Hiếu Vương",
  roaster: "Meridian Roast Works",
  shop: "The Ledger Café",
  consumer: "Amara Okafor",
  patron: "Amara Okafor",
};

function canRead(s: Space, tier: PersonaTier): boolean {
  if (s.persona_scope === "all") return true;
  if (s.persona_scope === "trade") return tier !== "consumer" && tier !== "patron";
  return tier === "farmer";
}

/** Signed-in accounts on a live database get the real spaces; visitors get the persona demo. */
export default function Spaces({ tier, accent }: { tier: PersonaTier; accent: string }) {
  const { user } = useAuth();
  const probe = useTable<Space>("spaces", SEED_SPACES, { column: "created_at" });
  if (user && probe.mode === "LIVE") return <SpacesLive accent={accent} />;
  return <SpacesDemo tier={tier} accent={accent} />;
}

function SpacesDemo({ tier, accent }: { tier: PersonaTier; accent: string }) {
  const spaces = useTable<Space>("spaces", SEED_SPACES, { column: "created_at" });
  const members = useTable<SpaceMember>("space_members", SEED_SPACE_MEMBERS, { column: "created_at" });
  const posts = useTable<SpacePost>("space_posts", SEED_SPACE_POSTS, { column: "created_at" });
  const [sel, setSel] = useState<string>(SEED_SPACES[0].id);
  const [body, setBody] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const me = ME[tier];

  const visible = useMemo(() => spaces.rows.filter((s) => s.persona_scope !== "farmer" || tier === "farmer"), [spaces.rows, tier]);
  const space = visible.find((s) => s.id === sel) ?? visible[0];
  const mem = members.rows.filter((m) => m.space_id === space?.id);
  const isMember = mem.some((m) => m.member_label === me);
  const readable = space ? canRead(space, tier) : false;
  const stream = posts.rows.filter((p) => p.space_id === space?.id).sort((a, b) => b.created_at.localeCompare(a.created_at));

  const join = async () => {
    if (!space || !readable) return;
    await members.insert({ space_id: space.id, member_label: me, role: "member", created_at: new Date().toISOString() });
  };
  const leave = async () => {
    const m = mem.find((x) => x.member_label === me);
    if (!m) return;
    if (m.role === "owner") return setErr("OWNERS CANNOT LEAVE THEIR OWN SPACE.");
    await members.remove(m.id);
  };
  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!space || !isMember) return setErr("JOIN THE SPACE TO POST.");
    const text = body.trim();
    if (!text || text.length > 2000) return setErr("POSTS ARE 1–2,000 CHARACTERS.");
    await posts.insert({ space_id: space.id, author_label: me, body: text, created_at: new Date().toISOString() });
    setBody("");
  };

  return (
    <section aria-label="Spaces">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="kicker" style={{ color: accent }}>
          SPACES — {visible.length} VISIBLE TO YOU
        </p>
        <ModeNote mode={spaces.mode} table="spaces" />
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-[260px_1fr]">
        <ul className="border-y border-[var(--hairline)]">
          {visible.map((s) => {
            const n = members.rows.filter((m) => m.space_id === s.id).length;
            const joined = members.rows.some((m) => m.space_id === s.id && m.member_label === me);
            return (
              <li key={s.id}>
                <button type="button" onClick={() => setSel(s.id)} className="w-full px-1 py-2 text-left hover:bg-[var(--parchment-deep)]" style={s.id === space?.id ? { background: `color-mix(in srgb, ${accent} 8%, transparent)` } : undefined}>
                  <span className="block font-display text-base text-ink">{s.name}</span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                    {n} MEMBER{n === 1 ? "" : "S"} · {s.persona_scope === "all" ? "PUBLIC" : s.persona_scope === "trade" ? "TRADE" : "FARMERS ONLY"}
                    {joined ? " · JOINED" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {space && (
          <div className="border border-[var(--hairline)] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-2xl text-ink">{space.name}</h3>
                <p className="mt-1 text-sm text-slate">{space.description}</p>
              </div>
              {readable &&
                (isMember ? (
                  <Btn accent="var(--oxblood)" onClick={() => void leave()}>
                    LEAVE
                  </Btn>
                ) : (
                  <Btn accent={accent} solid onClick={() => void join()}>
                    JOIN AS {me.toUpperCase()}
                  </Btn>
                ))}
            </div>
            <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">MEMBERS — {mem.map((m) => `${m.member_label}${m.role === "owner" ? " (OWNER)" : ""}`).join(" · ")}</p>
            {!readable ? (
              <Cap className="mt-4">THIS SPACE'S STREAM IS FOR THE TRADE — CONSUMERS SEE THE DESCRIPTION, NOT THE CONVERSATION.</Cap>
            ) : (
              <>
                {isMember && (
                  <form onSubmit={post} className="mt-4 flex gap-2">
                    <input value={body} onChange={(e) => setBody(e.target.value)} placeholder={`Post to ${space.name}`} className="w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 text-sm text-ink" />
                    <Btn type="submit" accent={accent}>
                      POST
                    </Btn>
                  </form>
                )}
                <Err msg={err} />
                <ol className="mt-4 space-y-3">
                  {stream.map((p) => (
                    <li key={p.id} className="border-l-2 pl-3" style={{ borderColor: accent }}>
                      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                        {p.author_label} · {fmtDate(p.created_at)}
                      </p>
                      <p className="text-sm text-ink">{p.body}</p>
                    </li>
                  ))}
                  {stream.length === 0 && <Cap>NO POSTS YET.</Cap>}
                </ol>
              </>
            )}
          </div>
        )}
      </div>
      <p className="mt-4 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        MEMBERSHIP · SCOPED STREAMS · VISIBILITY
      </p>
    </section>
  );
}
