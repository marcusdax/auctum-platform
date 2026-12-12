/**
 * ROASTER · recipe-versioning → FLAVOR FOUNDRY tab.
 *
 * Nine process dials (Flavor Foundry Menu, Part I) + four roast dials, on two tabs that version separately:
 * PROCESS saves the fermentation protocol (fermentation_protocols / protocol_versions); ROAST saves the recipe's
 * next hash-chained roast version (charge/drop/duration + a roast-only `foundry` jsonb + a pointer to the protocol
 * version it was built for). Any version — Foundry or Artisan/Croaster, legacy or new — loads back onto the dials,
 * and a roast version exports to Artisan (.alog). The quote panel turns the profile into an order: composition
 * mode → MOQ, scenario price, lead time, and a prefilled RFQ in Order Pipeline.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { sha256Hex } from "@/lib/hash";
import { hash8 } from "@/components/primitives/biztools";
import { Btn, Cap, Err, In, Lbl, Receipt, Sel } from "@/components/oss/kit";
import { useRecipeData, type Version } from "@/components/oss/recipeData";
import { Dial } from "@/components/foundry/Dial";
import { ExportMenu } from "@/components/foundry/ExportMenu";
import { useProtocolData } from "@/components/foundry/protocolData";
import { NewRecipe } from "@/components/oss/NewRecipe";
import { useAuth } from "@/lib/auth";
import Paywall from "@/components/billing/Paywall";
import { canAuthorDeNovo, FEATURE_DE_NOVO, PLAN_MESSAGE } from "@/lib/relationships";
import { toExportVersion } from "@/lib/alogExport";
import {
  GENESIS_HASH, mergeDials, nextProtocolVersion, processDials, protocolHashInput, protocolTier, protocolVersionIdFor, roastDials, sameProcess, toRoastFields,
  type FoundryPayloadV2, type ProtocolRow, type ProtocolVersionRow,
} from "@/lib/protocol";
import { rememberComposition } from "@/lib/community";
import { useNavigate } from "react-router";
import {
  COMMUNITY_SHARE_KG,
  TIERS,
  FAMILIES,
  MODES,
  PROCESS_DIALS,
  ROAST_DIALS,
  defaultValues,
  formatDial,
  fromRecipeVersion,
  predict,
  quote,
  rfqLink,
  compositionFromProfile,
  toRecipeFields,
  topFamilies,
  type DialValues,
  type FoundryPayload,
  type ModeKey,
} from "@/lib/foundry";

const ROASTER = "var(--c-roaster)";
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

function Radar({ intensity }: { intensity: Record<string, number> }) {
  const S = 220;
  const c = S / 2;
  const R = c - 34;
  const pts = FAMILIES.map((f, i) => {
    const a = (i / FAMILIES.length) * 2 * Math.PI - Math.PI / 2;
    const r = ((intensity[f.code] ?? 0) / 15) * R;
    return { f, a, x: c + r * Math.cos(a), y: c + r * Math.sin(a) };
  });
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="h-auto w-full max-w-[260px]" role="img" aria-label={`Predicted cup: ${FAMILIES.map((f) => `${f.name} ${intensity[f.code]}`).join(", ")} of 15`}>
      {[0.33, 0.66, 1].map((k) => (
        <circle key={k} cx={c} cy={c} r={R * k} fill="none" stroke="var(--hairline)" />
      ))}
      {pts.map(({ f, a }) => (
        <g key={f.code}>
          <line x1={c} y1={c} x2={c + R * Math.cos(a)} y2={c + R * Math.sin(a)} stroke="var(--hairline)" />
          <text x={c + (R + 16) * Math.cos(a)} y={c + (R + 16) * Math.sin(a)} textAnchor="middle" dominantBaseline="middle" className="fill-[var(--slate)] font-mono" fontSize="8">
            {f.code}
          </text>
        </g>
      ))}
      <polygon points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill={ROASTER} fillOpacity="0.18" stroke={ROASTER} strokeWidth="1.5" />
    </svg>
  );
}

type FoundryTab = "process" | "roast";

/** Waits for the recipe and protocol loads so the board opens on the latest saved protocol version, not on house defaults. */
export function FlavorFoundry() {
  const { profileId } = useAuth();
  const rd = useRecipeData();
  const pd = useProtocolData();
  if (profileId && !(rd.loaded && pd.ready)) return <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate">LOADING RECIPES AND PROTOCOLS…</p>;
  return <FoundryBoard profileId={profileId} {...rd} {...pd} />;
}

