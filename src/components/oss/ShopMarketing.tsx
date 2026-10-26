/**
 * SHOP · customer-feed extensions — marketing automation & CRM.
 *
 *  Campaigns   (knadh/listmonk)  subscribers with JSONB attribs, double opt-in,
 *              RFM segments, merge-tag templates ({{ .Subscriber.attribs.x }}),
 *              per-recipient delivery log, RFC 5322 .mbox outbox export.
 *  Automations (mautic/mautic)   trigger → [send | wait | condition | points]
 *              node chains, dry-run executor over real contacts, point rules
 *              and computed lead scores.
 *  CRM         (twentyhq/twenty, krayin/laravel-crm)  stage pipeline with
 *              per-stage rotting windows, activity timeline, stage moves.
 */
import ToolEmpty from "@/components/app/ToolEmpty";
import SampleData from "@/components/app/SampleData";
import { hasSample } from "@/lib/sampleData";
import GuideLink from "@/components/app/GuideLink";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTable } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { NO_BUSINESS, useBusinessId } from "@/lib/owner";
import { useAuth } from "@/lib/auth";
import {
  SEED_AUTOMATIONS,
  SEED_CAMPAIGNS,
  SEED_CRM_ACTIVITIES,
  SEED_CRM_CONTACTS,
  SEED_DELIVERIES,
  SEED_REFERRAL_CODES,
  SEED_REFERRAL_EVENTS,
  SEED_SCORE_RULES,
  SEED_SUBSCRIBERS,
  SHOP_ID,
  STAGE_ROTTING_DAYS,
  type AutoNode,
  type Automation,
  type AutomationRun,
  type Campaign,
  type CampaignDelivery,
  type CrmActivity,
  type CrmContact,
  type CrmStage,
  type EmailQueueRow,
  type ReferralCode,
  type ReferralEvent,
  type ScoreRule,
  type Subscriber,
} from "@/lib/oss-seeds";
import { downloadText } from "@/lib/zip";
import { CrmContactExtras, CrmDueTasks, CrmFieldDefs } from "@/components/oss/CrmOps";
import { Area, Btn, Cap, Err, In, Lbl, ModeNote, Receipt, Sel, Table, daysSince, fmtDate, fmtUsd } from "@/components/oss/kit";

const SHOP = "var(--c-shop)";
const SHOP_NAME = "The Ledger Café";
const SHOP_FROM = "hello@ledgercafe.example";

/* ================================================================== */
/* RFM segmentation                                                    */
/* ================================================================== */

export type Segment = "all" | "confirmed" | "rfm:champions" | "rfm:loyal" | "rfm:at_risk" | "rfm:new";
export const SEGMENTS: [Segment, string][] = [
  ["confirmed", "ALL CONFIRMED"],
  ["rfm:champions", "RFM · CHAMPIONS"],
  ["rfm:loyal", "RFM · LOYAL"],
  ["rfm:at_risk", "RFM · AT RISK"],
  ["rfm:new", "RFM · NEW"],
  ["all", "EVERYONE (INCL. UNCONFIRMED — NEVER MAILED)"],
];

export function rfm(s: Subscriber, now = Date.now()) {
  const last = typeof s.attribs.last_visit === "string" ? s.attribs.last_visit : s.created_at;
  const recencyDays = daysSince(last, now);
  const visits = Number(s.attribs.visits ?? 0);
  const spend = Number(s.attribs.spend ?? 0);
  const R = recencyDays <= 14 ? 3 : recencyDays <= 45 ? 2 : 1;
  const F = visits >= 10 ? 3 : visits >= 4 ? 2 : 1;
  const M = spend >= 150 ? 3 : spend >= 40 ? 2 : 1;
  let label: "champions" | "loyal" | "at_risk" | "new" | "steady";
  if (visits <= 1) label = "new";
  else if (R === 3 && F >= 2 && M >= 2) label = "champions";
  else if (R === 1 && F >= 2) label = "at_risk";
  else if (F >= 2) label = "loyal";
  else label = "steady";
  return { R, F, M, recencyDays, label };
}

export function inSegment(s: Subscriber, seg: Segment): boolean {
  if (seg === "all") return true;
  if (s.status !== "confirmed") return false;
  if (seg === "confirmed") return true;
  return rfm(s).label === seg.slice(4);
}

/* ================================================================== */
/* listmonk-style templating                                           */
/* ================================================================== */

const TAG = /\{\{\s*\.Subscriber\.(name|email|attribs\.([a-zA-Z0-9_]+))\s*\}\}/g;
const ANY_TAG = /\{\{[^}]*\}\}/g;

export function renderTemplate(tpl: string, s: Subscriber): { text: string; unknown: string[] } {
  const unknown: string[] = [];
  const text = tpl.replace(ANY_TAG, (raw) => {
    TAG.lastIndex = 0;
    const m = TAG.exec(raw);
    if (!m) {
      unknown.push(raw);
      return raw;
    }
    if (m[1] === "name") return s.name;
    if (m[1] === "email") return s.email;
    const v = s.attribs[m[2]];
    if (v === undefined) {
      unknown.push(raw);
      return "";
    }
    return String(v);
  });
  return { text, unknown };
}

function toMbox(c: Campaign, recipients: Subscriber[]): string {
  const date = new Date().toUTCString();
  return recipients
    .map((s) => {
      const body = renderTemplate(c.body, s).text.replace(/^From /gm, ">From ");
      const subject = renderTemplate(c.subject, s).text;
      return [
        `From ${SHOP_FROM} ${date}`,
        `From: ${SHOP_NAME} <${SHOP_FROM}>`,
        `To: ${s.name} <${s.email}>`,
        `Subject: ${subject}`,
        `Date: ${date}`,
        `List-Unsubscribe: <mailto:${SHOP_FROM}?subject=unsubscribe>`,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=utf-8",
        "",
        body,
        "",
      ].join("\n");
    })
    .join("\n");
}

/* ================================================================== */
/* Live sending — email_queue → email-worker (supabase/functions)       */
/* ================================================================== */

/** Ask the worker to deliver what is queued now (the scheduler also runs it every minute). */
type WorkerResult = { sent: number; failed: number; provider: string } | { notConfigured: true } | null;

