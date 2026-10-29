/**
 * /app/studio — Marketing Studio's personalization and background features for members who are not businesses:
 * the Table Kit for Cuppers and Cupper Pros, the Patron Atelier for Patrons. Rules live in src/lib/personaStudio.ts.
 */
import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import AppSurface from "@/components/primitives/chrome";
import { TIER_COLOR, usePersona } from "@/components/primitives/data";
import BackgroundEditor from "@/components/profile/BackgroundEditor";
import { Btn, Cap, Err, Lbl, Receipt, Sel, ToolTabs, In } from "@/components/oss/kit";
import { useAuth } from "@/lib/auth";
import { slugify, supabase } from "@/lib/supabase";
import { readAppearance } from "@/lib/appearance";
import { COVER_NOTE, studioFor } from "@/lib/personaStudio";
import type { StudioSpec } from "@/lib/personaStudio";
import { PALETTES, monogramOf, renderInviteCard, renderNameCard, renderProvenanceCard, renderScoreCard } from "@/lib/personaCards";
import { downloadBlob } from "@/lib/poster";
import { usePatronWorkspace } from "@/lib/patronData";
import { COMMISSION_STATUS_LABEL } from "@/lib/patron";

const SITE = "https://auctum.coffee";
const ATTRS = ["fragrance", "flavor", "aftertaste", "acidity", "body", "balance", "uniformity", "clean_cup", "sweetness", "overall"] as const;
const ATTR_LABEL: Record<(typeof ATTRS)[number], string> = {
  fragrance: "Fragrance", flavor: "Flavor", aftertaste: "Aftertaste", acidity: "Acidity", body: "Body",
  balance: "Balance", uniformity: "Uniformity", clean_cup: "Clean cup", sweetness: "Sweetness", overall: "Overall",
};

type Me = { id: string; display_name: string; appearance: unknown } | null;

function useMe() {
  const { profileId } = useAuth();
  const [me, setMe] = useState<Me>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!profileId) return;
    let live = true;
    void supabase.from("profiles").select("id, display_name, appearance").eq("id", profileId).maybeSingle().then(({ data }) => {
      if (live) setMe((data as Me) ?? null);
    });
    return () => { live = false; };
  }, [profileId, tick]);
  return { me, reload: useCallback(() => setTick((t) => t + 1), []) };
}

export default function PersonaStudio() {
  const [tier, setTier] = usePersona();
  const { user, loading, entitlements } = useAuth();
  const spec = studioFor(entitlements.persona, entitlements.plans);
  if (!loading && user && entitlements.mode !== "demo" && !spec) return <Navigate to="/app/biz?tool=marketing-studio" replace />;
  const accent = TIER_COLOR[spec?.kind === "patron" ? "patron" : "consumer"] ?? TIER_COLOR[tier];
  return (
    <AppSurface folio="11" section={spec?.nav ?? "STUDIO"} pillar="biz" tier={tier} onTier={setTier}>
      {spec ? <Studio spec={spec} accent={accent} /> : <Cap>LOADING…</Cap>}
    </AppSurface>
  );
}

function Studio({ spec, accent }: { spec: StudioSpec; accent: string }) {
  const { me, reload } = useMe();
  const name = me?.display_name ?? "";
  const handle = name ? slugify(name) : null;
  const patron = spec.kind === "patron";
  const tabs: [string, React.ReactNode][] = spec.outputs.map((o) => [o.label, (() => {
    switch (o.key) {
      case "cover": return <Cover spec={spec} accent={accent} raw={me?.appearance} handle={handle} reload={reload} />;
      case "scorecard": return <ScoreCard spec={spec} accent={accent} name={name} handle={handle} />;
      case "invite": return <Invite accent={accent} name={name} />;
      case "provenance": return <Provenance accent={accent} name={name} />;
      case "namecard": return <NameCard accent={accent} name={name} />;
    }
  })()]);
  return (
    <div data-testid={`studio-${spec.kind}`} className={patron ? "-mx-4 bg-[#16120f] px-4 py-10 text-[#efe6d4] md:-mx-8 md:px-8" : ""}>
      <p className="kicker" style={{ color: accent }}>{spec.nav}</p>
      <hr className="rule mt-4" />
      <h1 className={`statement mt-8 text-[40px] leading-tight ${patron ? "text-[#efe6d4]" : "text-ink"}`}>{spec.title}</h1>
      <p className={`mt-3 max-w-2xl text-sm ${patron ? "text-[#a39684]" : "text-slate"}`}>{spec.line}</p>
      <div className={`mt-8 ${patron ? "bg-[var(--parchment)] p-4 text-ink md:p-6" : ""}`}>
        <ToolTabs accent={accent} tabs={tabs} />
      </div>
    </div>
  );
}

