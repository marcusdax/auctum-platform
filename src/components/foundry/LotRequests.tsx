/**
 * Flavor Foundry Phase 3 — Market › LOT REQUESTS. A roaster asks one farmer to ferment a lot to a protocol version;
 * the farmer accepts into a Fermentation Lab slot; the lot runs scheduled → fermenting → qc_cupping (an independent,
 * credentialed cupper records the result) → shipped → delivered → feedback. Every stage is a ledger leaf.
 * No money moves in this phase: fees are shown, never charged (escrow is Phase 5).
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FundingPanel } from "@/components/foundry/LotFunding";
import { PayoutPlanPanel } from "@/components/foundry/PayeeSetup";
import { useAuth } from "@/lib/auth";
import Paywall from "@/components/billing/Paywall";
import { DirectRequestForm, VerifiedBadge } from "@/components/foundry/Relationships";
import { LadderCard, LevelBadge } from "@/components/foundry/Ladder";
import { qcRefusal } from "@/lib/ladder";
import { FEATURE_DE_NOVO, openRequestPlanRefusal } from "@/lib/relationships";
import { Field, FormError, SelectInput, TextInput } from "@/components/primitives/biztools";
import { useProtocolData } from "@/components/foundry/protocolData";
import { useLabSlots } from "@/lib/labSlotsData";
import { freeKg, weekLabel } from "@/lib/labSlots";
import {
  advanceButtonVisible,
  DESIGN_FEE_CREDITABLE_PCT, DESIGN_FEE_USD, ESCROW_FEE_PCT, FLOOR_PER_KG_USD,
  LOT_STAGES, MOQ_KG, PASS_SCORE, STAGE_LABEL, cupperFee, independenceRefusal, isClosed, lotRequestQuote, lotTier, moveRefusal, nextAction, ospRefusal, requestRefusal, requiredCredential, slotRefusal, stageIndex,
  type AnyStage, type LotTier,
} from "@/lib/lotRequests";
import {
  acceptLot, advanceRequest, closeRequest, recordCupping, requestLot, sendFeedback, useLotRequests, type BoardLot, type CuppingQueueRow, type FarmerOption,
} from "@/lib/lotRequestsData";

const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";
const btn = `border px-3 py-1.5 ${mono} font-medium disabled:opacity-40`;
const today = () => new Date().toISOString().slice(0, 10);

/**
 * The upfront quote shown to the roaster when asking (once they enter the OSP) and to the farmer before accepting:
 * Farmer OSP, the Design & Protocol Fee, the Independent Cupper Fee and the Ledger & Escrow Fee. No money moves in
 * this phase — the quote is shown, never charged (escrow is Phase 5).
 */
export function FeeDisclosure({ tier, kg, ospPerKg }: { tier: LotTier; kg: number; ospPerKg: number | null }) {
  const f = cupperFee(tier);
  const q = ospPerKg && ospPerKg > 0 && kg > 0 ? lotRequestQuote(tier, kg, ospPerKg) : null;
  return (
    <div className="border border-dashed border-[var(--hairline)] p-3" data-testid="fee-disclosure">
      <p className={`${mono} text-slate`}>UPFRONT QUOTE · FUNDING IS COMING SOON, SO NOTHING IS CHARGED TODAY</p>
      <ul className="mt-2 space-y-1 text-sm text-ink">
        <li>
          Farmer OSP (Original Sourced Price): {q ? <strong>${q.ospTotal.toFixed(2)}</strong> : "enter the OSP below to see the quote"}
          {q && ` (${kg} kg × $${ospPerKg!.toFixed(2)}/kg)`} — paid to the farmer first, in full, never gated.
        </li>
        <li>
          Design & Protocol Fee: <strong>${DESIGN_FEE_USD.toFixed(2)}</strong> flat, {DESIGN_FEE_CREDITABLE_PCT}% of it (${(DESIGN_FEE_USD * DESIGN_FEE_CREDITABLE_PCT / 100).toFixed(2)}) later creditable against the lot.
        </li>
        <li>
          Independent Cupper Fee: <strong>${f.total}</strong> for {tier === "DE NOVO" ? "a three-seat panel" : "one independent Tier 2 cupper"}, paid by the roaster. AUCTUM keeps{" "}
          <strong>{f.platformPct}%</strong> (${f.platform}) for scheduling and the record; the cupper receives ${f.cupper}.
        </li>
        <li>Ledger & Escrow Fee: <strong>{ESCROW_FEE_PCT}%</strong> of the OSP{q && ` = $${q.escrowFee.toFixed(2)}`}.</li>
      </ul>
      {q && (
        <p className={`mt-2 ${mono} text-ink`} data-testid="fee-disclosure-total">
          TOTAL UPFRONT QUOTE · ${q.totalUpfrontQuote.toFixed(2)} — AUCTUM COLLECTS ${q.auctumCollectsUpfront.toFixed(2)} UPFRONT · FARMER RECEIVES ${q.farmerReceives.toFixed(2)}
        </p>
      )}
      {ospPerKg != null && ospPerKg > 0 && ospRefusal(ospPerKg) && (
        <p className={`mt-1 ${mono} text-oxblood`}>{ospRefusal(ospPerKg)!.toUpperCase()} (FLOOR ${FLOOR_PER_KG_USD.toFixed(2)}/KG)</p>
      )}
    </div>
  );
}