/** null = unreachable (the scheduler retries); notConfigured = no email provider on the server yet (mail stays queued). */
async function pokeWorker(): Promise<WorkerResult> {
  const { data, error } = await supabase.functions.invoke("email-worker", { body: {} });
  if (!error) return data as { sent: number; failed: number; provider: string };
  const status = (error as { context?: Response }).context?.status;
  return status === 503 ? { notConfigured: true } : null;
}

const NOT_CONFIGURED = "EMAIL IS NOT SET UP ON THIS SERVER YET — MESSAGES STAY QUEUED AND GO OUT ONCE IT IS";
const sentOf = (w: WorkerResult) => (w && "sent" in w ? w : null);

const rpcError = (e: { message?: string } | null) => (e?.message ?? "UNREACHABLE").toUpperCase();

/** The signed-in member's own email queue (opt-ins, campaigns, automation steps). */
function useEmailQueue(enabled: boolean) {
  const [rows, setRows] = useState<EmailQueueRow[]>([]);
  const reload = useCallback(async () => {
    if (!enabled) return setRows([]);
    const { data } = await supabase
      .from("email_queue")
      .select("id,kind,to_email,to_name,subject,status,attempts,last_error,provider,campaign_id,subscriber_id,sent_at,opened_at,clicked_at,created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    setRows((data as EmailQueueRow[]) ?? []);
  }, [enabled]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { rows, reload };
}

/* ================================================================== */
/* CAMPAIGNS                                                           */
/* ================================================================== */

export function Campaigns() {
  const bizId = useBusinessId(SHOP_ID);
  const subs = useTable<Subscriber>("subscribers", SEED_SUBSCRIBERS, { column: "created_at" });
  const camps = useTable<Campaign>("campaigns", SEED_CAMPAIGNS, { column: "created_at" });
  const dels = useTable<CampaignDelivery>("campaign_deliveries", SEED_DELIVERIES);
  const [view, setView] = useState<"subscribers" | "campaigns">("campaigns");
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // subscriber form
  const [sf, setSf] = useState({ name: "", email: "", attribs: '{"favorite": "", "visits": 1, "spend": 0}' });
  // campaign editor
  const [editId, setEditId] = useState<string | null>(null);
  const [cf, setCf] = useState({ name: "", subject: "", body: "", segment: "confirmed" as Segment });
  const [previewSub, setPreviewSub] = useState<string>("");
  const [sendAt, setSendAt] = useState("");
  const { user } = useAuth();
  // signed in with the tables live: real sending; otherwise the demo exports an .mbox
  const live = !!user && subs.mode === "LIVE" && camps.mode === "LIVE";
  const queue = useEmailQueue(live);

  const shopSubs = subs.rows.filter((s) => s.shop_id === bizId);
  const segCounts = useMemo(() => Object.fromEntries(SEGMENTS.map(([k]) => [k, shopSubs.filter((s) => inSegment(s, k)).length])), [shopSubs]);

  const addSub = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const email = sf.email.trim().toLowerCase();
    if (!sf.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErr("NAME AND A VALID EMAIL ARE REQUIRED.");
    if (shopSubs.some((s) => s.email.toLowerCase() === email)) return setErr("ALREADY ON THE LIST — ONE ROW PER EMAIL.");
    let attribs: Record<string, string | number>;
    try {
      const parsed = JSON.parse(sf.attribs) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
      attribs = parsed as Record<string, string | number>;
    } catch {
      return setErr("ATTRIBUTES MUST BE A JSON OBJECT, E.G. {\"visits\": 3}.");
    }
    if (!bizId) return setErr(NO_BUSINESS);
    await subs.insert({ shop_id: bizId, email, name: sf.name.trim(), status: "unconfirmed", attribs: { ...attribs, last_visit: attribs.last_visit ?? new Date().toISOString().slice(0, 10) }, created_at: new Date().toISOString() });
    setSf({ name: "", email: "", attribs: '{"favorite": "", "visits": 1, "spend": 0}' });
    if (live) {
      // the database queued the confirmation email; deliver it now
      const r = await pokeWorker();
      await queue.reload();
      const ok = sentOf(r);
      setMsg(`${email.toUpperCase()} ADDED — CONFIRMATION EMAIL ${ok ? `SENT (${ok.provider.toUpperCase()})` : "QUEUED"} · UNCONFIRMED UNTIL THEY CLICK IT${r && "notConfigured" in r ? ` · ${NOT_CONFIGURED}` : ""}`);
    } else setMsg(`${email.toUpperCase()} ADDED — UNCONFIRMED UNTIL THEY OPT IN (DEMO: NO EMAIL LEAVES THIS DEVICE)`);
  };

  const startNew = () => {
    setEditId("new");
    setCf({ name: "", subject: "", body: "Hi {{ .Subscriber.name }},\n\n\n— The Ledger Café", segment: "confirmed" });
  };
  const edit = (c: Campaign) => {
    setEditId(c.id);
    setCf({ name: c.name, subject: c.subject, body: c.body, segment: c.segment as Segment });
  };

  const saveCampaign = async () => {
    setErr(null);
    setMsg(null);
    if (!cf.name.trim() || !cf.subject.trim() || !cf.body.trim()) return setErr("NAME, SUBJECT AND BODY ARE REQUIRED.");
    if (editId === "new") {
      if (!bizId) return setErr(NO_BUSINESS);
      const row = await camps.insert({ shop_id: bizId, name: cf.name.trim(), subject: cf.subject.trim(), body: cf.body, segment: cf.segment, status: "draft", send_at: null, sent_count: 0, created_at: new Date().toISOString() });
      setEditId(row.id);
    } else if (editId) {
      await camps.update(editId, { name: cf.name.trim(), subject: cf.subject.trim(), body: cf.body, segment: cf.segment });
    }
    setMsg("DRAFT SAVED");
  };

  const editing = editId && editId !== "new" ? camps.rows.find((c) => c.id === editId) : null;
  const recipients = shopSubs.filter((s) => s.status === "confirmed" && inSegment(s, cf.segment));
  const preview = shopSubs.find((s) => s.id === previewSub) ?? recipients[0] ?? shopSubs[0];
  const rendered = preview ? renderTemplate(`${cf.subject}\n\n${cf.body}`, preview) : null;

  const send = async () => {
    setErr(null);
    setMsg(null);
    if (!editing) return setErr("SAVE THE DRAFT FIRST.");
    if (editing.status === "sent") return setErr("ALREADY SENT — DUPLICATE SENDS ARE BLOCKED.");
    if (!recipients.length) return setErr("NO CONFIRMED SUBSCRIBERS IN THIS SEGMENT.");
    if (rendered?.unknown.length) return setErr(`UNKNOWN MERGE TAGS: ${rendered.unknown.join(" ")}`);
    if (live) {
      const at = sendAt ? new Date(sendAt) : null;
      if (at && Number.isNaN(at.getTime())) return setErr("SCHEDULE TIME IS NOT A VALID DATE.");
      await camps.update(editing.id, { subject: cf.subject, body: cf.body, segment: cf.segment, send_at: at ? at.toISOString() : null });
      const { data, error } = await supabase.rpc("enqueue_campaign", { p_campaign: editing.id });
      if (error) return setErr(rpcError(error));
      const res = data as { status: string; queued: number; sendAt?: string };
      if (res.status === "scheduled") {
        await camps.reload();
        return setMsg(`SCHEDULED FOR ${new Date(res.sendAt!).toLocaleString()} — THE SCHEDULER SENDS IT THEN`);
      }
      const w = await pokeWorker();
      await Promise.all([camps.reload(), dels.reload(), queue.reload()]);
      const ok = sentOf(w);
      return setMsg(`${res.queued} QUEUED · ${ok ? `${ok.sent} SENT VIA ${ok.provider.toUpperCase()}${ok.failed ? ` · ${ok.failed} RETRYING` : ""}` : w ? NOT_CONFIGURED : "THE WORKER WILL DELIVER WITHIN A MINUTE"}`);
    }
    const c = { ...editing, subject: cf.subject, body: cf.body, segment: cf.segment };
    for (const s of recipients) {
      if (dels.rows.some((d) => d.campaign_id === c.id && d.subscriber_id === s.id)) continue;
      await dels.insert({ campaign_id: c.id, subscriber_id: s.id, status: "exported", opened_at: null, clicked_at: null, created_at: new Date().toISOString() });
    }
    await camps.update(c.id, { status: "sent", send_at: new Date().toISOString(), sent_count: recipients.length });
    downloadText(`${c.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.mbox`, toMbox(c, recipients), "application/mbox");
    setMsg(`DEMO — ${recipients.length} MESSAGES RENDERED AND EXPORTED AS .MBOX. SIGN IN ON SHOP BUSINESS TO SEND FOR REAL.`);
  };

  const resend = async (s: Subscriber) => {
    setErr(null);
    const { data, error } = await supabase.rpc("resend_optin", { p_subscriber: s.id });
    if (error) return setErr(rpcError(error));
    const r = data as { queued: boolean; reason?: string };
    if (!r.queued) return setMsg(`NOT RESENT — ${String(r.reason).toUpperCase()}`);
    await pokeWorker();
    await queue.reload();
    setMsg(`CONFIRMATION RESENT TO ${s.email.toUpperCase()}`);
  };

  const setStatus = async (s: Subscriber, status: Subscriber["status"]) => {
    await subs.update(s.id, { status });
    setMsg(`${s.email.toUpperCase()} → ${status.toUpperCase()}`);
  };

  return (
    <div>
      {(!camps.loaded || camps.rows.length === 0) && <ToolEmpty loading={!camps.loaded} what="Email campaigns to your subscribers, by segment, with opens and clicks tracked." action="Write your first campaign" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Btn accent={SHOP} solid={view === "campaigns"} onClick={() => setView("campaigns")}>
            CAMPAIGNS · {camps.rows.length}
          </Btn>
          <Btn accent={SHOP} solid={view === "subscribers"} onClick={() => setView("subscribers")}>
            SUBSCRIBERS · {shopSubs.length}
          </Btn>
        </div>
        <ModeNote mode={subs.mode === "LIVE" && camps.mode === "LIVE" ? "LIVE" : "LOCAL"} table="subscribers · campaigns" />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {SEGMENTS.map(([k, label]) => (
          <span key={k} className="border border-[var(--hairline)] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-slate">
            {label} · {segCounts[k]}
          </span>
        ))}
      </div>
      <Err msg={err} />
      <Receipt msg={msg} accent={SHOP} />

      {view === "subscribers" && (
        <div className="mt-4">
          <Table
            head={["SUBSCRIBER", "STATUS", "RFM", "ATTRIBS", "ACTION"]}
            rows={shopSubs.map((s) => {
              const r = rfm(s);
              return [
                <span key="n">
                  <span className="block font-semibold">{s.name}</span>
                  <span className="text-[10px] text-slate">{s.email}</span>
                </span>,
                <span key="s" style={{ color: s.status === "confirmed" ? "var(--status-verified)" : s.status === "unsubscribed" ? "var(--oxblood)" : "var(--status-review)" }}>
                  {s.status.toUpperCase()}
                </span>,
                `${r.R}${r.F}${r.M} · ${r.label.toUpperCase()}`,
                <span key="a" className="text-[10px] text-slate">{JSON.stringify(s.attribs)}</span>,
                <span key="x" className="flex flex-wrap gap-1">
                  {s.status === "unconfirmed" && live && (
                    <Btn accent={SHOP} onClick={() => void resend(s)}>
                      RESEND CONFIRMATION
                    </Btn>
                  )}
                  {s.status === "unconfirmed" && (
                    <Btn accent={SHOP} onClick={() => void setStatus(s, "confirmed")}>
                      RECORD OPT-IN (IN PERSON)
                    </Btn>
                  )}
                  {s.status !== "unsubscribed" && (
                    <Btn accent="var(--oxblood)" onClick={() => void setStatus(s, "unsubscribed")}>
                      UNSUBSCRIBE
                    </Btn>
                  )}
                </span>,
              ];
            })}
          />
          <form onSubmit={addSub} className="mt-4 grid gap-3 border border-[var(--hairline)] p-4 sm:grid-cols-3">
            <Lbl label="NAME">
              <In value={sf.name} onChange={(e) => setSf({ ...sf, name: e.target.value })} placeholder="Linh Phạm" />
            </Lbl>
            <Lbl label="EMAIL">
              <In type="email" value={sf.email} onChange={(e) => setSf({ ...sf, email: e.target.value })} placeholder="linh@example.com" />
            </Lbl>
            <Lbl label="ATTRIBUTES (JSON)">
              <In value={sf.attribs} onChange={(e) => setSf({ ...sf, attribs: e.target.value })} />
            </Lbl>
            <div className="sm:col-span-3">
              <Btn type="submit" accent={SHOP}>
                ADD SUBSCRIBER (DOUBLE OPT-IN)
              </Btn>
            </div>
          </form>
        </div>
      )}

      {view === "campaigns" && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <ul className="border-y border-[var(--hairline)]">
              {camps.rows.map((c) => {
                const ds = dels.rows.filter((d) => d.campaign_id === c.id);
                const opens = ds.filter((d) => d.opened_at).length;
                const clicks = ds.filter((d) => d.clicked_at).length;
                return (
                  <li key={c.id}>
                    <button type="button" onClick={() => edit(c)} className="w-full px-1 py-2 text-left hover:bg-[var(--parchment-deep)]" style={editId === c.id ? { background: "color-mix(in srgb, var(--c-shop) 8%, transparent)" } : undefined}>
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-base text-ink">{c.name}</span>
                        <span className="font-mono text-[9px] uppercase tracking-[0.12em]" style={{ color: c.status === "sent" ? "var(--status-verified)" : "var(--slate)" }}>
                          {c.status}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-slate">
                        {c.segment.toUpperCase()} · {c.status === "sent" ? `${c.sent_count} SENT · ${ds.length ? Math.round((opens / ds.length) * 100) : 0}% OPEN · ${ds.length ? Math.round((clicks / ds.length) * 100) : 0}% CLICK · ${fmtDate(c.send_at)}` : "DRAFT"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3">
              <Btn accent={SHOP} onClick={startNew}>
                NEW CAMPAIGN
              </Btn>
            </div>
            <Cap className="mt-3">
              {live
                ? "LIVE — SENT BY THE EMAIL WORKER. OPENS AND CLICKS ARE RECORDED THROUGH SIGNED LINKS; EVERY MAIL CARRIES ONE-CLICK UNSUBSCRIBE."
                : "DEMO — SENDS ARE RENDERED AND EXPORTED AS .MBOX; NOTHING LEAVES THIS DEVICE. SIGN IN ON SHOP BUSINESS TO SEND."}
            </Cap>
          </div>

          {editId && (
            <div className="border border-[var(--hairline)] p-4">
              {live && editing && editing.status === "sent" && (
                <div className="mb-4">
                  <Cap>DELIVERY LOG</Cap>
                  <Table
                    head={["TO", "STATUS", "SENT", "OPENED", "CLICKED"]}
                    rows={queue.rows
                      .filter((q) => q.campaign_id === editing.id && q.kind === "campaign")
                      .map((q) => [
                        q.to_email,
                        <span key="s" style={{ color: q.status === "sent" ? "var(--status-verified)" : q.status === "failed" ? "var(--oxblood)" : "var(--status-review)" }}>
                          {q.status.toUpperCase()}
                          {q.last_error ? ` · ${q.last_error.slice(0, 40)}` : ""}
                        </span>,
                        fmtDate(q.sent_at),
                        q.opened_at ? "✓" : "—",
                        q.clicked_at ? "✓" : "—",
                      ])}
                    empty="NOTHING QUEUED FOR THIS CAMPAIGN."
                  />
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Lbl label="CAMPAIGN NAME">
                  <In value={cf.name} onChange={(e) => setCf({ ...cf, name: e.target.value })} disabled={editing?.status === "sent"} />
                </Lbl>
                <Lbl label={`SEGMENT — ${recipients.length} CONFIRMED RECIPIENTS`}>
                  <Sel value={cf.segment} onChange={(e) => setCf({ ...cf, segment: e.target.value as Segment })} disabled={editing?.status === "sent"}>
                    {SEGMENTS.filter(([k]) => k !== "all").map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </Sel>
                </Lbl>
                <div className="sm:col-span-2">
                  <Lbl label="SUBJECT">
                    <In value={cf.subject} onChange={(e) => setCf({ ...cf, subject: e.target.value })} disabled={editing?.status === "sent"} />
                  </Lbl>
                </div>
                <div className="sm:col-span-2">
                  <Lbl label="BODY — MERGE TAGS: {{ .Subscriber.name }} · {{ .Subscriber.email }} · {{ .Subscriber.attribs.favorite }}">
                    <Area rows={7} value={cf.body} onChange={(e) => setCf({ ...cf, body: e.target.value })} disabled={editing?.status === "sent"} />
                  </Lbl>
                </div>
              </div>
              <div className="mt-3 border-t border-[var(--hairline)] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Cap>PREVIEW AS</Cap>
                  <Sel value={preview?.id ?? ""} onChange={(e) => setPreviewSub(e.target.value)} className="max-w-[240px]">
                    {shopSubs.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Sel>
                </div>
                <pre tabIndex={0} className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap bg-[var(--parchment-deep)] p-3 font-mono text-[11px] text-ink">{rendered?.text}</pre>
                {rendered && rendered.unknown.length > 0 && <Err msg={`UNRESOLVED TAGS FOR THIS SUBSCRIBER: ${rendered.unknown.join(" ")}`} />}
              </div>
              {live && editing && editing.status !== "sent" && (
                <div className="mt-3 max-w-xs">
                  <Lbl label={editing.status === "scheduled" && editing.send_at ? `SCHEDULED — ${new Date(editing.send_at).toLocaleString()}` : "SEND LATER (OPTIONAL)"}>
                    <In type="datetime-local" value={sendAt} onChange={(e) => setSendAt(e.target.value)} />
                  </Lbl>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {editing?.status !== "sent" && (
                  <Btn accent={SHOP} onClick={() => void saveCampaign()}>
                    SAVE DRAFT
                  </Btn>
                )}
                {editing && editing.status !== "sent" && (
                  <Btn accent={SHOP} solid onClick={() => void send()}>
                    {live ? (sendAt ? `SCHEDULE FOR ${recipients.length}` : `SEND TO ${recipients.length}`) : `DEMO — EXPORT ${recipients.length} AS .MBOX`}
                  </Btn>
                )}
                {editing?.status === "sent" && (
                  <Btn accent={SHOP} onClick={() => downloadText(`${editing.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.mbox`, toMbox(editing, shopSubs.filter((s) => dels.rows.some((d) => d.campaign_id === editing.id && d.subscriber_id === s.id))), "application/mbox")}>
                    RE-DOWNLOAD OUTBOX
                  </Btn>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        DOUBLE OPT-IN · SEGMENTS · MERGE TAGS · PER-RECIPIENT LOG
      </p>
    </div>
  );
}

/* ================================================================== */
/* AUTOMATIONS (Mautic)                                                */
/* ================================================================== */

const NODE_LABEL = (n: AutoNode, camps: Campaign[]) =>
  n.kind === "send"
    ? `SEND · ${camps.find((c) => c.id === n.campaign_id)?.name ?? "missing campaign"}`
    : n.kind === "wait"
      ? `WAIT · ${n.days} DAY${n.days === 1 ? "" : "S"}`
      : n.kind === "condition"
        ? `IF · ${n.field.toUpperCase()} ${n.op} ${n.value}`
        : `POINTS · ${n.delta > 0 ? "+" : ""}${n.delta}`;

interface RunRow {
  sub: Subscriber;
  path: string[];
  points: number;
  sends: number;
  exitedAt: number | null;
  days: number;
}

export function Automations() {
  const bizId = useBusinessId(SHOP_ID);
  const autos = useTable<Automation>("automations", SEED_AUTOMATIONS, { column: "created_at" });
  const camps = useTable<Campaign>("campaigns", SEED_CAMPAIGNS, { column: "created_at" });
  const subs = useTable<Subscriber>("subscribers", SEED_SUBSCRIBERS);
  const dels = useTable<CampaignDelivery>("campaign_deliveries", SEED_DELIVERIES);
  const rules = useTable<ScoreRule>("score_rules", SEED_SCORE_RULES);
  const refCodes = useTable<ReferralCode>("referral_codes", SEED_REFERRAL_CODES);
  const refEvents = useTable<ReferralEvent>("referral_events", SEED_REFERRAL_EVENTS);
  const [sel, setSel] = useState<string>(SEED_AUTOMATIONS[0].id);
  const [draft, setDraft] = useState<AutoNode>({ kind: "wait", days: 2 });
  const [run, setRun] = useState<RunRow[] | null>(null);
  const [newName, setNewName] = useState("");
  const { user } = useAuth();
  // signed in with the tables live: the server runs automations on real events
  const live = !!user && autos.mode === "LIVE";
  const runs = useTable<AutomationRun>("automation_runs", []);
  const [points, setPoints] = useState<Record<string, number>>({});
  const [tickMsg, setTickMsg] = useState<string | null>(null);
  const [tickErr, setTickErr] = useState<string | null>(null);
  const loadPoints = useCallback(async () => {
    if (!live) return;
    const { data } = await supabase.from("contact_points").select("subscriber_id,points");
    setPoints(Object.fromEntries(((data as { subscriber_id: string; points: number }[]) ?? []).map((r) => [r.subscriber_id, r.points])));
  }, [live]);
  useEffect(() => {
    void loadPoints();
  }, [loadPoints]);

  const tickNow = async () => {
    setTickErr(null);
    setTickMsg(null);
    const { data, error } = await supabase.rpc("automation_tick_mine");
    if (error) return setTickErr(rpcError(error));
    const r = data as { runsAdvanced: number; emailsQueued: number; lapsedEntered: number };
    const w = r.emailsQueued ? await pokeWorker() : null;
    await Promise.all([runs.reload(), loadPoints()]);
    const ok = sentOf(w);
    setTickMsg(`${r.runsAdvanced} RUNS ADVANCED · ${r.emailsQueued} EMAILS QUEUED${ok ? ` · ${ok.sent} SENT` : w ? ` · ${NOT_CONFIGURED}` : ""} · ${r.lapsedEntered} NEW WIN-BACK ENTRIES`);
  };

  const auto = autos.rows.find((a) => a.id === sel) ?? autos.rows[0];

  const pointsFor = (event: string) => rules.rows.find((r) => r.event === event)?.points ?? 0;
  const leadScore = (s: Subscriber) => {
    // live: the persisted score the server keeps; demo: computed from the logged activity
    if (live) return points[s.id] ?? 0;
    const ds = dels.rows.filter((d) => d.subscriber_id === s.id);
    const visits = Number(s.attribs.visits ?? 0);
    const myCodes = refCodes.rows.filter((c) => c.referrer_name === s.name).map((c) => c.id);
    const converted = refEvents.rows.filter((e) => myCodes.includes(e.code_id) && e.converted_at).length;
    return (
      visits * pointsFor("visit") +
      visits * pointsFor("purchase") +
      ds.filter((d) => d.opened_at).length * pointsFor("email_open") +
      ds.filter((d) => d.clicked_at).length * pointsFor("email_click") +
      converted * pointsFor("referral_converted")
    );
  };

  const saveNodes = async (nodes: AutoNode[]) => {
    if (!auto) return;
    await autos.update(auto.id, { nodes });
  };

  const addNode = () => {
    if (!auto) return;
    if (draft.kind === "send" && !camps.rows.some((c) => c.id === draft.campaign_id)) return;
    void saveNodes([...auto.nodes, draft]);
  };

  const triggerMatches = (a: Automation, s: Subscriber) => {
    if (s.status !== "confirmed") return false;
    if (a.trigger === "subscribed") return true;
    if (a.trigger === "first_visit") return Number(s.attribs.visits ?? 0) <= 1;
    return rfm(s).recencyDays > 30;
  };

  /** Mautic-style executor — dry run, nothing is sent or written. */
  const execute = () => {
    if (!auto) return;
    const rows: RunRow[] = subs.rows
      .filter((s) => s.shop_id === bizId && triggerMatches(auto, s))
      .map((s) => {
        const path: string[] = [];
        let points = leadScore(s);
        let sends = 0;
        let days = 0;
        let exitedAt: number | null = null;
        const opened = dels.rows.filter((d) => d.subscriber_id === s.id && d.opened_at).length;
        auto.nodes.forEach((n, i) => {
          if (exitedAt !== null) return;
          if (n.kind === "wait") {
            days += n.days;
            path.push(`D+${days}`);
          } else if (n.kind === "send") {
            sends++;
            path.push(`✉ ${camps.rows.find((c) => c.id === n.campaign_id)?.name ?? "?"}`);
          } else if (n.kind === "points") {
            points += n.delta;
            path.push(`${n.delta > 0 ? "+" : ""}${n.delta} PTS`);
          } else {
            const v = n.field === "visits" ? Number(s.attribs.visits ?? 0) : n.field === "spend" ? Number(s.attribs.spend ?? 0) : n.field === "opened" ? opened : points;
            const pass = n.op === ">=" ? v >= n.value : v < n.value;
            path.push(`${n.field.toUpperCase()}=${v} ${pass ? "✓" : "✗ EXIT"}`);
            if (!pass) exitedAt = i;
          }
        });
        return { sub: s, path, points, sends, exitedAt, days };
      });
    setRun(rows);
  };

  const createAutomation = async () => {
    if (!newName.trim()) return;
    if (!bizId) return;
    const row = await autos.insert({ shop_id: bizId, name: newName.trim(), trigger: "subscribed", nodes: [], active: false, created_at: new Date().toISOString() });
    setSel(row.id);
    setNewName("");
    setRun(null);
  };

  return (
    <div>
      {(!autos.loaded || autos.rows.length === 0) && <ToolEmpty loading={!autos.loaded} what="Automations send the right email when something happens — a first visit, a lapsed regular." action="Add your first automation" />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>AUTOMATIONS — TRIGGER → ACTIONS · DECISIONS · WAITS</Cap>
        <ModeNote mode={autos.mode} table="automations" />
      </div>
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <ul className="border-y border-[var(--hairline)]">
            {autos.rows.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => { setSel(a.id); setRun(null); }} className="flex w-full items-baseline justify-between px-1 py-2 text-left hover:bg-[var(--parchment-deep)]" style={a.id === auto?.id ? { background: "color-mix(in srgb, var(--c-shop) 8%, transparent)" } : undefined}>
                  <span className="font-display text-base text-ink">{a.name}</span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em]" style={{ color: a.active ? "var(--status-verified)" : "var(--slate)" }}>
                    {a.active ? "ACTIVE" : "PAUSED"} · {a.nodes.length} NODES
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <In value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New automation name" />
            <Btn accent={SHOP} onClick={() => void createAutomation()} disabled={!newName.trim()}>
              CREATE
            </Btn>
          </div>

          <div className="mt-5">
            <Cap>POINT RULES — LEAD SCORING</Cap>
            <Table
              head={["EVENT", "POINTS"]}
              rows={rules.rows.map((r) => [
                r.event.replace(/_/g, " ").toUpperCase(),
                <In
                  key={r.id}
                  type="number"
                  value={r.points}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && Math.abs(v) <= 100) void rules.update(r.id, { points: v });
                  }}
                  className="max-w-[80px]"
                />,
              ])}
            />
          </div>
        </div>

        {auto && (
          <div className="border border-[var(--hairline)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Lbl label="TRIGGER">
                <Sel value={auto.trigger} onChange={(e) => void autos.update(auto.id, { trigger: e.target.value as Automation["trigger"] })}>
                  <option value="subscribed">CONTACT CONFIRMS OPT-IN</option>
                  <option value="first_visit">FIRST VISIT</option>
                  <option value="lapsed_30d">NO VISIT IN 30 DAYS</option>
                  <option value="first_order">FIRST ORDER PLACED</option>
                  <option value="order_shipped">ORDER SHIPPED</option>
                </Sel>
              </Lbl>
              <Btn accent={auto.active ? "var(--oxblood)" : SHOP} onClick={() => void autos.update(auto.id, { active: !auto.active })}>
                {auto.active ? "PAUSE" : "ACTIVATE"}
              </Btn>
            </div>
            <ol className="mt-4 space-y-1">
              {auto.nodes.map((n, i) => (
                <li key={i} className="flex items-center justify-between gap-2 border border-[var(--hairline)] px-2 py-1.5">
                  <span className="font-mono text-[11px] text-ink">
                    <span className="text-slate">{String(i + 1).padStart(2, "0")} ·</span> {NODE_LABEL(n, camps.rows)}
                  </span>
                  <span className="flex gap-1">
                    <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => { const ns = [...auto.nodes]; [ns[i - 1], ns[i]] = [ns[i], ns[i - 1]]; void saveNodes(ns); }} className="px-1 font-mono text-xs text-slate disabled:opacity-30">↑</button>
                    <button type="button" aria-label="Remove node" onClick={() => void saveNodes(auto.nodes.filter((_, k) => k !== i))} className="px-1 font-mono text-xs text-oxblood">×</button>
                  </span>
                </li>
              ))}
              {auto.nodes.length === 0 && <Cap>NO NODES — ADD THE FIRST ACTION BELOW.</Cap>}
            </ol>
            <div className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr_auto]">
              <Sel
                value={draft.kind}
                onChange={(e) => {
                  const k = e.target.value as AutoNode["kind"];
                  setDraft(k === "wait" ? { kind: "wait", days: 2 } : k === "points" ? { kind: "points", delta: 5 } : k === "send" ? { kind: "send", campaign_id: camps.rows[0]?.id ?? "" } : { kind: "condition", field: "visits", op: ">=", value: 2 });
                }}
              >
                <option value="send">SEND EMAIL</option>
                <option value="wait">WAIT</option>
                <option value="condition">CONDITION</option>
                <option value="points">ADJUST POINTS</option>
              </Sel>
              <div className="flex gap-2">
                {draft.kind === "send" && (
                  <Sel value={draft.campaign_id} onChange={(e) => setDraft({ kind: "send", campaign_id: e.target.value })}>
                    {camps.rows.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Sel>
                )}
                {draft.kind === "wait" && <In type="number" min={1} max={90} value={draft.days} onChange={(e) => setDraft({ kind: "wait", days: Math.max(1, Math.min(90, Number(e.target.value) || 1)) })} />}
                {draft.kind === "points" && <In type="number" min={-50} max={50} value={draft.delta} onChange={(e) => setDraft({ kind: "points", delta: Math.max(-50, Math.min(50, Number(e.target.value) || 0)) })} />}
                {draft.kind === "condition" && (
                  <>
                    <Sel value={draft.field} onChange={(e) => setDraft({ ...draft, field: e.target.value as "visits" })}>
                      <option value="visits">VISITS</option>
                      <option value="spend">SPEND $</option>
                      <option value="points">POINTS</option>
                      <option value="opened">EMAILS OPENED</option>
                    </Sel>
                    <Sel value={draft.op} onChange={(e) => setDraft({ ...draft, op: e.target.value as ">=" })}>
                      <option value=">=">≥</option>
                      <option value="<">&lt;</option>
                    </Sel>
                    <In type="number" value={draft.value} onChange={(e) => setDraft({ ...draft, value: Number(e.target.value) || 0 })} />
                  </>
                )}
              </div>
              <Btn accent={SHOP} onClick={addNode}>
                ADD NODE
              </Btn>
            </div>
            <div className="mt-4 flex items-center gap-3 border-t border-[var(--hairline)] pt-3">
              <Btn accent={SHOP} solid onClick={execute} disabled={!auto.nodes.length}>
                DRY-RUN OVER CONTACTS
              </Btn>
              <Cap>NOTHING IS SENT OR WRITTEN IN A DRY RUN.</Cap>
            </div>
            {live && (
              <div className="mt-4 border-t border-[var(--hairline)] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Cap>LIVE RUNS — STARTED BY REAL EVENTS (OPT-IN CONFIRMED · FIRST STAMP · 30 DAYS QUIET)</Cap>
                  <Btn accent={SHOP} onClick={() => void tickNow()}>
                    RUN DUE STEPS NOW
                  </Btn>
                </div>
                <Table
                  head={["CONTACT", "STATUS", "STEP", "NEXT", "LAST"]}
                  rows={runs.rows
                    .filter((r) => r.automation_id === auto.id)
                    .map((r) => {
                      const last = r.log[r.log.length - 1] as Record<string, unknown> | undefined;
                      return [
                        subs.rows.find((x) => x.id === r.subscriber_id)?.name ?? r.subscriber_id.slice(0, 8),
                        <span key="s" style={{ color: r.status === "done" ? "var(--status-verified)" : r.status === "exited" ? "var(--oxblood)" : "var(--status-review)" }}>{r.status.toUpperCase()}</span>,
                        `${r.step}/${auto.nodes.length}`,
                        r.status === "waiting" ? fmtDate(r.due_at) : "—",
                        <span key="l" className="text-[10px]">{last ? Object.entries(last).filter(([k]) => k !== "at").map(([k, v]) => `${k}: ${String(v)}`).join(" · ") : "—"}</span>,
                      ];
                    })}
                  empty={auto.active ? "NO RUNS YET — THEY START WHEN A MATCHING EVENT HAPPENS." : "PAUSED — ACTIVATE IT TO START RUNS ON REAL EVENTS."}
                />
                <Receipt msg={tickMsg} accent={SHOP} />
                <Err msg={tickErr} />
                <Cap className="mt-2">THE SCHEDULER ADVANCES DUE STEPS EVERY 5 MINUTES; WAITS ARE REAL DAYS.</Cap>
              </div>
            )}
            {run && (
              <div className="mt-3">
                <Table
                  head={["CONTACT", "PATH", "SCORE AFTER", "EMAILS"]}
                  rows={run.map((r) => [r.sub.name, <span key="p" className="text-[10px]">{r.path.join(" → ") || "—"}</span>, r.points, r.sends])}
                  empty="NO CONTACT MATCHES THIS TRIGGER."
                />
                <Receipt msg={`${run.length} CONTACTS ENTER · ${run.filter((r) => r.exitedAt === null).length} COMPLETE · ${run.reduce((a, r) => a + r.sends, 0)} EMAILS WOULD QUEUE`} accent={SHOP} />
              </div>
            )}
          </div>
        )}
      </div>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        DECISION TREE + POINT TRIGGERS
      </p>
    </div>
  );
}

/* ================================================================== */
/* CRM (Twenty / Krayin)                                               */
/* ================================================================== */

const STAGES: [CrmStage, string][] = [
  ["lead", "NEW LEAD"],
  ["wholesale_lead", "WHOLESALE LEAD"],
  ["first_visit", "FIRST VISIT"],
  ["customer", "CUSTOMER"],
  ["regular", "REGULAR"],
  ["advocate", "ADVOCATE"],
];

export function Crm() {
  const bizId = useBusinessId(SHOP_ID);
  const contacts = useTable<CrmContact>("crm_contacts", SEED_CRM_CONTACTS, { column: "created_at" });
  const acts = useTable<CrmActivity>("crm_activities", SEED_CRM_ACTIVITIES, { column: "created_at" });
  const subs = useTable<Subscriber>("subscribers", SEED_SUBSCRIBERS);
  const [open, setOpen] = useState<string | null>(null);
  const [nf, setNf] = useState({ name: "", phone: "", email: "", stage: "first_visit" as CrmStage });
  const [af, setAf] = useState({ kind: "note" as CrmActivity["kind"], body: "" });
  const [err, setErr] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const { user } = useAuth();
  const rotting = (c: CrmContact) => daysSince(c.last_activity_at, now) > STAGE_ROTTING_DAYS[c.stage];
  // signed in on a live database: the account's own contacts (RLS); otherwise the demo shop
  const server = contacts.mode === "LIVE" && !!user;
  const mine = server ? contacts.rows.filter((c) => c.account_id === user!.id) : contacts.rows.filter((c) => c.shop_id === bizId);
  const cur = mine.find((c) => c.id === open) ?? null;

  const move = async (c: CrmContact, dir: -1 | 1) => {
    const i = STAGES.findIndex(([s]) => s === c.stage);
    const next = STAGES[i + dir];
    if (!next) return;
    const at = new Date().toISOString();
    await contacts.update(c.id, { stage: next[0], last_activity_at: at });
    await acts.insert({ contact_id: c.id, kind: "note", body: `Stage → ${next[1]}`, created_at: at });
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!nf.name.trim()) return setErr("NAME IS REQUIRED.");
    if (!nf.phone.trim() && !nf.email.trim()) return setErr("A PHONE OR EMAIL IS REQUIRED — THE IDENTITY KEY.");
    const dupe = mine.find((c) => (nf.phone && c.phone?.replace(/\D/g, "") === nf.phone.replace(/\D/g, "")) || (nf.email && c.email?.toLowerCase() === nf.email.toLowerCase()));
    if (dupe) return setErr(`MATCHES EXISTING CONTACT ${dupe.name.toUpperCase()} — OPEN THAT RECORD INSTEAD.`);
    const at = new Date().toISOString();
    if (!bizId) return setErr(NO_BUSINESS);
    const row = await contacts.insert({ shop_id: bizId, name: nf.name.trim(), phone: nf.phone.trim() || null, email: nf.email.trim() || null, stage: nf.stage, last_activity_at: at, created_at: at });
    setNf({ name: "", phone: "", email: "", stage: "first_visit" });
    setOpen(row.id);
  };

  const log = async () => {
    if (!cur || !af.body.trim()) return;
    const at = new Date().toISOString();
    await acts.insert({ contact_id: cur.id, kind: af.kind, body: af.body.trim(), created_at: at });
    await contacts.update(cur.id, { last_activity_at: at });
    setAf({ kind: "note", body: "" });
  };

  const sub = cur ? subs.rows.find((s) => (cur.email && s.email.toLowerCase() === cur.email.toLowerCase())) : null;

  return (
    <div>
      {(!contacts.loaded || contacts.rows.length === 0) && <ToolEmpty loading={!contacts.loaded} what="Your customer and buyer list: stages, notes, tasks and quotes in one place." action="Add your first customer" extra={<GuideLink guide="shop" />} />}
      {contacts.loaded && (contacts.rows.length === 0 || hasSample(contacts.rows as { is_sample?: boolean }[])) && <SampleData set="crm" present={hasSample(contacts.rows as { is_sample?: boolean }[])} onChange={() => void contacts.reload()} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>CUSTOMER PIPELINE — {mine.length} CONTACTS · {mine.filter(rotting).length} ROTTING</Cap>
        <ModeNote mode={contacts.mode} table="crm_contacts" />
      </div>
      {server && <CrmDueTasks names={Object.fromEntries(mine.map((c) => [c.id, c.name]))} onOpen={setOpen} />}
      <div className="mt-3 grid gap-2 md:grid-cols-3 xl:grid-cols-6">
        {STAGES.map(([stage, label], si) => (
          <section key={stage} className="min-h-[140px] border border-[var(--hairline)] p-2">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: SHOP }}>
              {label} · {mine.filter((c) => c.stage === stage).length}
            </p>
            <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate">ROTS AFTER {STAGE_ROTTING_DAYS[stage]}D QUIET</p>
            <ul className="mt-2 space-y-1.5">
              {mine
                .filter((c) => c.stage === stage)
                .map((c) => (
                  <li key={c.id} className="border border-[var(--hairline)] bg-[var(--parchment)] p-2">
                    <button type="button" onClick={() => setOpen(c.id)} className="block w-full text-left">
                      <span className="block font-display text-sm text-ink">{c.name}</span>
                      <span className="font-mono text-[9px] uppercase tracking-[0.1em]" style={{ color: rotting(c) ? "var(--oxblood)" : "var(--slate)" }}>
                        {rotting(c) ? `ROTTING · ${daysSince(c.last_activity_at, now)}D` : `${daysSince(c.last_activity_at, now)}D SINCE TOUCH`}
                      </span>
                    </button>
                    <span className="mt-1 flex justify-between">
                      <button type="button" disabled={si === 0} onClick={() => void move(c, -1)} className="font-mono text-[10px] text-slate disabled:opacity-30" aria-label="Move to previous stage">
                        ←
                      </button>
                      <button type="button" disabled={si === STAGES.length - 1} onClick={() => void move(c, 1)} className="font-mono text-[10px] text-slate disabled:opacity-30" aria-label="Move to next stage">
                        →
                      </button>
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>

      {cur && (
        <div className="mt-4 border border-[var(--hairline)] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-display text-xl text-ink">{cur.name}</h4>
            <span className="font-mono text-[10px] text-slate">
              {cur.phone ?? "—"} · {cur.email ?? "—"} {sub ? `· LIST: ${sub.status.toUpperCase()} · SPEND ${fmtUsd(Number(sub.attribs.spend ?? 0))}` : ""}
            </span>
          </div>
          <ol className="mt-3 border-l border-[var(--hairline)] pl-3">
            {acts.rows
              .filter((a) => a.contact_id === cur.id)
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .map((a) => (
                <li key={a.id} className="mb-2">
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                    {fmtDate(a.created_at)} · {a.kind}
                  </span>
                  <p className="text-sm text-ink">{a.body}</p>
                </li>
              ))}
          </ol>
          <div className="mt-2 grid gap-2 sm:grid-cols-[auto_1fr_auto]">
            <Sel value={af.kind} onChange={(e) => setAf({ ...af, kind: e.target.value as CrmActivity["kind"] })}>
              <option value="note">NOTE</option>
              <option value="visit">VISIT</option>
              <option value="email">EMAIL</option>
              <option value="task">TASK</option>
            </Sel>
            <In value={af.body} onChange={(e) => setAf({ ...af, body: e.target.value })} placeholder="What happened?" />
            <Btn accent={SHOP} onClick={() => void log()} disabled={!af.body.trim()}>
              LOG ACTIVITY
            </Btn>
          </div>
          {server && <CrmContactExtras contactId={cur.id} attribs={cur.attribs ?? {}} onChanged={() => void Promise.all([contacts.reload(), acts.reload()])} />}
        </div>
      )}
      {server && <CrmFieldDefs />}

      <form onSubmit={add} className="mt-4 grid gap-3 border border-[var(--hairline)] p-4 sm:grid-cols-4">
        <Lbl label="NAME">
          <In value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} />
        </Lbl>
        <Lbl label="PHONE">
          <In value={nf.phone} onChange={(e) => setNf({ ...nf, phone: e.target.value })} />
        </Lbl>
        <Lbl label="EMAIL">
          <In type="email" value={nf.email} onChange={(e) => setNf({ ...nf, email: e.target.value })} />
        </Lbl>
        <Lbl label="STAGE">
          <Sel value={nf.stage} onChange={(e) => setNf({ ...nf, stage: e.target.value as CrmStage })}>
            {STAGES.map(([s, l]) => (
              <option key={s} value={s}>
                {l}
              </option>
            ))}
          </Sel>
        </Lbl>
        <div className="flex items-center gap-3 sm:col-span-4">
          <Btn type="submit" accent={SHOP}>
            ADD CONTACT
          </Btn>
          <Err msg={err} />
        </div>
      </form>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        A TIMELINE PER CONTACT · DEALS STUCK IN A STAGE ARE FLAGGED
      </p>
    </div>
  );
}