function Cover({ spec, accent, raw, handle, reload }: { spec: StudioSpec; accent: string; raw: unknown; handle: string | null; reload: () => void }) {
  const hero = readAppearance(raw).hero ?? null;
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate">{COVER_NOTE[spec.kind]} {handle && <Link className="underline" to={`/p/${handle}`}>See your profile →</Link>}</p>
      <BackgroundEditor key={hero?.url ?? "none"} surface="hero" current={hero} accent={accent} aiAllowed={spec.coverAi} onSaved={() => reload()} />
    </div>
  );
}

type ScoreRow = { id: string; source: "lot" | "session"; lot: string; total: number; date: string; attrs: Record<string, number | null> };

function ScoreCard({ spec, accent, name, handle }: { spec: StudioSpec; accent: string; name: string; handle: string | null }) {
  const { user, profileId } = useAuth();
  const [rows, setRows] = useState<ScoreRow[] | null>(null);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    let live = true;
    void (async () => {
      const cols = ATTRS.join(", ");
      const [a, b] = await Promise.all([
        profileId ? supabase.from("cupping_scores").select(`id, total_score, created_at, ${cols}, lots(name)`).eq("panelist_id", profileId).order("created_at", { ascending: false }).limit(50) : Promise.resolve({ data: [] }),
        supabase.from("cupping_group_scores").select(`group_id, total, submitted_at, ${cols}, cupping_groups(name)`).eq("user_id", user.id).not("total", "is", null).order("submitted_at", { ascending: false }).limit(50),
      ]);
      const pickAttrs = (r: Record<string, unknown>) => Object.fromEntries(ATTRS.map((k) => [k, r[k] == null ? null : Number(r[k])]));
      const lotRows = ((a.data ?? []) as unknown as Record<string, unknown>[]).filter((r) => r.total_score != null).map((r) => ({
        id: `lot:${r.id}`, source: "lot" as const, lot: ((r.lots as { name?: string } | null)?.name) ?? "Lot", total: Number(r.total_score), date: String(r.created_at).slice(0, 10), attrs: pickAttrs(r),
      }));
      const grpRows = ((b.data ?? []) as unknown as Record<string, unknown>[]).map((r) => ({
        id: `session:${r.group_id}`, source: "session" as const, lot: ((r.cupping_groups as { name?: string } | null)?.name) ?? "Cupping session", total: Number(r.total), date: String(r.submitted_at).slice(0, 10), attrs: pickAttrs(r),
      }));
      if (live) { const all = [...lotRows, ...grpRows]; setRows(all); setPick(all[0]?.id ?? ""); }
    })();
    return () => { live = false; };
  }, [user, profileId]);

  const row = rows?.find((r) => r.id === pick);
  const credential = spec.kind === "cupper_pro" ? "CUPPER PRO · CREDENTIAL CARD" : "CUPPER · SCORE CARD";
  const make = async () => {
    if (!row) return;
    setBusy(true); setErr(null); setOk(null);
    try {
      const blob = await renderScoreCard({
        name: name || "Cupper", credential, lot: row.lot, total: row.total, date: `SUBMITTED ${row.date}`,
        attributes: ATTRS.map((k) => [ATTR_LABEL[k], row.attrs[k] ?? null]),
        link: handle ? `${SITE}/p/${handle}` : SITE,
      });
      downloadBlob(blob, `auctum-score-${row.date}.png`);
      setOk("CARD DOWNLOADED");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  if (rows == null) return <Cap>LOADING YOUR SCORES…</Cap>;
  if (!rows.length) return (
    <div className="border border-[var(--hairline)] p-6">
      <p className="font-display text-xl text-ink">No submitted scores yet.</p>
      <p className="mt-2 max-w-xl text-sm text-slate">This card is set from a score you have submitted, and nothing else. Score a lot or join a cupping session, then come back to make your card.</p>
      <Link to="/app/feed" className="mt-3 inline-block font-mono text-[11px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>FIND A SESSION →</Link>
    </div>
  );
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate">Set from your submitted score, exactly as recorded, on a plain ground. No photograph or generated image ever appears on a score card.</p>
      <Lbl label="SCORE">
        <Sel value={pick} onChange={(e) => setPick(e.target.value)}>
          {rows.map((r) => <option key={r.id} value={r.id}>{r.lot} · {r.total.toFixed(2)} · {r.date}</option>)}
        </Sel>
      </Lbl>
      {row && (
        <div className="border border-[var(--hairline)] bg-[#f4efe6] p-5" data-testid="scorecard-preview">
          <Cap>{credential}</Cap>
          <p className="mt-2 font-display text-2xl text-ink">{name || "Cupper"}</p>
          <p className="mt-1 text-sm text-slate">{row.lot}</p>
          <p className="mt-3 font-display text-5xl text-ink">{row.total.toFixed(2)}</p>
          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-[11px]">
            {ATTRS.map((k) => <span key={k} className="flex justify-between"><span className="uppercase text-slate">{ATTR_LABEL[k]}</span><span>{row.attrs[k] == null ? "—" : row.attrs[k]!.toFixed(2)}</span></span>)}
          </div>
        </div>
      )}
      <Btn accent={accent} solid disabled={busy || !row} onClick={() => void make()}>{busy ? "DRAWING…" : "DOWNLOAD CARD"}</Btn>
      <Err msg={err} /><Receipt msg={ok} accent={accent} />
    </div>
  );
}

