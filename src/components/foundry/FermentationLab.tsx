/**
 * Fermentation Lab (farmer tool `fermentation-lab`): a step-by-step wizard per Field Manual process.
 * Steps, targets and critical notes come verbatim from FIELD_RECIPES (Flavor Foundry Menu, Edition II).
 * Each step takes a photo (camera input or live getUserMedia) and readings — pH, Brix, temp, time —
 * written to the ledger and, optionally, the Feed. Each stage embeds the QC SOP check form:
 * pass/fail, measured vs target, signer, photo required — the records ledger verification reads.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { FIELD_RECIPES } from "@/lib/menuCards.generated";
import { qcMissing, recipeTargets, stageOfStep, STAGE_LABEL, type LabStage } from "@/lib/customLot";
import { logEntry, recordQc, uploadFermentPhoto } from "@/lib/fermentLab";
import { Field, FormError, SelectInput, TextInput } from "@/components/primitives/biztools";
import { CustomLotPipeline } from "@/components/foundry/CustomLots";
import { usePipeline } from "@/lib/usePipeline";
import { LabCalendar } from "@/components/foundry/LabCalendar";
import KDenseFermentationWorkbench from "@/components/foundry/KDenseFermentationWorkbench";
import {
  NATURE_PARAMETER_PRESETS,
  analyzeWithScientificParameters,
} from "@/lib/kdenseWorkflow";

const GREEN = "var(--c-farmer)";
const mono = "font-mono text-[10px] uppercase tracking-[0.14em]";
const num = (s: string) => (s.trim() === "" ? null : Number(s));

/** Photo from the camera input (capture=environment) or a live getUserMedia frame. */
function PhotoCapture({ value, onChange, label }: { value: Blob | null; onChange: (b: Blob | null) => void; label: string }) {
  const [live, setLive] = useState(false);
  const [camErr, setCamErr] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const preview = useMemo(() => (value ? URL.createObjectURL(value) : null), [value]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setLive(false);
  };
  useEffect(() => stop, []);
  const start = async () => {
    setCamErr(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      stream.current = s;
      setLive(true);
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
      });
    } catch {
      setCamErr("CAMERA UNAVAILABLE — USE THE PHOTO BUTTON.");
    }
  };
  const snap = () => {
    const v = video.current;
    if (!v) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => b && onChange(b), "image/jpeg", 0.85);
    stop();
  };
  return (
    <div>
      <p className={`${mono} text-slate`}>{label}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <label className={`min-h-[44px] cursor-pointer border px-3 py-2 ${mono}`} style={{ borderColor: GREEN, color: GREEN }}>
          TAKE / CHOOSE PHOTO
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
        </label>
        {!live ? (
          <button type="button" onClick={start} className={`min-h-[44px] border border-[var(--hairline)] px-3 py-2 ${mono} text-slate`}>
            LIVE CAMERA
          </button>
        ) : (
          <>
            <button type="button" onClick={snap} className={`min-h-[44px] border px-3 py-2 ${mono}`} style={{ borderColor: GREEN, color: GREEN }}>
              CAPTURE
            </button>
            <button type="button" onClick={stop} className={`${mono} text-slate underline`}>
              CLOSE
            </button>
          </>
        )}
        {value && (
          <button type="button" onClick={() => onChange(null)} className={`${mono} text-slate underline`}>
            REMOVE
          </button>
        )}
      </div>
      {live && <video ref={video} playsInline muted className="mt-2 w-full max-w-sm border border-[var(--hairline)]" />}
      {preview && <img src={preview} alt="Captured step" className="mt-2 max-h-48 border border-[var(--hairline)]" />}
      <FormError msg={camErr} />
    </div>
  );
}

