/**
 * SHOP CRM · server-backed panels (twentyhq/twenty, krayin/laravel-crm)
 *
 *  CrmFieldDefs     custom fields per shop (validated by the database)
 *  CrmDueTasks      open tasks across contacts, overdue first; reminders
 *                   arrive as notifications (cron sweep every 5 minutes)
 *  CrmContactExtras one contact: custom field values, tasks, wholesale
 *                   quotes priced by the server from the shop's price
 *                   lists, and purchase history from POS tickets by phone
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Btn, Cap, Err, In, Receipt, Sel, Table, fmtDate, fmtUsd } from "@/components/oss/kit";

const SHOP = "var(--c-shop)";
const errText = (e: { message?: string } | null) => e?.message?.replace(/^.*?:\s*/, "") ?? "unreachable";

interface FieldDef { id: string; key: string; label: string; field_type: "text" | "number" | "date" | "select" | "boolean"; options: string[]; ordinal: number }
interface Task { id: string; contact_id: string | null; title: string; due_at: string; remind_at: string | null; reminded_at: string | null; done_at: string | null }
interface Quote { id: string; quote_no: number; lines: { name: string; qty: number; unit_price: number; amount: number }[]; discount_pct: number; subtotal: number; discount: number; total: number; status: string; valid_until: string; sent_at: string | null; created_at: string }
interface History { matched: boolean; reason?: string; visits?: number; spendUsd?: number; avgTicketUsd?: number; firstAt?: string; lastAt?: string; tickets: { receiptNo: number; at: string; total: number; status: string; items: string }[]; favorites?: { name: string; qty: number }[] }