type Session = { id: string; name: string; session_at: string | null; location: string | null; protocol: string | null; status: string };

function Invite({ accent, name }: { accent: string; name: string }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Session[] | null>(null);
  const [pick, setPick] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    let live = true;
    void supabase.from("cupping_groups").select("id, name, session_at, location, protocol, status").eq("convener_id", user.id).neq("status", "closed").order("session_at", { ascending: true }).limit(20)
      .then(({ data }) => { if (live) { const r = (data ?? []) as Session[]; setRows(r); setPick(r[0]?.id ?? ""); } });
    return () => { live = false; };
  }, [user]);
  const s = rows?.find((r) => r.id === pick);
  const make = async () => {
    if (!s) return;
    setErr(null); setOk(null);
    try {
      const when = s.session_at ? new Date(s.session_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Time to be set";
      const blob = await renderInviteCard({ host: name || "Your host", session: s.name, when, where: s.location ?? "Place to be set", protocol: s.protocol ?? "SCA", link: `${SITE}/app/feed` });
      downloadBlob(blob, `auctum-table-invite.png`);
      setOk("INVITE DOWNLOADED");
    } catch (e) { setErr((e as Error).message); }
  };
  if (rows == null) return <Cap>LOADING YOUR SESSIONS…</Cap>;
  if (!rows.length) return (
    <div className="border border-[var(--hairline)] p-6">
      <p className="font-display text-xl text-ink">No open sessions to invite to.</p>
      <p className="mt-2 max-w-xl text-sm text-slate">An invite is set from a cupping session you convene: its name, time, place and protocol. Open a session from the Feed, then make the card here.</p>
    </div>
  );
  return (
    <div className="space-y-4">
      <Lbl label="SESSION">
        <Sel value={pick} onChange={(e) => setPick(e.target.value)}>
          {rows.map((r) => <option key={r.id} value={r.id}>{r.name}{r.session_at ? ` · ${r.session_at.slice(0, 10)}` : ""}</option>)}
        </Sel>
      </Lbl>
      <Btn accent={accent} solid onClick={() => void make()}>DOWNLOAD INVITE</Btn>
      <Err msg={err} /><Receipt msg={ok} accent={accent} />
    </div>
  );
}

