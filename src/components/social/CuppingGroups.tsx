/**
 * Cupping groups: a certified cupper convenes a table for one lot. Cuppers take seats, score on the
 * SCA form (blind until the convener closes the table), and the panel result posts to the farmer's
 * and roaster's spaces once each accepts the link, and to the lot's public record.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Coffee } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import {
  cuppingAdd, cuppingClose, cuppingCreate, cuppingDecide, cuppingDetail, cuppingJoin, cuppingStart, cuppingSubmit, isCertifiedCupper,
  roasterSearch, searchMembers, type CuppingGroup, type MemberCard,
} from "@/lib/social/api";
import { Avatar, AvatarStack, Pill } from "@/components/social/ui";
import { Btn, Cap, Err } from "@/components/oss/kit";
import { LocationLink } from "@/components/map/Location";
import CuppingScorecardForm from "@/components/social/CuppingScorecardForm";
import { defaultScores, type ScoreState } from "@/lib/social/scorecard";

const STATUS: Record<CuppingGroup["status"], [string, string]> = { open: ["SEATS OPEN", "#3f7d4e"], scoring: ["SCORING", "#c08a2c"], closed: ["CLOSED", "var(--slate)"] };

function ScoreForm({ g, accent, onDone }: { g: CuppingGroup; accent: string; onDone: () => void }) {
  const prev = (g.myScore ?? {}) as Record<string, number | string[] | string>;
  const [s, setS] = useState<ScoreState>(() => defaultScores(prev));
  const [desc, setDesc] = useState(((prev.descriptors as string[]) ?? []).join(", "));
  const [notes, setNotes] = useState(String(prev.notes ?? ""));
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const submit = async () => {
    setErr(null);
    try {
      const r = await cuppingSubmit(g.id, s, desc.split(",").map((x) => x.trim()).filter(Boolean), notes);
      setSaved(r.total);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="mt-3">
      <CuppingScorecardForm scores={s} onChange={setS} descriptors={desc} onDescriptors={setDesc} notes={notes} onNotes={setNotes} accent={accent} lotName={g.lot.name} />
      <div className="mt-2 flex items-center gap-3">
        <Btn solid accent={accent} onClick={() => void submit()}>{g.myScore ? "UPDATE FORM" : "SUBMIT FORM"}</Btn>
        {saved !== null && <span className="font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: accent }}>SAVED · {saved.toFixed(2)}</span>}
      </div>
      <Err msg={err} />
    </div>
  );
}

function AddPerson({ g, accent, onDone }: { g: CuppingGroup; accent: string; onDone: () => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<MemberCard[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => searchMembers(q).then(setHits).catch(() => setHits([])), 200);
    return () => clearTimeout(t);
  }, [q]);
  const visibleHits = q.trim().length < 2 ? [] : hits;
  const add = async (m: MemberCard, role: "cupper" | "observer") => {
    setErr(null);
    try { await cuppingAdd(g.id, m.id!, role); setQ(""); onDone(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <div className="mt-2">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add a cupper or observer by name…" className="w-full border-b border-[var(--hairline)] bg-transparent py-1 text-[14px] text-ink outline-none" />
      <ul className="mt-1 space-y-1">
        {visibleHits.map((m) => (
          <li key={m.id} className="flex items-center gap-2 text-sm text-ink">
            <Avatar who={m} size={22} /> <span className="flex-1">{m.name}</span>
            <Btn accent={accent} onClick={() => void add(m, "cupper")}>CUPPER</Btn>
            <Btn onClick={() => void add(m, "observer")}>OBSERVER</Btn>
          </li>
        ))}
      </ul>
      <Err msg={err} />
    </div>
  );
}

export function CuppingCard({ group, accent, onChange }: { group: CuppingGroup; accent: string; onChange?: () => void }) {
  const { user } = useAuth();
  const [g, setG] = useState(group);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [prevGroup, setPrevGroup] = useState(group);
  if (prevGroup !== group) {
    setPrevGroup(group);
    setG(group);
  }
  const reload = async () => {
    const d = await cuppingDetail(g.id).catch(() => null);
    if (d) setG(d);
    onChange?.();
  };
  const act = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try { await fn(); await reload(); } catch (e) { setErr((e as Error).message); }
  };
  const seats = g.members.filter((m) => m.role !== "observer").length;
  const [statusLabel, statusColor] = STATUS[g.status];
  const isConvener = g.myRole === "convener";
  const canScore = (g.myRole === "convener" || g.myRole === "cupper") && g.status === "scoring";
  const pendingForMe = g.links.filter((l) => l.canDecide && l.status === "pending");

  return (
    <article className="border border-[var(--hairline)] p-3 md:p-4">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full text-left" aria-expanded={open}>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${accent} 14%, transparent)`, color: accent }}><Coffee size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-ink">{g.name}</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
              LOT {g.lot.name}{g.lot.origin ? ` · ${g.lot.origin}` : ""} · CONVENED BY {g.convener?.name}
              {g.sessionAt ? ` · ${new Date(g.sessionAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` : ""}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Pill color={statusColor} pulse={g.status === "scoring"}>{statusLabel}</Pill>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate">{seats}/{g.maxCuppers} CUPPERS</span>
              <AvatarStack people={g.members} />
              {g.result && <span className="font-serif text-xl text-ink">{Number(g.result.mean).toFixed(2)}</span>}
            </div>
          </div>
        </div>
      </button>

      {pendingForMe.map((l) => (
        <div key={l.id} className="mt-3 border-l-2 pl-3" style={{ borderColor: accent }}>
          <p className="text-sm text-ink">Show this panel's result in <b>{l.space.name}</b>? Nothing is posted until you accept.</p>
          <div className="mt-1 flex gap-2"><Btn solid accent={accent} onClick={() => void act(() => cuppingDecide(l.id, true))}>ACCEPT</Btn><Btn onClick={() => void act(() => cuppingDecide(l.id, false))}>DECLINE</Btn></div>
        </div>
      ))}

      {open && (
        <div className="mt-3 space-y-3 border-t border-[var(--hairline)] pt-3">
          {g.location && <p className="text-sm text-ink"><LocationLink focus={{ kind: "q", value: g.location }}>{g.location}</LocationLink></p>}
          {g.notes && <p className="whitespace-pre-wrap text-sm text-ink">{g.notes}</p>}
          <div>
            <Cap>AT THE TABLE</Cap>
            <ul className="mt-1 flex flex-wrap gap-3">
              {g.members.map((m) => (
                <li key={m.id} className="flex items-center gap-1.5 text-sm text-ink">
                  <Avatar who={m} size={24} /> {m.name}
                  <span className="font-mono text-[9px] uppercase text-slate">{m.role}{g.status !== "open" && m.role !== "observer" ? (m.submitted ? " ✓" : " …") : ""}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
            LINKS: {g.links.map((l) => `${l.party} — ${l.space.name} (${l.status})`).join(" · ") || "NONE"}
          </p>
          {g.space && <Link to={`/app/feed?tab=spaces&space=${g.space.slug}`} className="inline-block font-mono text-[10px] uppercase tracking-[0.12em] underline" style={{ color: accent }}>OPEN THE TABLE'S SPACE →</Link>}

          {g.result && (
            <div>
              <Cap>PANEL RESULT</Cap>
              <p className="font-serif text-4xl text-ink">{Number(g.result.mean).toFixed(2)}</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate">MEDIAN {Number(g.result.median).toFixed(2)} · SD {g.result.sd} · {g.result.descriptors.join(" · ")}</p>
              {g.scores && <ul className="mt-1 text-sm text-ink">{g.scores.map((x) => <li key={x.cupper}>{x.cupper}: {Number(x.total).toFixed(2)} {x.descriptors.length ? `— ${x.descriptors.join(", ")}` : ""}</li>)}</ul>}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {user && !g.myRole && g.status !== "closed" && g.iAmCertified && seats < g.maxCuppers && <Btn solid accent={accent} onClick={() => void act(() => cuppingJoin(g.id))}>TAKE A SEAT</Btn>}
            {user && !g.myRole && g.status !== "closed" && !g.iAmCertified && <Cap>SCORING SEATS ARE FOR CERTIFIED CUPPERS — <Link to="/app/learn" className="underline">EARN ONE IN LEARN</Link>.</Cap>}
            {isConvener && g.status === "open" && <Btn solid accent={accent} onClick={() => void act(() => cuppingStart(g.id))}>OPEN SCORING</Btn>}
            {isConvener && g.status === "scoring" && <Btn solid accent={accent} onClick={() => { if (confirm("Close the table and publish the panel result?")) void act(() => cuppingClose(g.id)); }}>CLOSE TABLE & PUBLISH</Btn>}
          </div>
          {isConvener && g.status !== "closed" && <AddPerson g={g} accent={accent} onDone={() => void reload()} />}
          {canScore && <ScoreForm g={g} accent={accent} onDone={() => void reload()} />}
          {g.blind && g.status !== "closed" && <Cap>BLIND TABLE — SCORES STAY PRIVATE UNTIL THE CONVENER CLOSES IT.</Cap>}
        </div>
      )}
      <Err msg={err} />
    </article>
  );
}

export function NewCuppingGroup({ accent, presetLot = null, startOpen = false, onCreated }: { accent: string; presetLot?: string | null; startOpen?: boolean; onCreated: (g: CuppingGroup) => void }) {
  const { user } = useAuth();
  const [certified, setCertified] = useState<boolean | null>(null);
  const [open, setOpen] = useState(startOpen || !!presetLot);
  const [lots, setLots] = useState<{ id: string; name: string; origin: string | null }[]>([]);
  const [f, setF] = useState({ lot: presetLot ?? "", name: "", sessionAt: "", location: "", blind: true, max: 8, notes: "" });
  const [roasterQ, setRoasterQ] = useState("");
  const [roasters, setRoasters] = useState<MemberCard[]>([]);
  const [roaster, setRoaster] = useState<MemberCard | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (user) void isCertifiedCupper(user.id).then(setCertified).catch(() => setCertified(false)); }, [user]);
  // deep links (?cup=<lot id>) open the form pre-tagged with that lot
  const [prevPresetLot, setPrevPresetLot] = useState(presetLot);
  if (prevPresetLot !== presetLot) {
    setPrevPresetLot(presetLot);
    if (presetLot) {
      setOpen(true);
      setF((x) => ({ ...x, lot: presetLot }));
    }
  }
  useEffect(() => {
    if (!open) return;
    void (async () => {
      const { data } = await supabase.from("lots").select("id,name,origin").order("created_at", { ascending: false }).limit(100);
      let list = (data as typeof lots) ?? [];
      // a pre-tagged lot may be older than the newest 100 — fetch it by id and put it first
      if (presetLot && !list.some((l) => l.id === presetLot)) {
        const { data: one } = await supabase.from("lots").select("id,name,origin").eq("id", presetLot).maybeSingle();
        if (one) list = [one as (typeof list)[number], ...list];
      }
      setLots(list);
      if (presetLot) {
        const preset = list.find((l) => l.id === presetLot);
        if (preset) setF((x) => ({ ...x, lot: presetLot, name: x.name || `${preset.name} panel` }));
      }
    })();
  }, [open, presetLot]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => roasterSearch(roasterQ).then(setRoasters).catch(() => setRoasters([])), 200);
    return () => clearTimeout(t);
  }, [roasterQ, open]);
  if (!user || certified === null) return null;
  if (!certified) return <Cap>CERTIFIED CUPPERS CONVENE CUPPING TABLES. <Link to="/app/learn" className="underline">EARN A CUPPER CREDENTIAL IN LEARN →</Link></Cap>;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const g = await cuppingCreate({ lot: f.lot, name: f.name, sessionAt: f.sessionAt ? new Date(f.sessionAt).toISOString() : null, location: f.location, roaster: roaster?.id ?? null, blind: f.blind, max: f.max, notes: f.notes });
      setOpen(false);
      setF({ lot: "", name: "", sessionAt: "", location: "", blind: true, max: 8, notes: "" });
      setRoaster(null);
      onCreated(g);
    } catch (x) {
      setErr((x as Error).message);
    }
  };
  if (!open) return <Btn solid accent={accent} onClick={() => setOpen(true)}>+ CONVENE A CUPPING TABLE</Btn>;
  const field = "w-full border-b border-[var(--hairline)] bg-transparent py-1.5 text-[15px] text-ink outline-none";
  return (
    <form onSubmit={submit} className="space-y-3 border border-[var(--hairline)] p-3 md:p-4">
      <Cap>NEW CUPPING TABLE</Cap>
      <select required aria-label="Lot (batch) to cup" value={f.lot} onChange={(e) => setF({ ...f, lot: e.target.value, name: f.name || `${lots.find((l) => l.id === e.target.value)?.name ?? ""} panel` })} className={field}>
        <option value="">Choose the lot (batch)…</option>
        {lots.map((l) => <option key={l.id} value={l.id}>{l.name}{l.origin ? ` · ${l.origin}` : ""}</option>)}
      </select>
      <input required minLength={3} maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Table name" className={field} />
      <div className="grid gap-3 sm:grid-cols-2">
        <input type="datetime-local" value={f.sessionAt} onChange={(e) => setF({ ...f, sessionAt: e.target.value })} className={field} aria-label="Session time" />
        <input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="Where (lab, city) or online" className={field} />
      </div>
      <div>
        <input value={roaster ? roaster.name : roasterQ} onChange={(e) => { setRoaster(null); setRoasterQ(e.target.value); }} placeholder="Link a roaster (optional)" className={field} />
        {!roaster && roasters.length > 0 && roasterQ && (
          <ul className="mt-1 max-h-40 overflow-y-auto">{roasters.map((r) => <li key={r.id}><button type="button" onClick={() => setRoaster(r)} className="flex items-center gap-2 py-1 text-sm text-ink"><Avatar who={r} size={20} />{r.name}</button></li>)}</ul>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4 font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.blind} onChange={(e) => setF({ ...f, blind: e.target.checked })} /> BLIND (SCORES HIDDEN UNTIL CLOSE)</label>
        <label className="flex items-center gap-1.5">SEATS <input type="number" min={1} max={30} value={f.max} onChange={(e) => setF({ ...f, max: Number(e.target.value) || 8 })} className="w-14 border border-[var(--hairline)] bg-transparent px-1 text-ink" /></label>
      </div>
      <textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} maxLength={2000} placeholder="Roast level, sample prep, what to bring…" className="w-full border border-[var(--hairline)] bg-transparent p-2 text-[14px] text-ink" />
      <p className="text-xs text-slate">The farmer who owns the lot and the roaster you link are asked to accept before the result appears in their spaces.</p>
      <div className="flex gap-2"><Btn type="submit" solid accent={accent}>OPEN THE TABLE</Btn><Btn onClick={() => setOpen(false)}>CANCEL</Btn></div>
      <Err msg={err} />
    </form>
  );
}
