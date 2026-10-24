/**
 * ROASTER · recipe-versioning → FLAVOR FOUNDRY tab.
 *
 * Nine process dials (Flavor Foundry Menu, Part I) + four roast dials. The
 * profile saves as the recipe's next hash-chained version (roast columns +
 * `foundry` jsonb) and any version — Foundry or Artisan/Croaster — loads back
 * onto the dials. The quote panel turns the profile into an order: composition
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

export function FlavorFoundry() {
  const { recipes, versions, setVersions } = useRecipeData();
  const [picked, setPicked] = useState("");
  const recipeId = picked || recipes[0]?.id || "";
  const [vals, setVals] = useState<DialValues>(defaultValues);
  const [mode, setMode] = useState<ModeKey>("accent");
  const [lb, setLb] = useState<number>(300);
  const [ticket, setTicket] = useState("RECIPE COMPOSED — READY TO BRIEF THE FOUNDRY");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const p = useMemo(() => predict(vals), [vals]);
  const q = useMemo(() => quote(mode, lb, p.tier), [mode, lb, p.tier]);
  const top = topFamilies(p);
  const mine = versions.filter((v) => v.recipe_id === recipeId).sort((a, b) => b.version - a.version);
  const latest = mine[0] ?? null;
  const recipeName = recipes.find((r) => r.id === recipeId)?.name ?? "Foundry profile";

  const house = useMemo(() => defaultValues(), []);
  const setDial = (k: string) => (v: number) => {
    if (vals[k] === v) return;
    const d = [...PROCESS_DIALS, ...ROAST_DIALS].find((x) => x.key === k)!;
    setTicket(`RCP DRAFT — ${d.label.toUpperCase()} SET → ${formatDial(d, v)}`);
    setVals((s) => ({ ...s, [k]: v }));
  };

  const load = (id: string) => {
    const row = mine.find((v) => v.id === id);
    if (!row) return;
    const r = fromRecipeVersion(row);
    setVals(r.values);
    setMode(r.mode);
    setLb(r.kg);
    setErr(null);
    setMsg(`V${row.version} LOADED ONTO THE DIALS${row.foundry ? "" : " — ROAST COLUMNS ONLY, PROCESS DIALS AT DEFAULTS"}`);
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

  const save = async () => {
    if (!recipeId) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    const f = toRecipeFields(vals, mode, lb);
    const version = (latest?.version ?? 0) + 1;
    const prev_hash = latest?.hash ?? "0x0";
    const hash = await sha256Hex(JSON.stringify({ selRecipe: recipeId, nextVersion: version, charge: f.charge_temp_c, drop: f.drop_temp_c, duration: f.duration_s, prevHash: prev_hash, notes: f.notes, foundry: f.foundry }));
    const body = { recipe_id: recipeId, version, ...f, curve: [], hash, prev_hash };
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
    setBusy(false);
    if (ok) setMsg(`V${version} CHAINED FROM THE FOUNDRY — ${hash8(hash)} → PREV ${prev_hash === "0x0" ? "GENESIS" : hash8(prev_hash)}`);
    else setErr("WRITE FAILED — VERSION HELD IN THIS SESSION ONLY. SIGN IN AS THE RECIPE OWNER, OR APPLY 20261125000000_FLAVOR_FOUNDRY.SQL.");
  };

  return (
    <div className="space-y-8">
      <div>
        <Cap>FLAVOR FOUNDRY — DESIGN THE CUP, THEN ORDER THE LOT</Cap>
        <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-ink">
          Turn the dials to set how the green is fermented and dried and how you will roast it. The radar shows where the cup is headed across the nine
          sensory families. Save it as the next version of a recipe, or take it straight to an RFQ.
        </p>
        <p className="mt-1 text-xs text-slate">Drag a dial up or down, scroll over it, or focus it and use the arrow keys (Page Up/Down for big steps).</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Lbl label="RECIPE">
          <Sel value={recipeId} onChange={(e) => setPicked(e.target.value)} aria-label="Recipe">
            {recipes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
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
        <div className="flex items-end gap-2">
          <Btn accent={ROASTER} solid onClick={save} disabled={busy || !recipeId}>
            {busy ? "CHAINING…" : `SAVE AS V${(latest?.version ?? 0) + 1}`}
          </Btn>
          <Btn
            accent={ROASTER}
            onClick={() => {
              setVals(defaultValues());
              setTicket("RECIPE COMPOSED — READY TO BRIEF THE FOUNDRY");
            }}
          >
            RESET TO HOUSE RECIPE
          </Btn>
        </div>
      </div>
      <Receipt msg={msg} accent={ROASTER} />
      <Err msg={err} />

      <section aria-label="Process dials">
        <Cap>THE FOUNDRY — NINE DIALS. ONE AUTHORED LOT. (SET AT THE MILL)</Cap>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:gap-6">
          {PROCESS_DIALS.map((d) => (
            <Dial key={d.key} def={d} value={vals[d.key]} onChange={setDial(d.key)} edited={vals[d.key] !== house[d.key]} />
          ))}
        </div>
      </section>

      <p className="border-t-2 border-double border-[var(--ink)] pt-3 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink" aria-live="polite">
        {ticket}
      </p>

      <section aria-label="Roast dials" className="border-t border-[var(--hairline)] pt-6">
        <Cap>ROAST — IN YOUR DRUM (SAVED AS CHARGE / DROP / DURATION)</Cap>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {ROAST_DIALS.map((d) => (
            <Dial key={d.key} def={d} value={vals[d.key]} onChange={setDial(d.key)} edited={vals[d.key] !== house[d.key]} />
          ))}
        </div>
      </section>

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
        <Cap>ORDER THIS LOT — COMPOSITION, MOQ, PRICE</Cap>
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
            <div><dt className="text-slate">PROCESS ROYALTY</dt><dd>{usd(q.royalty)}</dd></div>
            <div><dt className="text-slate">IP PACKAGE + VERIFY</dt><dd>{usd(q.ipPackage + q.verification)}</dd></div>
            <div><dt className="text-slate">DESIGN FEE</dt><dd>{usd(q.designFee)} · CREDITED</dd></div>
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
