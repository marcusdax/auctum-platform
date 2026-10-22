/**
 * XLSForm survey → ODK XForm XML (the format ODK Collect downloads), plus the
 * OpenRosa form list. Dependency-free so the same file runs in the browser
 * (download the .xml) and in the odk Edge Function (a byte-identical copy lives
 * in supabase/functions/_shared/xform.ts; a test keeps them equal).
 */
export interface XRow {
  type: string;
  name: string;
  label: string;
  choices?: { value: string; label: string }[];
  required?: boolean;
  relevant?: string;
  constraint?: string;
  constraint_message?: string;
  calculation?: string;
  hint?: string;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const BIND_TYPE: Record<string, string> = {
  date: "date", decimal: "decimal", integer: "int", text: "string", select_one: "string", select_multiple: "string",
  calculate: "string", note: "string", geopoint: "geopoint", image: "binary",
};

/** Paths of every field, honouring repeat groups. */
function paths(survey: XRow[]): Map<string, string> {
  const out = new Map<string, string>();
  let group: string | null = null;
  for (const r of survey) {
    if (r.type === "begin_repeat") {
      group = r.name;
      out.set(r.name, `/data/${r.name}`);
    } else if (r.type === "end_repeat") group = null;
    else out.set(r.name, group ? `/data/${group}/${r.name}` : `/data/${r.name}`);
  }
  return out;
}

/** XLSForm expression → XPath: ${x} becomes its absolute path (JavaRosa contextualises inside repeats). */
function xpath(expr: string | undefined, p: Map<string, string>): string | undefined {
  if (!expr) return undefined;
  return expr.replace(/\$\{([\w-]+)\}/g, (_, n: string) => {
    if (n === "today_iso") return "today()";
    const path = p.get(n);
    if (!path) throw new Error(`unknown field \${${n}}`);
    return path;
  });
}

export function toXForm(formId: string, version: number, title: string, survey: XRow[]): string {
  const p = paths(survey);
  const binds: string[] = [];
  const body: string[] = [];
  const inst: string[] = [];
  const open: string[] = [];
  for (const r of survey) {
    if (r.type === "begin_repeat") {
      open.push(r.name);
      inst.push(`<${r.name} jr:template="">`);
      body.push(`<group ref="${p.get(r.name)}"><label>${esc(r.label)}</label><repeat nodeset="${p.get(r.name)}">`);
      continue;
    }
    if (r.type === "end_repeat") {
      inst.push(`</${open.pop()}>`);
      body.push(`</repeat></group>`);
      continue;
    }
    inst.push(`<${r.name}/>`);
    const a: string[] = [`nodeset="${p.get(r.name)}"`, `type="${BIND_TYPE[r.type] ?? "string"}"`];
    if (r.required) a.push(`required="true()"`);
    const rel = xpath(r.relevant, p);
    if (rel) a.push(`relevant="${esc(rel)}"`);
    const con = xpath(r.constraint, p);
    if (con) a.push(`constraint="${esc(con)}"`);
    if (r.constraint_message) a.push(`jr:constraintMsg="${esc(r.constraint_message)}"`);
    const calc = xpath(r.calculation, p);
    if (calc) a.push(`calculate="${esc(calc)}"`);
    if (r.type === "note") a.push(`readonly="true()"`);
    binds.push(`<bind ${a.join(" ")}/>`);
    const label = `<label>${esc(r.label)}</label>${r.hint ? `<hint>${esc(r.hint)}</hint>` : ""}`;
    const ref = `ref="${p.get(r.name)}"`;
    if (r.type === "select_one" || r.type === "select_multiple") {
      const tag = r.type === "select_one" ? "select1" : "select";
      body.push(`<${tag} ${ref}>${label}${(r.choices ?? []).map((c) => `<item><label>${esc(c.label)}</label><value>${esc(c.value)}</value></item>`).join("")}</${tag}>`);
    } else if (r.type === "image") body.push(`<upload ${ref} mediatype="image/*">${label}</upload>`);
    else if (r.type !== "calculate") body.push(`<input ${ref}>${label}</input>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<h:html xmlns="http://www.w3.org/2002/xforms" xmlns:h="http://www.w3.org/1999/xhtml" xmlns:jr="http://openrosa.org/javarosa" xmlns:orx="http://openrosa.org/xforms" xmlns:odk="http://www.opendatakit.org/xforms">
<h:head><h:title>${esc(title)}</h:title>
<model odk:xforms-version="1.0.0"><instance><data id="${esc(formId)}" version="${version}">${inst.join("")}<meta><instanceID/></meta></data></instance>
${binds.join("\n")}
<bind nodeset="/data/meta/instanceID" type="string" readonly="true()" jr:preload="uid"/>
</model></h:head>
<h:body>${body.join("")}</h:body></h:html>`;
}

/** MD5-free stable hash for the OpenRosa form list ("md5:" prefix is required; any hex digest that changes with the form works). */
export async function formHash(xml: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(xml));
  return "md5:" + Array.from(new Uint8Array(d).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function formListXml(forms: { formId: string; name: string; version: number; hash: string; downloadUrl: string }[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<xforms xmlns="http://openrosa.org/xforms/xformsList">${forms
    .map((f) => `<xform><formID>${esc(f.formId)}</formID><name>${esc(f.name)}</name><version>${f.version}</version><hash>${f.hash}</hash><downloadUrl>${esc(f.downloadUrl)}</downloadUrl></xform>`)
    .join("")}</xforms>`;
}
