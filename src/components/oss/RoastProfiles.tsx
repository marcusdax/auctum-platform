/**
 * ROASTER · recipe-versioning extensions
 *
 *  - ArtisanImport  (artisan-roaster-scope/artisan): read a real `.alog`
 *    roast profile, derive TP / DRY / FCs / DROP / DTR / weight loss / RoR,
 *    and chain it into public.recipe_versions with the measured curve.
 *  - RecipeDiff     (Brewtarget recipe comparison): field-by-field diff of
 *    any two versions plus a curve overlay with ΔBT at matched time points.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { readAlog, sampleCurve, type RoastProfile } from "@/lib/alog";
import { hash8 } from "@/components/primitives/biztools";
import { Btn, Cap, Err, LineChart, Receipt, Sel, Table, mmss } from "@/components/oss/kit";
import { sha256Hex } from "@/lib/hash";

const ROASTER = "var(--c-roaster)";

interface Recipe {
  id: string;
  name: string;
}
interface Version {
  id: string;
  recipe_id: string;
  version: number;
  charge_temp_c: number | null;
  drop_temp_c: number | null;
  duration_s: number | null;
  curve: { t: number; temp: number }[] | null;
  notes: string | null;
  hash: string | null;
  prev_hash: string | null;
  localOnly?: boolean;
}

const FALLBACK_RECIPES: Recipe[] = [{ id: "f9842538-bf69-4f96-92b2-e0f60c1b59ad", name: "R-23 Cold-Front Honey — Roast Profile" }];

function useRecipeData() {
  const [recipes, setRecipes] = useState<Recipe[]>(FALLBACK_RECIPES);
  const [versions, setVersions] = useState<Version[]>([]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [r, v] = await Promise.all([
          supabase.from("recipes").select("id,name"),
          supabase.from("recipe_versions").select("*").order("version", { ascending: true }),
        ]);
        if (cancelled) return;
        if (!r.error && r.data?.length) setRecipes(r.data as Recipe[]);
        if (!v.error && v.data) setVersions(v.data as Version[]);
      } catch {
        /* fallback recipe stands */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return { recipes, versions, setVersions };
}

/* ------------------------------------------------------------------ */
/* Artisan .alog import                                                */
/* ------------------------------------------------------------------ */

export function ArtisanImport() {
  const { recipes, versions, setVersions } = useRecipeData();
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

  /** Chain one parsed profile after `latest`; returns the stored version (or null with the reason). */
  const chainProfile = async (prof: RoastProfile, latest: Version | null): Promise<{ row: Version | null; ok: boolean; reason?: string }> => {
    const m = prof.milestones;
    if (m.chargeTempC == null || !m.drop || prof.durationS == null) return { row: null, ok: false, reason: "NO CHARGE / DROP EVENTS — MARK THEM IN ARTISAN, THEN RE-EXPORT" };
    const nextVersion = (latest?.version ?? 0) + 1;
    const prevHash = latest?.hash ?? "0x0";
    const curve = sampleCurve(prof.bt, 48);
    const notes = [
      `Artisan .alog import — ${prof.title}`,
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
  };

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
        <input ref={fileRef} type="file" accept=".alog,.json,text/plain" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
        <input ref={batchRef} type="file" multiple accept=".alog,.json,text/plain" className="hidden" onChange={(e) => void importBatch(Array.from(e.target.files ?? []))} />
        <Btn accent={ROASTER} onClick={() => fileRef.current?.click()}>
          CHOOSE .ALOG FILE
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
        PATTERN — ARTISAN .ALOG FILE-FORMAT INTEGRATION · PARSED IN-BROWSER, NO AGPL CODE LINKED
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
        PATTERN — RECIPE LINEAGE &amp; DIFF (BREWTARGET MODEL, GENERALISED TO ROAST CURVES)
      </p>
    </div>
  );
}