export function LotStrip({ stage, accent }: { stage: AnyStage; accent: string }) {
  const closed = isClosed(stage);
  const at = closed ? -1 : stageIndex(stage);
  return (
    <div>
      <ol className="mt-2 grid grid-cols-8 gap-px border border-[var(--hairline)] bg-[var(--hairline)]" aria-label="Lot request stages">
        {LOT_STAGES.map((s, i) => (
          <li
            key={s}
            className="bg-[var(--parchment)] px-1 py-1.5 text-center font-mono text-[8px] uppercase leading-tight tracking-[0.08em]"
            style={{ color: closed ? "var(--slate)" : i <= at ? accent : "var(--slate)", fontWeight: i === at ? 600 : 400, boxShadow: i === at ? `inset 0 -2px 0 ${accent}` : undefined }}
            aria-current={i === at ? "step" : undefined}
          >
            {STAGE_LABEL[s]}
          </li>
        ))}
      </ol>
      {closed && <p className={`mt-1 ${mono} text-oxblood`}>REQUEST {STAGE_LABEL[stage]} — NO SLOT WAS BOOKED</p>}
    </div>
  );
}

function RequestForm({ accent, farmers, onDone }: { accent: string; farmers: FarmerOption[]; onDone: () => void }) {
  const { can } = useAuth();
  const { protocols, pversions } = useProtocolData();
  const [pv, setPv] = useState("");
  const [farmer, setFarmer] = useState("");
  const [slot, setSlot] = useState("");
  const [kg, setKg] = useState("");
  const [osp, setOsp] = useState("");
  const [target, setTarget] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const options = useMemo(
    () => pversions.filter((v) => !v.localOnly).map((v) => ({ v, name: protocols.find((p) => p.id === v.protocol_id)?.name ?? "Protocol" })),
    [pversions, protocols],
  );
  const chosen = options.find((o) => o.v.id === pv);
  const tier = lotTier(chosen?.v.tier);
  const f = farmers.find((x) => x.id === farmer);
  const deNovoLocked = tier === "DE NOVO" && !can(FEATURE_DE_NOVO);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setOk(null);
    const refusal = requestRefusal({ kg: Number(kg), tier, roastTarget: target, farmerId: farmer || null, protocolVersionId: pv || null });
    if (refusal) return setErr(refusal);
    const ospIssue = ospRefusal(Number(osp));
    if (ospIssue) return setErr(ospIssue);
    const planGate = openRequestPlanRefusal(tier, can);
    if (planGate) return setErr(planGate);
    setBusy(true);
    try {
      await requestLot({ farmer, protocolVersion: pv, kg: Number(kg), roastTarget: target.trim(), ospPerKg: Number(osp), slot: slot || null });
      setOk("Lot request sent. The farmer sees the full upfront quote before accepting.");
      setPv("");
      setFarmer("");
      setSlot("");
      setKg("");
      setOsp("");
      setTarget("");
      onDone();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border border-[var(--hairline)] p-4" aria-label="Commission a Foundry lot">
      <p className={`${mono} text-slate`}>COMMISSION A FOUNDRY LOT · ONE FARMER, ONE PROTOCOL VERSION</p>
      {options.length === 0 ? (
        <p className="text-sm text-slate">
          You need a saved protocol version first. Save one on the <Link to="/app/biz?tier=roaster&tool=recipe-versioning&tab=flavor-foundry" className="underline" style={{ color: accent }}>Flavor Foundry Process tab</Link>.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Protocol version">
            <SelectInput value={pv} onChange={(e) => setPv(e.target.value)} aria-label="Protocol version">
              <option value="">Choose…</option>
              {options.map(({ v, name }) => (
                <option key={v.id} value={v.id}>{`${name} · v${v.version} · ${lotTier(v.tier)}`}</option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Farmer (with open lab capacity)">
            <SelectInput value={farmer} onChange={(e) => { setFarmer(e.target.value); setSlot(""); }} aria-label="Farmer">
              <option value="">{farmers.length ? "Choose…" : "No farmer has open capacity yet"}</option>
              {farmers.map((x) => (
                <option key={x.id} value={x.id}>{x.level ? `${x.name} · ${x.level.toUpperCase()}` : x.name}</option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Preferred window (optional)">
            <SelectInput value={slot} onChange={(e) => setSlot(e.target.value)} disabled={!f} aria-label="Preferred window">
              <option value="">No preference</option>
              {f?.slots.map((s) => (
                <option key={s.id} value={s.id}>{`${weekLabel(s.starts_on)} · ${s.free_kg} kg free`}</option>
              ))}
            </SelectInput>
          </Field>
          <Field label={`Kilograms (minimum ${MOQ_KG[tier]} for ${tier})`}>
            <TextInput inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder={String(MOQ_KG[tier])} aria-label="Kilograms" />
          </Field>
          <Field label={`Farmer OSP, $/kg (floor $${FLOOR_PER_KG_USD.toFixed(2)})`}>
            <TextInput inputMode="decimal" value={osp} onChange={(e) => setOsp(e.target.value)} placeholder="8.00" aria-label="Farmer OSP per kg" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Roast target">
              <TextInput value={target} onChange={(e) => setTarget(e.target.value)} maxLength={500} placeholder="Light, floral, tea-like, for filter" aria-label="Roast target" />
            </Field>
          </div>
        </div>
      )}
      {options.length > 0 && <FeeDisclosure tier={tier} kg={Number(kg) || 0} ospPerKg={osp ? Number(osp) : null} />}
      {deNovoLocked && <Paywall feature={FEATURE_DE_NOVO} tier="roaster" title="De Novo lots" accent={accent} />}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || options.length === 0 || deNovoLocked} className={btn} style={{ borderColor: accent, color: accent }}>
          {busy ? "SENDING…" : "SEND REQUEST →"}
        </button>
        <FormError msg={err} />
        {ok && <p className={`${mono} text-slate`} role="status">{ok}</p>}
      </div>
    </form>
  );
}

function LotCard({ lot, accent, onChange }: { lot: BoardLot; accent: string; onChange: () => void }) {
  const { slots } = useLabSlots();
  const [slot, setSlot] = useState("");
  const [score, setScore] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const actions = nextAction(lot.stage, lot.role);
  const open = useMemo(() => slots.filter((s) => s.status === "open" && s.ends_on >= today() && freeKg(s) >= lot.kg), [slots, lot.kg]);

  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    setBusy(true);
    try {
      await fn();
      onChange();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const advance = (to: AnyStage) => {
    if (to === "qc_cupping") {
      const qcStop = qcRefusal(lot.qc);
      if (qcStop) return setErr(qcStop);
    }
    const refusal = moveRefusal({ from: lot.stage, to, role: lot.role, tier: lot.tier, results: lot.results, round: lot.cupping.round });
    if (refusal) return setErr(refusal);
    void run(() => advanceRequest(lot.id, to, ""));
  };
  const accept = () => {
    if (lot.acceptCheck && !lot.acceptCheck.allowed) return setErr(lot.acceptCheck.reason ?? "Your level does not allow this yet.");
    const refusal = slotRefusal(slots.find((s) => s.id === slot), lot.kg, today());
    if (refusal) return setErr(refusal);
    void run(() => acceptLot(lot.id, slot, ""));
  };
  const feedback = () => {
    const n = Number(score);
    if (!Number.isFinite(n) || n < 0 || n > 100 || score.trim() === "") return setErr("A cup score is 0 to 100.");
    void run(() => sendFeedback(lot.id, n, note));
  };
  const rework = lot.stage === "qc_cupping" && lot.role === "farmer" && lot.cupping.failed > 0;

  return (
    <li className="border border-[var(--hairline)] p-3" data-testid="lot-request">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-lg text-ink">{lot.title}</h4>
        {(lot.direct || lot.verifiedRelationship || (lot.role === "roaster" && lot.farmerLevel)) && (
          <span className="flex flex-wrap items-center gap-2" data-testid="lot-relationship-marks">
            {lot.direct && <span className={`border border-[var(--hairline)] px-2 py-0.5 ${mono} text-slate`}>DIRECT REQUEST</span>}
            {lot.verifiedRelationship && <VerifiedBadge accent={accent} />}
            {lot.role === "roaster" && lot.farmerLevel && <LevelBadge level={lot.farmerLevel} accent={accent} />}
          </span>
        )}
        <span className={`${mono} text-slate`}>{lot.tier} · {lot.role === "farmer" ? `FOR ${lot.roaster}` : `FROM ${lot.farmer}`} · YOU ARE THE {lot.role.toUpperCase()}</span>
      </div>
      <p className="mt-1 text-sm text-slate">
        {lot.kg} kg · target: {lot.roastTarget}
        {lot.slot && ` · slot ${weekLabel(lot.slot.starts_on)}`}
        {lot.quote && ` · OSP $${lot.ospPerKg?.toFixed(2)}/kg · upfront quote $${lot.quote.totalUpfrontQuote.toFixed(2)}`}
      </p>
      <LotStrip stage={lot.stage} accent={accent} />

      {(lot.stage === "qc_cupping" || lot.results.length > 0) && (
        <p className={`mt-2 ${mono} text-slate`} data-testid="cupping-state">
          CUPPING GATE · ROUND {lot.cupping.round} · {lot.cupping.approved} OF {lot.cupping.need} APPROVALS ({requiredCredential(lot.tier).replace("_", " ")}) · PASS AT {PASS_SCORE}+
          {lot.results.filter((r) => r.round === lot.cupping.round).map((r) => ` · ${r.score} ${r.approved ? "✓" : "✕"}`)}
        </p>
      )}
      {lot.feedbackScore != null && <p className={`mt-1 ${mono} text-slate`}>ROASTER FEEDBACK · {lot.feedbackScore}/100{lot.feedbackNote ? ` · ${lot.feedbackNote}` : ""}</p>}

      {lot.stage === "requested" && lot.role === "farmer" && <div className="mt-3"><FeeDisclosure tier={lot.tier} kg={lot.kg} ospPerKg={lot.ospPerKg} /></div>}
      {lot.stage === "requested" && lot.role === "farmer" && lot.acceptCheck && !lot.acceptCheck.allowed && (
        <p className={`mt-2 border border-dashed border-[var(--hairline)] p-2 ${mono} text-slate`} data-testid="accept-blocked">
          {lot.acceptCheck.need === "proven" ? "DE NOVO NEEDS PROVEN LEVEL" : "ACCEPTING NEEDS QUALIFIED LEVEL"} · {lot.acceptCheck.reason}
        </p>
      )}
      {lot.role === "farmer" && lot.stage === "fermenting" && lot.qc && qcRefusal(lot.qc) && (
        <p className={`mt-2 ${mono} text-slate`} data-testid="qc-hint">BEFORE CUPPING · {qcRefusal(lot.qc)?.toUpperCase()}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {actions.map((a) => {
          if (a.kind === "accept")
            return (
              <span key="accept" className="flex flex-wrap items-center gap-2">
                <SelectInput value={slot} onChange={(e) => setSlot(e.target.value)} aria-label="Lab slot to book" className="max-w-[260px]">
                  <option value="">{open.length ? "Book which slot…" : "No open slot fits — add one in the Fermentation Lab"}</option>
                  {open.map((s) => (
                    <option key={s.id} value={s.id}>{`${weekLabel(s.starts_on)} · ${freeKg(s)} kg free`}</option>
                  ))}
                </SelectInput>
                <button type="button" disabled={busy || !slot} className={btn} style={{ borderColor: accent, color: accent }} onClick={accept}>ACCEPT AND BOOK THE SLOT →</button>
              </span>
            );
          if (a.kind === "decline") return <button key="decline" type="button" disabled={busy} className={btn} style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }} onClick={() => void run(() => closeRequest(lot.id, ""))}>DECLINE</button>;
          if (a.kind === "cancel") return <button key="cancel" type="button" disabled={busy} className={btn} style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }} onClick={() => void run(() => closeRequest(lot.id, ""))}>CANCEL REQUEST</button>;
          if (a.kind === "advance" && a.to && !advanceButtonVisible(a.to, lot.tier, lot.cupping.round, lot.results))
            return <span key="adv" className={`${mono} text-slate`} data-testid="ship-locked">SHIPPING OPENS WHEN THE CUPPING GATE PASSES</span>;
          if (a.kind === "advance" && a.to)
            return <button key="adv" type="button" disabled={busy} className={btn} style={{ borderColor: accent, color: accent }} onClick={() => advance(a.to!)}>MARK {STAGE_LABEL[a.to]} →</button>;
          if (a.kind === "feedback")
            return (
              <span key="fb" className="flex flex-wrap items-center gap-2">
                <TextInput value={score} onChange={(e) => setScore(e.target.value)} placeholder="CUP SCORE 0–100" className="max-w-[150px]" aria-label="Feedback cup score" />
                <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="HOW DID IT CUP?" className="max-w-[260px]" aria-label="Feedback note" />
                <button type="button" disabled={busy} className={btn} style={{ borderColor: accent, color: accent }} onClick={feedback}>SEND FEEDBACK →</button>
              </span>
            );
          return null;
        })}
        {rework && (
          <button type="button" disabled={busy} className={btn} style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }} onClick={() => advance("fermenting")}>
            FAILED CUPPING — REWORK →
          </button>
        )}
        {lot.stage === "qc_cupping" && lot.cupping.open && <span className={`${mono} text-slate`}>WAITING FOR AN INDEPENDENT CUPPER</span>}
      </div>
      {lot.role === "roaster" && !isClosed(lot.stage) && stageIndex(lot.stage) >= 1 && <PayoutPlanPanel lot={lot} payees={[]} />}
      {lot.role === "farmer" && !isClosed(lot.stage) && stageIndex(lot.stage) >= 1 && (
        <p className={`mt-2 ${mono} text-slate`}>
          <Link to="/app/market?tab=payouts" className="underline" style={{ color: accent }}>SEE THIS LOT'S PAYOUT PLAN AND CHOOSE WHO IS PAID</Link> · FUNDING IS COMING SOON; NOTHING IS PAID TODAY
        </p>
      )}
      {!isClosed(lot.stage) && stageIndex(lot.stage) >= 1 && <FundingPanel lotId={lot.id} role={lot.role} kg={lot.kg} accent={accent} />}
      <div className="mt-2"><FormError msg={err} /></div>
    </li>
  );
}

function CuppingQueue({ rows, accent, onChange }: { rows: CuppingQueueRow[]; accent: string; onChange: () => void }) {
  const { user } = useAuth();
  return (
    <section className="mt-10" aria-label="Cupping queue">
      <h3 className="font-display text-2xl text-ink">Cupping queue</h3>
      <p className="mt-1 max-w-2xl text-sm text-slate">
        Lots waiting for an independent cupper. You only see lots you may cup: Tier 2 lots need a current Cupper Tier 2 credential, De Novo lots a Cupper Panel seat, and never your own business or
        either side of the lot.
      </p>
      {rows.length === 0 ? (
        <p className={`mt-3 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`}>NO LOT IS AWAITING YOUR SCORE. LOTS APPEAR HERE WHEN THEY REACH CUPPING.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {rows.map((r) => (
            <QueueCard key={r.id} row={r} accent={accent} userId={user?.id ?? ""} onChange={onChange} />
          ))}
        </ul>
      )}
    </section>
  );
}

function QueueCard({ row, accent, userId, onChange }: { row: CuppingQueueRow; accent: string; userId: string; onChange: () => void }) {
  const [score, setScore] = useState("");
  const [notes, setNotes] = useState("");
  const [indep, setIndep] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const n = Number(score);
    if (score.trim() === "" || !Number.isFinite(n) || n < 0 || n > 100) return setErr("A cup score is 0 to 100.");
    const refusal = independenceRefusal({ userId, business: "" }, { farmerId: "", roasterId: "", farmerBusiness: row.farmer, roasterBusiness: row.roaster }, indep);
    if (refusal) return setErr(refusal);
    setErr(null);
    setBusy(true);
    try {
      await recordCupping(row.id, n, notes, indep);
      onChange();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const f = cupperFee(row.tier);
  return (
    <li className="border border-[var(--hairline)] p-3" data-testid="queue-lot">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-lg text-ink">{row.title}</h4>
        <span className={`${mono} text-slate`}>{row.tier} · {row.kg} kg · ROUND {row.round}</span>
      </div>
      <p className="mt-1 text-sm text-slate">
        Farmer: {row.farmer} · Roaster: {row.roaster}. {row.state.approved} of {row.state.need} approvals so far. Fee ${f.total}; AUCTUM keeps {f.platformPct}% and you receive ${f.cupper}.
      </p>
      {row.mine ? (
        <p className={`mt-2 ${mono} text-slate`}>YOU HAVE ALREADY CUPPED THIS ROUND</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <TextInput value={score} onChange={(e) => setScore(e.target.value)} placeholder="CUP SCORE 0–100" className="max-w-[150px]" aria-label="Cup score" />
          <TextInput value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="NOTES" className="max-w-[260px]" aria-label="Cupping notes" />
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={indep} onChange={(e) => setIndep(e.target.checked)} />
            I am independent: not employed by, and with no financial stake in, either side.
          </label>
          <button type="button" disabled={busy} className={btn} style={{ borderColor: accent, color: accent }} onClick={submit}>RECORD RESULT →</button>
        </div>
      )}
      <div className="mt-2"><FormError msg={err} /></div>
    </li>
  );
}

/** Market › LOT REQUESTS. Roasters request, farmers accept and run the lot, cuppers record the gate. */
export default function LotRequestBoard({ accent }: { accent: string }) {
  const { entitlements } = useAuth();
  const { board, queue, farmers, error, reload } = useLotRequests();
  const persona = entitlements.persona;
  return (
    <section aria-label="Lot requests">
      <h2 className="font-display text-3xl text-ink">Lot requests</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate">
        A roaster commissions one farmer to ferment a lot to a saved protocol version. The farmer accepts into a Fermentation Lab slot, the lot is fermented and judged by an independent, credentialed cupper, and
        only a lot that passes ships. Every stage is a ledger entry. Funding is coming soon: today a lot request records the lot, its stages and its fees, and no money moves through AUCTUM.
      </p>
      <FormError msg={error} />
      {persona === "roaster" && <DirectRequestForm accent={accent} onDone={reload} />}
      {persona === "roaster" && <RequestForm accent={accent} farmers={farmers} onDone={reload} />}
      <LadderCard accent={accent} persona={persona} />
      {persona === "farmer" && (
        <p className={`mt-3 ${mono} text-slate`}>
          KEEP YOUR <Link to="/app/biz?tier=farmer&tool=fermentation-lab" className="underline" style={{ color: accent }}>FERMENTATION LAB CALENDAR</Link> CURRENT: ROASTERS COMMISSION FROM OPEN CAPACITY, EXCEPT DIRECT REQUESTS FROM A VERIFIED RELATIONSHIP.
        </p>
      )}
      <div className="mt-8">
        <h3 className="font-display text-2xl text-ink">Your lot requests</h3>
        {board == null ? (
          <p className={`mt-2 ${mono} text-slate`}>READING YOUR LOT REQUESTS…</p>
        ) : board.length === 0 ? (
          <p className={`mt-3 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`}>
            {persona === "roaster" ? "NO LOT REQUESTS YET. COMMISSION YOUR FIRST ABOVE." : "NO LOT REQUESTS YET. THEY APPEAR HERE WHEN A ROASTER COMMISSIONS YOUR FARM."}
          </p>
        ) : (
          <>
            <ul className="mt-3 space-y-3">
              {board.filter((l) => l.stage !== "cancelled").map((l) => (
                <LotCard key={l.id} lot={l} accent={accent} onChange={reload} />
              ))}
            </ul>
            {board.some((l) => l.stage === "cancelled") && (
              <details className="mt-4" data-testid="cancelled-requests">
                <summary className={`cursor-pointer ${mono} text-slate`}>CANCELED LOT REQUESTS ({board.filter((l) => l.stage === "cancelled").length}) — KEPT ON THE RECORD</summary>
                <ul className="mt-3 space-y-3">
                  {board.filter((l) => l.stage === "cancelled").map((l) => (
                    <LotCard key={l.id} lot={l} accent={accent} onChange={reload} />
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
      {persona !== "roaster" && persona !== "farmer" ? <CuppingQueue rows={queue} accent={accent} onChange={reload} /> : queue.length > 0 && <CuppingQueue rows={queue} accent={accent} onChange={reload} />}
    </section>
  );
}