function Provenance({ accent, name }: { accent: string; name: string }) {
  const { mine } = usePatronWorkspace();
  const [pick, setPick] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const list = mine ?? [];
  const d = list.find((c) => c.id === pick) ?? list[0];
  const make = async () => {
    if (!d) return;
    setErr(null); setOk(null);
    try {
      const cs = d.cupping?.state;
      const blob = await renderProvenanceCard({
        patron: name || "a Patron", tier: d.tier, kg: d.kg, delivery: d.delivery === "green" ? "green" : "roasted",
        roaster: d.roaster, farm: d.farm, status: COMMISSION_STATUS_LABEL[d.status] ?? d.status.toUpperCase(),
        protocol: d.protocol?.name ? `${d.protocol.name} · v${d.protocol.version}` : null,
        cupping: cs ? `Round ${cs.round} · ${cs.approved} of ${cs.need} approved${cs.passed ? " · passed" : ""}` : null,
        date: d.createdAt.slice(0, 10), link: `${SITE}/patron`,
      });
      downloadBlob(blob, `auctum-provenance-${d.createdAt.slice(0, 10)}.png`);
      setOk("CARD DOWNLOADED");
    } catch (e) { setErr((e as Error).message); }
  };
  if (mine == null) return <Cap>LOADING YOUR COMMISSIONS…</Cap>;
  if (!list.length) return (
    <div className="border border-[var(--hairline)] p-6">
      <p className="font-display text-xl text-ink">No commissions yet.</p>
      <p className="mt-2 max-w-xl text-sm text-slate">A provenance card is set from a commission's own record: roaster, farm, protocol and cupping as each is recorded. Begin a commission and its card fills in with it.</p>
      <Link to="/app/market?tab=commissions" className="mt-3 inline-block font-mono text-[11px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>OPEN COMMISSIONS →</Link>
    </div>
  );
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate">For you alone: the card downloads to this device and is not posted anywhere. Fields not yet recorded say so.</p>
      <Lbl label="COMMISSION">
        <Sel value={d?.id ?? ""} onChange={(e) => setPick(e.target.value)}>
          {list.map((c) => <option key={c.id} value={c.id}>{c.tier} · {c.kg} kg · {c.createdAt.slice(0, 10)}</option>)}
        </Sel>
      </Lbl>
      {d && (
        <div className="border p-5" style={{ background: PALETTES.patron.ground, color: PALETTES.patron.ink, borderColor: PALETTES.patron.rule }} data-testid="provenance-preview">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: PALETTES.patron.rule }}>PRIVATE COMMISSION · PROVENANCE</p>
          <p className="mt-2 font-display text-2xl italic">Commissioned by {name || "a Patron"}</p>
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.12em]" style={{ color: PALETTES.patron.muted }}>{d.tier} · {d.kg} kg · {d.roaster ?? "Roaster not yet claimed"} · {d.farm ?? "Farm not yet named"}</p>
        </div>
      )}
      <Btn accent={accent} solid onClick={() => void make()}>DOWNLOAD CARD</Btn>
      <Err msg={err} /><Receipt msg={ok} accent={accent} />
    </div>
  );
}

function NameCard({ accent, name }: { accent: string; name: string }) {
  const [shown, setShown] = useState<string | null>(null);
  const [line, setLine] = useState("Patron · AUCTUM Foundry");
  const [ok, setOk] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const value = shown ?? name;
  const make = async () => {
    setErr(null); setOk(null);
    try { downloadBlob(await renderNameCard(value || "Patron", line), "auctum-name-card.png"); setOk("CARD DOWNLOADED"); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Lbl label="NAME AS IT APPEARS"><In value={value} maxLength={48} onChange={(e) => setShown(e.target.value)} placeholder="Your name" /></Lbl>
        <Lbl label="LINE BENEATH"><In value={line} maxLength={48} onChange={(e) => setLine(e.target.value)} placeholder="Patron · AUCTUM Foundry" /></Lbl>
      </div>
      <div className="grid aspect-[7/4] max-w-md place-items-center border text-center" style={{ background: PALETTES.patron.ground, color: PALETTES.patron.ink, borderColor: PALETTES.patron.rule }} data-testid="namecard-preview">
        <div>
          <p className="font-display text-5xl" style={{ color: PALETTES.patron.rule }}>{monogramOf(value || "Patron")}</p>
          <p className="mt-2 font-display text-xl">{value || "Your name"}</p>
          <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: PALETTES.patron.muted }}>{line}</p>
        </div>
      </div>
      <Btn accent={accent} solid onClick={() => void make()}>DOWNLOAD NAME CARD</Btn>
      <Err msg={err} /><Receipt msg={ok} accent={accent} />
    </div>
  );
}
