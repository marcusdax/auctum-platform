/**
 * Community Compositions — pooled Flavor Foundry lots in 25 / 50 kg shares (Flavor Foundry Menu Ed. II:
 * "sub-MOQ demand pooled into Community Compositions"). Browse open pools, read the dial profile (read-only
 * dials), join with a kg commitment, or start one from a Foundry profile (Foundry tab → SHARE).
 * Reads public.community_compositions (+ commits); degrades to seed + locally shared pools.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { Dial } from "@/components/foundry/Dial";
import { MenuCards } from "@/components/foundry/MenuCards";
import {
  COMMUNITY_SHARE_KG,
  MODES,
  PROCESS_DIALS,
  SEED_COMPOSITIONS,
  TIERS,
  canCommit,
  defaultValues,
  fillPct,
  formatDial,
  predict,
  sharePrice,
  shareRfqLink,
  topFamilies,
  type Composition,
  type ShareKg,
} from "@/lib/foundry";
import { LS, LS_COMMITS, readLS, readMyCommits, type MyCommit } from "@/lib/community";

const usd = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface Row {
  id: string;
  title: string;
  description: string | null;
  directions: string | null;
  foundry: { dials?: Record<string, number> } | null;
  mode: Composition["mode"];
  tier: Composition["tier"];
  target_kg: number;
  deadline: string | null;
  community_composition_commits?: { quantity_kg: number; buyer_id: string | null }[];
}

function useCompositions() {
  const [list, setList] = useState<Composition[]>(() => [...readLS<Composition>(LS), ...SEED_COMPOSITIONS]);
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("community_compositions")
          .select("id,title,description,directions,foundry,mode,tier,target_kg,deadline,community_composition_commits(quantity_kg,buyer_id)")
          .eq("status", "open")
          .order("created_at", { ascending: false });
        if (off || error || !data?.length) return;
        const remote = (data as Row[]).map<Composition>((r) => {
          const cs = r.community_composition_commits ?? [];
          return {
            id: r.id,
            title: r.title,
            description: r.description ?? "",
            directions: r.directions ?? "",
            dials: { ...defaultValues(), ...(r.foundry?.dials ?? {}) },
            mode: r.mode,
            tier: r.tier,
            targetKg: Number(r.target_kg),
            committedKg: cs.reduce((s, c) => s + Number(c.quantity_kg), 0),
            roasters: new Set(cs.map((c) => c.buyer_id ?? Math.random())).size,
            deadline: r.deadline ?? new Date(Date.now() + 30 * 864e5).toISOString(),
          };
        });
        setList([...readLS<Composition>(LS), ...remote]);
      } catch {
        /* fallback stays */
      }
    })();
    return () => {
      off = true;
    };
  }, []);
  return [list, setList] as const;
}

