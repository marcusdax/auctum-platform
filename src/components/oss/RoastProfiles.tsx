/**
 * ROASTER · recipe-versioning extensions
 *
 *  - ArtisanImport  (artisan-roaster-scope/artisan): read a real `.alog`
 *    roast profile, derive TP / DRY / FCs / DROP / DTR / weight loss / RoR,
 *    and chain it into public.recipe_versions with the measured curve.
 *  - CroasterLive   (Croaster, MIT): log BT/ET live over Web Bluetooth, mark
 *    CHARGE / DRY / FCs / DROP, and chain the roast the same way.
 *  - RecipeDiff     (Brewtarget recipe comparison): field-by-field diff of
 *    any two versions plus a curve overlay with ΔBT at matched time points.
 */
import ToolEmpty from "@/components/app/ToolEmpty";
import SampleData from "@/components/app/SampleData";
import { hasSample } from "@/lib/sampleData";
import GuideLink from "@/components/app/GuideLink";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { readAlog, sampleCurve, type RoastProfile } from "@/lib/alog";
import { hash8 } from "@/components/primitives/biztools";
import { Btn, Cap, Err, In, Lbl, LineChart, Receipt, Sel, Table, mmss } from "@/components/oss/kit";
import { sha256Hex } from "@/lib/hash";
import { DEMO_SPEED, bluetoothAvailable, buildProfile, connectBluetooth, logCsv, simulate, type Connection, type Marks, type Reading } from "@/lib/croaster";

const ROASTER = "var(--c-roaster)";

import { useRecipeData, type Recipe, type Version } from "@/components/oss/recipeData";
export type { Recipe, Version };

/* ------------------------------------------------------------------ */
/* Artisan .alog import                                                */
/* ------------------------------------------------------------------ */

/** Chain one roast profile after `latest` as the recipe's next version (Artisan import and Croaster
 *  live roasts share this): SHA-256 over the content and its parent hash. */
