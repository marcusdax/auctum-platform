/**
 * /app/admin — hidden admin console (not in any nav). The browser only asks; the database decides:
 * is_platform_admin() gates the page and every admin_* RPC re-checks it and writes admin_audit
 * (supabase/migrations/20261129000000_admin_console.sql). Grant the first admin with grant_admin(email) in SQL.
 */
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AppScaffold from "@/components/app/AppScaffold";
import { useAuth } from "@/lib/auth";
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "@/lib/supabase";
import { fmtMoney } from "@/lib/plans";
import {
  ADMIN_SECTIONS, MODERATION_QUEUES, PURGE_DEMO_CONFIRM, TRACKS, checkProblems, dollarsToCents, normalizeCheck, rate, sectionFrom, slugify, validFeature,
} from "@/lib/admin";
import type { CheckItem, ModerationQueue } from "@/lib/admin";
import { AdminBoxes } from "@/components/circles/HouseBox";
import PlatformSettings from "@/components/admin/PlatformSettings";
import { OperationalCompliancePanel } from "@/components/admin/OperationalCompliancePanel";
import { IncidentAndDsarPanel } from "@/components/admin/IncidentAndDsarPanel";
import { AiSpendBanner } from "@/components/admin/ProfileAiAdmin";
import { SCALE_LABEL, type AdminApplication } from "@/lib/patron";
import { decideApplication, listApplications } from "@/lib/patronData";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function useRpc<T = Json>(fn: string, args?: Record<string, unknown>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const key = JSON.stringify(args ?? {});
  useEffect(() => {
    let off = false;
    void supabase.rpc(fn, JSON.parse(key)).then(({ data: d, error }) => {
      if (off) return;
      if (error) setErr(error.message);
      else {
        setErr(null);
        setData(d as T);
      }
    });
    return () => {
      off = true;
    };
  }, [fn, key, tick, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, err, reload: useCallback(() => setTick((n) => n + 1), []) };
}

async function call(fn: string, args: Record<string, unknown>): Promise<string | null> {
  const { error } = await supabase.rpc(fn, args);
  return error ? error.message : null;
}

const btn = "bg-burlap-card border border-[var(--hairline)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-ink hover:border-ink disabled:opacity-40";
const input = "bg-burlap-input w-full border border-[var(--hairline)] px-2 py-1 text-sm text-ink";
const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="bg-burlap-card mt-6 border border-[var(--hairline)] p-5"><p className="kicker">{title}</p><div className="mt-3">{children}</div></section>
);
const Err = ({ e }: { e: string | null }) => (e ? <p role="alert" className="mt-2 text-sm text-oxblood">{e}</p> : null);