function JoinPanel({ c, accent, onJoined }: { c: Composition; accent: string; onJoined: (kg: number, share: ShareKg, ok: boolean) => void }) {
  const [share, setShare] = useState<ShareKg>(50);
  const [shares, setShares] = useState(1);
  const [busy, setBusy] = useState(false);
  const chk = canCommit(c, share, shares);
  const perKg = sharePrice(c, share);
  const join = async () => {
    if (!chk.ok) return;
    setBusy(true);
    let ok = false;
    if (!c.localOnly && !c.id.startsWith("cc-")) {
      try {
        const { error } = await supabase.from("community_composition_commits").insert({ composition_id: c.id, buyer_id: null, share_kg: share, shares });
        ok = !error;
      } catch {
        ok = false;
      }
    }
    const mine: MyCommit = { compositionId: c.id, title: c.title, kg: chk.kg, share, perKg, at: new Date().toISOString(), localOnly: !ok };
    localStorage.setItem(LS_COMMITS, JSON.stringify([mine, ...readMyCommits()]));
    setBusy(false);
    onJoined(chk.kg, share, ok);
  };
  return (
    <fieldset className="mt-4 border-t border-[var(--hairline)] pt-4">
      <legend className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">JOIN WITH A KG COMMITMENT</legend>
      <div className="mt-2 flex flex-wrap items-end gap-4">
        <div role="radiogroup" aria-label="Share size" className="flex gap-2">
          {COMMUNITY_SHARE_KG.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={share === k}
              onClick={() => setShare(k)}
              className="border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em]"
              style={{ borderColor: share === k ? accent : "var(--hairline)", color: share === k ? accent : "var(--ink)" }}
            >
              {k} KG · {usd(sharePrice(c, k))}/KG
            </button>
          ))}
        </div>
        <label className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
          SHARES
          <input
            type="number"
            min={1}
            max={Math.max(1, Math.floor(chk.remaining / share))}
            value={shares}
            onChange={(e) => setShares(Math.max(1, Number(e.target.value) || 1))}
            className="ml-2 w-16 border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 text-ink"
          />
        </label>
      </div>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
        {chk.kg} KG × {usd(perKg)} = {usd(chk.kg * perKg)} · {chk.remaining} KG LEFT IN THE POOL
      </p>
      {!chk.ok && <p className="mt-1 text-xs text-oxblood">That commitment is larger than what's left in the pool.</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={!chk.ok || busy}
          onClick={join}
          className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] disabled:opacity-50"
          style={{ borderColor: accent, background: accent, color: "var(--parchment)" }}
        >
          {busy ? "COMMITTING…" : `COMMIT ${chk.kg} KG`}
        </button>
        <Link to={shareRfqLink(c, chk.kg)} className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ borderColor: accent, color: accent }}>
          SEND TO ORDER PIPELINE →
        </Link>
      </div>
    </fieldset>
  );
}