function QcForm({ recipe, stage, lot, entryId }: { recipe: number; stage: LabStage; lot: string | null; entryId: string | null }) {
  const { user } = useAuth();
  const r = FIELD_RECIPES.find((x) => x.number === recipe)!;
  const targets = recipeTargets(r);
  const [pick, setPick] = useState("0");
  const [custom, setCustom] = useState("");
  const [measured, setMeasured] = useState("");
  const [passed, setPassed] = useState<boolean | null>(null);
  const [signer, setSigner] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const t = pick === "custom" ? { check: custom, target: "" } : targets[Number(pick)] ?? { check: custom, target: "" };

  const submit = async () => {
    setErr(null);
    setOk(null);
    const missing = qcMissing({ measured, signer, photo: photo ? "x" : null });
    if (!t.check.trim()) missing.unshift("CHECK");
    if (passed === null) missing.push("PASS / FAIL");
    if (missing.length) return setErr(`REQUIRED: ${missing.join(", ")}`);
    if (!user) return setErr("SIGN IN TO SIGN A QC CHECK.");
    try {
      const path = await uploadFermentPhoto(photo!, user.id);
      const res = await recordQc({ recipe, stage, check: t.check, target: t.target, measured, passed: passed!, signer, photo: path, entry: entryId, lot });
      setOk(`QC ${res.passed ? "PASS" : "FAIL"} SIGNED TO THE LEDGER ✓`);
      setMeasured("");
      setPassed(null);
      setPhoto(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="mt-4 border border-[var(--hairline)] p-3">
      <p className={`${mono} font-medium`} style={{ color: GREEN }}>
        QC SOP CHECK — {STAGE_LABEL[stage]}
      </p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <Field label="CHECK">
          <SelectInput value={pick} onChange={(e) => setPick(e.target.value)}>
            {targets.map((x, i) => (
              <option key={i} value={i}>
                {x.check}
              </option>
            ))}
            <option value="custom">OTHER CHECK…</option>
          </SelectInput>
        </Field>
        {pick === "custom" ? (
          <Field label="CHECK NAME">
            <TextInput value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Cut test" />
          </Field>
        ) : (
          <Field label="TARGET — FIELD MANUAL">
            <p className="py-1.5 font-mono text-xs text-ink">{t.target || "—"}</p>
          </Field>
        )}
        <Field label="MEASURED">
          <TextInput value={measured} onChange={(e) => setMeasured(e.target.value)} placeholder="as read on the instrument" />
        </Field>
        <Field label="SIGNER">
          <TextInput value={signer} onChange={(e) => setSigner(e.target.value)} placeholder="Full name" />
        </Field>
      </div>
      <div className="mt-3 flex gap-2">
        {([true, false] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            onClick={() => setPassed(v)}
            className={`min-h-[44px] flex-1 border px-3 py-2 ${mono} font-medium`}
            style={{ borderColor: passed === v ? (v ? GREEN : "var(--oxblood)") : "var(--hairline)", color: v ? GREEN : "var(--oxblood)" }}
            aria-pressed={passed === v}
          >
            {v ? "PASS" : "FAIL"}
          </button>
        ))}
      </div>
      <div className="mt-3">
        <PhotoCapture value={photo} onChange={setPhoto} label="PHOTO — REQUIRED" />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={submit} className={`min-h-[44px] border px-4 py-2 ${mono} font-medium`} style={{ borderColor: GREEN, color: GREEN }}>
          SIGN QC CHECK →
        </button>
        <FormError msg={err} />
        {ok && <span className={`${mono} font-semibold`} style={{ color: GREEN }}>{ok}</span>}
      </div>
    </div>
  );
}

function BatchLog() {
  const { user } = useAuth();
  const { data } = usePipeline();
  const [recipeNo, setRecipeNo] = useState(FIELD_RECIPES[0]?.number ?? 1);
  const [step, setStep] = useState(0);
  const [lot, setLot] = useState<string>("");
  const [reading, setReading] = useState({ ph: "", brix: "", temp: "", minutes: "", note: "" });
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [post, setPost] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [lastEntry, setLastEntry] = useState<string | null>(null);

  const recipe = FIELD_RECIPES.find((r) => r.number === recipeNo)!;
  const stage = stageOfStep(recipe.steps[step] ?? "");
  const myLots = (data?.lots ?? []).filter((l) => l.farmer_account_id === user?.id);

  const liveDiagnostic = useMemo(() => {
    const phVal = num(reading.ph);
    const brixVal = num(reading.brix);
    const tempVal = num(reading.temp);
    if (phVal === null && brixVal === null && tempVal === null) return null;
    if (
      (phVal !== null && Number.isNaN(phVal)) ||
      (brixVal !== null && Number.isNaN(brixVal)) ||
      (tempVal !== null && Number.isNaN(tempVal))
    ) {
      return null;
    }
    const elapsed = num(reading.minutes);
    const procLower = recipe.title.toLowerCase();
    const process = procLower.includes("anaerobic")
      ? "anaerobic"
      : procLower.includes("natural")
      ? "natural"
      : procLower.includes("honey")
      ? "honey"
      : "washed";
    return analyzeWithScientificParameters(NATURE_PARAMETER_PRESETS[0], {
      lotCode: lot || `RECIPE-${recipe.number}`,
      process,
      brixInitial: brixVal ?? 21.0,
      currentPh: phVal ?? 4.35,
      tankTempC: tempVal ?? 20.0,
      elapsedHours: elapsed && !Number.isNaN(elapsed) ? Math.max(1, Math.round(elapsed / 60)) : 24,
      parchmentMoisturePct: 11.4,
      beanTempC: tempVal ? Math.min(44, tempVal + 11) : 33.0,
      ambientRhPct: 65,
      bedDays: 10,
      nightTempC: 18.8,
    });
  }, [reading.ph, reading.brix, reading.temp, reading.minutes, lot, recipe.number, recipe.title]);

  const save = async () => {
    setErr(null);
    setOk(null);
    const vals = { ph: num(reading.ph), brix: num(reading.brix), temp: num(reading.temp), minutes: num(reading.minutes) };
    if (Object.values(vals).some((v) => v !== null && Number.isNaN(v))) return setErr("READINGS MUST BE NUMBERS.");
    if (vals.ph !== null && (vals.ph < 0 || vals.ph > 14)) return setErr("PH IS 0–14.");
    if (Object.values(vals).every((v) => v === null) && !photo) return setErr("RECORD AT LEAST ONE READING OR A PHOTO.");
    if (!user) return setErr("SIGN IN TO LOG A READING.");
    try {
      const path = photo ? await uploadFermentPhoto(photo, user.id) : null;
      const res = await logEntry({ recipe: recipeNo, step, stage, ...vals, minutes: vals.minutes === null ? null : Math.round(vals.minutes), photo: path, note: reading.note, lot: lot || null, post });
      setLastEntry(res.entryId);
      setOk(`ENTRY WRITTEN TO THE LEDGER${res.postId ? " · POSTED TO FEED" : ""} ✓`);
      setReading({ ph: "", brix: "", temp: "", minutes: "", note: "" });
      setPhoto(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div>
      <p className="caption">FERMENTATION LAB — {FIELD_RECIPES.length} FIELD MANUAL PROCESSES · EVERY READING AND QC CHECK IS A LEDGER LEAF</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="PROCESS">
          <SelectInput
            value={recipeNo}
            onChange={(e) => {
              setRecipeNo(Number(e.target.value));
              setStep(0);
            }}
          >
            {FIELD_RECIPES.map((r) => (
              <option key={r.number} value={r.number}>
                {r.number} · {r.title}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={`CUSTOM LOT (${myLots.length})`}>
          <SelectInput value={lot} onChange={(e) => setLot(e.target.value)}>
            <option value="">NOT TIED TO A LOT</option>
            {myLots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
      <Link to={`/app/market?tab=community#field-${recipe.number}`} className={`mt-2 inline-block ${mono} underline`} style={{ color: GREEN }}>
        FULL RECIPE CARD →
      </Link>

      <ol className="mt-4 flex flex-wrap gap-1" aria-label="Steps">
        {recipe.steps.map((_, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => setStep(i)}
              className={`min-h-[36px] min-w-[36px] border font-mono text-[10px]`}
              style={{ borderColor: i === step ? GREEN : "var(--hairline)", color: i === step ? GREEN : "var(--slate)" }}
              aria-current={i === step ? "step" : undefined}
            >
              {i + 1}
            </button>
          </li>
        ))}
      </ol>

      <article className="mt-3 border border-[var(--hairline)] p-4">
        <p className={`${mono} text-slate`}>
          STEP {step + 1} / {recipe.steps.length} · {STAGE_LABEL[stage]}
        </p>
        <p className="mt-2 text-base leading-snug text-ink">{recipe.steps[step]}</p>
        {recipe.criticalNote && (
          <p className="mt-3 border-l-2 pl-3 text-sm text-slate" style={{ borderColor: "var(--oxblood)" }}>
            <span className={`${mono} text-[var(--oxblood)]`}>CRITICAL · </span>
            {recipe.criticalNote}
          </p>
        )}
        {recipe.targets && (
          <table className="mt-3 w-full border-collapse font-mono text-[11px]">
            <thead>
              <tr>
                {recipe.targets.header.map((h) => (
                  <th key={h} className="border-b border-[var(--hairline)] py-1 text-left uppercase tracking-[0.1em] text-slate">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recipe.targets.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((c, j) => (
                    <td key={j} className="border-b border-dotted border-[var(--hairline)] py-1 text-ink">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="PH">
            <TextInput inputMode="decimal" value={reading.ph} onChange={(e) => setReading((r) => ({ ...r, ph: e.target.value }))} />
          </Field>
          <Field label="BRIX — °BX">
            <TextInput inputMode="decimal" value={reading.brix} onChange={(e) => setReading((r) => ({ ...r, brix: e.target.value }))} />
          </Field>
          <Field label="TEMP — °C">
            <TextInput inputMode="decimal" value={reading.temp} onChange={(e) => setReading((r) => ({ ...r, temp: e.target.value }))} />
          </Field>
          <Field label="TIME — MIN ELAPSED">
            <TextInput inputMode="numeric" value={reading.minutes} onChange={(e) => setReading((r) => ({ ...r, minutes: e.target.value }))} />
          </Field>
        </div>
        {liveDiagnostic && (
          <div className="mt-3 border border-[var(--hairline)] bg-[var(--parchment-deep)]/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
              <span className="font-semibold text-ink">
                K-DENSE LIVE EVALUATION · {liveDiagnostic.overallStatus}
              </span>
              <span className="tabular-nums text-slate">
                TSI {liveDiagnostic.thermalStressIndex.toFixed(2)} · WASH ETA{" "}
                {liveDiagnostic.recommendedWashWindowHours === 0
                  ? "FLUSH NOW"
                  : `${liveDiagnostic.recommendedWashWindowHours}h`}
              </span>
            </div>
            <p className="mt-1 text-xs text-ink">
              {liveDiagnostic.stages.find((s) => s.status === liveDiagnostic.overallStatus)?.actionProtocol ??
                liveDiagnostic.stages[0]?.actionProtocol}
            </p>
          </div>
        )}
        <div className="mt-3">
          <Field label="NOTE">
            <TextInput value={reading.note} onChange={(e) => setReading((r) => ({ ...r, note: e.target.value }))} placeholder="What you saw, smelled, felt" />
          </Field>
        </div>
        <div className="mt-3">
          <PhotoCapture value={photo} onChange={setPhoto} label="STEP PHOTO" />
        </div>
        <label className={`mt-3 flex items-center gap-2 ${mono} text-slate`}>
          <input type="checkbox" checked={post} onChange={(e) => setPost(e.target.checked)} /> POST THIS ENTRY TO THE FEED
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} className={`min-h-[64px] border px-5 py-2 ${mono} font-medium`} style={{ borderColor: GREEN, color: GREEN }}>
            LOG STEP {step + 1} →
          </button>
          {step < recipe.steps.length - 1 && (
            <button type="button" onClick={() => setStep(step + 1)} className={`${mono} text-slate underline`}>
              NEXT STEP
            </button>
          )}
          <FormError msg={err} />
          {ok && <span className={`${mono} font-semibold`} style={{ color: GREEN }}>{ok}</span>}
        </div>

        <QcForm key={`${recipeNo}-${stage}`} recipe={recipeNo} stage={stage} lot={lot || null} entryId={lastEntry} />
      </article>

      <section className="mt-8">
        <CustomLotPipeline accent={GREEN} scope="mine" />
      </section>
    </div>
  );
}

/** Three tabs: K-DENSE LAB (Hypothesis-Biomarker-Threshold-Action), step-by-step BATCH LOG, and CAPACITY calendar. */
export function FermentationLab() {
  const [params, setParams] = useSearchParams();
  const tab: "kdense" | "log" | "capacity" =
    params.get("lab") === "capacity" ? "capacity" : params.get("lab") === "log" ? "log" : "kdense";
  const pick = (t: "kdense" | "log" | "capacity") =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (t === "kdense") n.delete("lab");
      else n.set("lab", t);
      return n;
    }, { replace: true });
  return (
    <div>
      <div role="tablist" aria-label="Fermentation Lab" className="mb-4 flex gap-1 border-b border-[var(--hairline)]">
        {(
          [
            ["kdense", "K-DENSE LAB"],
            ["log", "BATCH LOG"],
            ["capacity", "CAPACITY"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => pick(k)}
            className={`min-h-[44px] flex-1 border-b-2 px-4 py-2 sm:flex-none ${mono} font-medium`}
            style={{ borderColor: tab === k ? GREEN : "transparent", color: tab === k ? GREEN : "var(--slate)" }}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "kdense" ? <KDenseFermentationWorkbench /> : tab === "capacity" ? <LabCalendar /> : <BatchLog />}
    </div>
  );
}
