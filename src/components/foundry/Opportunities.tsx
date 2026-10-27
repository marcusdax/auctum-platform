/**
 * Flavor Foundry Phase 9 — Market › OPPORTUNITIES. A roaster posts an open lot; farmers see the queue their level allows and apply;
 * the roaster selects one applicant and an ordinary lot request is created, so the existing lifecycle takes over.
 * No paid boosts and no ranking: newest first, applicants in the order they applied, a level is a filter and never a score.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FeeDisclosure } from "@/components/foundry/LotRequests";
import { LevelBadge } from "@/components/foundry/Ladder";
import Paywall from "@/components/billing/Paywall";
import { Field, FormError, SelectInput, TextInput } from "@/components/primitives/biztools";
import { useProtocolData } from "@/components/foundry/protocolData";
import { useAuth } from "@/lib/auth";
import { freeKg, weekLabel } from "@/lib/labSlots";
import { useLabSlots } from "@/lib/labSlotsData";
import { LEVEL_LABEL } from "@/lib/ladder";
import { FLOOR_PER_KG_USD, lotTier, MOQ_KG, ospRefusal } from "@/lib/lotRequests";
import { FEATURE_DE_NOVO, openRequestPlanRefusal } from "@/lib/relationships";
import {
  APPLICATION_LABEL, DEFAULT_DAYS, FEE_NOTE, MAX_DAYS, MESSAGE_MAX, MIN_LEVEL_LABEL, NOTE_MAX, daysLeft, floorLevel, minLevelChoices, postRefusal, type MinLevel,
} from "@/lib/opportunities";
import {
  applyToOpportunity, closeOpportunity, postOpportunity, selectApplicant, useOpportunityBoard, withdrawApplication,
  type FarmerBoard, type FarmerOpportunity, type RoasterBoard, type RoasterOpportunity,
} from "@/lib/opportunitiesData";

const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";
const btn = `border px-3 py-1.5 ${mono} font-medium disabled:opacity-40`;
const today = () => new Date().toISOString().slice(0, 10);

function useRun(onDone: () => void) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    setBusy(true);
    try {
      await fn();
      onDone();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { err, setErr, busy, run };
}

/* ------------------------------------------------------------------ farmer */

function OpportunityCard({ o, accent, onChange }: { o: FarmerOpportunity; accent: string; onChange: () => void }) {
  const { slots } = useLabSlots();
  const [slot, setSlot] = useState("");
  const [message, setMessage] = useState("");
  const { err, busy, run } = useRun(onChange);
  const open = useMemo(() => slots.filter((s) => s.status === "open" && s.ends_on >= today() && freeKg(s) >= o.kg), [slots, o.kg]);
  const left = daysLeft(o.closesAt);
  return (
    <li className="border border-[var(--hairline)] p-3" data-testid="opportunity-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-lg text-ink">{o.roaster}</h4>
        <span className={`${mono} text-slate`}>{o.tier} · {o.kg} KG · {MIN_LEVEL_LABEL[o.minLevel]} · {left} {left === 1 ? "DAY" : "DAYS"} LEFT</span>
      </div>
      <p className="mt-1 text-sm text-slate">Target: {o.roastTarget}</p>
      {o.note && <p className="mt-1 text-sm italic text-ink">“{o.note}”</p>}
      <div className="mt-3"><FeeDisclosure tier={o.tier} kg={o.kg} ospPerKg={o.ospPerKg} /></div>
      {o.application && o.application.status !== "withdrawn" ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className={`${mono} text-slate`} data-testid="application-state">{APPLICATION_LABEL[o.application.status]}</span>
          {o.application.status === "applied" && (
            <button type="button" disabled={busy} className={btn} style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }} onClick={() => void run(() => withdrawApplication(o.application!.id))}>WITHDRAW</button>
          )}
        </div>
      ) : !o.canApply ? (
        <p className={`mt-3 border border-dashed border-[var(--hairline)] p-2 ${mono} text-slate`} data-testid="apply-blocked">{o.reason}</p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <SelectInput value={slot} onChange={(e) => setSlot(e.target.value)} aria-label="Preferred lab window" className="max-w-[260px]">
            <option value="">{open.length ? "Preferred window (optional)…" : "No window fits yet (optional)"}</option>
            {open.map((s) => (
              <option key={s.id} value={s.id}>{`${weekLabel(s.starts_on)} · ${freeKg(s)} kg free`}</option>
            ))}
          </SelectInput>
          <TextInput value={message} onChange={(e) => setMessage(e.target.value)} maxLength={MESSAGE_MAX} placeholder="A line about your lot or process" className="max-w-[300px]" aria-label="Message to the roaster" />
          <button type="button" disabled={busy} className={btn} style={{ borderColor: accent, color: accent }} onClick={() => void run(() => applyToOpportunity(o.id, slot || null, message))}>APPLY →</button>
        </div>
      )}
      <div className="mt-2"><FormError msg={err} /></div>
    </li>
  );
}

