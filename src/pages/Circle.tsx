/**
 * Cupper Pro Shop Circles, Phase 1 (supabase/migrations/20261130000000_circles_phase1.sql)
 * and Phase 2 house box (components/circles/HouseBox.tsx).
 *   /c/:slug     public circle landing + join (accept the 90-day switch and refund terms first)
 *   /app/circle  member's home circle, and the owner console for shop locations / roaster orgs
 * The browser only asks; circle_join / circle_create enforce every rule server-side.
 */
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import AppScaffold from "@/components/app/AppScaffold";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { fmtMoney } from "@/lib/plans";
import {
  CIRCLE_JOIN_DISCLOSURE, CIRCLE_SHARE_DISCLOSURE, CIRCLE_TERMS_VERSION, ROLE_LABEL, circleLink, normalizeSlug, ownerTypeFor, slugFromName,
} from "@/lib/circles";
import type { CircleRole } from "@/lib/circles";
import { MemberBox, OwnerBoxConsole } from "@/components/circles/HouseBox";
import ToolEmpty from "@/components/app/ToolEmpty";
import GuideLink from "@/components/app/GuideLink";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const btn = "border border-[var(--hairline)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-ink hover:border-ink disabled:opacity-40";
const input = "w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-sm text-ink";

const JOIN_MESSAGES: Record<string, string> = {
  joined: "You joined this circle.",
  switched: "You switched your home circle to this one.",
  already_member: "This is already your home circle.",
  owner: "You run this circle and are now a member of it.",
  unknown_circle: "This circle is not active.",
};

export function CircleLanding() {
  const { slug: raw } = useParams();
  const slug = normalizeSlug(raw);
  const { user } = useAuth();
  const [c, setC] = useState<Json | null | undefined>(undefined);
  const [accepted, setAccepted] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!slug) return setC(null);
    void supabase.rpc("circle_public", { p_slug: slug }).then(({ data }) => setC((data as Json) ?? null));
  }, [slug]);

  const join = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc("circle_join", { p_slug: slug, p_terms_version: CIRCLE_TERMS_VERSION });
    setBusy(false);
    if (error) return setMsg(error.message);
    const d = data as Json;
    if (d?.status === "cooldown") return setMsg(`You can switch circles again on ${new Date(d.next_switch_at).toLocaleDateString()}.`);
    const role = d?.role as CircleRole | undefined;
    setMsg(`${JOIN_MESSAGES[d?.status] ?? "Done."}${role ? ` Your role: ${ROLE_LABEL[role]}.` : ""}`);
  };

  return (
    <AppScaffold primitive="feed">
      <main className="mx-auto max-w-[760px] px-4 py-10 md:px-8">
        <p className="kicker">CUPPER PRO CIRCLE</p>
        {c === undefined && <p className="mt-6 text-sm text-slate">Loading…</p>}
        {c === null && <p className="mt-6 text-sm text-slate">This circle was not found.</p>}
        {c && (
          <>
            <h1 className="mt-2 font-display text-3xl text-ink md:text-4xl">{c.name}</h1>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-slate">
              {c.owner_type === "shop_location" ? `Shop${c.location_label ? ` · ${c.location_label}` : ""}` : "Roaster"} · {c.members} members
            </p>
            {c.blurb && <p className="mt-4 text-ink">{c.blurb}</p>}
            <section className="mt-6 border border-[var(--hairline)] p-5">
              <p className="kicker">BEFORE YOU JOIN</p>
              <p className="mt-2 text-sm text-ink">{CIRCLE_JOIN_DISCLOSURE}</p>
              <p className="mt-2 text-sm text-slate">Anyone can join. Certified cuppers (earned free in <Link to="/app/learn" className="underline">Learn</Link>) submit official scores; everyone else joins as an observer and adds taster notes.</p>
              {user ? (
                <>
                  <label className="mt-4 flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                    I understand the one-home-circle and 90-day switch rule and the refund terms.
                  </label>
                  <button className={`${btn} mt-3`} disabled={!accepted || busy} onClick={() => void join()}>JOIN CIRCLE</button>
                </>
              ) : (
                <p className="mt-4 text-sm"><Link to={`/account?next=${encodeURIComponent(`/c/${slug}`)}`} className="underline">Create a free account or sign in</Link> to join.</p>
              )}
              {msg && <p role="status" className="mt-3 text-sm text-ink">{msg}</p>}
            </section>
            {msg && <p className="mt-4 text-sm"><Link to="/pricing" className="underline">Upgrade to Cupper Pro</Link> · <Link to="/app/circle" className="underline">My circle</Link></p>}
          </>
        )}
      </main>
    </AppScaffold>
  );
}

