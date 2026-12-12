/**
 * Fermentation Lab capacity calendar (farmer tool `fermentation-lab`, "Capacity" tab; Phase 2 of the Lot-to-Roast pipeline).
 * The farmer lists tanks, then opens weekly slots per tank with a kg capacity. Roasters read OPEN slots (RLS, read-only);
 * booking arrives with the Phase 3 lifecycle. One column of tap-sized rows, so it works on a phone in the field.
 */
import { useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { Field, FormError, SelectInput, TextInput } from "@/components/primitives/biztools";
import ToolEmpty from "@/components/app/ToolEmpty";
import SampleData from "@/components/app/SampleData";
import { hasSample } from "@/lib/sampleData";
import { addSlots, addTank, archiveTank, deleteSlot, updateSlot, useLabSlots } from "@/lib/labSlotsData";
import {
  STATUS_HELP, STATUS_LABEL, TANK_KINDS, canDelete, emptyWeeks, fillPct, freeKg, isoOfLocal, nextStatuses, slotFor, totals, validateSlot, validateTank,
  weekLabel, weeksFrom, type LabSlot, type LabTank, type SlotStatus,
} from "@/lib/labSlots";

const GREEN = "var(--c-farmer)";
const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";
const STEP = 8;

const tone = (s: SlotStatus) => (s === "open" ? GREEN : s === "booked" ? "var(--oxblood)" : "var(--slate)");

function Chip({ status }: { status: SlotStatus }) {
  return (
    <span className={`border px-1.5 py-0.5 ${mono}`} style={{ borderColor: tone(status), color: tone(status) }}>
      {STATUS_LABEL[status]}
    </span>
  );
}

function Stat({ label, kg }: { label: string; kg: number }) {
  return (
    <div className="border border-[var(--hairline)] p-3">
      <p className={`${mono} text-slate`}>{label}</p>
      <p className="mt-1 font-mono text-xl text-ink">{kg.toLocaleString()} <span className="text-[11px] text-slate">KG</span></p>
    </div>
  );
}

function TankForm({ accountId, existing, onDone, onCancel }: { accountId: string; existing: LabTank[]; onDone: () => void; onCancel?: () => void }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<(typeof TANK_KINDS)[number]>("tank");
  const [cap, setCap] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const bad = validateTank({ name, capacity: cap, notes }, existing);
    if (bad) return setErr(bad);
    setBusy(true);
    setErr(null);
    try {
      await addTank(accountId, { name, kind, capacity_kg: Number(cap), notes });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form data-testid="tank-form" className="mt-3 border border-[var(--hairline)] p-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <p className={`${mono} font-medium`} style={{ color: GREEN }}>ADD A TANK, BED OR DRUM</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        <Field label="NAME"><TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Tank 1" maxLength={60} autoComplete="off" /></Field>
        <Field label="TYPE">
          <SelectInput value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            {TANK_KINDS.map((k) => <option key={k} value={k}>{k.toUpperCase()}</option>)}
          </SelectInput>
        </Field>
        <Field label="MAX CHERRY — KG"><TextInput inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} placeholder="400" /></Field>
      </div>
      <div className="mt-3"><Field label="NOTES (OPTIONAL)"><TextInput value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Stainless, shaded, drains to the pit" maxLength={500} /></Field></div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className={`min-h-[44px] border px-4 py-2 ${mono} font-medium disabled:opacity-50`} style={{ borderColor: GREEN, color: GREEN }}>SAVE TANK →</button>
        {onCancel && <button type="button" onClick={onCancel} className={`${mono} text-slate underline`}>CANCEL</button>}
        <FormError msg={err} />
      </div>
    </form>
  );
}