function FarmerBoardView({ board, accent, onChange }: { board: FarmerBoard; accent: string; onChange: () => void }) {
  const lockedTotal = board.locked.qualified + board.locked.proven + board.locked.partner;
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className={`${mono} text-slate`}>SHOWING WHAT YOUR LEVEL ALLOWS</span>
        <LevelBadge level={board.level} accent={accent} />
      </div>
      {board.open.length === 0 ? (
        <p className={`mt-3 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`} data-testid="opportunities-empty">NO OPEN OPPORTUNITY MATCHES YOUR LEVEL RIGHT NOW</p>
      ) : (
        <ul className="mt-3 space-y-3" aria-label="Open opportunities">
          {board.open.map((o) => <OpportunityCard key={o.id} o={o} accent={accent} onChange={onChange} />)}
        </ul>
      )}
      {lockedTotal > 0 && (
        <p className={`mt-3 ${mono} text-slate`} data-testid="opportunities-locked">
          {lockedTotal} MORE {lockedTotal === 1 ? "NEEDS" : "NEED"} A HIGHER LEVEL
          {(["qualified", "proven", "partner"] as MinLevel[]).filter((k) => board.locked[k] > 0).map((k) => ` · ${board.locked[k]} ${LEVEL_LABEL[k]}`)}
          {" · "}<Link to="/app/market?tab=requests" className="underline" style={{ color: accent }}>SEE HOW TO LEVEL UP →</Link>
        </p>
      )}
      {board.mine.length > 0 && (
        <section className="mt-8" aria-label="My applications">
          <h3 className="font-display text-2xl text-ink">My applications</h3>
          <ul className="mt-3 space-y-2">
            {board.mine.map((a) => (
              <li key={a.id} className="border border-[var(--hairline)] p-3" data-testid="my-application">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-display text-lg text-ink">{a.roaster} · {a.tier} · {a.kg} kg</span>
                  <span className={`${mono} text-slate`}>{APPLICATION_LABEL[a.status]}</span>
                </div>
                {a.status === "selected" && (
                  <p className={`mt-1 ${mono} text-slate`}>
                    <Link to="/app/market?tab=requests" className="underline" style={{ color: accent }}>OPEN LOT REQUESTS TO ACCEPT AND BOOK A SLOT →</Link>
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ roaster */

function PostForm({ accent, maxOpen, openCount, onDone }: { accent: string; maxOpen: number; openCount: number; onDone: () => void }) {
  const { can } = useAuth();
  const { protocols, pversions } = useProtocolData();
  const [pv, setPv] = useState("");
  const [kg, setKg] = useState("");
  const [osp, setOsp] = useState("");
  const [target, setTarget] = useState("");
  const [min, setMin] = useState<MinLevel | "">("");
  const [days, setDays] = useState(String(DEFAULT_DAYS));
  const [note, setNote] = useState("");
  const [ok, setOk] = useState<string | null>(null);
  const { err, setErr, busy, run } = useRun(onDone);
  const options = useMemo(
    () => pversions.filter((v) => !v.localOnly).map((v) => ({ v, name: protocols.find((p) => p.id === v.protocol_id)?.name ?? "Protocol" })),
    [pversions, protocols],
  );
  const chosen = options.find((o) => o.v.id === pv);
  const tier = lotTier(chosen?.v.tier);
  const choices = minLevelChoices(tier);
  const minLevel = (min && choices.includes(min) ? min : floorLevel(tier)) as MinLevel;
  const deNovoLocked = tier === "DE NOVO" && !can(FEATURE_DE_NOVO);
  const full = openCount >= maxOpen;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setOk(null);
    const refusal = postRefusal({ protocolVersionId: pv || null, tier, kg: Number(kg), roastTarget: target, minLevel, days: Number(days) });
    if (refusal) return setErr(refusal);
    const ospIssue = ospRefusal(Number(osp));
    if (ospIssue) return setErr(ospIssue);
    const planGate = openRequestPlanRefusal(tier, can);
    if (planGate) return setErr(planGate);
    if (full) return setErr(`You have ${maxOpen} open opportunities. Close or fill one before posting another.`);
    void run(async () => {
      await postOpportunity({ protocolVersion: pv, kg: Number(kg), roastTarget: target.trim(), ospPerKg: Number(osp), minLevel, days: Number(days), note: note.trim() });
      setOk("Posted. Farmers at that level and above can see it and apply.");
      setPv(""); setKg(""); setOsp(""); setTarget(""); setMin(""); setNote("");
    });
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border border-[var(--hairline)] p-4" aria-label="Post an opportunity">
      <p className={`${mono} text-slate`}>POST AN OPEN OPPORTUNITY · ONE PROTOCOL VERSION · {openCount} OF {maxOpen} OPEN</p>
      {options.length === 0 ? (
        <p className="text-sm text-slate">
          You need a saved protocol version first. Save one on the <Link to="/app/biz?tier=roaster&tool=recipe-versioning&tab=flavor-foundry" className="underline" style={{ color: accent }}>Flavor Foundry Process tab</Link>.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Protocol version">
            <SelectInput value={pv} onChange={(e) => setPv(e.target.value)} aria-label="Protocol version">
              <option value="">Choose…</option>
              {options.map(({ v, name }) => <option key={v.id} value={v.id}>{`${name} · v${v.version} · ${lotTier(v.tier)}`}</option>)}
            </SelectInput>
          </Field>
          <Field label="Who may apply">
            <SelectInput value={minLevel} onChange={(e) => setMin(e.target.value as MinLevel)} aria-label="Minimum level">
              {choices.map((m) => <option key={m} value={m}>{MIN_LEVEL_LABEL[m]}</option>)}
            </SelectInput>
          </Field>
          <Field label={`Kilograms (minimum ${MOQ_KG[tier]} for ${tier})`}>
            <TextInput inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder={String(MOQ_KG[tier])} aria-label="Kilograms" />
          </Field>
          <Field label={`Farmer OSP, $/kg (floor $${FLOOR_PER_KG_USD.toFixed(2)})`}>
            <TextInput inputMode="decimal" value={osp} onChange={(e) => setOsp(e.target.value)} placeholder="8.00" aria-label="Farmer OSP per kg" />
          </Field>
          <Field label={`Open for (days, up to ${MAX_DAYS})`}>
            <TextInput inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} aria-label="Days open" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Roast target">
              <TextInput value={target} onChange={(e) => setTarget(e.target.value)} maxLength={500} placeholder="Light, floral, tea-like, for filter" aria-label="Roast target" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Note to farmers (optional)">
              <TextInput value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} placeholder="Anything a farmer should know" aria-label="Note to farmers" />
            </Field>
          </div>
        </div>
      )}
      {options.length > 0 && <FeeDisclosure tier={tier} kg={Number(kg) || 0} ospPerKg={osp ? Number(osp) : null} />}
      {deNovoLocked && <Paywall feature={FEATURE_DE_NOVO} tier="roaster" title="De Novo lots" accent={accent} />}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || options.length === 0 || deNovoLocked || full} className={btn} style={{ borderColor: accent, color: accent }}>{busy ? "POSTING…" : "POST OPPORTUNITY →"}</button>
        <FormError msg={err} />
        {ok && <p className={`${mono} text-slate`} role="status">{ok}</p>}
      </div>
    </form>
  );
}

function RoasterItem({ o, accent, onChange }: { o: RoasterOpportunity; accent: string; onChange: () => void }) {
  const { err, busy, run } = useRun(onChange);
  const live = o.status === "open";
  return (
    <li className="border border-[var(--hairline)] p-3" data-testid="my-opportunity">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-lg text-ink">{o.protocol ?? "Protocol"} · {o.kg} kg</h4>
        <span className={`${mono} text-slate`}>{o.tier} · {MIN_LEVEL_LABEL[o.minLevel]} · {o.status.toUpperCase()}{live ? ` · ${daysLeft(o.closesAt)} DAYS LEFT` : ""}</span>
      </div>
      <p className="mt-1 text-sm text-slate">Target: {o.roastTarget}</p>
      {o.applicants.length === 0 ? (
        <p className={`mt-2 ${mono} text-slate`}>NO APPLICANTS YET</p>
      ) : (
        <ul className="mt-2 space-y-2" aria-label="Applicants, in the order they applied">
          {o.applicants.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border border-dashed border-[var(--hairline)] p-2" data-testid="applicant">
              <span className="flex flex-wrap items-center gap-2">
                <strong className="text-ink">{a.farmer}</strong>
                <LevelBadge level={a.level} accent={accent} cleanLots={a.cleanLots} />
                {a.slot && <span className={`${mono} text-slate`}>WINDOW {weekLabel(a.slot.starts_on)}</span>}
                {a.status !== "applied" && <span className={`${mono} text-slate`}>{a.status.toUpperCase()}</span>}
              </span>
              {a.message && <span className="basis-full text-sm italic text-ink">“{a.message}”</span>}
              {live && a.status === "applied" && (
                <button type="button" disabled={busy} className={btn} style={{ borderColor: accent, color: accent }} onClick={() => void run(() => selectApplicant(a.id))}>SELECT THIS FARMER →</button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {live && <button type="button" disabled={busy} className={btn} style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }} onClick={() => void run(() => closeOpportunity(o.id))}>CLOSE</button>}
        {o.status === "filled" && <Link to="/app/market?tab=requests" className={`${mono} underline`} style={{ color: accent }}>THE LOT IS IN LOT REQUESTS →</Link>}
      </div>
      <div className="mt-2"><FormError msg={err} /></div>
    </li>
  );
}

function RoasterBoardView({ board, accent, onChange }: { board: RoasterBoard; accent: string; onChange: () => void }) {
  const openCount = board.items.filter((i) => i.status === "open").length;
  return (
    <>
      <PostForm accent={accent} maxOpen={board.maxOpen} openCount={openCount} onDone={onChange} />
      <section className="mt-8" aria-label="My opportunities">
        <h3 className="font-display text-2xl text-ink">My opportunities</h3>
        {board.items.length === 0 ? (
          <p className={`mt-3 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`} data-testid="opportunities-empty">YOU HAVE NOT POSTED ONE YET</p>
        ) : (
          <ul className="mt-3 space-y-3">{board.items.map((o) => <RoasterItem key={o.id} o={o} accent={accent} onChange={onChange} />)}</ul>
        )}
      </section>
    </>
  );
}

/** Market › OPPORTUNITIES. */
export default function OpportunityBoard({ accent }: { accent: string }) {
  const { board, error, reload } = useOpportunityBoard();
  return (
    <section aria-label="Opportunity board">
      <h2 className="font-display text-3xl text-ink">Opportunity board</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate">
        A roaster posts an open lot. Farmers whose level allows it apply, and the roaster picks one. The pick becomes an ordinary lot request: the farmer accepts into a Fermentation Lab slot and the lot runs
        the usual way, with the same independent cupping gate. {FEE_NOTE}
      </p>
      <FormError msg={error} />
      {board === null && <p className={`mt-3 ${mono} text-slate`}>LOADING…</p>}
      {board?.role === "farmer" && <FarmerBoardView board={board} accent={accent} onChange={reload} />}
      {board?.role === "roaster" && <RoasterBoardView board={board} accent={accent} onChange={reload} />}
      {board && board.role === null && !error && <p className={`mt-3 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`}>THE OPPORTUNITY BOARD IS FOR FARMERS AND ROASTERS</p>}
    </section>
  );
}
