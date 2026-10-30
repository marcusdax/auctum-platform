/**
 * Market › COMMISSIONS. A Patron commissions a Foundry lot (to one named roaster, or to the board) and follows it;
 * a roaster sees the commissions addressed to it, the board, and the ones it holds, and takes them through the
 * ordinary lot request. The Patron adds no new fee and takes no new step in the lot: see docs/patron.md.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import DossierView from "@/components/patron/Dossier";
import { MilestoneStrip } from "@/components/patron/Dossier";
import { FeeDisclosure } from "@/components/foundry/LotRequests";
import { useProtocolData } from "@/components/foundry/protocolData";
import { markStep } from "@/lib/onboardingClient";
import { Field, FormError, SelectInput, TextInput } from "@/components/primitives/biztools";
import { useAuth } from "@/lib/auth";
import type { PersonaTier } from "@/lib/fallback-data";
import { weekLabel } from "@/lib/labSlots";
import { FLOOR_PER_KG_USD, MOQ_KG, PANEL_MIN, lotTier, ospRefusal, type LotTier } from "@/lib/lotRequests";
import { openRequestPlanRefusal } from "@/lib/relationships";
import {
  BRIEF_MAX, COMMISSION_STATUS_LABEL, DELIVERY_LABEL, GREEN_TARGET, MAX_NAMED_CUPPERS, RECIPE_MAX, WHO_PAYS, commissionRefusal,
  type CommissionVia, type Delivery, type PatronDossier, type RoasterCommission,
} from "@/lib/patron";
import {
  claimCommission, createCommission, declineCommission, fetchCuppers, openCupping, publishRecipe, useFarmOptions, usePatronWorkspace, useRoasterCommissions, withdrawCommission,
  type Named,
} from "@/lib/patronData";

const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";
const btn = `border px-3 py-1.5 ${mono} font-medium disabled:opacity-40`;
const area = "w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 font-mono text-xs text-ink placeholder:text-slate focus:outline-none";

export function WhoPays() {
  return (
    <div className="border border-dashed border-[var(--hairline)] p-3" data-testid="who-pays">
      <p className={`${mono} text-slate`}>WHO PAYS WHAT · NO PATRON RATE OR MEMBERSHIP FEE</p>
      <ul className="mt-2 space-y-1 text-sm text-ink">
        {WHO_PAYS.map(([who, line]) => <li key={who}><strong>{who}.</strong> {line}</li>)}
      </ul>
    </div>
  );
}

function CommissionForm({ accent, roasters, farms, openCount, onDone }: { accent: string; roasters: Named[]; farms: ReturnType<typeof usePatronWorkspace>["farms"]; openCount: number; onDone: () => void }) {
  const [via, setVia] = useState<CommissionVia | "">("");
  const [roaster, setRoaster] = useState("");
  const [farm, setFarm] = useState("");
  const [tier, setTier] = useState<LotTier | "">("");
  const [kg, setKg] = useState("");
  const [delivery, setDelivery] = useState<Delivery | "">("");
  const [brief, setBrief] = useState("");
  const [cuppers, setCuppers] = useState<string[]>([]);
  const [pool, setPool] = useState<Named[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    setCuppers([]);
    if (!tier) { setPool([]); return; }
    void fetchCuppers(tier).then((p) => alive && setPool(p)).catch(() => alive && setPool([]));
    return () => { alive = false; };
  }, [tier]);
  const toggle = (id: string) => setCuppers((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setOk(null);
    const refusal = commissionRefusal({ via, roaster, tier, kg: Number(kg), delivery, brief, cuppers, openCount });
    if (refusal) return setErr(refusal);
    setBusy(true);
    try {
      await createCommission({ via, roaster: via === "team" ? roaster : null, farmer: farm || null, tier: tier as LotTier, kg: Number(kg), delivery: delivery as Delivery, brief: brief.trim(), cuppers });
      void markStep("patron_commission");
      setOk(via === "team" ? "Commission sent. The roaster accepts or declines, and you are notified." : "Commission posted to the board. Any roaster may take it; you are notified when one does.");
      setVia(""); setRoaster(""); setFarm(""); setTier(""); setKg(""); setDelivery(""); setBrief(""); setCuppers([]);
      onDone();
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border border-[var(--hairline)] p-4" aria-label="Commission a Foundry lot" data-testid="commission-form">
      <p className={`${mono} text-slate`}>COMMISSION A FOUNDRY LOT</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Who makes it">
          <SelectInput value={via} onChange={(e) => setVia(e.target.value as CommissionVia | "")} aria-label="Who makes it">
            <option value="">Choose…</option>
            <option value="team">A roaster I choose</option>
            <option value="board">Any roaster, through the board</option>
          </SelectInput>
        </Field>
        <Field label="Roaster">
          <SelectInput value={roaster} onChange={(e) => setRoaster(e.target.value)} disabled={via !== "team"} aria-label="Roaster">
            <option value="">{via === "team" ? (roasters.length ? "Choose…" : "No roaster is available yet") : "Not needed for the board"}</option>
            {roasters.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Farm (optional)">
          <SelectInput value={farm} onChange={(e) => setFarm(e.target.value)} aria-label="Farm">
            <option value="">The roaster chooses</option>
            {farms.map((f) => <option key={f.id} value={f.id}>{f.level ? `${f.name} · ${f.level.toUpperCase()}` : f.name}</option>)}
          </SelectInput>
        </Field>
        <Field label="Tier">
          <SelectInput value={tier} onChange={(e) => setTier(e.target.value as LotTier | "")} aria-label="Tier">
            <option value="">Choose…</option>
            {(Object.keys(MOQ_KG) as LotTier[]).map((t) => <option key={t} value={t}>{`${t} · minimum ${MOQ_KG[t]} kg`}</option>)}
          </SelectInput>
        </Field>
        <Field label="Kilograms"><TextInput inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder={tier ? String(MOQ_KG[tier]) : ""} aria-label="Kilograms" /></Field>
        <Field label="Delivery">
          <SelectInput value={delivery} onChange={(e) => setDelivery(e.target.value as Delivery | "")} aria-label="Delivery">
            <option value="">Choose…</option>
            {(Object.keys(DELIVERY_LABEL) as Delivery[]).map((d) => <option key={d} value={d}>{DELIVERY_LABEL[d]}</option>)}
          </SelectInput>
        </Field>
      </div>
      <Field label="The brief">
        <textarea className={area} rows={4} value={brief} onChange={(e) => setBrief(e.target.value)} maxLength={BRIEF_MAX} aria-label="The brief" placeholder="The cup you want, the occasion, anything the farm and roaster should know." />
      </Field>
      <fieldset className="border border-dashed border-[var(--hairline)] p-3">
        <legend className={`px-1 ${mono} text-slate`}>CUPPERS (OPTIONAL · UP TO {MAX_NAMED_CUPPERS})</legend>
        {!tier ? <p className="text-sm text-slate">Choose a tier to see the cuppers who hold its credential.</p> : pool.length === 0 ? (
          <p className="text-sm text-slate">No credentialed cupper is listed for this tier yet. Leave this empty and any independent cupper holding the credential may score the lot.</p>
        ) : (
          <>
            <p className="mb-2 text-sm text-slate">Named cuppers see the lot first. Each must hold a current credential and be independent of the farm and the roaster. {tier === "DE NOVO" ? `A De Novo lot needs a panel of ${PANEL_MIN}: name ${PANEL_MIN} or more, or none.` : ""}</p>
            <ul className="grid gap-1 sm:grid-cols-2">
              {pool.map((c) => (
                <li key={c.id}>
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" checked={cuppers.includes(c.id)} onChange={() => toggle(c.id)} aria-label={`Name ${c.name}`} />
                    {c.name}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
      </fieldset>
      <WhoPays />
      {tier && <FeeDisclosure tier={tier} kg={Number(kg) || 0} ospPerKg={null} />}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className={btn} style={{ borderColor: accent, color: accent }}>{busy ? "SENDING…" : "SEND COMMISSION →"}</button>
        <FormError msg={err} />
        {ok && <p className={`${mono} text-slate`} role="status">{ok}</p>}
      </div>
    </form>
  );
}

function MyCommission({ d, accent, onChange }: { d: PatronDossier; accent: string; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(null); try { await fn(); onChange(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <li className="border border-[var(--hairline)] p-4" data-testid="commission-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-xl text-ink">{d.tier} · {d.kg} kg · {d.delivery === "green" ? "green" : "roasted"}</p>
        <p className={mono} style={{ color: accent }}>{COMMISSION_STATUS_LABEL[d.status]}</p>
      </div>
      <p className="mt-1 text-sm text-slate">{d.via === "team" ? `Sent to ${d.roaster ?? "a roaster"}` : "On the board"}{d.farm ? ` · ${d.farm}` : ""}</p>
      {d.status === "in_production" && !open && <div className="mt-3"><MilestoneStrip d={d} accent={accent} /></div>}
      {d.status === "declined" && d.declineNote && <p className="mt-2 text-sm text-slate">The roaster wrote: {d.declineNote}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className={btn} style={{ borderColor: accent, color: accent }} onClick={() => { setOpen((o) => !o); if (!open) void markStep("patron_dossier"); }} aria-expanded={open}>{open ? "HIDE DOSSIER" : "OPEN DOSSIER"}</button>
        {d.status === "open" && <button className={`${btn} border-[var(--hairline)] text-slate`} disabled={busy} onClick={() => run(() => withdrawCommission(d.id))}>WITHDRAW</button>}
        {d.status === "in_production" && d.namedCuppers > 0 && <button className={`${btn} border-[var(--hairline)] text-slate`} disabled={busy} onClick={() => run(() => openCupping(d.id))}>OPEN CUPPING TO ANY CREDENTIALED CUPPER</button>}
        <FormError msg={err} />
      </div>
      {open && <div className="mt-4"><DossierView d={d} accent={accent} /></div>}
    </li>
  );
}

function PatronView({ accent }: { accent: string }) {
  const { mine, roasters, farms, error, reload } = usePatronWorkspace();
  const openCount = (mine ?? []).filter((c) => c.status === "open").length;
  return (
    <section aria-label="Commissions">
      <h2 className="font-display text-3xl text-ink">Commissions</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate">
        Commission a Foundry lot from one roaster, or post it to the board for any roaster to take. The roaster requests a farm and a protocol; the lot is fermented, cupped by independent cuppers, and released to you. Your dossier fills in as each step is recorded.
      </p>
      <FormError msg={error} />
      <CommissionForm accent={accent} roasters={roasters} farms={farms} openCount={openCount} onDone={reload} />
      <div className="mt-8">
        <h3 className="font-display text-2xl text-ink">Your commissions</h3>
        {mine == null ? <p className={`mt-2 ${mono} text-slate`}>READING YOUR COMMISSIONS…</p> : mine.length === 0 ? (
          <p className={`mt-3 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`}>NO COMMISSIONS YET. YOUR FIRST IS ABOVE.</p>
        ) : (
          <ul className="mt-3 space-y-3">{mine.map((d) => <MyCommission key={d.id} d={d} accent={accent} onChange={reload} />)}</ul>
        )}
      </div>
    </section>
  );
}

function ClaimForm({ c, accent, onDone }: { c: RoasterCommission; accent: string; onDone: () => void }) {
  const { can } = useAuth();
  const { protocols, pversions } = useProtocolData();
  const farms = useFarmOptions(true);
  const [pv, setPv] = useState("");
  const [farm, setFarm] = useState(c.farmNamed?.id ?? "");
  const [slot, setSlot] = useState("");
  const [osp, setOsp] = useState("");
  const [target, setTarget] = useState(c.delivery === "green" ? GREEN_TARGET : "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const options = useMemo(
    () => pversions.filter((v) => !v.localOnly && lotTier(v.tier) === c.tier).map((v) => ({ v, name: protocols.find((p) => p.id === v.protocol_id)?.name ?? "Protocol" })),
    [pversions, protocols, c.tier],
  );
  const f = farms.find((x) => x.id === farm);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!pv) return setErr(`Choose one of your ${c.tier} protocol versions.`);
    if (!farm) return setErr("Choose a farm.");
    if (target.trim().length < 3) return setErr("Describe the roast target in a few words.");
    const ospIssue = ospRefusal(Number(osp));
    if (ospIssue) return setErr(ospIssue);
    const gate = openRequestPlanRefusal(c.tier, can);
    if (gate) return setErr(gate);
    setBusy(true);
    try { await claimCommission({ commission: c.id, farmer: farm, protocolVersion: pv, slot: slot || null, roastTarget: target.trim(), ospPerKg: Number(osp) }); onDone(); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mt-3 space-y-3 border-t border-[var(--hairline)] pt-3" aria-label="Take this commission">
      {options.length === 0 ? (
        <p className="text-sm text-slate">You need a saved {c.tier} protocol version first. Save one on the <Link to="/app/biz?tier=roaster&tool=recipe-versioning&tab=flavor-foundry" className="underline" style={{ color: accent }}>Flavor Foundry Process tab</Link>.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Protocol version">
            <SelectInput value={pv} onChange={(e) => setPv(e.target.value)} aria-label="Protocol version">
              <option value="">Choose…</option>
              {options.map(({ v, name }) => <option key={v.id} value={v.id}>{`${name} · v${v.version}`}</option>)}
            </SelectInput>
          </Field>
          <Field label={c.farmNamed ? "Farm (named by the Patron)" : "Farm (with open lab capacity)"}>
            <SelectInput value={farm} onChange={(e) => { setFarm(e.target.value); setSlot(""); }} disabled={!!c.farmNamed} aria-label="Farm">
              <option value="">Choose…</option>
              {c.farmNamed && !farms.some((x) => x.id === c.farmNamed!.id) && <option value={c.farmNamed.id}>{c.farmNamed.name}</option>}
              {farms.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </SelectInput>
          </Field>
          <Field label="Preferred window (optional)">
            <SelectInput value={slot} onChange={(e) => setSlot(e.target.value)} disabled={!f} aria-label="Preferred window">
              <option value="">No preference</option>
              {f?.slots.map((s) => <option key={s.id} value={s.id}>{`${weekLabel(s.starts_on)} · ${s.free_kg} kg free`}</option>)}
            </SelectInput>
          </Field>
          <Field label={`Farmer OSP, $/kg (floor $${FLOOR_PER_KG_USD.toFixed(2)})`}>
            <TextInput inputMode="decimal" value={osp} onChange={(e) => setOsp(e.target.value)} placeholder="8.00" aria-label="Farmer OSP per kg" />
          </Field>
          <Field label="Roast target"><TextInput value={target} onChange={(e) => setTarget(e.target.value)} maxLength={500} aria-label="Roast target" /></Field>
        </div>
      )}
      <FeeDisclosure tier={c.tier} kg={c.kg} ospPerKg={osp ? Number(osp) : null} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || options.length === 0} className={btn} style={{ borderColor: accent, color: accent }}>{busy ? "SENDING…" : "TAKE THE COMMISSION →"}</button>
        <FormError msg={err} />
      </div>
    </form>
  );
}

function RoasterCard({ c, accent, onChange }: { c: RoasterCommission; accent: string; onChange: () => void }) {
  const [mode, setMode] = useState<"" | "claim" | "decline" | "recipe">("");
  const [note, setNote] = useState("");
  const [recipe, setRecipe] = useState(c.roastRecipe ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(null); try { await fn(); setMode(""); onChange(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const reopen = c.kind === "mine" && c.status === "in_production" && (c.stage === "declined" || c.stage === "cancelled");
  return (
    <li className="border border-[var(--hairline)] p-4" data-testid="roaster-commission">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-xl text-ink">{c.tier} · {c.kg} kg · {c.delivery === "green" ? "green" : "roasted"}</p>
        <p className={mono} style={{ color: accent }}>{c.kind === "board" ? "ON THE BOARD" : c.kind === "addressed" ? "ADDRESSED TO YOU" : c.status === "declined" ? "DECLINED" : "YOURS"}</p>
      </div>
      <p className="mt-1 text-sm text-slate">From {c.patron}{c.farmNamed ? ` · farm: ${c.farmNamed.name}` : ""}{c.namedCuppers ? ` · ${c.namedCuppers} cuppers named` : ""}</p>
      <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{c.brief}</p>
      {c.kind === "mine" && c.stage && <p className={`mt-2 ${mono} text-slate`}>LOT STAGE · {c.stage.toUpperCase()}. FOLLOW IT UNDER LOT REQUESTS.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {(c.kind === "board" || c.kind === "addressed" || reopen) && <button className={btn} style={{ borderColor: accent, color: accent }} onClick={() => setMode(mode === "claim" ? "" : "claim")}>{reopen ? "REQUEST ANOTHER FARM" : "TAKE IT"}</button>}
        {c.kind === "addressed" && <button className={`${btn} border-[var(--hairline)] text-slate`} onClick={() => setMode(mode === "decline" ? "" : "decline")}>DECLINE</button>}
        {c.kind === "mine" && c.status === "in_production" && c.delivery === "roasted" && <button className={btn} style={{ borderColor: accent, color: accent }} onClick={() => setMode(mode === "recipe" ? "" : "recipe")}>{c.recipePublished ? "UPDATE ROAST RECIPE" : "PUBLISH ROAST RECIPE"}</button>}
      </div>
      {mode === "claim" && <ClaimForm c={c} accent={accent} onDone={() => { setMode(""); onChange(); }} />}
      {mode === "decline" && (
        <div className="mt-3 space-y-2 border-t border-[var(--hairline)] pt-3">
          <Field label="A line for the Patron (optional)"><TextInput value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} aria-label="Reason" /></Field>
          <button className={btn} disabled={busy} onClick={() => run(() => declineCommission(c.id, note))}>CONFIRM DECLINE</button>
        </div>
      )}
      {mode === "recipe" && (
        <div className="mt-3 space-y-2 border-t border-[var(--hairline)] pt-3">
          <p className="text-sm text-slate">The Patron sees this in the dossier. Profile, charge temperature, development, finish.</p>
          <textarea className={area} rows={5} value={recipe} onChange={(e) => setRecipe(e.target.value)} maxLength={RECIPE_MAX} aria-label="Roast recipe" />
          <button className={btn} style={{ borderColor: accent, color: accent }} disabled={busy} onClick={() => run(() => publishRecipe(c.id, recipe))}>PUBLISH TO THE DOSSIER</button>
        </div>
      )}
      <FormError msg={err} />
    </li>
  );
}

function RoasterView({ accent }: { accent: string }) {
  const { rows, reload } = useRoasterCommissions();
  const groups: [string, RoasterCommission["kind"]][] = [["Addressed to you", "addressed"], ["On the board", "board"], ["Yours", "mine"]];
  return (
    <section aria-label="Patron commissions">
      <h2 className="font-display text-3xl text-ink">Patron commissions</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate">
        A Patron commissions a lot from you, or posts it to the board. Take it and you become the roaster of record: you choose the protocol version and the farm, and the lot runs as any other lot request, except that the Patron pays AUCTUM's fees and the cupper fee, not you. The board does not show who the Patron is until you take the commission.
      </p>
      <div className="mt-4"><WhoPays /></div>
      {rows == null ? <p className={`mt-4 ${mono} text-slate`}>READING PATRON COMMISSIONS…</p> : rows.length === 0 ? (
        <p className={`mt-4 border border-dashed border-[var(--hairline)] p-4 ${mono} text-slate`}>NO PATRON COMMISSIONS YET. THEY APPEAR HERE WHEN A PATRON COMMISSIONS A LOT.</p>
      ) : groups.map(([label, kind]) => {
        const list = rows.filter((r) => r.kind === kind);
        return list.length ? (
          <div key={kind} className="mt-6">
            <h3 className="font-display text-2xl text-ink">{label}</h3>
            <ul className="mt-3 space-y-3">{list.map((c) => <RoasterCard key={c.id} c={c} accent={accent} onChange={reload} />)}</ul>
          </div>
        ) : null;
      })}
    </section>
  );
}

export default function CommissionsTab({ accent, tier }: { accent: string; tier: PersonaTier }) {
  const persona = tier;
  if (persona === "roaster") return <RoasterView accent={accent} />;
  if (persona === "patron") return <PatronView accent={accent} />;
  return (
    <section aria-label="Commissions">
      <h2 className="font-display text-3xl text-ink">Commissions</h2>
      <p className="mt-2 max-w-2xl text-sm text-slate">Commissions are for Patrons, who commission Foundry lots, and for the roasters who fulfill them.</p>
      <Link to="/patron" className={`${btn} mt-4 inline-block`} style={{ borderColor: accent, color: accent }}>ABOUT PATRON ACCESS →</Link>
    </section>
  );
}
