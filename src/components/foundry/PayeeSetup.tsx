/**
 * Flavor Foundry Phase 4 — Market › GET PAID. A farmer says who is paid for their custom lots (themselves, their co-op
 * or their exporter) and on which payout rail, then sees each lot's milestone plan.
 * NO money moves in this phase, and AUCTUM never stores a full account number: the payout provider collects it.
 * Payee details are visible to the farmer and platform admins only; a roaster only ever sees "payee ready: yes/no".
 */
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { Field, FormError, SelectInput, TextInput } from "@/components/primitives/biztools";
import { useLotRequests, type BoardLot } from "@/lib/lotRequestsData";
import { deletePayee, lotPayoutPlan, planLotPayouts, savePayee, setLotPayee, usePayees } from "@/lib/payeesData";
import {
  COLLECTOR_ATTESTATION, DEFAULT_RAIL, KIND_HELP, KIND_LABEL, PAYEE_KINDS, PAYOUT_MILESTONES, PAYOUT_STATUS_LABEL, STATUS_LABEL, emptyPayeeInput, isCollector, payeeRefusal,
  type LotPayoutPlan, type Payee, type PayeeInput, type PayoutStatus,
} from "@/lib/payees";
import { RAIL_ORDER, getRail } from "@/lib/payoutRails";
import { isClosed, stageIndex } from "@/lib/lotRequests";

const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";
const btn = `border px-3 py-2 ${mono} font-medium disabled:opacity-40`;

function PayeeCard({ p, accent, onEdit, onDelete }: { p: Payee; accent: string; onEdit: () => void; onDelete: () => void }) {
  const rail = getRail(p.rail);
  return (
    <li className="border border-[var(--hairline)] p-4" data-testid="payee">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-display text-xl text-ink">{p.displayName}</h4>
        <span className={`${mono} ${p.status === "ready" ? "font-semibold text-ink" : "text-slate"}`}>{STATUS_LABEL[p.status]}</span>
      </div>
      <p className="mt-1 text-sm text-slate">
        {KIND_LABEL[p.kind]} · {p.country} · {rail.label}
        {p.isDefault ? " · default" : ""}
      </p>
      {p.bankName && (
        <p className="mt-1 text-sm text-ink">
          {p.bankName}
          {p.last4 ? ` · ends ${p.last4}` : ""}
          {p.currency ? ` · ${p.currency}` : ""}
        </p>
      )}
      {isCollector(p.kind) && <p className={`mt-2 ${mono} text-slate`}>{COLLECTOR_ATTESTATION}</p>}
      {p.status === "needs_provider_account" && (
        <p className="mt-2 text-sm text-slate">AUCTUM is still setting up {rail.label}. Nothing is needed from you yet; we will tell you when you can finish onboarding.</p>
      )}
      {p.status === "pending_review" && <p className="mt-2 text-sm text-slate">An AUCTUM admin reviews manual payees before the first payout.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btn} style={{ borderColor: accent, color: accent }} onClick={onEdit}>EDIT</button>
        <button type="button" className={btn} style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }} onClick={onDelete}>REMOVE</button>
      </div>
    </li>
  );
}