function useFieldDefs() {
  const [defs, setDefs] = useState<FieldDef[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from("crm_field_defs").select("id,key,label,field_type,options,ordinal").order("ordinal");
    setDefs((data as FieldDef[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { defs, load };
}

export function CrmFieldDefs() {
  const { defs, load } = useFieldDefs();
  const [nf, setNf] = useState({ label: "", type: "text" as FieldDef["field_type"], options: "" });
  const [err, setErr] = useState<string | null>(null);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const key = nf.label.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);
    if (!/^[a-z]/.test(key)) return setErr("START THE LABEL WITH A LETTER.");
    const { error } = await supabase.from("crm_field_defs").insert({ key, label: nf.label.trim(), field_type: nf.type, options: nf.type === "select" ? nf.options.split(",").map((s) => s.trim()).filter(Boolean) : [], ordinal: defs.length });
    if (error) return setErr(errText(error));
    setNf({ label: "", type: "text", options: "" });
    void load();
  };
  const drop = async (id: string) => {
    await supabase.from("crm_field_defs").delete().eq("id", id);
    void load();
  };
  return (
    <details className="mt-4 border border-[var(--hairline)] p-3">
      <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.14em] text-slate">CUSTOM FIELDS — {defs.length} DEFINED</summary>
      <ul className="mt-2 space-y-1">
        {defs.map((d) => (
          <li key={d.id} className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em]">
            <span className="text-ink">{d.label} · {d.field_type}{d.options.length ? ` (${d.options.join(" / ")})` : ""}</span>
            <button type="button" onClick={() => void drop(d.id)} className="text-slate underline">REMOVE</button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-2 grid gap-2 sm:grid-cols-[1fr_120px_1fr_auto]">
        <In placeholder="Label — e.g. Beans per week (kg)" value={nf.label} onChange={(e) => setNf({ ...nf, label: e.target.value })} />
        <Sel value={nf.type} onChange={(e) => setNf({ ...nf, type: e.target.value as FieldDef["field_type"] })} aria-label="Field type">
          {["text", "number", "date", "select", "boolean"].map((t) => (
            <option key={t} value={t}>{t.toUpperCase()}</option>
          ))}
        </Sel>
        <In placeholder="Options, comma-separated (select)" value={nf.options} disabled={nf.type !== "select"} onChange={(e) => setNf({ ...nf, options: e.target.value })} />
        <Btn type="submit" accent={SHOP} disabled={!nf.label.trim()}>ADD FIELD</Btn>
      </form>
      <Err msg={err} />
    </details>
  );
}

export function CrmDueTasks({ names, onOpen }: { names: Record<string, string>; onOpen: (contactId: string) => void }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from("crm_tasks").select("id,contact_id,title,due_at,remind_at,reminded_at,done_at").is("done_at", null).order("due_at").limit(20);
    setTasks((data as Task[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
  }, [load]);
  if (!tasks.length) return null;
  const now = new Date().toISOString();
  const done = async (id: string) => {
    await supabase.from("crm_tasks").update({ done_at: new Date().toISOString() }).eq("id", id);
    void load();
  };
  return (
    <div className="mt-3 border border-[var(--hairline)] p-3">
      <Cap>OPEN TASKS — {tasks.filter((t) => t.due_at < now).length} OVERDUE</Cap>
      <ul className="mt-2 space-y-1">
        {tasks.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>
              <span className="font-mono text-[10px] uppercase" style={{ color: t.due_at < now ? "var(--oxblood)" : "var(--slate)" }}>{fmtDate(t.due_at)} · </span>
              <span className="text-ink">{t.title}</span>
              {t.contact_id && (
                <button type="button" onClick={() => onOpen(t.contact_id!)} className="ml-2 font-mono text-[10px] uppercase underline text-slate">{names[t.contact_id] ?? "CONTACT"}</button>
              )}
            </span>
            <button type="button" onClick={() => void done(t.id)} className="font-mono text-[10px] uppercase underline" style={{ color: SHOP }}>DONE</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CrmContactExtras({ contactId, attribs, onChanged }: { contactId: string; attribs: Record<string, unknown>; onChanged: () => void }) {
  const { defs } = useFieldDefs();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [tasks, setTasks] = useState<Task[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [lists, setLists] = useState<{ id: string; name: string; discount_pct: number; min_kg: number }[]>([]);
  const [menu, setMenu] = useState<{ id: string; name: string; price: number }[]>([]);
  const [hist, setHist] = useState<History | null>(null);
  const [tf, setTf] = useState({ title: "", due: "", remind: "1" });
  const [qLines, setQLines] = useState<{ item: string; qty: string }[]>([{ item: "", qty: "" }]);
  const [qList, setQList] = useState("");
  const [qNotes, setQNotes] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setVals(Object.fromEntries(Object.entries(attribs ?? {}).map(([k, v]) => [k, v == null ? "" : String(v)])));
  }, [attribs, contactId]);

  const load = useCallback(async () => {
    const [t, q, h] = await Promise.all([
      supabase.from("crm_tasks").select("id,contact_id,title,due_at,remind_at,reminded_at,done_at").eq("contact_id", contactId).order("due_at"),
      supabase.from("crm_quotes").select("id,quote_no,lines,discount_pct,subtotal,discount,total,status,valid_until,sent_at,created_at").eq("contact_id", contactId).order("created_at", { ascending: false }),
      supabase.rpc("crm_purchase_history", { p_contact: contactId }),
    ]);
    setTasks((t.data as Task[]) ?? []);
    setQuotes((q.data as Quote[]) ?? []);
    setHist((h.data as History) ?? null);
  }, [contactId]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    void supabase.from("price_lists").select("id,name,discount_pct,min_kg,account_id,active").eq("active", true).then(async ({ data }) => {
      const { data: u } = await supabase.auth.getUser();
      setLists(((data as { id: string; name: string; discount_pct: number; min_kg: number; account_id: string | null }[]) ?? []).filter((l) => l.account_id === u.user?.id));
    });
    void supabase.from("menu_items").select("id,name,price").eq("active", true).order("name").then(({ data }) => setMenu((data as typeof menu) ?? []));
  }, []);

  const saveFields = async () => {
    setErr(null);
    const out: Record<string, unknown> = {};
    for (const d of defs) {
      const v = vals[d.key];
      if (v === undefined || v === "") continue;
      out[d.key] = d.field_type === "number" ? Number(v) : d.field_type === "boolean" ? v === "true" : v;
    }
    const { error } = await supabase.from("crm_contacts").update({ attribs: out }).eq("id", contactId);
    if (error) return setErr(errText(error));
    setMsg("FIELDS SAVED");
    onChanged();
  };
  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!tf.title.trim() || !tf.due) return setErr("A TITLE AND A DUE DATE.");
    const due = new Date(tf.due);
    const remind = tf.remind === "none" ? null : new Date(due.getTime() - Number(tf.remind) * 3600e3).toISOString();
    const { error } = await supabase.from("crm_tasks").insert({ contact_id: contactId, title: tf.title.trim(), due_at: due.toISOString(), remind_at: remind });
    if (error) return setErr(errText(error));
    setTf({ title: "", due: "", remind: "1" });
    void load();
  };
  const toggleTask = async (t: Task) => {
    await supabase.from("crm_tasks").update({ done_at: t.done_at ? null : new Date().toISOString() }).eq("id", t.id);
    void load();
  };
  const draftQuote = async () => {
    setErr(null);
    const lines = qLines.filter((l) => l.item && Number(l.qty) > 0).map((l) => ({ menu_item_id: l.item, qty: Number(l.qty) }));
    if (!lines.length) return setErr("ADD AT LEAST ONE LINE.");
    const { data, error } = await supabase.rpc("crm_quote", { p_contact: contactId, p_lines: lines, p_price_list: qList || null, p_notes: qNotes });
    if (error) return setErr(errText(error));
    setMsg(`QUOTE Q${(data as Quote).quote_no} DRAFTED — ${fmtUsd(Number((data as Quote).total))}`);
    setQLines([{ item: "", qty: "" }]);
    setQNotes("");
    void load();
    onChanged();
  };
  const sendQuote = async (q: Quote) => {
    setErr(null);
    const { data, error } = await supabase.rpc("crm_send_quote", { p_quote: q.id });
    if (error) return setErr(errText(error));
    setMsg(`Q${q.quote_no} EMAILED TO ${(data as { to: string }).to}`);
    void load();
    onChanged();
  };
  const setStatus = async (q: Quote, status: string) => {
    await supabase.from("crm_quotes").update({ status }).eq("id", q.id);
    void load();
  };

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      {defs.length > 0 && (
        <section>
          <Cap>CUSTOM FIELDS</Cap>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {defs.map((d) => (
              <label key={d.id} className="block">
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{d.label}</span>
                {d.field_type === "select" || d.field_type === "boolean" ? (
                  <Sel value={vals[d.key] ?? ""} onChange={(e) => setVals({ ...vals, [d.key]: e.target.value })}>
                    <option value="">—</option>
                    {(d.field_type === "boolean" ? ["true", "false"] : d.options).map((o) => (
                      <option key={o} value={o}>{d.field_type === "boolean" ? (o === "true" ? "YES" : "NO") : o}</option>
                    ))}
                  </Sel>
                ) : (
                  <In type={d.field_type === "number" ? "number" : d.field_type === "date" ? "date" : "text"} value={vals[d.key] ?? ""} onChange={(e) => setVals({ ...vals, [d.key]: e.target.value })} />
                )}
              </label>
            ))}
          </div>
          <div className="mt-2"><Btn accent={SHOP} onClick={() => void saveFields()}>SAVE FIELDS</Btn></div>
        </section>
      )}

      <section>
        <Cap>TASKS</Cap>
        <ul className="mt-2 space-y-1">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!t.done_at} onChange={() => void toggleTask(t)} aria-label={`Done: ${t.title}`} />
              <span className={t.done_at ? "text-slate line-through" : "text-ink"}>{t.title}</span>
              <span className="font-mono text-[9px] uppercase text-slate">DUE {fmtDate(t.due_at)}{t.reminded_at ? " · REMINDED" : t.remind_at ? ` · REMINDS ${fmtDate(t.remind_at)}` : ""}</span>
            </li>
          ))}
          {!tasks.length && <li className="text-sm text-slate">No tasks.</li>}
        </ul>
        <form onSubmit={addTask} className="mt-2 grid gap-2 sm:grid-cols-[1fr_170px_110px_auto]">
          <In placeholder="Follow-up — e.g. call about December volumes" value={tf.title} onChange={(e) => setTf({ ...tf, title: e.target.value })} />
          <In type="datetime-local" aria-label="Due" value={tf.due} onChange={(e) => setTf({ ...tf, due: e.target.value })} />
          <Sel value={tf.remind} onChange={(e) => setTf({ ...tf, remind: e.target.value })} aria-label="Reminder">
            <option value="0">REMIND AT DUE</option>
            <option value="1">1 H BEFORE</option>
            <option value="24">1 DAY BEFORE</option>
            <option value="none">NO REMINDER</option>
          </Sel>
          <Btn type="submit" accent={SHOP}>ADD TASK</Btn>
        </form>
      </section>

      <section>
        <Cap>WHOLESALE QUOTES — PRICED BY THE SERVER</Cap>
        {qLines.map((l, i) => (
          <div key={i} className="mt-2 grid grid-cols-[1fr_90px] gap-2">
            <Sel value={l.item} onChange={(e) => setQLines(qLines.map((x, j) => (j === i ? { ...x, item: e.target.value } : x)))} aria-label="Item">
              <option value="">— item —</option>
              {menu.map((m) => (
                <option key={m.id} value={m.id}>{m.name} · {fmtUsd(Number(m.price))}</option>
              ))}
            </Sel>
            <In type="number" min={1} placeholder="Qty" value={l.qty} onChange={(e) => setQLines(qLines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} />
          </div>
        ))}
        <button type="button" onClick={() => setQLines([...qLines, { item: "", qty: "" }])} className="mt-1 font-mono text-[10px] uppercase underline text-slate">+ LINE</button>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <Sel value={qList} onChange={(e) => setQList(e.target.value)} aria-label="Price list">
            <option value="">NO PRICE LIST (RETAIL)</option>
            {lists.map((p) => (
              <option key={p.id} value={p.id}>{p.name} · −{p.discount_pct}% FROM {p.min_kg}</option>
            ))}
          </Sel>
          <In placeholder="Notes — e.g. Net 14, delivery Tuesdays" value={qNotes} onChange={(e) => setQNotes(e.target.value)} />
        </div>
        <div className="mt-2"><Btn accent={SHOP} solid onClick={() => void draftQuote()}>DRAFT QUOTE</Btn></div>
        {quotes.length > 0 && (
          <Table
            head={["QUOTE", "TOTAL", "STATUS", ""]}
            rows={quotes.map((q) => [
              `Q${q.quote_no} · ${fmtDate(q.created_at)}`,
              `${fmtUsd(Number(q.total))}${Number(q.discount) ? ` (−${q.discount_pct}%)` : ""}`,
              q.status.toUpperCase(),
              <span key="a" className="flex gap-2 font-mono text-[10px] uppercase">
                {(q.status === "draft" || q.status === "sent") && <button type="button" className="underline" style={{ color: SHOP }} onClick={() => void sendQuote(q)}>{q.status === "sent" ? "RESEND" : "EMAIL"}</button>}
                {q.status === "sent" && <button type="button" className="underline" onClick={() => void setStatus(q, "accepted")}>ACCEPTED</button>}
                {q.status === "sent" && <button type="button" className="underline text-slate" onClick={() => void setStatus(q, "declined")}>DECLINED</button>}
              </span>,
            ])}
          />
        )}
      </section>

      <section>
        <Cap>PURCHASE HISTORY — POS TICKETS BY PHONE</Cap>
        {!hist ? (
          <p className="mt-2 text-sm text-slate">Loading…</p>
        ) : !hist.matched ? (
          <p className="mt-2 text-sm text-slate">{hist.reason ? `No match — ${hist.reason}.` : "No register tickets carry this phone yet. Ask for it at the till to link visits."}</p>
        ) : (
          <>
            <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
              {hist.visits} VISITS · {fmtUsd(Number(hist.spendUsd))} SPENT · AVG {fmtUsd(Number(hist.avgTicketUsd))} · FIRST {fmtDate(hist.firstAt)} · LAST {fmtDate(hist.lastAt)}
            </p>
            {hist.favorites?.length ? <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">USUALLY: {hist.favorites.map((f) => `${f.name} ×${f.qty}`).join(" · ")}</p> : null}
            <Table head={["RECEIPT", "DATE", "ITEMS", "TOTAL"]} rows={hist.tickets.slice(0, 10).map((t) => [`R${t.receiptNo}${t.status !== "paid" ? ` · ${t.status.toUpperCase()}` : ""}`, fmtDate(t.at), t.items, fmtUsd(Number(t.total))])} />
          </>
        )}
      </section>
      <div className="lg:col-span-2">
        <Receipt msg={msg} accent={SHOP} />
        <Err msg={err} />
      </div>
    </div>
  );
}