export async function chainRoast(recipeId: string, prof: RoastProfile, latest: Version | null, source = "Artisan .alog import"): Promise<{ row: Version | null; ok: boolean; reason?: string }> {
  const m = prof.milestones;
  if (m.chargeTempC == null || !m.drop || prof.durationS == null) return { row: null, ok: false, reason: "NO CHARGE / DROP EVENTS — MARK THEM, THEN SAVE AGAIN" };
  const nextVersion = (latest?.version ?? 0) + 1;
  const prevHash = latest?.hash ?? "0x0";
  const curve = sampleCurve(prof.bt, 48);
  const notes = [
    `${source} — ${prof.title}`,
    prof.beans ? `beans ${prof.beans}` : null,
    prof.roastDate ? `roasted ${prof.roastDate}` : null,
    prof.roasterType ? `on ${prof.roasterType}` : null,
    m.turningPoint ? `TP ${mmss(m.turningPoint.t)} @ ${m.turningPoint.temp}°C` : null,
    m.dryEnd ? `DRY ${mmss(m.dryEnd.t)}` : null,
    m.fcStart ? `FCs ${mmss(m.fcStart.t)} @ ${m.fcStart.temp}°C` : null,
    prof.dtrPct != null ? `DTR ${prof.dtrPct}%` : null,
    prof.weightLossPct != null ? `loss ${prof.weightLossPct}%` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const charge = m.chargeTempC;
  const drop = m.drop.temp;
  const duration = Math.round(prof.durationS);
  // SHA-256 over the version's content and its parent hash — the chain the transparency log carries
  const hash = await sha256Hex(JSON.stringify({ selRecipe: recipeId, nextVersion, charge, drop, duration, prevHash, notes }));
  const row: Version = { id: `local-${hash.slice(0, 12)}`, recipe_id: recipeId, version: nextVersion, charge_temp_c: charge, drop_temp_c: drop, duration_s: duration, curve, notes, hash, prev_hash: prevHash };
  let ok = false;
  try {
    const { data, error } = await supabase
      .from("recipe_versions")
      .insert({ recipe_id: recipeId, version: nextVersion, charge_temp_c: charge, drop_temp_c: drop, duration_s: duration, curve, notes, hash, prev_hash: prevHash })
      .select()
      .maybeSingle();
    ok = !error;
    if (ok && data) row.id = (data as Version).id;
  } catch {
    ok = false;
  }
  return { row: ok ? row : { ...row, localOnly: true }, ok };
}

export function ArtisanImport() {
  const { recipes, versions, setVersions, loaded, createRecipe, reload } = useRecipeData();
  const [newName, setNewName] = useState("");
  const [pickedRecipe, setRecipeId] = useState("");
  const [profile, setProfile] = useState<RoastProfile | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const batchRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const recipeId = pickedRecipe || recipes[0]?.id || "";

  const parse = (text: string, name: string) => {
    setErr(null);
    setMsg(null);
    try {
      setProfile(readAlog(text));
      setFileName(name);
    } catch (e) {
      setProfile(null);
      setErr(`COULD NOT READ ${name.toUpperCase()} — ${(e as Error).message.toUpperCase()}`);
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5_000_000) {
      setErr("FILE OVER 5 MB — NOT AN ARTISAN PROFILE.");
      return;
    }
    parse(await f.text(), f.name);
  };

  const loadSample = async () => {
    try {
      const res = await fetch("/samples/r23-cold-front-honey-sample.alog");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      parse(await res.text(), "r23-cold-front-honey-sample.alog");
    } catch (e) {
      setErr(`SAMPLE UNAVAILABLE — ${(e as Error).message}`);
    }
  };

  const chainProfile = (prof: RoastProfile, latest: Version | null) => chainRoast(recipeId, prof, latest);

  const latestFor = () => versions.filter((v) => v.recipe_id === recipeId).sort((a, b) => b.version - a.version)[0] ?? null;

  const chain = async () => {
    if (!profile || !recipeId) return;
    setErr(null);
    setMsg(null);
    const r = await chainProfile(profile, latestFor());
    if (!r.row) return setErr(`PROFILE HAS ${r.reason}.`);
    setVersions((vs) => [...vs, r.row!]);
    if (r.ok) setMsg(`V${r.row.version} CHAINED FROM ARTISAN — ${hash8(r.row.hash!)} → PREV ${r.row.prev_hash === "0x0" ? "GENESIS" : hash8(r.row.prev_hash!)} · APPENDED TO THE TRANSPARENCY LOG`);
    else setErr("WRITE FAILED — VERSION HELD IN THIS SESSION ONLY. RETRY WHEN ONLINE.");
  };

  /** Watch-folder style batch: many .alog files at once, chained in file-name order (Artisan names carry the roast date). */
  const importBatch = async (files: File[]) => {
    if (!files.length || !recipeId) return;
    setErr(null);
    setMsg(null);
    let latest = latestFor();
    const done: string[] = [];
    const failed: string[] = [];
    for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
      if (f.size > 5_000_000) {
        failed.push(`${f.name} (over 5 MB)`);
        continue;
      }
      let prof: RoastProfile;
      try {
        prof = readAlog(await f.text());
      } catch (e) {
        failed.push(`${f.name} (${(e as Error).message})`);
        continue;
      }
      const r = await chainProfile(prof, latest);
      if (!r.row) {
        failed.push(`${f.name} (${r.reason?.toLowerCase()})`);
        continue;
      }
      setVersions((vs) => [...vs, r.row!]);
      setProfile(prof);
      setFileName(f.name);
      latest = r.row;
      done.push(`V${r.row.version}`);
      if (!r.ok) failed.push(`${f.name} (held locally — offline)`);
    }
    if (done.length) setMsg(`${done.length} PROFILES CHAINED: ${done.join(" → ")}`);
    if (failed.length) setErr(`NOT CHAINED: ${failed.join(" · ")}`.toUpperCase());
  };

  const m = profile?.milestones;
  const markers = m
    ? ([
        m.turningPoint && { t: m.turningPoint.t, label: "TP" },
        m.dryEnd && { t: m.dryEnd.t, label: "DRY" },
        m.fcStart && { t: m.fcStart.t, label: "FCs" },
        m.drop && { t: m.drop.t, label: "DROP" },
      ].filter(Boolean) as { t: number; label: string }[])
    : [];

  return (
    <div>
      <Cap>IMPORT ARTISAN ROAST PROFILES (.ALOG) — MEASURED CURVES BECOME CHAINED, LOGGED VERSIONS</Cap>
      {(!loaded || recipes.length === 0) && (
        <ToolEmpty
          loading={!loaded}
          what="Roast profiles turn your Artisan curves into versioned, chained recipes. Name your first recipe, then import a .alog (or load the sample profile to see how it works — nothing is saved until you chain it)."
          action="Add your first recipe"
          onAction={() => void createRecipe(newName || "My first roast")}
          extra={<><In aria-label="Recipe name" placeholder="Recipe name, e.g. House espresso" value={newName} onChange={(e) => setNewName(e.target.value)} className="mt-3 max-w-[300px]" /><GuideLink guide="roaster" /></>}
        />
      )}
      {loaded && (recipes.length === 0 || hasSample(recipes)) && <SampleData set="roast" present={hasSample(recipes)} onChange={reload} />}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void importBatch(Array.from(e.dataTransfer.files).filter((f) => /\.(alog|json|txt)$/i.test(f.name)));
        }}
        className="mt-2 border border-dashed px-3 py-3 text-center font-mono text-[10px] uppercase tracking-[0.12em] text-slate"
        style={{ borderColor: dragging ? ROASTER : "var(--hairline)" }}
      >
        DROP A DAY'S .ALOG FILES HERE — CHAINED IN FILE-NAME ORDER
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Sel aria-label="Recipe to import into" value={recipeId} onChange={(e) => setRecipeId(e.target.value)} className="max-w-[300px]">
          {recipes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Sel>
        <input ref={fileRef} type="file" accept=".alog,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
        <input ref={batchRef} type="file" multiple accept=".alog,.json" className="hidden" onChange={(e) => void importBatch(Array.from(e.target.files ?? []))} />
        <Btn accent={ROASTER} onClick={() => fileRef.current?.click()}>
          CHOOSE .ALOG / .JSON FILE
        </Btn>
        <Btn accent={ROASTER} onClick={() => batchRef.current?.click()}>
          IMPORT A FOLDER OF ROASTS
        </Btn>
        <Btn accent={ROASTER} onClick={loadSample}>
          LOAD SAMPLE PROFILE
        </Btn>
      </div>
      <Err msg={err} />

      {profile && m && (
        <div className="mt-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            {fileName} · {profile.title} {profile.beans ? `· ${profile.beans}` : ""} · {profile.mode === "F" ? "°F → °C CONVERTED" : "°C"}
          </p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            {[
              profile.roastDate && `ROASTED ${profile.roastDate}`,
              profile.roasterType && `ROASTER ${profile.roasterType}`,
              profile.operator && `OPERATOR ${profile.operator}`,
              profile.weightIn != null && `IN ${profile.weightIn}${profile.weightUnit ?? ""}`,
              profile.weightOut != null && `OUT ${profile.weightOut}${profile.weightUnit ?? ""}`,
              profile.artisanVersion && `ARTISAN ${profile.artisanVersion}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {profile.notes && <p className="mt-1 whitespace-pre-line text-xs text-ink">{profile.notes}</p>}
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            PREVIEW — CHAINS INTO RECIPE VERSIONING AS: CHARGE → CHARGE TEMP · DROP BT → DROP TEMP · CHARGE→DROP → DURATION · BT CURVE (≤48 PTS) · EVENTS + DTR + LOSS → NOTES
          </p>
          <div className="mt-2">
            <LineChart
              series={[
                { label: "BT — BEAN", color: ROASTER, points: profile.bt },
                { label: "ET — ENVIRONMENT", color: "var(--sage)", points: profile.et, dashed: true },
              ]}
              markers={markers}
            />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["CHARGE", m.chargeTempC != null ? `${m.chargeTempC}°C` : "—"],
              ["TURNING PT", m.turningPoint ? `${mmss(m.turningPoint.t)} · ${m.turningPoint.temp}°` : "—"],
              ["DRY END", m.dryEnd ? `${mmss(m.dryEnd.t)} · ${m.dryEnd.temp}°` : "—"],
              ["FIRST CRACK", m.fcStart ? `${mmss(m.fcStart.t)} · ${m.fcStart.temp}°` : "—"],
              ["DROP", m.drop ? `${mmss(m.drop.t)} · ${m.drop.temp}°` : "—"],
              ["DEV. TIME RATIO", profile.dtrPct != null ? `${profile.dtrPct}%` : "—"],
              ["WEIGHT LOSS", profile.weightLossPct != null ? `${profile.weightLossPct}%` : "—"],
              ["MEAN BT RoR", profile.meanRoR != null ? `${profile.meanRoR}°/MIN` : "—"],
            ].map(([k, v]) => (
              <div key={k} className="border border-[var(--hairline)] p-2">
                <Cap>{k}</Cap>
                <p className="mt-1 font-mono text-sm text-ink">{v}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Btn accent={ROASTER} solid onClick={chain}>
              CHAIN AS NEXT VERSION
            </Btn>
            <Receipt msg={msg} accent={ROASTER} />
          </div>
        </div>
      )}
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        ARTISAN .ALOG FILES ARE READ IN YOUR BROWSER — NOTHING IS UPLOADED UNTIL YOU CHAIN A VERSION
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Croaster live logging                                                */
/* ------------------------------------------------------------------ */

type MarkKey = keyof Marks;
const MARKS: [MarkKey, string][] = [["charge", "CHARGE"], ["dryEnd", "DRY END"], ["fcStart", "FIRST CRACK"], ["drop", "DROP"]];

export function CroasterLive() {
  const { recipes, versions, setVersions } = useRecipeData();
  const [pickedRecipe, setRecipeId] = useState("");
  const recipeId = pickedRecipe || recipes[0]?.id || "";
  const [conn, setConn] = useState<Connection | null>(null);
  const [demo, setDemo] = useState(false);
  const [log, setLog] = useState<Reading[]>([]);
  const [marks, setMarks] = useState<Marks>({});
  const [beans, setBeans] = useState("");
  const [wIn, setWIn] = useState("");
  const [wOut, setWOut] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const connRef = useRef<Connection | null>(null);
  const speed = demo ? DEMO_SPEED : 1;
  useEffect(() => () => void connRef.current?.stop(), []);

  const onReading = (r: Reading) => setLog((l) => (l.length > 4000 ? l : [...l, r]));
  const reset = () => {
    setLog([]);
    setMarks({});
    setErr(null);
    setMsg(null);
  };
  const started = (c: Connection, isDemo: boolean) => {
    reset();
    connRef.current = c;
    setConn(c);
    setDemo(isDemo);
  };
  const stop = async () => {
    await connRef.current?.stop();
    connRef.current = null;
    setConn(null);
  };
  const pair = async () => {
    setErr(null);
    try {
      started(await connectBluetooth(onReading, () => setConn(null)), false);
    } catch (e) {
      const m = (e as Error).message;
      if (!/cancel/i.test(m)) setErr(`COULD NOT CONNECT — ${m.toUpperCase()}`);
    }
  };

  const last = log[log.length - 1];
  const t0 = marks.charge ?? log[0]?.at;
  const elapsed = last && t0 ? Math.max(0, Math.round(((last.at - t0) / 1000) * speed)) : 0;
  const series = useMemo(() => {
    if (!t0) return { bt: [], et: [] };
    const pts = (k: "bt" | "et") => log.filter((r) => r.at >= t0 && r[k] != null).map((r) => ({ t: Math.round(((r.at - t0) / 1000) * speed), temp: r[k] as number }));
    return { bt: pts("bt"), et: pts("et") };
  }, [log, t0, speed]);
  const markers = t0 ? MARKS.filter(([k]) => marks[k] != null).map(([k, label]) => ({ t: Math.round(((marks[k]! - t0) / 1000) * speed), label })) : [];

  const mark = (k: MarkKey) => {
    if (!last) return;
    setMarks((m) => ({ ...m, [k]: last.at }));
    if (k === "drop") void stop();
  };

  const num = (s: string) => (s.trim() && Number(s) > 0 ? Number(s) : null);
  const profile = marks.charge && marks.drop
    ? buildProfile(log, marks, { title: `${last?.device ?? "Croaster"} roast ${new Date(marks.charge).toISOString().slice(0, 16).replace("T", " ")}`, beans: beans.trim() || undefined, weightIn: num(wIn), weightOut: num(wOut), speed })
    : null;

  const save = async () => {
    if (!profile || !recipeId) return;
    setErr(null);
    setMsg(null);
    const latest = versions.filter((v) => v.recipe_id === recipeId).sort((a, b) => b.version - a.version)[0] ?? null;
    const r = await chainRoast(recipeId, profile, latest, demo ? "Croaster demo roast" : "Croaster live roast");
    if (!r.row) return setErr(r.reason ?? "COULD NOT BUILD THE VERSION.");
    setVersions((vs) => [...vs, r.row!]);
    if (r.ok) setMsg(`V${r.row.version} CHAINED FROM CROASTER — ${hash8(r.row.hash!)} → PREV ${r.row.prev_hash === "0x0" ? "GENESIS" : hash8(r.row.prev_hash!)}`);
    else setErr("WRITE FAILED — SIGN IN AS THE RECIPE'S ROASTER, OR RETRY WHEN ONLINE. THE VERSION IS HELD IN THIS SESSION ONLY.");
  };

  const downloadCsv = () => {
    if (!log.length || !t0) return;
    const url = URL.createObjectURL(new Blob([logCsv(log, t0, speed)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `croaster-${new Date(t0).toISOString().slice(0, 16).replace(/[T:]/g, "-")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const pm = profile?.milestones;
  return (
    <div>
      <Cap>LOG A ROAST LIVE FROM A CROASTER (OPEN-SOURCE ESP32 THERMOCOUPLE LOGGER) — DROP BECOMES THE NEXT CHAINED VERSION</Cap>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Sel aria-label="Recipe to log into" value={recipeId} onChange={(e) => setRecipeId(e.target.value)} className="max-w-[300px]">
          {recipes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Sel>
        {conn ? (
          <Btn accent={ROASTER} onClick={() => void stop()}>
            DISCONNECT {conn.name.toUpperCase()}
          </Btn>
        ) : (
          <>
            <Btn accent={ROASTER} solid onClick={() => void pair()} disabled={!bluetoothAvailable()}>
              CONNECT OVER BLUETOOTH
            </Btn>
            <Btn accent={ROASTER} onClick={() => started(simulate(onReading), true)}>
              TRY THE DEMO ROAST
            </Btn>
          </>
        )}
      </div>
      {!bluetoothAvailable() && (
        <Cap className="mt-2">THIS BROWSER HAS NO WEB BLUETOOTH — USE CHROME OR EDGE (ANDROID, WINDOWS, MAC, CHROMEOS). ON IPHONE, RECORD IN ARTISAN AND IMPORT THE .ALOG.</Cap>
      )}
      <Err msg={err} />

      {log.length > 0 && (
        <div className="mt-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["BEAN TEMP (BT)", last?.bt != null ? `${last.bt}°C` : "—"],
              ["ENV. TEMP (ET)", last?.et != null ? `${last.et}°C` : "—"],
              ["BT RoR", last?.rorBt != null ? `${last.rorBt}°/MIN` : "—"],
              [marks.charge ? "SINCE CHARGE" : "WAITING FOR CHARGE", mmss(marks.charge ? elapsed : 0)],
            ].map(([k, v]) => (
              <div key={k} className="border border-[var(--hairline)] p-2" aria-live={k === "BEAN TEMP (BT)" ? "polite" : undefined}>
                <Cap>{k}</Cap>
                <p className="mt-1 font-mono text-sm text-ink">{v}</p>
              </div>
            ))}
          </div>
          <div className="mt-3">
            <LineChart
              series={[
                { label: "BT — BEAN", color: ROASTER, points: series.bt },
                { label: "ET — ENVIRONMENT", color: "var(--sage)", points: series.et, dashed: true },
              ]}
              markers={markers}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {MARKS.map(([k, label]) => (
              <Btn key={k} accent={ROASTER} solid={marks[k] == null} onClick={() => mark(k)} disabled={!conn || (k !== "charge" && !marks.charge) || marks[k] != null}>
                {marks[k] != null && t0 ? `${label} ${mmss(Math.round(((marks[k]! - t0) / 1000) * speed))}` : label}
              </Btn>
            ))}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <Lbl label="BEANS / LOT">
              <In value={beans} onChange={(e) => setBeans(e.target.value)} placeholder="e.g. LOT 26-007" />
            </Lbl>
            <Lbl label="GREEN WEIGHT IN (G)">
              <In value={wIn} onChange={(e) => setWIn(e.target.value)} inputMode="decimal" />
            </Lbl>
            <Lbl label="ROASTED WEIGHT OUT (G)">
              <In value={wOut} onChange={(e) => setWOut(e.target.value)} inputMode="decimal" />
            </Lbl>
          </div>
          {profile && pm && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["CHARGE", pm.chargeTempC != null ? `${pm.chargeTempC}°C` : "—"],
                ["TURNING PT", pm.turningPoint ? `${mmss(pm.turningPoint.t)} · ${pm.turningPoint.temp}°` : "—"],
                ["FIRST CRACK", pm.fcStart ? `${mmss(pm.fcStart.t)} · ${pm.fcStart.temp}°` : "—"],
                ["DROP", pm.drop ? `${mmss(pm.drop.t)} · ${pm.drop.temp}°` : "—"],
                ["DEV. TIME RATIO", profile.dtrPct != null ? `${profile.dtrPct}%` : "—"],
                ["WEIGHT LOSS", profile.weightLossPct != null ? `${profile.weightLossPct}%` : "—"],
                ["MEAN BT RoR", profile.meanRoR != null ? `${profile.meanRoR}°/MIN` : "—"],
                ["READINGS", String(series.bt.length)],
              ].map(([k, v]) => (
                <div key={k} className="border border-[var(--hairline)] p-2">
                  <Cap>{k}</Cap>
                  <p className="mt-1 font-mono text-sm text-ink">{v}</p>
                </div>
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Btn accent={ROASTER} solid onClick={() => void save()} disabled={!profile}>
              CHAIN AS NEXT VERSION
            </Btn>
            <Btn accent={ROASTER} onClick={downloadCsv}>
              DOWNLOAD THE RAW LOG (CSV)
            </Btn>
            {!conn && (
              <Btn accent={ROASTER} onClick={reset}>
                CLEAR
              </Btn>
            )}
            <Receipt msg={msg} accent={ROASTER} />
          </div>
        </div>
      )}
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        CROASTER (MIT) — ABOUT $15 OF PARTS. READINGS STAY IN YOUR BROWSER UNTIL YOU CHAIN A VERSION. ON WI-FI, CROASTER SPEAKS TO ARTISAN DIRECTLY — RECORD THERE AND USE ARTISAN IMPORT.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Version diff                                                         */
/* ------------------------------------------------------------------ */

function tempAt(curve: { t: number; temp: number }[], t: number): number | null {
  if (!curve.length) return null;
  if (t <= curve[0].t) return curve[0].temp;
  for (let i = 1; i < curve.length; i++) {
    if (curve[i].t >= t) {
      const a = curve[i - 1];
      const b = curve[i];
      const f = (t - a.t) / Math.max(b.t - a.t, 1e-9);
      return a.temp + f * (b.temp - a.temp);
    }
  }
  return null;
}

export function RecipeDiff() {
  const { recipes, versions } = useRecipeData();
  const [pickedRecipe, setRecipeId] = useState("");
  const [pickedA, setA] = useState<string>("");
  const [pickedB, setB] = useState<string>("");
  // derived defaults: first recipe; base = previous version, compare = latest
  const recipeId = pickedRecipe || recipes[0]?.id || "";

  const mine = useMemo(() => versions.filter((v) => v.recipe_id === recipeId).sort((x, y) => x.version - y.version), [versions, recipeId]);
  const a = mine.some((v) => v.id === pickedA) ? pickedA : (mine[mine.length - 2] ?? mine[0])?.id ?? "";
  const b = mine.some((v) => v.id === pickedB) ? pickedB : mine[mine.length - 1]?.id ?? "";

  const va = mine.find((v) => v.id === a);
  const vb = mine.find((v) => v.id === b);

  const fields: [string, (v: Version) => number | null, string][] = [
    ["CHARGE", (v) => v.charge_temp_c, "°C"],
    ["DROP", (v) => v.drop_temp_c, "°C"],
    ["DURATION", (v) => v.duration_s, "s"],
  ];

  const deltas = useMemo(() => {
    if (!va?.curve?.length || !vb?.curve?.length) return [];
    const end = Math.min(va.curve[va.curve.length - 1].t, vb.curve[vb.curve.length - 1].t);
    return [60, 120, 180, 240, 300, 360, 420, 480, 540].filter((t) => t <= end).map((t) => {
      const ta = tempAt(va.curve!, t);
      const tb = tempAt(vb.curve!, t);
      return { t, ta, tb, d: ta != null && tb != null ? tb - ta : null };
    });
  }, [va, vb]);

  return (
    <div>
      <Cap>COMPARE ANY TWO VERSIONS — WHAT CHANGED, AND WHERE ON THE CURVE</Cap>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Sel aria-label="Recipe to compare" value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
          {recipes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Sel>
        <Sel value={a} onChange={(e) => setA(e.target.value)} aria-label="Base version">
          {mine.map((v) => (
            <option key={v.id} value={v.id}>
              BASE V{v.version} · {hash8(v.hash)}
            </option>
          ))}
        </Sel>
        <Sel value={b} onChange={(e) => setB(e.target.value)} aria-label="Compared version">
          {mine.map((v) => (
            <option key={v.id} value={v.id}>
              COMPARE V{v.version} · {hash8(v.hash)}
            </option>
          ))}
        </Sel>
      </div>
      {mine.length < 2 && <Cap className="mt-3">ONE VERSION ON FILE — CHAIN ANOTHER (FORM OR .ALOG IMPORT) TO DIFF.</Cap>}
      {va && vb && (
        <>
          <div className="mt-4">
            <Table
              head={["FIELD", `V${va.version}`, `V${vb.version}`, "Δ"]}
              rows={[
                ...fields.map(([k, f, u]) => {
                  const x = f(va);
                  const y = f(vb);
                  const d = x != null && y != null ? y - x : null;
                  return [
                    k,
                    x == null ? "—" : `${x}${u}`,
                    y == null ? "—" : `${y}${u}`,
                    <span key={k} style={{ color: d ? (d > 0 ? "var(--oxblood)" : ROASTER) : "var(--slate)" }}>{d == null ? "—" : `${d > 0 ? "+" : ""}${Math.round(d * 10) / 10}${u}`}</span>,
                  ];
                }),
                ["NOTES", va.notes ?? "—", vb.notes ?? "—", va.notes === vb.notes ? "=" : "CHANGED"],
                ["HASH", hash8(va.hash), hash8(vb.hash), vb.prev_hash === va.hash ? "DIRECT PARENT" : "—"],
              ]}
            />
          </div>
          <div className="mt-4">
            <LineChart
              series={[
                { label: `V${va.version}`, color: "var(--sage)", points: va.curve ?? [], dashed: true },
                { label: `V${vb.version}`, color: ROASTER, points: vb.curve ?? [] },
              ]}
            />
          </div>
          {deltas.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {deltas.map((d) => (
                <span key={d.t} className="border border-[var(--hairline)] px-2 py-1 font-mono text-[10px] text-ink">
                  {mmss(d.t)} · ΔBT {d.d == null ? "—" : `${d.d > 0 ? "+" : ""}${d.d.toFixed(1)}°`}
                </span>
              ))}
            </div>
          )}
        </>
      )}
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        RECIPE LINEAGE &amp; DIFF ACROSS ROAST CURVES
      </p>
    </div>
  );
}