function PayeeForm({ initial, accent, onDone, onCancel }: { initial: PayeeInput; accent: string; onDone: () => void; onCancel: () => void }) {
  const [f, setF] = useState<PayeeInput>(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof PayeeInput>(k: K, v: PayeeInput[K]) => setF((s) => ({ ...s, [k]: v }));
  const rail = getRail(f.rail);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const refusal = payeeRefusal(f);
    if (refusal) return setErr(refusal);
    setBusy(true);
    try {
      await savePayee(f);
      onDone();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} aria-label="Payee" className="mt-3 grid gap-4 border border-[var(--hairline)] p-4 sm:grid-cols-2">
      <fieldset className="sm:col-span-2">
        <legend className={`${mono} text-slate`}>WHO IS PAID?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {PAYEE_KINDS.map((k) => (
            <label key={k} className={`flex min-h-[44px] cursor-pointer items-start gap-2 border p-3 text-sm ${f.kind === k ? "border-ink" : "border-[var(--hairline)]"}`}>
              <input type="radio" name="payee-kind" checked={f.kind === k} onChange={() => set("kind", k)} className="mt-1" />
              <span><strong className="text-ink">{KIND_LABEL[k]}</strong><br /><span className="text-slate">{KIND_HELP[k]}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Name you will recognize"><TextInput value={f.displayName} onChange={(e) => set("displayName", e.target.value)} aria-label="Payee name" maxLength={80} autoComplete="off" /></Field>
      <Field label="Legal name (if different)"><TextInput value={f.legalName} onChange={(e) => set("legalName", e.target.value)} aria-label="Legal name" maxLength={120} autoComplete="off" /></Field>
      <Field label="Country (2 letters)"><TextInput value={f.country} onChange={(e) => set("country", e.target.value.toUpperCase())} aria-label="Country" maxLength={2} placeholder="CO" autoCapitalize="characters" autoComplete="off" /></Field>
      <Field label="Payout rail">
        <SelectInput value={f.rail} onChange={(e) => set("rail", e.target.value as PayeeInput["rail"])} aria-label="Payout rail">
          {RAIL_ORDER.map((id) => (
            <option key={id} value={id}>{getRail(id).label}{id === DEFAULT_RAIL ? " (default)" : id === "manual" ? " (fallback)" : ""}</option>
          ))}
        </SelectInput>
      </Field>
      <p className="text-sm text-slate sm:col-span-2" data-testid="rail-note">
        {f.rail === "manual"
          ? "Manual: an AUCTUM admin reviews you, then pays by hand. Slowest, but it needs no provider account."
          : `${rail.label} is not switched on yet. You can set up your payee now; AUCTUM will invite you to finish onboarding on ${rail.label}'s own secure form.`}
      </p>
      {isCollector(f.kind) && (
        <label className="flex min-h-[44px] items-start gap-2 border border-dashed border-[var(--hairline)] p-3 text-sm text-ink sm:col-span-2" data-testid="attestation">
          <input type="checkbox" checked={f.attest} onChange={(e) => set("attest", e.target.checked)} className="mt-1" aria-label="Pass-through attestation" />
          <span>
            I confirm this {f.kind === "coop" ? "co-op" : "exporter"} receives my share only to pass it through to me and the farmers who delivered the coffee, in full, with no deduction beyond what we agreed in writing.
            <span className={`mt-1 block ${mono} text-slate`}>{COLLECTOR_ATTESTATION}</span>
          </span>
        </label>
      )}
      <Field label="Account holder"><TextInput value={f.holderName} onChange={(e) => set("holderName", e.target.value)} aria-label="Account holder" maxLength={120} autoComplete="off" /></Field>
      <Field label="Bank or wallet name"><TextInput value={f.bankName} onChange={(e) => set("bankName", e.target.value)} aria-label="Bank name" maxLength={120} autoComplete="off" /></Field>
      <Field label="Last 4 of the account"><TextInput value={f.last4} onChange={(e) => set("last4", e.target.value)} aria-label="Last four" maxLength={4} inputMode="text" autoComplete="off" /></Field>
      <Field label="Currency"><TextInput value={f.currency} onChange={(e) => set("currency", e.target.value.toUpperCase())} aria-label="Currency" maxLength={3} placeholder="USD" autoComplete="off" /></Field>
      {f.rail === "manual" && (
        <div className="sm:col-span-2"><Field label="Note for the AUCTUM admin (no account numbers)"><TextInput value={f.manualNote} onChange={(e) => set("manualNote", e.target.value)} aria-label="Manual payout note" maxLength={300} autoComplete="off" /></Field></div>
      )}
      <p className={`${mono} text-slate sm:col-span-2`}>NEVER TYPE A FULL ACCOUNT NUMBER HERE. YOUR PAYOUT PROVIDER COLLECTS IT ON ITS OWN SECURE FORM. ONLY YOU AND AUCTUM ADMINS CAN SEE THIS PAGE'S DETAILS; ROASTERS NEVER CAN.</p>
      <label className="flex min-h-[44px] items-center gap-2 text-sm text-ink sm:col-span-2">
        <input type="checkbox" checked={f.makeDefault} onChange={(e) => set("makeDefault", e.target.checked)} /> Use this payee for my new lots
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={busy} className={btn} style={{ borderColor: accent, color: accent }}>{f.id ? "SAVE CHANGES" : "SAVE PAYEE"} →</button>
        <button type="button" className={btn} style={{ borderColor: "var(--hairline)" }} onClick={onCancel}>CANCEL</button>
        <FormError msg={err} />
      </div>
    </form>
  );
}

const planRows = (plan: LotPayoutPlan | null) =>
  PAYOUT_MILESTONES.map((m) => ({ ...m, status: (plan?.milestones.find((x) => x.milestone === m.milestone)?.status ?? "planned") as PayoutStatus }));

/** A lot's milestone plan. The farmer can pick the payee; the roaster sees only whether a ready payee exists. */
export function PayoutPlanPanel({ lot, payees }: { lot: BoardLot; payees: Payee[] }) {
  const [plan, setPlan] = useState<LotPayoutPlan | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const isFarmer = lot.role === "farmer";
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        if (isFarmer) await planLotPayouts(lot.id);
        const p = await lotPayoutPlan(lot.id);
        if (alive) { setPlan(p); setErr(null); }
      } catch (e) {
        if (alive) setErr((e as Error).message);
      }
    })();
    return () => { alive = false; };
  }, [lot.id, lot.stage, isFarmer, tick]);
  if (err && /not switched on/.test(err)) return null;   // the project has not applied the payees migration yet
  const rows = planRows(plan);
  const current = plan?.milestones.find((m) => m.payeeId)?.payeeId ?? "";
  return (
    <div className="mt-3 border border-dashed border-[var(--hairline)] p-3" data-testid="payout-plan">
      <p className={`${mono} text-slate`}>PAYOUT PLAN · PROPOSED SPLIT · FUNDING IS COMING SOON; NOTHING IS PAID TODAY</p>
      <ul className="mt-2 divide-y divide-[var(--hairline)] text-sm">
        {rows.map((r) => (
          <li key={r.milestone} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5">
            <span className="text-ink">{r.label}</span>
            <span className={`${mono} text-slate`}>{r.pct > 0 ? `${r.pct}%` : "BONUS"} · {PAYOUT_STATUS_LABEL[r.status]}</span>
          </li>
        ))}
      </ul>
      {isFarmer ? (
        payees.length === 0 ? (
          <p className="mt-2 text-sm text-slate">Add a payee under GET PAID so these milestones have someone to be paid to.</p>
        ) : (
          <label className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink">
            Pay this lot to
            <SelectInput value={current} onChange={async (e) => { try { await setLotPayee(lot.id, e.target.value); setTick((t) => t + 1); } catch (x) { setErr((x as Error).message); } }} aria-label="Payee for this lot" style={{ maxWidth: 260 }}>
              {!current && <option value="">Choose…</option>}
              {payees.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}
            </SelectInput>
          </label>
        )
      ) : (
        <p className={`mt-2 ${mono} text-slate`} data-testid="payee-ready">FARMER'S PAYEE READY: {plan?.payeeReady ? "YES" : "NOT YET"}</p>
      )}
      <FormError msg={err} />
    </div>
  );
}