function OwnerConsole({ circle }: { circle: Json }) {
  const [s, setS] = useState<Json | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [staff, setStaff] = useState("");
  const load = useCallback(() => {
    void supabase.rpc("circle_owner_summary", { p_circle: circle.id }).then(({ data, error }) => (error ? setErr(error.message) : setS(data)));
  }, [circle.id]);
  useEffect(load, [load]);
  const link = circleLink(window.location.origin, circle.slug);
  const setStaffMember = async (on: boolean) => {
    const { error } = await supabase.rpc("circle_staff_set", { p_circle: circle.id, p_user: staff.trim(), p_on: on });
    if (error) setErr(error.message); else { setStaff(""); load(); }
  };
  return (
    <section className="mt-6 border border-[var(--hairline)] p-5">
      <p className="kicker">{circle.name}{circle.location_label ? ` · ${circle.location_label}` : ""}</p>
      <p className="mt-2 break-all font-mono text-sm text-ink">{link}</p>
      <button className={`${btn} mt-2`} onClick={() => void navigator.clipboard?.writeText(link)}>COPY LINK</button>
      <p className="mt-2 text-sm text-slate">{CIRCLE_SHARE_DISCLOSURE}</p>
      {s && !s.members && (
        <ToolEmpty what="No members yet. Share your circle link at the counter, on table cards and with your regulars; each one who joins and keeps Cupper Pro earns you bill credit." action="Copy your circle link" onAction={() => void navigator.clipboard?.writeText(link)} extra={<GuideLink guide="partner" />} />
      )}
      {s && (
        <p className="mt-3 text-sm text-ink">
          {s.members} members · {s.cuppers} certified · referrals pending {s.referrals?.pending ?? 0}, qualified {s.referrals?.qualified ?? 0}, under review {s.referrals?.held ?? 0} · bill credit {fmtMoney(s.credit_cents ?? 0)}
        </p>
      )}
      <p className="mt-3 text-sm text-slate">Credit is applied to your AUCTUM bill. Cash payouts are not available yet. Staff you list here are flagged if they join through your link.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input className={`${input} max-w-xs`} placeholder="Staff member user id" value={staff} onChange={(e) => setStaff(e.target.value)} />
        <button className={btn} disabled={!staff.trim()} onClick={() => void setStaffMember(true)}>ADD STAFF</button>
        <button className={btn} disabled={!staff.trim()} onClick={() => void setStaffMember(false)}>REMOVE</button>
      </div>
      {err && <p role="alert" className="mt-2 text-sm text-oxblood">{err}</p>}
      <OwnerBoxConsole circle={circle} />
    </section>
  );
}

export default function CircleHome() {
  const { user, entitlements } = useAuth();
  const ownerType = ownerTypeFor(entitlements.persona);
  const [mine, setMine] = useState<Json | null>(null);
  const [draft, setDraft] = useState({ name: "", slug: "", location: "", blurb: "" });
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => {
    if (!user) return;
    void supabase.rpc("circle_mine").then(({ data, error }) => (error ? setErr(error.message) : setMine(data)));
  }, [user]);
  useEffect(load, [load]);

  const create = async () => {
    const slug = normalizeSlug(draft.slug || slugFromName(draft.name));
    if (!slug) return setErr("Pick a link name of 3–40 letters, numbers or dashes.");
    const { error } = await supabase.rpc("circle_create", { p_owner_type: ownerType, p_name: draft.name, p_slug: slug, p_location: draft.location, p_blurb: draft.blurb });
    if (error) return setErr(error.message);
    setDraft({ name: "", slug: "", location: "", blurb: "" });
    load();
  };

  const home = mine?.home;
  return (
    <AppScaffold primitive="feed">
      <main className="mx-auto max-w-[960px] px-4 py-10 md:px-8">
        <p className="kicker">CUPPER PRO CIRCLES</p>
        <h1 className="mt-2 font-display text-3xl text-ink md:text-4xl">My circle</h1>
        {!user && <p className="mt-6 text-sm"><Link to="/account?next=%2Fapp%2Fcircle" className="underline">Sign in</Link> to see your circle.</p>}
        {user && (
          <>
            <section className="mt-6 border border-[var(--hairline)] p-5">
              <p className="kicker">HOME CIRCLE</p>
              {home ? (
                <>
                  <p className="mt-2 text-ink"><Link to={`/c/${home.circle.slug}`} className="underline">{home.circle.name}</Link></p>
                  <p className="mt-1 text-sm text-slate">{ROLE_LABEL[home.role as CircleRole]} · joined {new Date(home.joined_at).toLocaleDateString()}</p>
                  {mine?.next_switch_at && <p className="mt-1 text-sm text-slate">You can switch circles from {new Date(mine.next_switch_at).toLocaleDateString()}.</p>}
                </>
              ) : (
                mine === null && !err ? <ToolEmpty loading what="" action="" /> : <ToolEmpty what="You have not joined a circle. A circle is your café's or roaster's tasting group: shared cuppings, a house box and member pricing. Ask them for their circle link." action="See how circles work" to="/circles" extra={<GuideLink guide="cupper" />} />
              )}
            </section>
            {home && <MemberBox />}
            {(mine?.owned ?? []).map((c: Json) => <OwnerConsole key={c.id} circle={c} />)}
            {ownerType && (
              <section className="mt-6 border border-[var(--hairline)] p-5">
                <p className="kicker">{ownerType === "shop_location" ? "START A CIRCLE FOR A SHOP LOCATION" : "START A CIRCLE FOR YOUR ROASTERY"}</p>
                <div className="mt-3 grid gap-2 md:grid-cols-2">
                  <input className={input} placeholder="Circle name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                  <input className={input} placeholder={slugFromName(draft.name) || "link-name"} value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} />
                  {ownerType === "shop_location" && <input className={input} placeholder="Location (e.g. Deep Ellum)" value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} />}
                  <input className={input} placeholder="One line about your circle" value={draft.blurb} onChange={(e) => setDraft({ ...draft, blurb: e.target.value })} />
                </div>
                <button className={`${btn} mt-3`} disabled={draft.name.trim().length < 3} onClick={() => void create()}>CREATE CIRCLE</button>
              </section>
            )}
            {err && <p role="alert" className="mt-3 text-sm text-oxblood">{err}</p>}
          </>
        )}
      </main>
    </AppScaffold>
  );
}