type BoardProps = ReturnType<typeof useRecipeData> & ReturnType<typeof useProtocolData> & { profileId: string | null | undefined };

function FoundryBoard({ profileId, recipes, versions, setVersions, createRecipe, signedIn, protocols, setProtocols, pversions, setPversions, links }: BoardProps) {
  // open on the newest saved protocol version of the first protocol (if any)
  const [openPv] = useState(() => (protocols[0] ? pversions.filter((v) => v.protocol_id === protocols[0].id).sort((a, b) => b.version - a.version)[0] ?? null : null));
  const [picked, setPicked] = useState("");
  const recipeId = picked || recipes[0]?.id || "";
  const [tab, setTab] = useState<FoundryTab>("process");
  const [vals, setVals] = useState<DialValues>(() => mergeDials(openPv?.dials, null));
  const [mode, setMode] = useState<ModeKey>("accent");
  const [lb, setLb] = useState<number>(300);
  const [ticket, setTicket] = useState("RECIPE COMPOSED — READY TO BRIEF THE FOUNDRY");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // fermentation protocol in play: "" = none yet (a new one is created on first save)
  const [pickedProtocol, setPickedProtocol] = useState(openPv?.protocol_id ?? "");
  const [pvId, setPvId] = useState(openPv?.id ?? "");
  const [newName, setNewName] = useState("");
  const [exportId, setExportId] = useState("");

  const { entitlements, can } = useAuth();
  const processTier = useMemo(() => protocolTier(processDials(vals)), [vals]);
  /** Phase 6: authoring a De Novo protocol is a Roaster Business ($199) feature. House and Semi stay open on every plan. */
  const deNovoLocked = processTier === "DE NOVO" && !canAuthorDeNovo(entitlements.persona, can);
  const p = useMemo(() => predict(vals), [vals]);
  const q = useMemo(() => quote(mode, lb, p.tier), [mode, lb, p.tier]);
  const top = topFamilies(p);
  const mine = versions.filter((v) => v.recipe_id === recipeId).sort((a, b) => b.version - a.version);
  const latest = mine[0] ?? null;
  const recipeName = recipes.find((r) => r.id === recipeId)?.name ?? "Foundry profile";

  const protocolId = pickedProtocol || pversions.find((v) => v.id === pvId)?.protocol_id || "";
  const protocol = protocols.find((x) => x.id === protocolId) ?? null;
  const pvs = pversions.filter((v) => v.protocol_id === protocolId).sort((a, b) => b.version - a.version);
  const latestPv = pvs[0] ?? null;
  const activePv = pversions.find((v) => v.id === pvId) ?? null;
  const pvLabel = (v: ProtocolVersionRow) => `${protocols.find((x) => x.id === v.protocol_id)?.name ?? "Protocol"} · P-V${v.version}`;
  const processDirty = !!activePv && !sameProcess(vals, activePv.dials);
  const exportRow = mine.find((v) => v.id === exportId) ?? latest;
  const exportPv = exportRow ? pversions.find((x) => x.id === protocolVersionIdFor(exportRow, links)) : null;

  const house = useMemo(() => defaultValues(), []);
  const setDial = (k: string) => (v: number) => {
    if (vals[k] === v) return;
    const d = [...PROCESS_DIALS, ...ROAST_DIALS].find((x) => x.key === k)!;
    setTicket(`RCP DRAFT — ${d.label.toUpperCase()} SET → ${formatDial(d, v)}`);
    setVals((s) => ({ ...s, [k]: v }));
  };

  /** Put a protocol version's nine dials on the board (roast dials stay as they are). */
  const loadProtocolVersion = (id: string) => {
    const row = pversions.find((v) => v.id === id);
    if (!row) return;
    setVals((s) => mergeDials(row.dials, roastDials(s)));
    setPvId(row.id);
    setPickedProtocol(row.protocol_id);
    setErr(null);
    setMsg(`${pvLabel(row).toUpperCase()} LOADED ONTO THE PROCESS DIALS`);
  };

  const chooseProtocol = (id: string) => {
    setPickedProtocol(id);
    const first = pversions.filter((v) => v.protocol_id === id).sort((a, b) => b.version - a.version)[0];
    if (first) loadProtocolVersion(first.id);
    else setPvId("");
  };

  const load = (id: string) => {
    const row = mine.find((v) => v.id === id);
    if (!row) return;
    const r = fromRecipeVersion(row);
    const linked = pversions.find((x) => x.id === protocolVersionIdFor(row, links));
    setVals(linked ? mergeDials(linked.dials, r.values) : r.values);
    if (linked) {
      setPvId(linked.id);
      setPickedProtocol(linked.protocol_id);
    }
    setMode(r.mode);
    setLb(r.kg);
    setExportId(row.id);
    setErr(null);
    setMsg(
      `V${row.version} LOADED ONTO THE DIALS${
        linked ? ` — PROCESS FROM ${pvLabel(linked).toUpperCase()}` : row.foundry ? "" : " — ROAST COLUMNS ONLY, PROCESS DIALS AT DEFAULTS"
      }`,
    );
  };

  const navigate = useNavigate();
  const share = async () => {
    const c = compositionFromProfile(`${recipeName} — Community Composition`, vals, mode);
    setBusy(true);
    setErr(null);
    try {
      const { data, error } = await supabase
        .from("community_compositions")
        .insert({ title: c.title, description: c.description, directions: c.directions, foundry: toRecipeFields(vals, mode, c.targetKg).foundry, mode: c.mode, tier: c.tier, target_kg: c.targetKg, deadline: c.deadline, recipe_version_id: latest && !String(latest.id).startsWith("local-") ? latest.id : null })
        .select("id")
        .maybeSingle();
      if (error || !data) rememberComposition(c);
    } catch {
      rememberComposition(c);
    }
    setBusy(false);
    navigate("/app/market?tab=community");
  };

  /** PROCESS tab → the next version of the fermentation protocol. The roast is not touched. */
  const saveProtocol = async () => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      if (deNovoLocked) {
        setErr(PLAN_MESSAGE.deNovo.toUpperCase());
        return;
      }
      if (latestPv && sameProcess(vals, latestPv.dials) && activePv?.id === latestPv.id) {
        setErr(`NO PROCESS CHANGE — ${pvLabel(latestPv).toUpperCase()} ALREADY HOLDS THESE DIALS`);
        return;
      }
      let pid = protocol?.id ?? "";
      let local = false;
      let proto = protocol;
      if (!pid) {
        const name = (newName.trim() || `Process · ${recipeName}`).slice(0, 120);
        const row: ProtocolRow = { id: `local-${(await sha256Hex(name + Date.now())).slice(0, 12)}`, owner_id: profileId ?? null, name, source_recipe_id: null };
        try {
          const { data, error } = await supabase.from("fermentation_protocols").insert({ owner_id: profileId, name }).select("id,owner_id,name,source_recipe_id,created_at").maybeSingle();
          if (error || !data) local = true;
          else Object.assign(row, data);
        } catch {
          local = true;
        }
        proto = row;
        pid = row.id;
        setProtocols((ps) => [...ps, row]);
        setPickedProtocol(row.id);
      }
      local = local || pid.startsWith("local-");
      const own = pversions.filter((v) => v.protocol_id === pid);
      const n = nextProtocolVersion(vals, own);
      const notes = `Process dials — ${n.tier}`;
      const hash = await sha256Hex(protocolHashInput({ protocolId: pid, version: n.version, dials: n.dials, tier: n.tier, prevHash: n.prevHash, notes }));
      const body = { protocol_id: pid, version: n.version, dials: n.dials, tier: n.tier, notes, hash, prev_hash: n.prevHash };
      const row: ProtocolVersionRow = { id: `local-${hash.slice(0, 12)}`, ...body };
      let ok = false;
      if (!local) {
        try {
          const { data, error } = await supabase.from("protocol_versions").insert(body).select().maybeSingle();
          ok = !error;
          if (ok && data) Object.assign(row, data);
        } catch {
          ok = false;
        }
      }
      setPversions((vs) => [...vs, ok ? row : { ...row, localOnly: true }]);
      setPvId(row.id);
      setNewName("");
      if (ok) setMsg(`${(proto?.name ?? "PROTOCOL").toUpperCase()} · P-V${n.version} CHAINED — ${hash8(hash)} → PREV ${n.prevHash === GENESIS_HASH ? "GENESIS" : hash8(n.prevHash)} · ROAST VERSIONS UNTOUCHED`);
      else setErr("SAVE FAILED — THIS PROTOCOL VERSION IS HELD IN THIS SESSION ONLY. SIGN IN AS THE OWNER TO SAVE IT.");
    } finally {
      setBusy(false);
    }
  };

  /** ROAST tab → the next recipe_versions row. Fermentation lives in the protocol version it points at. */
  const save = async () => {
    if (!recipeId) return;
    const linked = activePv && !activePv.localOnly && !activePv.id.startsWith("local-") ? activePv : null;
    if (processDirty) {
      setErr("THE PROCESS DIALS CHANGED — SAVE THEM AS A NEW PROTOCOL VERSION (PROCESS TAB) BEFORE SAVING A ROAST, SO FERMENTATION EDITS VERSION THE PROTOCOL.");
      return;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    // With a saved protocol version the roast row carries roast dials + a pointer; with none (or tables not applied yet) it keeps the legacy
    // all-13-dials payload so no fermentation setting is lost.
    const f: { charge_temp_c: number; drop_temp_c: number; duration_s: number; notes: string; foundry: FoundryPayload | FoundryPayloadV2; protocol_version_id: string | null } = linked ? toRoastFields(vals, mode, lb, linked.id, pvLabel(linked)) : { ...toRecipeFields(vals, mode, lb), protocol_version_id: null };
    const version = (latest?.version ?? 0) + 1;
    const prev_hash = latest?.hash ?? "0x0";
    const hash = await sha256Hex(JSON.stringify({ selRecipe: recipeId, nextVersion: version, charge: f.charge_temp_c, drop: f.drop_temp_c, duration: f.duration_s, prevHash: prev_hash, notes: f.notes, foundry: f.foundry }));
    const { protocol_version_id, ...cols } = f;
    const body = { recipe_id: recipeId, version, ...cols, ...(protocol_version_id ? { protocol_version_id } : {}), curve: [], hash, prev_hash };
    const row: Version = { id: `local-${hash.slice(0, 12)}`, ...body };
    let ok = false;
    try {
      const { data, error } = await supabase.from("recipe_versions").insert(body).select().maybeSingle();
      ok = !error;
      if (ok && data) row.id = (data as Version).id;
    } catch {
      ok = false;
    }
    setVersions((vs) => [...vs, ok ? row : { ...row, localOnly: true }]);
    setExportId(row.id);
    setBusy(false);
    if (ok) setMsg(`V${version} CHAINED FROM THE FOUNDRY — ${hash8(hash)} → PREV ${prev_hash === "0x0" ? "GENESIS" : hash8(prev_hash)}${linked ? ` · ON ${pvLabel(linked).toUpperCase()}` : " · ALL 13 DIALS (NO PROTOCOL VERSION SAVED YET)"}`);
    else setErr("SAVE FAILED — THIS VERSION IS HELD IN THIS SESSION ONLY. SIGN IN AS THE RECIPE OWNER TO SAVE IT.");
  };

  const tabBtn = (k: FoundryTab, label: string) => (
    <button
      key={k}
      id={`ff-tab-${k}`}
      role="tab"
      type="button"
      aria-selected={tab === k}
      aria-controls={`ff-panel-${k}`}
      onClick={() => setTab(k)}
      className="-mb-px border-b-2 px-3 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] transition-colors"
      style={tab === k ? { borderColor: ROASTER, color: ROASTER } : { borderColor: "transparent", color: "var(--slate)" }}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-8">
      <div>
        <Cap>FLAVOR FOUNDRY — DESIGN THE CUP, THEN COMMISSION THE LOT</Cap>
        <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-ink">
          Two things are versioned separately. The <strong>Process</strong> tab holds the nine fermentation dials as a protocol with its own history; the{" "}
          <strong>Roast</strong> tab holds charge, drop, time and development as roast versions that point at the protocol version they were built for. Change the
          tank and the protocol gets a new version; change the roast and only the roast does. The radar shows where the cup is headed across the nine
          sensory families.
        </p>
        <p className="mt-1 text-xs text-slate">Drag a dial up or down, scroll over it, or focus it and use the arrow keys (Page Up/Down for big steps).</p>
      </div>

      <div role="tablist" aria-label="Foundry sections" className="flex flex-wrap gap-1 border-b border-[var(--hairline)]">
        {tabBtn("process", "PROCESS · FERMENTATION PROTOCOL")}
        {tabBtn("roast", "ROAST · PROFILE")}
      </div>

      {tab === "process" && (
        <div role="tabpanel" id="ff-panel-process" aria-labelledby="ff-tab-process" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            <Lbl label="FERMENTATION PROTOCOL">
              <Sel value={protocolId} onChange={(e) => chooseProtocol(e.target.value)} aria-label="Fermentation protocol">
                <option value="">{protocols.length ? "＋ New protocol…" : "No protocols yet — name one below"}</option>
                {protocols.map((x) => (
                  <option key={x.id} value={x.id}>{x.name}</option>
                ))}
              </Sel>
            </Lbl>
            <Lbl label="LOAD A PROTOCOL VERSION">
              <Sel value="" onChange={(e) => loadProtocolVersion(e.target.value)} aria-label="Load a protocol version onto the process dials">
                <option value="">{pvs.length ? "Pick a version…" : "No versions yet"}</option>
                {pvs.map((v) => (
                  <option key={v.id} value={v.id}>
                    P-V{v.version} {v.tier ? `· ${v.tier}` : ""} {v.is_backfill ? "· COPIED FROM LEGACY ROAST" : ""}
                  </option>
                ))}
              </Sel>
            </Lbl>
            <div className="flex items-end gap-2">
              <Btn accent={ROASTER} solid onClick={saveProtocol} disabled={busy || deNovoLocked}>
                {busy ? "CHAINING…" : `SAVE AS P-V${protocol ? (latestPv?.version ?? 0) + 1 : 1}`}
              </Btn>
              <Btn
                accent={ROASTER}
                onClick={() => {
                  setVals((s) => mergeDials(null, roastDials(s)));
                  setTicket("RECIPE COMPOSED — READY TO BRIEF THE FOUNDRY");
                }}
              >
                RESET PROCESS TO HOUSE
              </Btn>
            </div>
          </div>
          {deNovoLocked && (
            <div data-testid="denovo-upgrade">
              <Paywall feature={FEATURE_DE_NOVO} tier="roaster" title="De Novo protocols" accent={ROASTER} />
            </div>
          )}
          {!protocol && (
            <Lbl label="NEW PROTOCOL NAME (OPTIONAL)">
              <In value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={`Process · ${recipeName}`} maxLength={120} />
            </Lbl>
          )}
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            {activePv ? `ACTIVE ${pvLabel(activePv).toUpperCase()}${activePv.hash ? ` · ${hash8(activePv.hash)}` : ""}${processDirty ? " · UNSAVED CHANGES" : " · NO UNSAVED CHANGES"}` : "NO PROTOCOL VERSION SAVED YET — SAVING CREATES V1 AND LINKS FUTURE ROASTS TO IT"}
            {activePv?.localOnly ? " · THIS SESSION ONLY" : ""}
          </p>
          <section aria-label="Process dials">
            <Cap>THE FOUNDRY — NINE DIALS, ONE AUTHORED LOT (SET AT THE MILL)</Cap>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:gap-6">
              {PROCESS_DIALS.map((d) => (
                <Dial key={d.key} def={d} value={vals[d.key]} onChange={setDial(d.key)} edited={vals[d.key] !== house[d.key]} />
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === "roast" && (
        <div role="tabpanel" id="ff-panel-roast" aria-labelledby="ff-tab-roast" className="space-y-6">
          {!recipes.length && (
            <NewRecipe empty existing={[]} signedIn={signedIn} onCreate={async (n) => { const id = await createRecipe(n); if (id) setPicked(id); return id; }} />
          )}
          <div className="grid gap-4 md:grid-cols-3">
            <Lbl label="RECIPE">
              <Sel value={recipeId} onChange={(e) => setPicked(e.target.value)} aria-label="Recipe" disabled={!recipes.length}>
                {!recipes.length && <option value="">No recipes yet</option>}
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Sel>
              {recipes.length > 0 && (
                <div className="mt-2">
                  <NewRecipe existing={recipes.map((r) => r.name)} signedIn={signedIn} onCreate={async (n) => { const id = await createRecipe(n); if (id) setPicked(id); return id; }} />
                </div>
              )}
            </Lbl>
            <Lbl label="BUILT FOR PROTOCOL VERSION">
              <Sel value={pvId} onChange={(e) => (e.target.value ? loadProtocolVersion(e.target.value) : setPvId(""))} aria-label="Fermentation protocol version this roast is built for">
                <option value="">{pversions.length ? "None — save with all 13 dials" : "None saved yet (Process tab)"}</option>
                {[...pversions].sort((a, b) => a.protocol_id.localeCompare(b.protocol_id) || b.version - a.version).map((v) => (
                  <option key={v.id} value={v.id}>{pvLabel(v)}{v.tier ? ` · ${v.tier}` : ""}</option>
                ))}
              </Sel>
            </Lbl>
            <Lbl label="LOAD A VERSION">
              <Sel value="" onChange={(e) => load(e.target.value)} aria-label="Load a version onto the dials">
                <option value="">{mine.length ? "Pick a version…" : "No versions yet"}</option>
                {mine.map((v) => (
                  <option key={v.id} value={v.id}>
                    V{v.version} {v.foundry ? "· FOUNDRY" : ""} {v.notes ? `— ${v.notes.slice(0, 48)}` : ""}
                  </option>
                ))}
              </Sel>
            </Lbl>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn accent={ROASTER} solid onClick={save} disabled={busy || !recipeId || processDirty}>
              {busy ? "CHAINING…" : `SAVE ROAST AS V${(latest?.version ?? 0) + 1}`}
            </Btn>
            <Btn
              accent={ROASTER}
              onClick={() => {
                setVals((s) => ({ ...s, ...roastDials(defaultValues()) }));
                setTicket("RECIPE COMPOSED — READY TO BRIEF THE FOUNDRY");
              }}
            >
              RESET ROAST TO HOUSE
            </Btn>
          </div>
          {processDirty && (
            <p className="text-xs text-oxblood" role="status">
              The process dials differ from {activePv ? pvLabel(activePv) : "the saved protocol"}. Save them as a new protocol version on the Process tab first; a fermentation edit never creates a roast version.
            </p>
          )}
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            {activePv ? `FERMENTED TO ${pvLabel(activePv).toUpperCase()} · ` : "NO PROTOCOL LINKED · "}
            {PROCESS_DIALS.slice(0, 5).map((d) => `${d.label.split(" ")[0]} ${formatDial(d, vals[d.key])}`).join(" · ")} …
          </p>
          <section aria-label="Roast dials">
            <Cap>ROAST — IN YOUR DRUM (SAVED AS CHARGE / DROP / DURATION)</Cap>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {ROAST_DIALS.map((d) => (
                <Dial key={d.key} def={d} value={vals[d.key]} onChange={setDial(d.key)} edited={vals[d.key] !== house[d.key]} />
              ))}
            </div>
          </section>
          <div className="space-y-2">
            <Lbl label="VERSION TO EXPORT">
              <Sel value={exportRow?.id ?? ""} onChange={(e) => setExportId(e.target.value)} aria-label="Roast version to export">
                <option value="">{mine.length ? "Latest saved version" : "No versions yet"}</option>
                {mine.map((v) => (
                  <option key={v.id} value={v.id}>V{v.version}{v.notes ? ` — ${v.notes.slice(0, 40)}` : ""}</option>
                ))}
              </Sel>
            </Lbl>
            <ExportMenu accent={ROASTER} version={exportRow ? toExportVersion(exportRow as Version & { curve: { t: number; temp: number }[] | null }, recipeName, exportPv ? pvLabel(exportPv) : null) : null} />
          </div>
        </div>
      )}

      <Receipt msg={msg} accent={ROASTER} />
      <Err msg={err} />

      <p className="border-t-2 border-double border-[var(--ink)] pt-3 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink" aria-live="polite">
        {ticket}
      </p>

      <section aria-label="Predicted cup" className="grid gap-6 border-t border-[var(--hairline)] pt-6 md:grid-cols-2">
        <div className="flex justify-center">
          <Radar intensity={p.intensity} />
        </div>
        <div className="space-y-2" aria-live="polite">
          <Cap>PREDICTED CUP</Cap>
          <p className="font-mono text-xs text-ink">
            LEADS WITH {top.map((f) => `${f.name.toUpperCase()} (${f.v})`).join(" · ")}
          </p>
          <p className="font-mono text-xs text-ink">
            SCORE BAND {p.band[0]}–{p.band[1]} · TIER {p.tier} · RISK {Math.round(p.risk * 100)}%
          </p>
          <p className="text-[11px] text-slate">
            HOUSE = proven and repeatable · SEMI = established, tuned per lot · DE NOVO = research lot, no reproducibility guarantee. A heuristic guide, not
            a lab result — every executed lot is panel-cupped against it.
          </p>
          {p.warnings.map((w) => (
            <p key={w} className="text-xs text-oxblood">
              ⚠ {w}
            </p>
          ))}
        </div>
      </section>

      <section aria-label="Order this lot" className="border-t border-[var(--hairline)] pt-6">
        <Cap>COMMISSION THIS LOT — COMPOSITION, MINIMUM, PRICE</Cap>
        <div role="radiogroup" aria-label="Composition mode" className="mt-3 flex flex-wrap gap-2">
          {MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              role="radio"
              aria-checked={mode === m.key}
              onClick={() => setMode(m.key)}
              className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
              style={mode === m.key ? { borderColor: ROASTER, background: ROASTER, color: "var(--parchment)" } : { borderColor: ROASTER, color: ROASTER }}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate">{MODES.find((m) => m.key === mode)?.blurb}</p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {(Object.keys(TIERS) as (keyof typeof TIERS)[]).map((k) => (
            <div key={k} className="border px-4 py-3" style={{ borderColor: k === p.tier ? ROASTER : "var(--hairline)" }} aria-current={k === p.tier ? "true" : undefined}>
              <p className="font-mono text-xs font-semibold text-ink">
                {k} {k === p.tier && <span style={{ color: ROASTER }}>· YOUR DIALS</span>}
              </p>
              <p className="mt-1 font-mono text-[11px] text-ink">{TIERS[k].minimum}</p>
              <p className="mt-1 text-[11px] leading-snug text-slate">{TIERS[k].blurb}</p>
              <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                LEAD {TIERS[k].lead} · CARD {TIERS[k].card}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-6 md:grid-cols-[200px_1fr]">
          <Lbl label="LOT SIZE (KG GREEN)">
            <In type="number" min={1} step={10} value={lb} onChange={(e) => setLb(Number(e.target.value) || 0)} aria-label="Lot size in kilograms of green" />
          </Lbl>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-[11px] text-ink sm:grid-cols-3">
            <div><dt className="text-slate">BASE GREEN</dt><dd>{usd(q.basePerKg)}/kg</dd></div>
            <div><dt className="text-slate">ENGINEERED UPLIFT</dt><dd>+{usd(q.upliftPerKg)}/kg</dd></div>
            <div><dt className="text-slate">PROCESS ROYALTY (TO THE AUTHOR)</dt><dd>{usd(q.royalty)}</dd></div>
            <div data-testid="royalty-fee"><dt className="text-slate">ROYALTY SURCHARGE · 15%</dt><dd>{usd(q.royaltyFee)} · PAID BY BUYER</dd></div>
            <div><dt className="text-slate">IP PACKAGE + VERIFY</dt><dd>{usd(q.ipPackage + q.verification)}</dd></div>
            <div><dt className="text-slate">DESIGN &amp; PROTOCOL FEE</dt><dd>{usd(q.designFee)} · 50% CREDITABLE TO A LATER LOT</dd></div>
            <div><dt className="text-slate">CUPPER FEE</dt><dd>{usd(q.cupperFee)}</dd></div>
            <div><dt className="text-slate">LEDGER &amp; ESCROW FEE · 1.5%</dt><dd>{usd(q.escrowFee)}</dd></div>
            <div><dt className="text-slate">LEAD TIME</dt><dd>{q.lead}</dd></div>
            <div className="col-span-2 sm:col-span-3 mt-2 border-t border-[var(--hairline)] pt-2">
              <dt className="text-slate">ESTIMATED LOT TOTAL</dt>
              <dd className="text-sm font-semibold">{usd(q.total)} · {usd(q.perKg)}/KG</dd>
            </div>
          </dl>
        </div>
        {q.belowMoq && (
          <p className="mt-3 text-xs text-oxblood">
            Below the {p.tier} minimum ({TIERS[p.tier].minimum}). Join a Community Composition instead — {COMMUNITY_SHARE_KG.join("–")} kg shares of a pooled engineered lot.
          </p>
        )}
        <p className="mt-3 text-[11px] text-slate">
          Scenario pricing for planning — the binding price comes back as supplier quotes on your RFQ. The farmer's $3.00/lb True Price Floor is the base; the
          engineered premium and a protocol-execution bonus stack above it.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            to={rfqLink(`${recipeName} — Foundry lot`, vals, mode, lb)}
            className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
            style={{ borderColor: ROASTER, background: ROASTER, color: "var(--parchment)" }}
          >
            BRIEF THE FOUNDRY — REQUEST QUOTES →
          </Link>
          <button type="button" onClick={share} disabled={busy} className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] disabled:opacity-50" style={{ borderColor: ROASTER, color: ROASTER }}>
            SHARE AS COMMUNITY COMPOSITION →
          </button>
          <Link to="/app/market?tab=community" className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ borderColor: ROASTER, color: ROASTER }}>
            BROWSE COMMUNITY COMPOSITIONS
          </Link>
        </div>
      </section>
    </div>
  );
}