/** Market › GET PAID. */
export default function PayeeSetup({ accent }: { accent: string }) {
  const { entitlements } = useAuth();
  const persona = entitlements.persona;
  const { payees, error, reload } = usePayees();
  const { board } = useLotRequests();
  const [editing, setEditing] = useState<PayeeInput | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const lots = useMemo(() => (board ?? []).filter((l) => l.role === "farmer" && !isClosed(l.stage) && stageIndex(l.stage) >= 1), [board]);
  const list = payees ?? [];
  const toInput = (p: Payee): PayeeInput => ({
    id: p.id, kind: p.kind, displayName: p.displayName, legalName: p.legalName ?? "", country: p.country, rail: p.rail, attest: p.attested,
    holderName: p.holderName ?? "", bankName: p.bankName ?? "", last4: p.last4 ?? "", currency: p.currency ?? "", manualNote: p.manualNote ?? "", makeDefault: p.isDefault,
  });
  async function remove(p: Payee) {
    try { await deletePayee(p.id); reload(); } catch (x) { setErr((x as Error).message); }
  }
  return (
    <section aria-label="Get paid">
      <h2 className="font-display text-3xl text-ink">Get paid</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate">
        Tell AUCTUM who is paid for your custom lots: you, your co-op or your exporter. Each lot has a milestone plan. <strong>Funding is coming soon: today AUCTUM records who is paid and when, and no money moves.</strong> Milestone
        payouts follow once funding is live. You never pay a fee: the roaster pays AUCTUM's fee on top.
      </p>
      {persona !== "farmer" && (
        <p className={`mt-4 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`}>PAYEES ARE FOR FARMERS. ROASTERS SEE ONLY WHETHER A FARMER'S PAYEE IS READY, NEVER ANY BANK DETAIL.</p>
      )}
      {persona === "farmer" && (
        <>
          <FormError msg={error ?? err} />
          <div className="mt-6 flex flex-wrap items-baseline justify-between gap-3">
            <h3 className="font-display text-2xl text-ink">Your payees</h3>
            {!editing && list.length > 0 && <button type="button" className={btn} style={{ borderColor: accent, color: accent }} onClick={() => setEditing(emptyPayeeInput())}>ADD A PAYEE →</button>}
          </div>
          {editing && <PayeeForm key={editing.id ?? "new"} initial={editing} accent={accent} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); reload(); }} />}
          {payees == null ? (
            <p className={`mt-2 ${mono} text-slate`}>READING YOUR PAYEES…</p>
          ) : list.length === 0 ? (
            !editing && (
              <div className="mt-3 border border-dashed border-[var(--hairline)] p-5" data-testid="payee-empty">
                <p className="font-display text-xl text-ink">No payee yet.</p>
                <p className="mt-1 text-sm text-slate">Add the person or organization that should receive your share when a roaster's lot reaches a milestone. It takes about a minute, and you can change it any time.</p>
                <button type="button" className={`mt-3 ${btn}`} style={{ borderColor: accent, color: accent }} onClick={() => setEditing(emptyPayeeInput())}>ADD YOUR FIRST PAYEE →</button>
              </div>
            )
          ) : (
            <ul className="mt-3 space-y-3">
              {list.map((p) => <PayeeCard key={p.id} p={p} accent={accent} onEdit={() => setEditing(toInput(p))} onDelete={() => void remove(p)} />)}
            </ul>
          )}
          <h3 className="mt-10 font-display text-2xl text-ink">Your lots' payout plans</h3>
          {lots.length === 0 ? (
            <p className={`mt-3 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`}>NO ACCEPTED LOT YET — A PLAN APPEARS HERE WHEN YOU ACCEPT A ROASTER'S REQUEST</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {lots.map((l) => (
                <li key={l.id} className="border border-[var(--hairline)] p-4">
                  <p className="font-display text-lg text-ink">{l.title}</p>
                  <PayoutPlanPanel lot={l} payees={list} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
