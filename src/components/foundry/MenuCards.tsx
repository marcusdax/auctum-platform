/**
 * Flavor Foundry Menu cards — every outcome archetype (Part III) and every Field Manual recipe (Section 2)
 * from the Flavor Foundry Menu, Edition II. Read-only reference cards: values come verbatim from the
 * document; blanks mean the menu does not give that field. Not live pools — nothing here takes a commitment.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { FIELD_RECIPES, MENU_ARCHETYPES } from "@/lib/menuCards.generated";
import { familiesOf, routeCodes, type FieldRecipe, type MenuArchetype } from "@/lib/menuCards";

const cap = "font-mono text-[10px] uppercase tracking-[0.14em] text-slate";

function Row({ k, v }: { k: string; v: string | null }) {
  return (
    <p className="mt-1.5 text-xs text-ink">
      <span className="font-mono uppercase tracking-[0.12em] text-slate">{k} — </span>
      {v ?? <span className="text-slate">—</span>}
    </p>
  );
}

function Dots({ n }: { n: number | null }) {
  if (n == null) return <>—</>;
  return <span aria-label={`difficulty ${n} of 5`}>{"●".repeat(n)}{"○".repeat(5 - n)}</span>;
}

function ArchetypeCard({ a, accent }: { a: MenuArchetype; accent: string }) {
  const [open, setOpen] = useState(false);
  const foundryLink = `/app/biz?tier=roaster&tool=recipe-versioning&tab=flavor-foundry`;
  return (
    <article className="border border-[var(--hairline)] bg-[var(--parchment)] p-5" aria-labelledby={`menu-${a.code}`}>
      <p className={cap}>
        MENU RECIPE · {a.code} · {a.familyCode} {a.family.toUpperCase()}
      </p>
      <h3 id={`menu-${a.code}`} className="mt-1 font-display text-2xl leading-tight text-ink">
        “{a.name}”
      </h3>
      <p className="text-sm text-slate">{a.subtitle}</p>
      <Row k="Target cup" v={a.targetCup} />
      <div className="mt-3 grid grid-cols-3 gap-2 border-y border-[var(--hairline)] py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
        <div><p className={cap}>SCORE BAND</p>{a.bandText ?? "—"}</div>
        <div><p className={cap}>CONFIDENCE</p>{a.confidence ?? "—"}</div>
        <div><p className={cap}>DIFFICULTY</p><Dots n={a.difficulty} /></div>
      </div>
      <Row k="Primary route" v={a.primaryRoute} />
      {open && (
        <>
          <Row k="Alternate route" v={a.alternateRoute} />
          <Row k="Varietals" v={a.varietals} />
          <Row k="What kills it" v={a.whatKillsIt} />
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">PROCESS CODES: {routeCodes(a.primaryRoute).join(" · ") || "—"}</p>
          <p className="mt-2 text-[11px] text-slate">Pricing and tier follow the process codes in the route (Menu Part V); the menu gives no per-archetype price.</p>
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="font-mono text-[10px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>
          {open ? "LESS" : "ROUTES, VARIETALS + WHAT KILLS IT"}
        </button>
        <Link to={foundryLink} className="font-mono text-[10px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>
          BUILD IN FLAVOR FOUNDRY →
        </Link>
      </div>
    </article>
  );
}

function FieldRecipeCard({ r, accent }: { r: FieldRecipe; accent: string }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="border border-[var(--hairline)] bg-[var(--parchment)] p-5" aria-labelledby={`field-${r.number}`}>
      <p className={cap}>FIELD MANUAL · RECIPE {r.number}</p>
      <h3 id={`field-${r.number}`} className="mt-1 font-display text-2xl leading-tight text-ink">{r.title}</h3>
      {r.targets && (
        <table className="mt-3 w-full border-y border-[var(--hairline)] font-mono text-[11px]">
          <thead>
            <tr className="text-left uppercase tracking-[0.12em] text-slate">{r.targets.header.map((h) => <th key={h} className="py-1.5 pr-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {r.targets.rows.map((row, i) => (
              <tr key={i} className="border-t border-dotted border-[var(--hairline)] text-ink">{row.map((c, j) => <td key={j} className="py-1.5 pr-2">{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      )}
      {r.criticalNote && <p className="mt-2 text-xs text-oxblood">⚠ {r.criticalNote}</p>}
      {open && (
        <div className="mt-3 text-xs text-ink">
          {r.ingredients.length > 0 && (<><p className={cap}>INGREDIENTS</p><ul className="ml-4 list-disc">{r.ingredients.map((x) => <li key={x}>{x}</li>)}</ul></>)}
          {r.equipment.length > 0 && (<><p className={`${cap} mt-2`}>EQUIPMENT BEYOND BASE KIT</p><ul className="ml-4 list-disc">{r.equipment.map((x) => <li key={x}>{x}</li>)}</ul></>)}
          {r.steps.length > 0 && (<><p className={`${cap} mt-2`}>METHOD</p><ol className="ml-4 list-decimal">{r.steps.map((x, i) => <li key={i}>{x}</li>)}</ol></>)}
        </div>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>
        {open ? "LESS" : "INGREDIENTS, EQUIPMENT + METHOD"}
      </button>
    </article>
  );
}

export function MenuCards({ accent = "var(--c-roaster)" }: { accent?: string }) {
  const families = useMemo(() => familiesOf(MENU_ARCHETYPES), []);
  const [fam, setFam] = useState<string>("all");
  const shown = fam === "all" ? MENU_ARCHETYPES : fam === "field" ? [] : MENU_ARCHETYPES.filter((a) => a.familyCode === fam);
  return (
    <section aria-labelledby="menu-cards" className="mt-10 border-t border-[var(--hairline)] pt-6">
      <h2 id="menu-cards" className="font-display text-3xl text-ink">The Flavor Foundry Menu</h2>
      <p className="mt-2 max-w-3xl text-sm text-ink">
        {MENU_ARCHETYPES.length} outcome recipes and {FIELD_RECIPES.length} field-manual recipes from the Flavor Foundry Menu, Edition II. These are reference cards, not open pools —
        start a pool from any of them in Flavor Foundry. Values are as written in the menu; a dash means the menu does not give it.
      </p>
      <div role="tablist" aria-label="Menu family" className="mt-4 flex flex-wrap gap-2">
        {[{ code: "all", name: "All outcomes" }, ...families, { code: "field", name: "Field manual recipes" }].map((f) => (
          <button
            key={f.code}
            type="button"
            role="tab"
            aria-selected={fam === f.code}
            onClick={() => setFam(f.code)}
            className="border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em]"
            style={{ borderColor: fam === f.code ? accent : "var(--hairline)", color: fam === f.code ? accent : "var(--ink)" }}
          >
            {f.code.startsWith("S-") ? `${f.code} ` : ""}{f.name}
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {shown.map((a) => <ArchetypeCard key={a.code} a={a} accent={accent} />)}
        {(fam === "all" || fam === "field") && FIELD_RECIPES.map((r) => <FieldRecipeCard key={r.number} r={r} accent={accent} />)}
      </div>
    </section>
  );
}