function SlotEditor({ tank, monday, slot, slots, today, accountId, onDone }: { tank: LabTank; monday: string; slot: LabSlot | null; slots: LabSlot[]; today: string; accountId: string; onDone: () => void }) {
  const [cap, setCap] = useState(String(slot?.capacity_kg ?? tank.capacity_kg));
  const [booked, setBooked] = useState(String(slot?.booked_kg ?? 0));
  const [status, setStatus] = useState<SlotStatus>(slot?.status ?? "open");
  const [notes, setNotes] = useState(slot?.notes ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const choices = slot ? [slot.status, ...nextStatuses(slot.status)] : (["open", "held"] as SlotStatus[]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    const bad = validateSlot({ tank, monday, capacity: cap, today, notes }, slots, tank.id, slot?.id);
    if (bad) return setErr(bad);
    const b = Number(booked);
    if (!Number.isFinite(b) || b < 0) return setErr("BOOKED KG IS 0 OR MORE.");
    if (b > Number(cap)) return setErr("BOOKED KG IS ABOVE THE SLOT CAPACITY.");
    if (status === "booked" && b <= 0) return setErr("A BOOKED SLOT NEEDS BOOKED KG ABOVE 0.");
    void run(async () => {
      if (!slot) {
        await addSlots(accountId, tank.id, [monday], Number(cap), { status: status === "held" ? "held" : "open", notes: notes.trim() || null });
      } else {
        await updateSlot(slot.id, { capacity_kg: Number(cap), booked_kg: b, status, notes: notes.trim() || null });
      }
    });
  };

  return (
    <div data-testid="slot-editor" className="border-t border-dotted border-[var(--hairline)] bg-[var(--parchment-deep)] p-3">
      <p className={`${mono} text-slate`}>{tank.name} · {weekLabel(monday)}{slot ? "" : " · NEW SLOT"}</p>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <Field label={`CAPACITY — KG (TANK MAX ${tank.capacity_kg})`}><TextInput inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} /></Field>
        {slot && <Field label="BOOKED — KG"><TextInput inputMode="decimal" value={booked} onChange={(e) => setBooked(e.target.value)} /></Field>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Status">
        {choices.map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} title={STATUS_HELP[s]}
            className={`min-h-[44px] flex-1 border px-3 py-2 ${mono} font-medium`}
            style={{ borderColor: status === s ? tone(s) : "var(--hairline)", color: status === s ? tone(s) : "var(--slate)" }}>
            {STATUS_LABEL[s]}
          </button>
        ))}
      </div>
      <p className="mt-1 text-[12px] text-slate">{STATUS_HELP[status]}.</p>
      <div className="mt-3"><Field label="NOTE (OPTIONAL)"><TextInput value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reserved for the washed Gesha lot" maxLength={500} /></Field></div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={save} className={`min-h-[44px] border px-4 py-2 ${mono} font-medium disabled:opacity-50`} style={{ borderColor: GREEN, color: GREEN }}>
          {slot ? "SAVE SLOT" : "OPEN THIS WEEK"} →
        </button>
        {slot && canDelete(slot) && (
          <button type="button" disabled={busy} onClick={() => void run(() => deleteSlot(slot.id))} className={`min-h-[44px] px-2 ${mono} text-oxblood underline`}>DELETE SLOT</button>
        )}
        <button type="button" onClick={onDone} className={`${mono} text-slate underline`}>CLOSE</button>
        <FormError msg={err} />
      </div>
    </div>
  );
}