/* ------------------------------------------------------------- demo data */
function DemoData() {
  const { data: summary, err, reload } = useRpc<Record<string, number>>("admin_demo_summary");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [e, setE] = useState<string | null>(null);
  const purge = async () => {
    setBusy(true);
    setE(null);
    const { data, error } = await supabase.rpc("admin_purge_demo", { p_confirm: typed });
    setBusy(false);
    if (error) return setE(error.message);
    setMsg(`Purged: ${Object.entries((data ?? {}) as Record<string, number>).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
    setTyped("");
    reload();
  };
  return (
    <>
      <Card title="DEMO DATA (HIDDEN FROM MEMBERS, LABELED DEMO FOR ADMINS)">
        <Err e={err} />
        {summary ? (
          <ul className="grid grid-cols-2 gap-1 text-sm md:grid-cols-4">
            {Object.entries(summary).map(([k, v]) => (
              <li key={k}><span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{k}</span> <span className="text-ink">{v}</span></li>
            ))}
          </ul>
        ) : !err && <p className="text-sm text-slate">Loading…</p>}
      </Card>
      <Card title="DELETE ALL DEMO DATA">
        <p className="text-sm text-slate">
          Removes the seed profiles and everything they own, sample tenant rows, and the demo logins' content. Demo login accounts stay (hidden). The transparency log is never modified; purged hashed rows and orphaned log leaves are recorded in demo_purge_tombstones. Irreversible.
        </p>
        <label className="mt-3 block text-sm text-ink">
          Type <span className="font-mono">{PURGE_DEMO_CONFIRM}</span> to confirm
          <input className={input} value={typed} onChange={(ev) => setTyped(ev.target.value)} aria-label="Confirm demo purge" />
        </label>
        <button className={`${btn} mt-3 text-oxblood`} disabled={busy || typed !== PURGE_DEMO_CONFIRM} onClick={() => void purge()}>
          {busy ? "Deleting…" : "Delete all demo data"}
        </button>
        <Err e={e} />
        {msg && <p className="mt-2 text-sm text-ink">{msg}</p>}
      </Card>
    </>
  );
}

/* ------------------------------------------------------------- 6. health */
function Health() {
  const { data: h, err } = useRpc("admin_health");
  if (err) return <Err e={err} />;
  if (!h) return <p className="text-sm text-slate">Loading…</p>;
  const stat = (label: string, v: ReactNode) => (
    <div><dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{label}</dt><dd className="text-2xl text-ink">{v}</dd></div>
  );
  return (
    <>
      <Card title="SIGNUPS & CONVERSION">
        <dl className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {stat("Accounts", h.signups_total)}{stat("Signups 7d", h.signups_7d)}{stat("Signups 30d", h.signups_30d)}
          {stat("Paid accounts", `${h.paid_accounts} (${rate(h.paid_accounts, h.signups_total)})`)}{stat("New paid 30d", h.paid_30d)}
        </dl>
      </Card>
      <Card title="FUNNEL EVENTS · REFERRALS">
        <dl className="grid grid-cols-2 gap-4 md:grid-cols-6">
          {["attract", "capture", "nurture", "convert", "retain", "referral"].map((s) => stat(s, h.funnel?.[s] ?? 0))}
        </dl>
        <p className="mt-3 text-sm text-slate">
          Referrals: {Object.entries(h.referrals ?? {}).map(([k, v]) => `${k} ${v}`).join(" · ") || "none"} · credited {fmtMoney(h.credits_cents ?? 0)}
        </p>
      </Card>
      <Card title="RECENT ADMIN ACTIONS (AUDIT)">
        <ul className="text-sm">
          {(h.audit ?? []).map((a: Json) => (
            <li key={a.id} className="border-b border-[var(--hairline)] py-1 font-mono text-[11px]">
              {new Date(a.created_at).toLocaleString()} · {a.action} · {a.target}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------- 5. users */
function Users() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const { data, err, reload } = useRpc<Json[]>("admin_search_accounts", { p_q: query });
  const [e, setE] = useState<string | null>(null);
  const act = async (fn: string, args: Record<string, unknown>) => {
    setE(await call(fn, args));
    reload();
  };
  return (
    <Card title="SEARCH ACCOUNTS">
      <form className="flex gap-2" onSubmit={(ev) => { ev.preventDefault(); setQuery(q); }}>
        <input className={input} value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="email, name or business" aria-label="Search accounts" />
        <button className={btn}>SEARCH</button>
      </form>
      <Err e={err ?? e} />
      <table className="mt-4 w-full text-left text-sm">
        <thead className="font-mono text-[10px] uppercase text-slate"><tr><th>Email</th><th>Tier</th><th>Plans</th><th>Admin</th></tr></thead>
        <tbody>
          {(data ?? []).map((u) => (
            <tr key={u.user_id} className="border-t border-[var(--hairline)]">
              <td className="py-2">{u.email}<br /><span className="text-xs text-slate">{u.display_name || u.business_name}</span></td>
              <td>
                <select aria-label={`Tier for ${u.email}`} className={input} value={u.persona_tier ?? "consumer"}
                  onChange={(ev) => void act("admin_set_tier", { p_user: u.user_id, p_tier: ev.target.value })}>
                  {["farmer", "roaster", "shop", "consumer", "patron"].map((t) => <option key={t}>{t}</option>)}
                </select>
              </td>
              <td className="text-xs">{(u.plans ?? []).join(", ") || "free"}</td>
              <td>
                <button className={btn} onClick={() => {
                  if (window.confirm(`${u.is_admin ? "Revoke" : "Grant"} admin for ${u.email}?`)) void act("admin_set_admin", { p_user: u.user_id, p_on: !u.is_admin });
                }}>{u.is_admin ? "REVOKE ADMIN" : "GRANT ADMIN"}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/* ------------------------------------------------------------- 4. moderation */
function Moderation() {
  const [queue, setQueue] = useState<ModerationQueue>("listings");
  const { data, err, reload } = useRpc<Json[]>("admin_moderation", { p_kind: queue, p_include_hidden: true });
  const [e, setE] = useState<string | null>(null);
  const act = async (id: string, action: string) => {
    const reason = action === "hide" ? window.prompt("Reason (shown to the owner later)") ?? "" : null;
    setE(await call("admin_moderate", { p_kind: queue, p_id: id, p_action: action, p_reason: reason }));
    reload();
  };
  return (
    <Card title="MODERATION QUEUE">
      <div className="flex gap-2">
        {MODERATION_QUEUES.map(([id, label]) => (
          <button key={id} className={btn} aria-pressed={queue === id} onClick={() => setQueue(id)}>{label}</button>
        ))}
      </div>
      <Err e={err ?? e} />
      <ul className="mt-4">
        {(data ?? []).map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-4 border-t border-[var(--hairline)] py-3">
            <div>
              <p className="text-ink">{r.title || "(untitled)"} <span className="font-mono text-[10px] uppercase text-slate">{r.kind}</span>
                {r.hidden_at && <span className="ml-2 font-mono text-[10px] uppercase text-oxblood">HIDDEN · {r.hidden_reason}</span>}
                {queue === "qc_checks" && r.reviewed_at && <span className="ml-2 font-mono text-[10px] uppercase text-slate">REVIEWED</span>}
              </p>
              <p className="line-clamp-2 text-sm text-slate">{r.body}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              {queue === "qc_checks" && !r.reviewed_at && <button className={btn} onClick={() => void act(r.id, "reviewed")}>MARK REVIEWED</button>}
              <button className={btn} onClick={() => void act(r.id, r.hidden_at ? "unhide" : "hide")}>{r.hidden_at ? "UNHIDE" : "HIDE"}</button>
            </div>
          </li>
        ))}
        {data && !data.length && <li className="text-sm text-slate">Nothing in this queue.</li>}
      </ul>
    </Card>
  );
}

/* ------------------------------------------------------------- 3. plans */
function Plans() {
  const { data, err, reload } = useRpc<Json[]>("admin_plans");
  const [e, setE] = useState<string | null>(null);
  const [adding, setAdding] = useState<Record<string, string>>({});
  const toggle = async (code: string, feature: string, on: boolean) => {
    if (!validFeature(feature)) return setE(`"${feature}" — feature keys look like area:name`);
    setE(await call("admin_plan_feature", { p_code: code, p_feature: feature, p_on: on }));
    reload();
  };
  return (
    <Card title="PLAN CATALOG · FEATURES">
      <p className="text-sm text-slate">Live database catalog. src/lib/plans.ts is the repo's source of truth — a later catalog-sync migration can overwrite toggles made here.</p>
      <Err e={err ?? e} />
      {(data ?? []).map((p) => (
        <div key={p.code} className="mt-4 border-t border-[var(--hairline)] pt-3">
          <p className="text-ink">{p.name} <span className="font-mono text-[10px] uppercase text-slate">{p.code} · {fmtMoney(p.amount_cents)}/{p.interval} · {p.active ? "active" : "inactive"}</span></p>
          <div className="mt-2 flex flex-wrap gap-1">
            {(p.features as string[]).map((f) => (
              <button key={f} className={btn} title="Remove feature" onClick={() => window.confirm(`Remove ${f} from ${p.code}?`) && void toggle(p.code, f, false)}>{f} ×</button>
            ))}
            <form className="flex gap-1" onSubmit={(ev) => { ev.preventDefault(); void toggle(p.code, (adding[p.code] ?? "").trim(), true); setAdding({ ...adding, [p.code]: "" }); }}>
              <input className={input} aria-label={`Add feature to ${p.code}`} placeholder="area:name" value={adding[p.code] ?? ""} onChange={(ev) => setAdding({ ...adding, [p.code]: ev.target.value })} />
              <button className={btn}>ADD</button>
            </form>
          </div>
        </div>
      ))}
    </Card>
  );
}

/* ------------------------------------------------------------- 2. partners */
const centsField = (c: number | null | undefined) => (c == null ? "" : String(c / 100));
function Partners() {
  const { data, err, reload } = useRpc<Json>("admin_partner_overview");
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [e, setE] = useState<string | null>(null);
  const s = data?.settings;
  const f: Record<string, string> | null = form ?? (s ? {
    reward_mode: s.reward_mode, reward_credit_cents: centsField(s.reward_credit_cents), reward_cap_cents: centsField(s.reward_cap_cents),
    max_credited_per_year: String(s.max_credited_per_year ?? ""), qualify_after_paid_invoices: String(s.qualify_after_paid_invoices),
    referee_discount_pct: String(s.referee_discount_pct ?? ""), referee_discount_months: String(s.referee_discount_months),
  } : null);
  const save = async () => {
    if (!f) return;
    try {
      const int = (v: string) => (v.trim() ? Math.floor(Number(v)) : null);
      const payload = {
        reward_mode: f.reward_mode, reward_credit_cents: dollarsToCents(f.reward_credit_cents), reward_cap_cents: dollarsToCents(f.reward_cap_cents),
        max_credited_per_year: int(f.max_credited_per_year), qualify_after_paid_invoices: int(f.qualify_after_paid_invoices) ?? 2,
        referee_discount_pct: int(f.referee_discount_pct), referee_discount_months: int(f.referee_discount_months) ?? 1,
      };
      if (!window.confirm("Change the live partner program terms? Public copy on Pricing states the approved terms and may need updating.")) return;
      setE(await call("admin_partner_settings", { p: payload }));
      setForm(null);
      reload();
    } catch (x) {
      setE((x as Error).message);
    }
  };
  const credit = async (id: string, action: string, suggested?: number) => {
    let amount: number | null = null;
    if (action === "approve") {
      const v = window.prompt("Credit amount in dollars", suggested ? String(suggested / 100) : "");
      if (v == null) return;
      try { amount = dollarsToCents(v); } catch (x) { return setE((x as Error).message); }
    } else if (!window.confirm(`${action === "void" ? "Void this referral and reverse its credit" : "Reverse this credit"}?`)) return;
    setE(await call("admin_partner_credit", { p_referral: id, p_action: action, p_amount_cents: amount, p_note: "" }));
    reload();
  };
  const field = (k: string, label: string) => f && (
    <label className="text-xs text-slate">{label}<input className={input} value={f[k]} onChange={(ev) => setForm({ ...f, [k]: ev.target.value })} /></label>
  );
  return (
    <>
      <Card title="PROGRAM TERMS">
        <Err e={err ?? e} />
        {f && (
          <div className="grid gap-3 md:grid-cols-4">
            <label className="text-xs text-slate">Reward mode
              <select className={input} value={f.reward_mode} onChange={(ev) => setForm({ ...f, reward_mode: ev.target.value })}>
                <option value="one_month_plan">one month of plan</option><option value="fixed">fixed amount</option>
              </select>
            </label>
            {field("reward_credit_cents", "Fixed reward $ (fixed mode)")}{field("reward_cap_cents", "Cap per referral $")}
            {field("max_credited_per_year", "Max credited / partner / year")}{field("qualify_after_paid_invoices", "Qualify after N paid invoices")}
            {field("referee_discount_pct", "Referee discount %")}{field("referee_discount_months", "Discount months")}
            <div className="flex items-end"><button className={btn} onClick={() => void save()}>SAVE TERMS</button></div>
          </div>
        )}
      </Card>
      <Card title="REFERRALS">
        <table className="w-full text-left text-sm">
          <thead className="font-mono text-[10px] uppercase text-slate"><tr><th>Partner</th><th>Referred</th><th>Status</th><th>Invoices</th><th>Credit</th><th /></tr></thead>
          <tbody>
            {(data?.referrals ?? []).map((r: Json) => (
              <tr key={r.id} className="border-t border-[var(--hairline)]">
                <td className="py-2">{r.partner_email}</td><td>{r.referee_email}<br /><span className="text-xs text-slate">{r.plan_code ?? ""}{r.quantity ? ` ×${r.quantity}` : ""}{r.referee_discount_pct ? ` · ${r.referee_discount_pct}% off given` : ""}</span></td>
                <td>{r.status}</td><td>{r.paid_invoices}</td>
                <td>{r.credit ? `${fmtMoney(r.credit.amount_cents)} ${r.credit.status}` : "—"}</td>
                <td className="flex gap-1 py-2">
                  {r.status === "qualified" && (!r.credit || r.credit.status === "reversed") && <button className={btn} onClick={() => void credit(r.id, "approve", r.credit?.amount_cents)}>APPROVE</button>}
                  {r.credit?.status === "credited" && <button className={btn} onClick={() => void credit(r.id, "reverse")}>REVERSE</button>}
                  {r.status !== "void" && <button className={btn} onClick={() => void credit(r.id, "void")}>VOID</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------- 1. curriculum */
const blankItem = (): CheckItem => ({ prompt: "", options: [{ id: "a", text: "" }, { id: "b", text: "" }, { id: "c", text: "" }], correct: "a" });

function CheckEditor({ moduleId, initial, onSaved }: { moduleId: string; initial?: Json; onSaved: () => void }) {
  const [title, setTitle] = useState<string>(initial?.title ?? "Knowledge check");
  const [items, setItems] = useState<CheckItem[]>(initial?.items?.map((i: Json) => ({ prompt: i.prompt, options: i.options ?? [], correct: i.correct ?? "" })) ?? [blankItem()]);
  const [e, setE] = useState<string | null>(null);
  const set = (i: number, it: CheckItem) => setItems(items.map((x, j) => (j === i ? it : x)));
  const save = async () => {
    const probs = checkProblems(items);
    if (probs.length) return setE(probs.join(" "));
    setE(await call("admin_save_check", { p: { id: initial?.id, moduleId, title, items: normalizeCheck(items) } }));
    onSaved();
  };
  return (
    <div className="mt-3 border border-dashed border-[var(--hairline)] p-3">
      <input className={input} value={title} onChange={(ev) => setTitle(ev.target.value)} aria-label="Check title" />
      {items.map((it, i) => (
        <fieldset key={i} className="mt-3">
          <input className={input} placeholder={`Question ${i + 1}`} value={it.prompt} onChange={(ev) => set(i, { ...it, prompt: ev.target.value })} />
          {it.options.map((o, k) => (
            <label key={o.id} className="mt-1 flex items-center gap-2 text-sm">
              <input type="radio" name={`c-${moduleId}-${i}`} checked={it.correct === o.id} onChange={() => set(i, { ...it, correct: o.id })} aria-label="Correct answer" />
              <input className={input} placeholder={`Option ${k + 1}`} value={o.text}
                onChange={(ev) => set(i, { ...it, options: it.options.map((x) => (x.id === o.id ? { ...x, text: ev.target.value } : x)) })} />
            </label>
          ))}
          <button type="button" className={`${btn} mt-1`} onClick={() => set(i, { ...it, options: [...it.options, { id: `o${Date.now()}`, text: "" }] })}>+ OPTION</button>
        </fieldset>
      ))}
      <div className="mt-2 flex gap-2">
        <button className={btn} onClick={() => setItems([...items, blankItem()])}>+ QUESTION</button>
        <button className={btn} onClick={() => void save()}>SAVE CHECK</button>
      </div>
      <Err e={e} />
    </div>
  );
}

function CourseEditor({ id, onBack }: { id: string; onBack: () => void }) {
  const { data: c, err, reload } = useRpc<Json>("admin_curriculum", { p_course: id });
  const [e, setE] = useState<string | null>(null);
  const [newModule, setNewModule] = useState("");
  const [lessonDraft, setLessonDraft] = useState<Record<string, Json>>({});
  const [checkOpen, setCheckOpen] = useState<string | null>(null);
  const run = async (fn: string, args: Record<string, unknown>) => {
    setE(await call(fn, args));
    reload();
  };
  if (err) return <Err e={err} />;
  if (!c) return <p className="text-sm text-slate">Loading…</p>;
  return (
    <Card title={`COURSE · ${c.status.toUpperCase()}`}>
      <button className={btn} onClick={onBack}>← ALL COURSES</button>
      <h3 className="mt-3 font-display text-2xl text-ink">{c.title}</h3>
      <p className="font-mono text-[10px] uppercase text-slate">{c.slug} · TRACK {c.track} · {c.audience}</p>
      <div className="mt-3 flex gap-2">
        {c.status !== "published" && <button className={btn} onClick={() => void run("admin_set_course_status", { p_course: id, p_status: "published" })}>PUBLISH TO LEARN</button>}
        {c.status === "published" && <button className={btn} onClick={() => void run("admin_set_course_status", { p_course: id, p_status: "draft" })}>UNPUBLISH (DRAFT)</button>}
        {c.status !== "retired" && <button className={btn} onClick={() => void run("admin_set_course_status", { p_course: id, p_status: "retired" })}>RETIRE</button>}
      </div>
      <Err e={e} />
      {c.modules.map((m: Json) => (
        <div key={m.id} className="mt-5 border-t border-[var(--hairline)] pt-3">
          <p className="text-ink">{m.ordinal}. {m.title} <span className="font-mono text-[10px] text-slate">{m.code}</span></p>
          <ul className="ml-4 text-sm">
            {m.lessons.map((l: Json) => (
              <li key={l.id}>
                <button className="underline" onClick={() => setLessonDraft({ ...lessonDraft, [m.id]: { id: l.id, title: l.title ?? "", bodyMd: l.bodyMd ?? "", estMinutes: l.estMinutes } })}>{l.ordinal}. {l.title ?? "(no English body)"}</button> · {l.estMinutes} min
              </li>
            ))}
          </ul>
          {lessonDraft[m.id] ? (
            <div className="mt-2 grid gap-2">
              <input className={input} placeholder="Lesson title" value={lessonDraft[m.id].title} onChange={(ev) => setLessonDraft({ ...lessonDraft, [m.id]: { ...lessonDraft[m.id], title: ev.target.value } })} />
              <textarea className={`${input} min-h-[140px] font-mono`} placeholder="Lesson body (Markdown)" value={lessonDraft[m.id].bodyMd} onChange={(ev) => setLessonDraft({ ...lessonDraft, [m.id]: { ...lessonDraft[m.id], bodyMd: ev.target.value } })} />
              <input className={input} type="number" min={1} aria-label="Minutes" value={lessonDraft[m.id].estMinutes} onChange={(ev) => setLessonDraft({ ...lessonDraft, [m.id]: { ...lessonDraft[m.id], estMinutes: Number(ev.target.value) } })} />
              <div className="flex gap-2">
                <button className={btn} onClick={() => { void run("admin_save_lesson", { p: { ...lessonDraft[m.id], moduleId: m.id } }); setLessonDraft({ ...lessonDraft, [m.id]: undefined }); }}>SAVE LESSON</button>
                <button className={btn} onClick={() => setLessonDraft({ ...lessonDraft, [m.id]: undefined })}>CANCEL</button>
              </div>
            </div>
          ) : (
            <button className={`${btn} mt-2`} onClick={() => setLessonDraft({ ...lessonDraft, [m.id]: { title: "", bodyMd: "", estMinutes: 5 } })}>+ LESSON</button>
          )}
          {m.checks.map((k: Json) => (
            <div key={k.id}>
              <button className="mt-2 text-sm underline" onClick={() => setCheckOpen(checkOpen === k.id ? null : k.id)}>{k.title} · {k.items.length} questions</button>
              {checkOpen === k.id && <CheckEditor moduleId={m.id} initial={k} onSaved={reload} />}
            </div>
          ))}
          {!m.checks.length && (checkOpen === `new-${m.id}` ? <CheckEditor moduleId={m.id} onSaved={() => { setCheckOpen(null); reload(); }} /> : (
            <button className={`${btn} ml-2 mt-2`} onClick={() => setCheckOpen(`new-${m.id}`)}>+ KNOWLEDGE CHECK</button>
          ))}
        </div>
      ))}
      <form className="mt-5 flex gap-2" onSubmit={(ev) => { ev.preventDefault(); void run("admin_save_module", { p: { courseId: id, title: newModule } }); setNewModule(""); }}>
        <input className={input} placeholder="New module title" value={newModule} onChange={(ev) => setNewModule(ev.target.value)} />
        <button className={btn}>+ MODULE</button>
      </form>
    </Card>
  );
}

function Curriculum() {
  const [params, setParams] = useSearchParams();
  const open = params.get("course");
  const { data, err, reload } = useRpc<Json[]>("admin_curriculum", { p_course: null });
  const [draft, setDraft] = useState({ title: "", slug: "", track: "A", audience: "all" });
  const [e, setE] = useState<string | null>(null);
  const go = (id: string | null) => {
    const n = new URLSearchParams(params);
    if (id) n.set("course", id); else n.delete("course");
    setParams(n, { replace: true });
  };
  if (open) return <CourseEditor id={open} onBack={() => { go(null); reload(); }} />;
  const create = async () => {
    const { data: id, error } = await supabase.rpc("admin_save_course", { p: { ...draft, slug: draft.slug || slugify(draft.title) } });
    if (error) return setE(error.message);
    go(id as string);
  };
  return (
    <>
      <Card title="NEW COURSE (STARTS AS DRAFT)">
        <div className="grid gap-2 md:grid-cols-5">
          <input className={`${input} md:col-span-2`} placeholder="Title" value={draft.title} onChange={(ev) => setDraft({ ...draft, title: ev.target.value })} />
          <input className={input} placeholder={slugify(draft.title) || "slug"} value={draft.slug} onChange={(ev) => setDraft({ ...draft, slug: ev.target.value })} />
          <select className={input} aria-label="Track" value={draft.track} onChange={(ev) => setDraft({ ...draft, track: ev.target.value })}>{TRACKS.map((t) => <option key={t}>{t}</option>)}</select>
          <button className={btn} onClick={() => void create()}>CREATE</button>
        </div>
        <Err e={e} />
      </Card>
      <Card title="COURSES">
        <p className="text-sm text-slate">Published courses appear on Learn through the live catalog. Seeded courses (generated from the repo) can be published, unpublished or retired here; their content is edited in the repo.</p>
        <Err e={err} />
        <ul className="mt-3">
          {(data ?? []).map((c) => (
            <li key={c.id} className="flex justify-between border-t border-[var(--hairline)] py-2 text-sm">
              <button className="text-left underline" onClick={() => go(c.id)}>{c.title}</button>
              <span className="font-mono text-[10px] uppercase text-slate">TRACK {c.track} · {c.modules} MODULES · {c.status}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------- circles (phase 1 review) */
const CIRCLE_FLAG_LABEL: Record<string, string> = {
  staff_self_referral: "staff self-referral", duplicate_card: "card reused", duplicate_household: "household reused",
};
function Circles() {
  const { data, err, reload } = useRpc("admin_circles_overview");
  const boxes = useRpc("admin_boxes_overview");
  const [e, setE] = useState<string | null>(null);
  const act = async (id: string, action: "release" | "void") => {
    const m = await call("admin_circle_review", { p_referral: id, p_action: action, p_note: "" });
    setE(m);
    if (!m) reload();
  };
  if (err) return <Err e={err} />;
  if (!data) return <p className="text-sm text-slate">Loading…</p>;
  return (
    <>
      <Card title="CIRCLES">
        <p className="text-sm text-slate">Reward {fmtMoney(data.settings?.reward_cents ?? 0)} per referral on the 2nd paid invoice · switch cooldown {data.settings?.switch_cooldown_days} days · cash payouts off (bill credit only).</p>
        <ul className="mt-3">
          {(data.circles ?? []).map((c: Json) => (
            <li key={c.id} className="flex justify-between border-t border-[var(--hairline)] py-2 text-sm">
              <span><a className="underline" href={`/c/${c.slug}`}>{c.name}</a> · {c.owner_type === "shop_location" ? `shop${c.location_label ? ` (${c.location_label})` : ""}` : "roaster"} · {c.owner_email}</span>
              <span className="font-mono text-[10px] uppercase text-slate">{c.members} MEMBERS · {c.referrals} REFERRALS · {c.status}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="HOUSE BOXES · ON-TIME PICKUP">
        {boxes.err ? <Err e={boxes.err} /> : <AdminBoxes data={boxes.data} />}
      </Card>
      <Card title="CIRCLE REFERRALS · HELD FIRST">
        <Err e={e} />
        <ul>
          {(data.referrals ?? []).map((r: Json) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] py-2 text-sm">
              <span>{r.referee_email} → /c/{r.circle_slug} · {r.status} · paid invoices {r.paid_invoices}{r.credit ? ` · credit ${fmtMoney(r.credit.amount_cents)} ${r.credit.status}` : ""}
                {(r.flags ?? []).length > 0 && <span className="ml-2 text-oxblood">flags: {(r.flags as string[]).map((f) => CIRCLE_FLAG_LABEL[f] ?? f).join(", ")}</span>}</span>
              <span className="flex gap-2">
                <span className="font-mono text-[10px] uppercase text-slate">{r.review_status}</span>
                {r.review_status === "held" && <button className={btn} onClick={() => void act(r.id, "release")}>RELEASE</button>}
                {r.review_status !== "void" && <button className={btn} onClick={() => void act(r.id, "void")}>VOID</button>}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------- affiliates (Funnel Phase 3) */
function Affiliates() {
  const { data, err, reload } = useRpc("admin_affiliate_overview");
  const [e, setE] = useState<string | null>(null);
  const run = async (fn: string, args: Record<string, unknown>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    const m = await call(fn, args);
    setE(m);
    if (!m) reload();
  };
  if (err) return <Err e={err} />;
  if (!data) return <p className="text-sm text-slate">Loading…</p>;
  const s = data.settings ?? {};
  const toggle = (k: string, label: string) => (
    <label className="flex items-center gap-2 text-sm text-ink">
      <input type="checkbox" checked={!!s[k]} onChange={(ev) => void run("admin_affiliate_settings", { p: { [k]: ev.target.checked } }, `${label}: turn ${ev.target.checked ? "on" : "off"}? This is a placeholder decision for Marcus.`)} />
      {label}
    </label>
  );
  return (
    <>
      <Card title="SETTINGS · PLACEHOLDERS PENDING DECISION">
        <Err e={e} />
        <div className="grid gap-2">
          {toggle("auctum_earns_enabled", "AUCTUM earns third-party affiliate fees (shows AUCTUM ref links in the directory)")}
          {toggle("creator_partners_enabled", "Creator partner applications open (cuppers / educators)")}
          {toggle("creator_requires_review", "Creator applications need admin review")}
        </div>
        <p className="mt-2 text-sm text-slate">Max links per member: {s.max_links_per_user} · Default disclosure: “{s.default_disclosure}”. Creators earn under the approved partner terms (Partner program section).</p>
      </Card>
      <Card title="PARTNER DIRECTORY">
        <ul>
          {(data.programs ?? []).map((p: Json) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] py-2 text-sm">
              <span><a className="underline" href={p.apply_url} target="_blank" rel="noopener noreferrer">{p.name}</a> · {p.category} · {(p.personas ?? []).join(", ")}{p.auctum_ref_url ? " · AUCTUM ref set" : ""} · checked {p.checked_at ? String(p.checked_at).slice(0, 10) : "never"}</span>
              <span className="flex gap-2">
                <button className={btn} onClick={() => void run("admin_affiliate_program", { p: { ...p, checked: true } })}>MARK CHECKED</button>
                <button className={btn} onClick={() => void run("admin_affiliate_program", { p: { ...p, active: !p.active } })}>{p.active ? "HIDE" : "SHOW"}</button>
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="CREATOR APPLICATIONS · PENDING FIRST">
        <ul>
          {(data.applications ?? []).length === 0 && <li className="text-sm text-slate">None yet.</li>}
          {(data.applications ?? []).map((a: Json) => (
            <li key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] py-2 text-sm">
              <span>{a.email} · {a.pitch}{a.audience_url ? <> · <a className="underline" href={a.audience_url} target="_blank" rel="noopener noreferrer">audience</a></> : null}</span>
              <span className="flex gap-2">
                <span className="font-mono text-[10px] uppercase text-slate">{a.status}</span>
                {a.status !== "approved" && <button className={btn} onClick={() => void run("admin_affiliate_application", { p_user: a.user_id, p_action: "approve" }, "Approve and issue a creator partner link?")}>APPROVE</button>}
                {a.status !== "rejected" && <button className={btn} onClick={() => void run("admin_affiliate_application", { p_user: a.user_id, p_action: "reject" })}>REJECT</button>}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="MEMBER AFFILIATE LINKS">
        <ul>
          {(data.links ?? []).length === 0 && <li className="text-sm text-slate">None yet.</li>}
          {(data.links ?? []).map((l: Json) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] py-2 text-sm">
              <span>{l.email} · {l.label} · <span className="break-all font-mono text-[10px]">{l.url}</span> · {l.clicks} clicks{l.public ? "" : " · private"}</span>
              <span className="flex gap-2">
                <span className="font-mono text-[10px] uppercase text-slate">{l.status}</span>
                {l.status === "active" ? (
                  <button className={btn} onClick={() => { const r = window.prompt("Reason for hiding (shown to the member)"); if (r != null) void run("admin_affiliate_link", { p_link: l.id, p_action: "hide", p_reason: r }); }}>HIDE</button>
                ) : (
                  <button className={btn} onClick={() => void run("admin_affiliate_link", { p_link: l.id, p_action: "restore" })}>RESTORE</button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------- page */
/* ------------------------------------------------------------- patron applications */
function Patrons() {
  const [filter, setFilter] = useState<string>("pending");
  const [rows, setRows] = useState<AdminApplication[] | null>(null);
  const [e, setE] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let off = false;
    void listApplications(filter === "all" ? null : filter).then((r) => { if (!off) { setRows(r); setE(null); } }).catch((x: Error) => { if (!off) { setRows([]); setE(x.message); } });
    return () => { off = true; };
  }, [filter, tick]);
  const decide = async (id: string, approve: boolean) => {
    setBusy(id); setE(null);
    try { await decideApplication(id, approve, notes[id] ?? ""); setTick((t) => t + 1); } catch (x) { setE((x as Error).message); } finally { setBusy(null); }
  };
  return (
    <Card title="PATRON APPLICATIONS">
      <p className="text-sm text-slate">Approval turns a consumer account into a Patron account and notifies the applicant; a decline needs a reason, which the applicant reads. There are no set criteria yet: read what was written, and decide. Approval and decline are recorded in the admin audit.</p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter applications">
        {["pending", "approved", "declined", "withdrawn", "all"].map((f) => <button key={f} className={btn} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f.toUpperCase()}</button>)}
      </div>
      <Err e={e} />
      {rows == null ? <p className="mt-4 text-sm text-slate">Reading applications…</p> : rows.length === 0 ? <p className="mt-4 text-sm text-slate" data-testid="no-applications">No {filter === "all" ? "" : filter} applications.</p> : (
        <ul className="mt-4 space-y-4">
          {rows.map((a) => (
            <li key={a.id} className="border border-[var(--hairline)] p-4" data-testid="patron-application">
              <p className="font-display text-xl text-ink">{a.organization}{a.role_title ? <span className="text-base text-slate"> · {a.role_title}</span> : null}</p>
              <p className="mt-1 text-xs text-slate">{a.email} · {a.persona_tier ?? "no persona"}{a.is_demo ? " · demo" : ""} · {SCALE_LABEL[a.scale]} · {new Date(a.created_at).toLocaleDateString("en-US")} · {a.status.toUpperCase()}</p>
              {a.website && <p className="mt-1 text-xs text-slate">{a.website}</p>}
              <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{a.intent}</p>
              {a.referral && <p className="mt-1 text-xs text-slate">Introduced by: {a.referral}</p>}
              {a.admin_note && <p className="mt-1 text-xs text-slate">Note: {a.admin_note}</p>}
              {a.status === "pending" && (
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <input className={`${input} max-w-sm`} aria-label={`Note for ${a.organization}`} placeholder="Reason (required to decline)" value={notes[a.id] ?? ""} onChange={(ev) => setNotes((n) => ({ ...n, [a.id]: ev.target.value }))} />
                  <button className={btn} disabled={busy === a.id} onClick={() => void decide(a.id, true)}>APPROVE</button>
                  <button className={btn} disabled={busy === a.id} onClick={() => void decide(a.id, false)}>DECLINE</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ------------------------------------------------------- deforestation risk review */
interface RiskQueuePlot {
  plotId: string;
  name: string;
  ownerId: string;
  areaHa: number | null;
  geoLat: number;
  geoLng: number;
  captureMethod: string | null;
}
interface ForestScreenDataset {
  name: string;
  result: { loss_ha?: number; alert_count?: number } | null;
  error?: string;
}

function RiskReview() {
  const { data: queue, err, reload } = useRpc<RiskQueuePlot[]>("plot_risk_review_queue");
  const [open, setOpen] = useState<string | null>(null);
  const [screens, setScreens] = useState<Record<string, ForestScreenDataset[]>>({});
  const [screening, setScreening] = useState<string | null>(null);
  const [screenErr, setScreenErr] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [submitErr, setSubmitErr] = useState<Record<string, string>>({});

  const runScreen = async (plotId: string) => {
    setScreening(plotId);
    setScreenErr((m) => ({ ...m, [plotId]: "" }));
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("sign in again");
      const res = await fetch(`${SUPABASE_URL}/functions/v1/forest-screen?plot_id=${encodeURIComponent(plotId)}`, {
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` },
      });
      const j = (await res.json().catch(() => ({}))) as { datasets?: ForestScreenDataset[]; error?: string };
      if (!res.ok) throw new Error(j.error ?? `${res.status}`);
      setScreens((m) => ({ ...m, [plotId]: j.datasets ?? [] }));
    } catch (e) {
      setScreenErr((m) => ({ ...m, [plotId]: (e as Error).message }));
    } finally {
      setScreening(null);
    }
  };

  const submit = async (plotId: string) => {
    const ds = screens[plotId];
    const usable = (ds ?? []).filter((d) => !d.error).map((d) => d.name);
    if (usable.length < 2) {
      setSubmitErr((m) => ({ ...m, [plotId]: "Run the screen first — at least two datasets must read successfully before you can record a check." }));
      return;
    }
    setBusy(plotId);
    setSubmitErr((m) => ({ ...m, [plotId]: "" }));
    const e = await call("submit_plot_risk_check", {
      p_plot: plotId,
      p_deforestation_flagged: !!flagged[plotId],
      p_datasets_used: usable,
      p_evidence_ref: evidence[plotId] ?? "",
    });
    setBusy(null);
    if (e) return setSubmitErr((m) => ({ ...m, [plotId]: e }));
    setOpen(null);
    reload();
  };

  return (
    <Card title="DEFORESTATION RISK REVIEW">
      <p className="text-sm text-slate">
        Plots that have a marked boundary and no completed check yet. Per docs/eudr-compliance-concept.md §3: a check needs two
        independent datasets read by a credentialed Risk Reviewer — nothing here writes a check automatically. This never blocks a
        farmer's payment; it only informs an export shipment later in the chain.
      </p>
      <Err e={err} />
      {queue == null ? (
        <p className="mt-4 text-sm text-slate">Reading the queue…</p>
      ) : queue.length === 0 ? (
        <p className="mt-4 text-sm text-slate">Nothing waiting for review.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {queue.map((p) => (
            <li key={p.plotId} className="border border-[var(--hairline)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-lg text-ink">{p.name}</p>
                  <p className="text-xs text-slate">
                    {p.geoLat.toFixed(4)}, {p.geoLng.toFixed(4)} · {p.areaHa != null ? `${p.areaHa} ha` : "area unknown"} · {p.captureMethod ?? "point"}
                  </p>
                </div>
                <button className={btn} onClick={() => setOpen(open === p.plotId ? null : p.plotId)}>{open === p.plotId ? "CLOSE" : "REVIEW"}</button>
              </div>
              {open === p.plotId && (
                <div className="mt-3 border-t border-[var(--hairline)] pt-3">
                  <button className={btn} disabled={screening === p.plotId} onClick={() => void runScreen(p.plotId)}>
                    {screening === p.plotId ? "READING DATASETS…" : "RUN AUTOMATED SCREEN"}
                  </button>
                  <Err e={screenErr[p.plotId] || null} />
                  {screens[p.plotId] && (
                    <ul className="mt-3 space-y-1 text-sm text-ink">
                      {screens[p.plotId].map((d) => (
                        <li key={d.name}>
                          <span className="text-slate">{d.name}:</span>{" "}
                          {d.error ? <span className="text-oxblood">could not be read — {d.error}</span> : JSON.stringify(d.result)}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-sm text-ink">
                      <input type="checkbox" checked={!!flagged[p.plotId]} onChange={(e) => setFlagged((m) => ({ ...m, [p.plotId]: e.target.checked }))} />
                      Flag this plot for review by the exporter
                    </label>
                  </div>
                  <input
                    className={`${input} mt-2`}
                    placeholder="Evidence / notes (loss polygon id, reading date, your reasoning)"
                    value={evidence[p.plotId] ?? ""}
                    onChange={(e) => setEvidence((m) => ({ ...m, [p.plotId]: e.target.value }))}
                  />
                  <Err e={submitErr[p.plotId] || null} />
                  <button className={`${btn} mt-2`} disabled={busy === p.plotId} onClick={() => void submit(p.plotId)}>
                    {busy === p.plotId ? "RECORDING…" : "RECORD CHECK"}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function Admin() {
  const { user, loading } = useAuth();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [params, setParams] = useSearchParams();
  const section = sectionFrom(params.get("section"));
  useEffect(() => {
    if (!user) return;
    let off = false;
    void supabase.rpc("is_platform_admin").then(({ data }) => !off && setAdmin(data === true));
    return () => {
      off = true;
    };
  }, [user]);

  let body: ReactNode;
  if (loading || (user && admin === null)) body = <p className="mt-6 text-sm text-slate">Checking access…</p>;
  else if (!user) body = <p className="mt-6 text-sm text-slate"><Link to="/account?next=%2Fapp%2Fadmin" className="underline">Sign in</Link> first.</p>;
  else if (!admin) body = <p className="mt-6 text-sm text-slate">Not found.</p>;
  else
    body = (
      <>
        <div className="mt-4 flex flex-wrap items-center gap-2 border border-[var(--hairline)] bg-burlap-card p-3">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            ADMIN ASSETS &amp; AUDITS
          </span>
          <Link to="/brand" className={btn}>Official Brand &amp; Press Kit</Link>
          <Link to="/cloud?tab=brand" className={btn}>Brand &amp; Trust Audit</Link>
          <Link to="/cloud?tab=audit" className={btn}>56-Tool Audit</Link>
          <Link to="/cloud" className={btn}>Full Cloud Workbench</Link>
        </div>
        <nav aria-label="Admin sections" className="mt-6 flex flex-wrap gap-2">
          {ADMIN_SECTIONS.map(([id, label]) => (
            <button key={id} className={btn} aria-pressed={section === id} onClick={() => setParams({ section: id }, { replace: true })}>{label}</button>
          ))}
        </nav>
        <AiSpendBanner />
        {section === "settings" && (
          <>
            <PlatformSettings />
            <OperationalCompliancePanel />
            <IncidentAndDsarPanel />
          </>
        )}
        {section === "curriculum" && <Curriculum />}
        {section === "partners" && <Partners />}
        {section === "circles" && <Circles />}
        {section === "affiliates" && <Affiliates />}
        {section === "plans" && <Plans />}
        {section === "moderation" && <Moderation />}
        {section === "users" && <Users />}
        {section === "patrons" && <Patrons />}
        {section === "health" && <Health />}
        {section === "demo" && <DemoData />}
        {section === "risk_review" && <RiskReview />}
      </>
    );

  return (
    <AppScaffold primitive="biz">
      <main className="mx-auto max-w-[1296px] px-4 py-10 md:px-8">
        <p className="kicker">ADMIN CONSOLE · EVERY CHANGE IS AUDITED</p>
        {body}
      </main>
    </AppScaffold>
  );
}
