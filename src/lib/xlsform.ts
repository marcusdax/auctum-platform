/**
 * XLSForm subset engine (getodk/collect form semantics).
 *
 * A survey is a list of rows with `type`, `name`, `label`, and optional
 * `required`, `relevant`, `constraint`, `constraint_message`, `calculation`.
 * Expressions use XPath-flavoured XLSForm syntax:
 *   .            current field value          ${field}   another field
 *   = != < <= > >=   and  or  not()            + - * div mod
 *   'text' literals, numbers, if(cond, a, b), round(x, n), string-length(x),
 *   selected(${multi}, 'v'), count-selected(${multi}), sum(${repeated}), count(${repeated})
 *
 * Question types include select_multiple (space-separated values), geopoint
 * ("lat lon altitude accuracy"), image (a stored file path) and repeat groups
 * (begin_repeat … end_repeat). Inside a repeat, ${x} means the current
 * instance's x; outside it, ${x} is every instance's value (for sum / count).
 * Repeat instances are stored flat as `group[i].name`, with `group#count`.
 */

export type FieldType =
  | "date" | "decimal" | "integer" | "text" | "select_one" | "select_multiple" | "calculate" | "note"
  | "geopoint" | "image" | "begin_repeat" | "end_repeat";

export interface SurveyRow {
  type: FieldType;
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

export type Values = Record<string, string>;
type V = number | string | boolean;

type Tok = { k: "num"; v: number } | { k: "str"; v: string } | { k: "ref"; v: string } | { k: "dot" } | { k: "id"; v: string } | { k: "op"; v: string } | { k: "(" } | { k: ")" } | { k: "," };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === "$" && src[i + 1] === "{") {
      const end = src.indexOf("}", i);
      if (end < 0) throw new Error("unterminated ${…}");
      out.push({ k: "ref", v: src.slice(i + 2, end) });
      i = end + 1;
      continue;
    }
    if (c === "'" || c === '"') {
      const end = src.indexOf(c, i + 1);
      if (end < 0) throw new Error("unterminated string");
      out.push({ k: "str", v: src.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    const num = /^\d+(\.\d+)?/.exec(src.slice(i));
    if (num) {
      out.push({ k: "num", v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    if (c === "." && !/\d/.test(src[i + 1] ?? "")) {
      out.push({ k: "dot" });
      i++;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === "!=" || two === "<=" || two === ">=") {
      out.push({ k: "op", v: two });
      i += 2;
      continue;
    }
    if ("=<>+-*".includes(c)) {
      out.push({ k: "op", v: c });
      i++;
      continue;
    }
    if (c === "(") {
      out.push({ k: "(" });
      i++;
      continue;
    }
    if (c === ")") {
      out.push({ k: ")" });
      i++;
      continue;
    }
    if (c === ",") {
      out.push({ k: "," });
      i++;
      continue;
    }
    const id = /^[a-zA-Z_][\w-]*/.exec(src.slice(i));
    if (id) {
      out.push({ k: "id", v: id[0] });
      i += id[0].length;
      continue;
    }
    throw new Error(`unexpected '${c}'`);
  }
  return out;
}

const num = (v: V) => (typeof v === "number" ? v : typeof v === "boolean" ? (v ? 1 : 0) : v === "" ? NaN : Number(v));
const truthy = (v: V) => (typeof v === "boolean" ? v : typeof v === "number" ? v !== 0 && !Number.isNaN(v) : v !== "");

/** Evaluate an XLSForm expression against the current values. */
export function evaluate(expr: string, values: Values, self?: string): V {
  const t = tokenize(expr);
  let p = 0;
  const peek = () => t[p];
  const take = () => t[p++];
  const isOp = (v: string) => peek()?.k === "op" && (peek() as { v: string }).v === v;
  const isId = (v: string) => peek()?.k === "id" && (peek() as { v: string }).v === v;

  const val = (name: string): V => {
    const raw = values[name] ?? "";
    return raw !== "" && !Number.isNaN(Number(raw)) && /^-?\d/.test(raw) && !/^\d{4}-\d{2}-\d{2}/.test(raw) ? Number(raw) : raw;
  };

  function primary(): V {
    const k = take();
    if (!k) throw new Error("unexpected end");
    if (k.k === "num") return k.v;
    if (k.k === "str") return k.v;
    if (k.k === "ref") return val(k.v);
    if (k.k === "dot") {
      if (!self) throw new Error("'.' outside a field");
      return val(self);
    }
    if (k.k === "(") {
      const v = or();
      if (take()?.k !== ")") throw new Error("expected )");
      return v;
    }
    if (k.k === "op" && k.v === "-") return -num(primary());
    if (k.k === "id") {
      if (k.v === "true" || k.v === "false") {
        if (peek()?.k === "(") {
          take();
          take();
        }
        return k.v === "true";
      }
      if (peek()?.k !== "(") throw new Error(`unknown identifier ${k.v}`);
      take();
      const args: V[] = [];
      if (peek()?.k !== ")") {
        args.push(or());
        while (peek()?.k === ",") {
          take();
          args.push(or());
        }
      }
      if (take()?.k !== ")") throw new Error("expected )");
      switch (k.v) {
        case "if":
          return truthy(args[0]) ? args[1] : args[2];
        case "not":
          return !truthy(args[0]);
        case "round": {
          const f = 10 ** num(args[1] ?? 0);
          return Math.round(num(args[0]) * f) / f;
        }
        case "string-length":
          return String(args[0] ?? "").length;
        case "number":
          return num(args[0]);
        case "selected":
          return String(args[0] ?? "").split(/\s+/).includes(String(args[1] ?? ""));
        case "count-selected":
          return String(args[0] ?? "").split(/\s+/).filter(Boolean).length;
        case "sum":
          return String(args[0] ?? "").split(/\s+/).filter(Boolean).reduce((a, x) => a + (Number(x) || 0), 0);
        case "count":
          return String(args[0] ?? "").split(/\s+/).filter(Boolean).length;
        default:
          throw new Error(`unsupported function ${k.v}()`);
      }
    }
    throw new Error("unexpected token");
  }
  function mul(): V {
    let l = primary();
    for (;;) {
      if (isOp("*")) {
        take();
        l = num(l) * num(primary());
      } else if (isId("div")) {
        take();
        l = num(l) / num(primary());
      } else if (isId("mod")) {
        take();
        l = num(l) % num(primary());
      } else return l;
    }
  }
  function add(): V {
    let l = mul();
    while (isOp("+") || isOp("-")) {
      const o = (take() as { v: string }).v;
      l = o === "+" ? num(l) + num(mul()) : num(l) - num(mul());
    }
    return l;
  }
  function cmp(): V {
    const l = add();
    const o = peek();
    if (o?.k === "op" && ["=", "!=", "<", "<=", ">", ">="].includes(o.v)) {
      take();
      const r = add();
      const bothNum = typeof l !== "string" && typeof r !== "string";
      const a = bothNum ? num(l) : String(l);
      const b = bothNum ? num(r) : String(r);
      switch (o.v) {
        case "=":
          return a === b;
        case "!=":
          return a !== b;
        case "<":
          return a < b;
        case "<=":
          return a <= b;
        case ">":
          return a > b;
        default:
          return a >= b;
      }
    }
    return l;
  }
  function and(): V {
    let l = cmp();
    while (isId("and")) {
      take();
      const r = cmp();
      l = truthy(l) && truthy(r);
    }
    return l;
  }
  function or(): V {
    let l = and();
    while (isId("or")) {
      take();
      const r = and();
      l = truthy(l) || truthy(r);
    }
    return l;
  }
  const out = or();
  if (p !== t.length) throw new Error("trailing tokens");
  return out;
}

export interface FieldState {
  row: SurveyRow;
  relevant: boolean;
  value: string;
  error: string | null;
  /** Storage key: the name, or `group[i].name` inside a repeat. */
  key: string;
  /** For rows inside a repeat: the group name and instance index. */
  group?: string;
  instance?: number;
}

/** Validate one value of a given type; null = fine. */
function typeError(row: SurveyRow, value: string): string | null {
  if (value === "") return null;
  if ((row.type === "decimal" || row.type === "integer") && Number.isNaN(Number(value))) return "Must be a number.";
  if (row.type === "integer" && !Number.isInteger(Number(value))) return "Must be a whole number.";
  if (row.type === "geopoint") {
    const [lat, lon] = value.trim().split(/\s+/).map(Number);
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return "Not a GPS position (latitude longitude).";
  }
  if ((row.type === "select_one" || row.type === "select_multiple") && row.choices?.length) {
    const allowed = new Set(row.choices.map((c) => c.value));
    const picked = row.type === "select_one" ? [value] : value.split(/\s+/).filter(Boolean);
    if (picked.some((v) => !allowed.has(v))) return "Not one of the choices.";
  }
  return null;
}

function evalRow(row: SurveyRow, scope: Values, key: string, values: Values): { relevant: boolean; value: string; error: string | null } {
  let relevant = true;
  if (row.relevant) {
    try {
      relevant = truthy(evaluate(row.relevant, scope, row.name));
    } catch {
      relevant = false;
    }
  }
  if (!relevant) {
    scope[row.name] = "";
    values[key] = "";
  }
  if (row.type === "calculate" && row.calculation && relevant) {
    try {
      const v = evaluate(row.calculation, scope, row.name);
      const s = typeof v === "number" ? (Number.isFinite(v) ? String(Math.round(v * 100) / 100) : "") : String(v);
      scope[row.name] = s;
      values[key] = s;
    } catch {
      scope[row.name] = "";
      values[key] = "";
    }
  }
  const value = values[key] ?? "";
  let error: string | null = null;
  if (relevant && row.type !== "calculate" && row.type !== "note") {
    if (row.required && value.trim() === "") error = "Required.";
    else error = typeError(row, value);
    if (!error && value !== "" && row.constraint) {
      try {
        if (!truthy(evaluate(row.constraint, scope, row.name))) error = row.constraint_message ?? "Value not allowed.";
      } catch (e) {
        error = `Form error: ${(e as Error).message}`;
      }
    }
  }
  return { relevant, value, error };
}

/** Recompute calculations, relevance and validation for the whole form (repeats included). */
export function runForm(survey: SurveyRow[], input: Values): { fields: FieldState[]; values: Values; valid: boolean } {
  const values: Values = { ...input };
  const fields: FieldState[] = [];
  for (let i = 0; i < survey.length; i++) {
    const row = survey[i];
    if (row.type === "end_repeat") continue;
    if (row.type === "begin_repeat") {
      const end = survey.findIndex((r, k) => k > i && r.type === "end_repeat");
      const inner = survey.slice(i + 1, end < 0 ? survey.length : end);
      const count = Math.max(0, Math.min(50, Number(values[`${row.name}#count`] ?? 1) || 0));
      values[`${row.name}#count`] = String(count);
      const columns: Record<string, string[]> = {};
      for (let n = 0; n < count; n++) {
        const scope: Values = { ...values };
        for (const r of inner) scope[r.name] = values[`${row.name}[${n}].${r.name}`] ?? "";
        for (const r of inner) {
          const key = `${row.name}[${n}].${r.name}`;
          const st = evalRow(r, scope, key, values);
          scope[r.name] = values[key] ?? "";
          fields.push({ row: r, ...st, key, group: row.name, instance: n });
          (columns[r.name] ??= []).push(values[key] ?? "");
        }
      }
      // outside the repeat, a repeated field reads as all its instances (for sum() / count())
      for (const r of inner) values[r.name] = (columns[r.name] ?? []).filter((v) => v !== "").join(" ");
      fields.push({ row, relevant: true, value: String(count), error: null, key: `${row.name}#count` });
      i = end < 0 ? survey.length : end;
      continue;
    }
    const st = evalRow(row, values, row.name, values);
    fields.push({ row, ...st, key: row.name });
  }
  return { fields, values, valid: fields.every((f) => !f.error) };
}

/** Repeat instances of a finished form as arrays of objects: { pickers: [{name, kg}, …] }. */
export function repeatsOf(survey: SurveyRow[], values: Values): Record<string, Values[]> {
  const out: Record<string, Values[]> = {};
  for (let i = 0; i < survey.length; i++) {
    if (survey[i].type !== "begin_repeat") continue;
    const g = survey[i].name;
    const end = survey.findIndex((r, k) => k > i && r.type === "end_repeat");
    const inner = survey.slice(i + 1, end < 0 ? survey.length : end);
    const n = Number(values[`${g}#count`] ?? 0);
    out[g] = Array.from({ length: n }, (_, k) => Object.fromEntries(inner.map((r) => [r.name, values[`${g}[${k}].${r.name}`] ?? ""])));
  }
  return out;
}

/** Export the survey sheet as CSV (paste into an XLSForm workbook's `survey` tab). */
export function surveyCsv(survey: SurveyRow[]): string {
  const cols: (keyof SurveyRow)[] = ["type", "name", "label", "required", "relevant", "constraint", "constraint_message", "calculation", "hint"];
  const esc = (v: unknown) => {
    const s = v === undefined ? "" : v === true ? "yes" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const typeOf = (r: SurveyRow) =>
    r.type === "select_one" || r.type === "select_multiple" ? `${r.type} ${r.name}_list` : r.type === "begin_repeat" ? "begin repeat" : r.type === "end_repeat" ? "end repeat" : r.type;
  const rows = survey.map((r) => cols.map((c) => (c === "type" ? typeOf(r) : esc(r[c]))).join(","));
  return [cols.join(","), ...rows].join("\n");
}

/** The XLSForm `choices` sheet as CSV. */
export function choicesCsv(survey: SurveyRow[]): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const rows = survey.flatMap((r) => (r.choices ?? []).map((c) => [`${r.name}_list`, esc(c.value), esc(c.label)].join(",")));
  return ["list_name,name,label", ...rows].join("\n");
}