export function LabCalendar() {
  const { user } = useAuth();
  const lab = useLabSlots();
  const today = useMemo(() => isoOfLocal(new Date()), []);
  const [count, setCount] = useState(STEP);
  const [sel, setSel] = useState<{ tank: string; monday: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const weeks = useMemo(() => weeksFrom(today, count), [today, count]);
  const tanks = lab.tanks.filter((t) => !t.archived);
  const sum = totals(lab.slots, weeks);
  const sampleOn = hasSample(lab.tanks) || hasSample(lab.slots);

  if (!user) return <p className="mt-3 text-slate">Sign in to publish your capacity.</p>;
  if (!lab.loaded) return <div className="mt-3"><ToolEmpty loading what="" action="" /></div>;
  if (lab.error)
    return (
      <div role="status" className="mt-4 border border-dashed border-[var(--hairline)] p-5">
        <p className={`${mono} text-oxblood`}>{lab.error}</p>
        <p className="mt-2 text-sm text-slate">Your batch log and QC checks still work. The calendar appears here as soon as the scheduling update is live.</p>
      </div>
    );

  const done = (m: string) => { setSel(null); setAdding(false); setMsg(m); setErr(null); lab.reload(); };

  const openMany = async (t: LabTank) => {
    setErr(null);
    setMsg(null);
    const free = emptyWeeks(lab.slots, t.id, weeks.slice(0, 4), today);
    if (!free.length) return setErr("THE NEXT 4 WEEKS ALREADY HAVE SLOTS.");
    try {
      await addSlots(user.id, t.id, free, t.capacity_kg);
      done(`${free.length} WEEK${free.length === 1 ? "" : "S"} OPENED ON ${t.name.toUpperCase()}`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const archive = async (t: LabTank) => {
    setErr(null);
    try {
      await archiveTank(t.id);
      done(`${t.name.toUpperCase()} ARCHIVED`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div data-testid="lab-calendar" className="mt-4">
      <p className="caption">CAPACITY CALENDAR — WEEKLY SLOTS PER TANK · ROASTERS SEE OPEN KG, READ-ONLY</p>

      {tanks.length === 0 ? (
        <>
          <div className="mt-3">
            <ToolEmpty
              what="Publish the fermentation capacity you can offer: add a tank, then open the weeks it is free. Roasters see your open kilograms and commission against them."
              action="Add your first tank"
              onAction={() => document.querySelector<HTMLInputElement>("[data-testid=tank-form] input")?.focus()}
            />
          </div>
          <TankForm accountId={user.id} existing={lab.tanks} onDone={() => done("TANK SAVED")} />
        </>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Stat label={`OPEN · ${weeks.length} WK`} kg={sum.open} />
            <Stat label="HELD" kg={sum.held} />
            <Stat label="BOOKED" kg={sum.booked} />
          </div>
          {msg && <p className={`mt-2 ${mono} font-semibold`} style={{ color: GREEN }}>{msg} ✓</p>}
          <FormError msg={err} />

          {tanks.map((t) => (
            <section key={t.id} data-testid="lab-tank" className="mt-4 border border-[var(--hairline)]">
              <header className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div>
                  <p className="font-medium text-ink">{t.name}{t.is_sample && <span className={`ml-2 ${mono} text-oxblood`}>SAMPLE</span>}</p>
                  <p className={`${mono} text-slate`}>{t.kind} · MAX {t.capacity_kg} KG{t.notes ? ` · ${t.notes}` : ""}</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={() => void openMany(t)} className={`min-h-[44px] border px-3 py-2 ${mono}`} style={{ borderColor: GREEN, color: GREEN }}>OPEN NEXT 4 WEEKS</button>
                  <button type="button" onClick={() => void archive(t)} className={`${mono} text-slate underline`}>ARCHIVE</button>
                </div>
              </header>
              <ul>
                {weeks.map((w) => {
                  const s = slotFor(lab.slots, t.id, w);
                  const isSel = sel?.tank === t.id && sel.monday === w;
                  return (
                    <li key={w} className="border-t border-[var(--hairline)]">
                      <button type="button" onClick={() => setSel(isSel ? null : { tank: t.id, monday: w })} aria-expanded={isSel}
                        className="flex min-h-[52px] w-full items-center gap-3 px-3 py-2 text-left">
                        <span className={`w-[124px] shrink-0 whitespace-nowrap ${mono} text-slate`}>{weekLabel(w)}</span>
                        {s ? (
                          <>
                            <Chip status={s.status} />
                            <span className="relative h-2 min-w-[40px] flex-1 bg-[var(--parchment-deep)]" aria-hidden>
                              <span className="absolute inset-y-0 left-0" style={{ width: `${s.status === "open" ? 100 - fillPct(s) : s.status === "held" ? 100 : fillPct(s)}%`, background: tone(s.status), opacity: s.status === "held" ? 0.45 : 1 }} />
                            </span>
                            <span className="w-[72px] shrink-0 text-right font-mono text-[11px] text-ink">
                              {s.status === "booked" || s.status === "done" ? s.booked_kg : freeKg(s)} KG
                            </span>
                          </>
                        ) : (
                          <span className={`${mono} text-slate`}>— NO SLOT · TAP TO OPEN</span>
                        )}
                      </button>
                      {isSel && <SlotEditor key={`${t.id}-${w}`} tank={t} monday={w} slot={s} slots={lab.slots} today={today} accountId={user.id} onDone={() => done("SLOT SAVED")} />}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          <div className="mt-3 flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => setCount((c) => c + STEP)} className={`min-h-[44px] ${mono} text-slate underline`}>SHOW {STEP} MORE WEEKS</button>
            {!adding && <button type="button" onClick={() => setAdding(true)} className={`min-h-[44px] ${mono} underline`} style={{ color: GREEN }}>+ ADD ANOTHER TANK</button>}
          </div>
          {adding && <TankForm accountId={user.id} existing={lab.tanks} onDone={() => done("TANK SAVED")} onCancel={() => setAdding(false)} />}
        </>
      )}

      {(tanks.length === 0 || sampleOn) && <SampleData set="lab" present={sampleOn} onChange={lab.reload} />}
    </div>
  );
}