function CompositionCard({ c, accent, onJoined }: { c: Composition; accent: string; onJoined: (id: string, kg: number, msg: string) => void }) {
  const [open, setOpen] = useState(false);
  const p = predict(c.dials);
  const pct = fillPct(c);
  const [now] = useState(() => Date.now());
  const days = Math.max(0, Math.ceil((new Date(c.deadline).getTime() - now) / 864e5));
  return (
    <article className="border border-[var(--hairline)] bg-[var(--parchment)] p-5" aria-labelledby={`cc-${c.id}`}>
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        {c.example ? "EXAMPLE POOL — ILLUSTRATIVE, NOT A LIVE LOT" : "COMMUNITY COMPOSITION"} · {c.tier} · {MODES.find((m) => m.key === c.mode)?.label.toUpperCase()} MODE{c.localOnly ? " · DRAFT (THIS DEVICE)" : ""}
      </p>
      <h3 id={`cc-${c.id}`} className="mt-1 font-display text-2xl leading-tight text-ink">{c.title}</h3>
      <p className="mt-2 text-sm text-ink">{c.description}</p>
      <p className="mt-2 text-xs text-slate"><span className="font-mono uppercase tracking-[0.12em]">Directions — </span>{c.directions}</p>

      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {PROCESS_DIALS.slice(0, open ? PROCESS_DIALS.length : 5).map((d) => (
          <Dial key={d.key} def={d} value={c.dials[d.key] ?? d.default} readOnly edited={(c.dials[d.key] ?? d.default) !== d.default} accent={accent} />
        ))}
      </div>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>
        {open ? "HIDE PROFILE" : `ALL ${PROCESS_DIALS.length} DIALS${c.example ? "" : " + JOIN"}`}
      </button>
      <p className="sr-only">{PROCESS_DIALS.map((d) => `${d.label} ${formatDial(d, c.dials[d.key] ?? d.default)}`).join("; ")}</p>

      <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
        PREDICTED {topFamilies(p).map((f) => f.name).join(" · ")} · BAND {p.band[0]}–{p.band[1]}
      </p>

      <div className="mt-4" role="progressbar" aria-label={`${c.title} filled`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className="h-2.5 w-full bg-[var(--parchment-deep)]">
          <div className="h-full bg-[var(--sage)] transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <p className="mt-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
        {c.example ? `${c.targetKg.toLocaleString()} KG TARGET · EXAMPLE ONLY` : `${c.committedKg.toLocaleString()}/${c.targetKg.toLocaleString()} KG FILLED (${pct}%) · ${c.roasters} ROASTERS · CLOSES IN ${days} DAYS`}
      </p>

      <table className="mt-3 w-full border-y border-[var(--hairline)]">
        <tbody>
          {COMMUNITY_SHARE_KG.map((k) => (
            <tr key={k} className="border-b border-dotted border-[var(--hairline)] last:border-b-0">
              <td className="py-1.5 font-mono text-[11px] text-slate">{k} KG SHARE</td>
              <td className="py-1.5 text-right font-mono text-[11px] font-semibold text-ink">{usd(sharePrice(c, k))}/KG · {usd(k * sharePrice(c, k))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-slate">Pools to the {c.tier} minimum ({TIERS[c.tier].minimum}). Scenario pricing; binding price is confirmed when the pool fills.</p>

      {c.example && <p className="mt-2 text-[11px] text-slate">Shows how a pool card works. It takes no commitments; real pools appear here when a roaster shares one from Flavor Foundry.</p>}
      {open && !c.example && <JoinPanel c={c} accent={accent} onJoined={(kg, share, ok) => onJoined(c.id, kg, `${kg} KG (${share} KG SHARES) COMMITTED${ok ? " ✓" : " — HELD ON THIS DEVICE UNTIL THE MIGRATION IS APPLIED"}`)} />}
    </article>
  );
}

export function CommunityCompositions({ accent = "var(--c-roaster)" }: { accent?: string }) {
  const [list, setList] = useCompositions();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div>
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
        BELOW THE MINIMUM? POOL IT — {COMMUNITY_SHARE_KG.join(" OR ")} KG SHARES OF ONE AUTHORED, ENGINEERED LOT.
      </p>
      <p className="mt-2 max-w-3xl text-sm text-ink">
        Each composition is a Flavor Foundry profile opened for crowd-pooling. Read the dials, pick a 25 or 50 kg share, and commit. When the pool reaches its
        tier minimum the lot executes at origin; every share is verified, shipped and invoiced on its own.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link to="/app/biz?tier=roaster&tool=recipe-versioning&tab=flavor-foundry" className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ borderColor: accent, color: accent }}>
          START ONE FROM A FOUNDRY PROFILE →
        </Link>
      </div>
      {msg && <p role="status" className="mt-3 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--status-verified)]">{msg}</p>}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {list.map((c) => (
          <CompositionCard
            key={c.id}
            c={c}
            accent={accent}
            onJoined={(id, kg, m) => {
              setList((l) => l.map((x) => (x.id === id ? { ...x, committedKg: x.committedKg + kg, roasters: x.roasters + 1 } : x)));
              setMsg(m);
            }}
          />
        ))}
      </div>
      <MenuCards accent={accent} />
    </div>
  );
}

/** Order Pipeline → COMMUNITY SHARES: the roaster's commitments, each with an RFQ hand-off. */
export function CommunityShares() {
  const [mine] = useState<MyCommit[]>(() => readMyCommits());
  if (!mine.length)
    return (
      <p className="text-sm text-slate">
        No community shares yet. <Link className="underline" to="/app/market?tab=community">Browse Community Compositions in Market →</Link>
      </p>
    );
  return (
    <table className="w-full border-y border-[var(--hairline)] font-mono text-[11px]">
      <thead>
        <tr className="text-left uppercase tracking-[0.12em] text-slate">
          <th className="py-1.5">Composition</th><th>KG</th><th>Per kg</th><th>Total</th><th>Status</th>
        </tr>
      </thead>
      <tbody>
        {mine.map((m, i) => (
          <tr key={i} className="border-t border-dotted border-[var(--hairline)] text-ink">
            <td className="py-1.5">{m.title}</td><td>{m.kg}</td><td>{usd(m.perKg)}</td><td>{usd(m.kg * m.perKg)}</td>
            <td>{m.localOnly ? "THIS DEVICE" : "POOLING"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
