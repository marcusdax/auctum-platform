/**
 * Admin > Platform settings: one page for what an operator needs to run the whole platform.
 * Read-only where the platform should be (funding gate, database fee rules); actions where an admin must act
 * (credential grants, view-as); links to the sections that own the rest. Every write is an audited admin_* RPC.
 */
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { FUNDING_RULES } from "@/lib/lotFunding";
import { CUPPER_FEE_USD, MOQ_KG, PASS_SCORE, PLATFORM_SHARE_PCT } from "@/lib/lotRequests";
import { ROYALTY_SURCHARGE_BPS } from "@/lib/foundry";
import { FOUNDRY_SURFACES, setViewAsPlan, surfaceOpen, viewAsPlans } from "@/lib/viewAs";
import type { ViewTier } from "@/lib/viewAs";
import { PLANS, fmtPlanPrice, planByCode } from "@/lib/plans";
import type { PlanCode } from "@/lib/plans";
import { ProfileAiCard } from "@/components/admin/ProfileAiAdmin";
import { CREDENTIAL_REASON_MIN, GRANTABLE_CREDENTIALS, credentialReasonOk } from "@/lib/admin";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const btn = "border border-[var(--hairline)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-ink hover:border-ink disabled:opacity-40";
const input = "w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-sm text-ink";
const th = "py-1 pr-3 text-left font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate";
const Card = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="mt-6 border border-[var(--hairline)] p-5">
    <p className="kicker">{title}</p>
    {note && <p className="mt-2 max-w-[80ch] text-sm text-slate">{note}</p>}
    <div className="mt-3">{children}</div>
  </section>
);
const Err = ({ e }: { e: string | null }) => (e ? <p role="alert" className="mt-2 text-sm text-oxblood">{e}</p> : null);
const Flag = ({ on, yes = "ON", no = "OFF" }: { on: boolean; yes?: string; no?: string }) => (
  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: on ? "var(--status-verified)" : "var(--slate)" }}>{on ? yes : no}</span>
);
const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;

/* ------------------------------------------------------------ flags + fees */
function FlagsAndFees({ s }: { s: Json }) {
  const f = s.funding ?? {};
  const rules: [string, string, string | null, boolean | null][] = [
    ["Ledger & Escrow Fee (roaster pays on top)", `${FUNDING_RULES.feeBps / 100}%`, `${s.rules.feeBps / 100}%`, s.rules.feeBps === FUNDING_RULES.feeBps],
    ["Design & Protocol Fee (per lot; 50% creditable to a later lot)", usd(FUNDING_RULES.designFeeCents), usd(s.rules.designFeeCents), s.rules.designFeeCents === FUNDING_RULES.designFeeCents],
    ["Price floor", `${usd(FUNDING_RULES.floorCentsPerLb)}/lb`, `${usd(s.rules.floorCentsPerLb)}/lb`, s.rules.floorCentsPerLb === FUNDING_RULES.floorCentsPerLb],
    ["Cupper fee (House / Semi · De Novo)", `$${CUPPER_FEE_USD.SEMI} · $${CUPPER_FEE_USD["DE NOVO"]}`, null, null],
    ["AUCTUM share of the cupper fee", `${PLATFORM_SHARE_PCT}%`, null, null],
    ["Recipe royalty surcharge (buyer pays; author keeps 100%)", `${ROYALTY_SURCHARGE_BPS / 100}%`, null, null],
    ["Lot minimums (House / Semi / De Novo)", `${MOQ_KG.HOUSE} / ${MOQ_KG.SEMI} / ${MOQ_KG["DE NOVO"]} kg`, null, null],
    ["Cupping pass score", String(PASS_SCORE), null, null],
    ["Bank transfer offered from", usd(FUNDING_RULES.bankTransferMinCents), null, null],
  ];
  const allMatch = rules.every(([, , , ok]) => ok !== false);
  return (
    <>
      <Card title="FEATURE FLAGS" note="Read-only on purpose. Payments through AUCTUM stay off until legal and Stripe sign-off; switching them on is an operator step in the Ops Manual, not a button.">
        <table className="w-full text-sm">
          <thead><tr><th className={th}>Flag</th><th className={th}>State</th><th className={th}>What it means</th></tr></thead>
          <tbody>
            {[
              ["Lot funding (payments through AUCTUM)", f.enabled, "Off: lots record who did what and when; nothing is charged. Escrow, milestones and the cup-score bonus are built and tested in Stripe test mode."],
              ["Legal sign-off", f.legalSignoff, "Required before funding can be switched on."],
              ["Stripe sign-off", f.stripeSignoff, "Required before funding can be switched on."],
            ].map(([k, v, d]) => (
              <tr key={k as string} className="border-t border-[var(--hairline)]"><td className="py-2 pr-3 text-ink">{k as string}</td><td className="py-2 pr-3"><Flag on={!!v} yes="YES / ON" no="NO / OFF" /></td><td className="py-2 text-slate">{d as string}</td></tr>
            ))}
            <tr className="border-t border-[var(--hairline)]"><td className="py-2 pr-3 text-ink">Funding mode</td><td className="py-2 pr-3 font-mono text-[11px] uppercase text-ink">{f.mode === "test" ? "STRIPE TEST MODE" : String(f.mode)}{f.live ? " · LIVE" : ""}</td><td className="py-2 text-slate">Live keys are never used until sign-off.</td></tr>
          </tbody>
        </table>
      </Card>
      <Card title="FEES AND RULES" note="What the app shows, next to what the database enforces. A mismatch means a screen or a guide would quote a number the ledger does not use.">
        <table className="w-full text-sm">
          <thead><tr><th className={th}>Rule</th><th className={th}>App</th><th className={th}>Database</th><th className={th}> </th></tr></thead>
          <tbody>
            {rules.map(([k, app, db, ok]) => (
              <tr key={k} className="border-t border-[var(--hairline)]">
                <td className="py-2 pr-3 text-ink">{k}</td>
                <td className="py-2 pr-3 font-mono text-[12px] text-ink">{app}</td>
                <td className="py-2 pr-3 font-mono text-[12px] text-slate">{db ?? "app only"}</td>
                <td className="py-2 font-mono text-[11px]" style={{ color: ok === false ? "var(--oxblood)" : "var(--status-verified)" }}>{ok === null ? "" : ok ? "MATCH" : "MISMATCH"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.12em]" style={{ color: allMatch ? "var(--status-verified)" : "var(--oxblood)" }}>
          {allMatch ? "APP AND DATABASE AGREE" : "APP AND DATABASE DISAGREE — FIX BEFORE QUOTING FEES"}
        </p>
        <p className="mt-2 text-sm text-slate">Plan prices live in <span className="font-mono">src/lib/plans.ts</span> and the Plans &amp; features section. Subscription fees: {PLANS.filter((p) => p.amount_cents > 0 && !p.founding).map((p) => `${p.name} ${fmtPlanPrice(p)}`).join(" · ")}.</p>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------ demo / view-as */
function ViewAs({ accounts }: { accounts: Json[] | null }) {
  const nav = useNavigate();
  const tiers: ViewTier[] = ["farmer", "roaster", "shop", "consumer"];
  const open = (tier: ViewTier, code: PlanCode | null, to = "/app") => {
    setViewAsPlan(code);
    nav(`${to}${to.includes("?") ? "&" : "?"}tier=${tier}`);
  };
  return (
    <Card title="DEMO SWITCH · VIEW AS" note="Open the app exactly as each persona and plan sees it. The chips at the top of every app page do the same. The screens follow the chosen plan; saves and server checks still run as your admin account, and a banner says so. The table shows which Flavor Foundry tools each plan opens, from the same plan catalog the paywalls read.">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className={th}>Persona · plan</th>
              {FOUNDRY_SURFACES.map((r) => <th key={r.tool} className={th} title={r.needs}>{r.tool.replace(" + Artisan / Kaffelogic export", " + export").replace(" (Fermentation Lab)", "").replace(" (House, Semi)", "")}</th>)}
              <th className={th}> </th>
            </tr>
          </thead>
          <tbody>
            {tiers.flatMap((t) => viewAsPlans(t).map((p) => (
              <tr key={p.code} className="border-t border-[var(--hairline)]">
                <td className="py-2 pr-3 text-ink">{t.toUpperCase()} · {p.name} <span className="font-mono text-[10px] text-slate">{fmtPlanPrice(p)}</span></td>
                {FOUNDRY_SURFACES.map((r) => {
                  const applies = r.who === "any" || r.who === t;
                  const ok = applies && surfaceOpen(r, p, t);
                  return <td key={r.tool} className="py-2 pr-3 font-mono text-[11px]" style={{ color: !applies ? "var(--hairline)" : ok ? "var(--status-verified)" : "var(--oxblood)" }}>{!applies ? "·" : ok ? "OPEN" : "LOCKED"}</td>;
                })}
                <td className="py-2"><button className={btn} onClick={() => open(t, p.code)}>OPEN AS</button></td>
              </tr>
            )))}
            <tr className="border-t border-[var(--hairline)]" data-testid="viewas-patron">
              <td className="py-2 pr-3 text-ink">PATRON · by application <span className="font-mono text-[10px] text-slate">no plan</span></td>
              {FOUNDRY_SURFACES.map((r) => {
                const applies = r.who === "patron";
                return <td key={r.tool} className="py-2 pr-3 font-mono text-[11px]" style={{ color: applies ? "var(--status-verified)" : "var(--hairline)" }}>{applies ? "OPEN" : "·"}</td>;
              })}
              <td className="py-2"><button className={btn} onClick={() => open("patron", null, "/app/market?tab=commissions")}>OPEN AS</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm text-slate">Patron access has no plan and no fee: an administrator approves an application under <Link to="/app/admin?section=patrons" className="underline">Patron applications</Link>, and the account becomes a Patron. A Patron commissions lots and pays AUCTUM's fees and the cupper fee on each one; the roaster of record pays none of them.</p>
      <p className="mt-2 text-sm text-slate">Farmers who are not yet Qualified see lot requests as read-only until they hold the Fermentation Operator credential; the ladder card explains each level. Open <button className="underline" onClick={() => open("farmer", null, "/app/market?tab=requests")}>lot requests as a farmer</button> or <button className="underline" onClick={() => open("roaster", "roaster_business", "/app/market?tab=partners")}>verified partners as Roaster Business</button>.</p>
      <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">DEMO LOGINS (REAL ACCOUNTS; SIGN IN WITH THEIR OWN PASSWORDS TO TEST THE TRUE PRODUCTION EXPERIENCE)</p>
      <table className="mt-2 w-full text-sm">
        <thead><tr><th className={th}>Account</th><th className={th}>Persona</th><th className={th}>Plans</th><th className={th}>Credentials</th></tr></thead>
        <tbody>
          {(accounts ?? []).map((a) => (
            <tr key={a.user_id} className="border-t border-[var(--hairline)]">
              <td className="py-2 pr-3 text-ink">{a.display_name || a.business_name || a.email}{a.is_admin && <span className="ml-2 font-mono text-[10px] text-oxblood">ADMIN</span>}<span className="block font-mono text-[10px] text-slate">{a.email}</span></td>
              <td className="py-2 pr-3 font-mono text-[11px] uppercase text-ink">{a.persona_tier}</td>
              <td className="py-2 pr-3 font-mono text-[11px] text-ink">{(a.plans as string[]).map((c) => planByCode(c)?.name ?? c).join(", ") || "free"}</td>
              <td className="py-2 font-mono text-[10px] text-slate">{(a.credentials as string[]).join(", ") || "none"}</td>
            </tr>
          ))}
          {accounts && !accounts.length && <tr><td className="py-2 text-sm text-slate" colSpan={4}>No demo logins.</td></tr>}
        </tbody>
      </table>
    </Card>
  );
}

/* ------------------------------------------------------------ credential grants */
function Credentials() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Json[] | null>(null);
  const [who, setWho] = useState<Json | null>(null);
  const [creds, setCreds] = useState<Json[]>([]);
  const [type, setType] = useState<string>(GRANTABLE_CREDENTIALS[0][0]);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [e, setE] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const search = async () => {
    setE(null);
    const { data, error } = await supabase.rpc("admin_search_accounts", { p_q: q });
    if (error) return setE(error.message);
    setRows(data as Json[]);
  };
  const load = async (user: string) => {
    const { data, error } = await supabase.rpc("admin_user_credentials", { p_user: user });
    if (error) return setE(error.message);
    setCreds(data as Json[]);
  };
  const pick = (a: Json) => { setWho(a); setMsg(null); setE(null); void load(a.user_id); };
  const act = async (fn: "admin_grant_credential" | "admin_revoke_credential", t: string) => {
    if (!who) return;
    setBusy(true); setE(null); setMsg(null);
    const { data, error } = await supabase.rpc(fn, { p_user: who.user_id, p_type: t, p_reason: reason.trim() });
    setBusy(false);
    if (error) return setE(error.message);
    setMsg(`${fn === "admin_grant_credential" ? "Granted" : "Revoked"} ${t}: ${(data as Json)?.event ?? "done"}. Recorded in the credential log and the admin audit.`);
    setReason("");
    void load(who.user_id);
  };
  useEffect(() => {
    let live = true;
    void supabase.rpc("admin_search_accounts", { p_q: "" }).then(({ data, error }) => {
      if (!live) return;
      if (error) setE(error.message);
      else setRows(data as Json[]);
    });
    return () => { live = false; };
  }, []);
  return (
    <Card title="CREDENTIAL GRANTS" note="Grant or suspend a member's credential by hand, with a stated reason (it is stored in the credential's event log and in the admin audit). Ladder levels Proven and Partner are earned from a farmer's lots and cannot be granted; a level changes no fee or price.">
      <form className="flex gap-2" onSubmit={(ev) => { ev.preventDefault(); void search(); }}>
        <input className={input} aria-label="Find a member" placeholder="Name, business or email" value={q} onChange={(ev) => setQ(ev.target.value)} />
        <button className={btn}>FIND</button>
      </form>
      <ul className="mt-3 max-h-48 overflow-y-auto">
        {(rows ?? []).map((a) => (
          <li key={a.user_id}>
            <button className={`w-full border-t border-[var(--hairline)] py-1.5 text-left text-sm ${who?.user_id === a.user_id ? "text-oxblood" : "text-ink"}`} onClick={() => pick(a)}>
              {a.display_name || a.business_name || a.email} <span className="font-mono text-[10px] uppercase text-slate">{a.persona_tier ?? "no persona"} · {a.email}</span>
            </button>
          </li>
        ))}
      </ul>
      {who && (
        <div className="mt-4 border-t border-[var(--hairline)] pt-3">
          <p className="text-ink">{who.display_name || who.business_name || who.email}</p>
          <ul className="mt-2 text-sm">
            {creds.map((c) => (
              <li key={c.type} className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] py-1">
                <span><span className="font-mono text-[11px] text-ink">{c.type}</span> <span className="font-mono text-[10px] uppercase" style={{ color: c.state === "current" ? "var(--status-verified)" : "var(--slate)" }}>{c.state}{c.derived ? " · DERIVED" : ""}</span></span>
                {!c.derived && c.state === "current" && <button className={btn} disabled={busy || !credentialReasonOk(reason)} onClick={() => void act("admin_revoke_credential", c.type)}>REVOKE</button>}
              </li>
            ))}
            {!creds.length && <li className="text-slate">No credentials yet.</li>}
          </ul>
          <div className="mt-3 grid gap-2 md:grid-cols-[1fr_2fr_auto]">
            <select className={input} aria-label="Credential to grant" value={type} onChange={(ev) => setType(ev.target.value)}>
              {GRANTABLE_CREDENTIALS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            <input className={input} aria-label="Reason" placeholder={`Reason (at least ${CREDENTIAL_REASON_MIN} characters)`} value={reason} onChange={(ev) => setReason(ev.target.value)} />
            <button className={btn} disabled={busy || !credentialReasonOk(reason)} onClick={() => void act("admin_grant_credential", type)}>GRANT</button>
          </div>
        </div>
      )}
      <Err e={e} />
      {msg && <p className="mt-2 text-sm text-ink">{msg}</p>}
    </Card>
  );
}

/* ------------------------------------------------------------ everything else, one glance */
function Operations({ s, demo, keys, queues }: { s: Json; demo: Record<string, number> | null; keys: Record<string, { set: boolean }> | null; queues: Record<string, number | null> }) {
  const names = keys ? Object.keys(keys).sort() : [];
  const set = names.filter((n) => keys![n].set);
  return (
    <Card title="OPERATIONS AT A GLANCE" note="Each tile opens the section that owns it.">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="border border-[var(--hairline)] p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">INTEGRATIONS AND KEYS</p>
          <p className="mt-1 text-sm text-ink">{keys ? `${set.length} of ${names.length} keys set` : "Reading…"}</p>
          {keys && <p className="mt-1 text-sm text-slate">{names.map((n) => `${keys[n].set ? "✓" : "○"} ${n}`).join(" · ")}</p>}
          <p className="mt-2"><Link to="/app/settings" className="underline text-sm">Manage platform keys (Settings → Platform keys)</Link></p>
        </div>
        <div className="border border-[var(--hairline)] p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SAMPLE DATA</p>
          <p className="mt-1 text-sm text-ink">{s.counts.demoAccounts} demo logins{demo?.profiles != null ? ` · ${demo.profiles} demo profiles` : ""}. Hidden from members, labeled DEMO for admins.</p>
          <p className="mt-2"><Link to="/app/admin?section=demo" className="underline text-sm">Open Demo data (delete all demo data lives there)</Link></p>
        </div>
        <div className="border border-[var(--hairline)] p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">MODERATION</p>
          <p className="mt-1 text-sm text-ink">{Object.entries(queues).map(([k, v]) => `${k.replace("_", " ")} ${v ?? "?"}`).join(" · ")} awaiting action</p>
          <p className="mt-2"><Link to="/app/admin?section=moderation" className="underline text-sm">Open Moderation</Link></p>
        </div>
        <div className="border border-[var(--hairline)] p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">PEOPLE AND PLANS</p>
          <p className="mt-1 text-sm text-ink">{s.counts.admins} platform admins · {s.counts.activePlans} active plans</p>
          <p className="mt-2 text-sm"><Link to="/app/admin?section=users" className="underline">Users &amp; roles</Link> · <Link to="/app/admin?section=plans" className="underline">Plans &amp; features</Link> · <Link to="/app/admin?section=partners" className="underline">Partner program</Link> · <Link to="/app/admin?section=health" className="underline">Platform health</Link></p>
        </div>
        <div className="border border-[var(--hairline)] p-3 md:col-span-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">FLAVOR FOUNDRY QUEUES</p>
          <p className="mt-1 text-sm text-slate">Verified-relationship checks appear in <Link to="/app/market?tab=partners" className="underline">Market → Relationships</Link> for admins. Lot disputes and refunds are handled from the lot's own card; while funding is off nothing is charged, so nothing can need a refund.</p>
        </div>
      </div>
    </Card>
  );
}

export default function PlatformSettings() {
  const [s, setS] = useState<Json | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Json[] | null>(null);
  const [demo, setDemo] = useState<Record<string, number> | null>(null);
  const [keys, setKeys] = useState<Record<string, { set: boolean }> | null>(null);
  const [queues, setQueues] = useState<Record<string, number | null>>({ listings: null, feed_posts: null, qc_checks: null });
  useEffect(() => {
    let off = false;
    void supabase.rpc("admin_platform_settings").then(({ data, error }) => { if (off) return; if (error) setErr(error.message); else setS(data); });
    void supabase.rpc("admin_demo_accounts").then(({ data }) => !off && setAccounts((data as Json[]) ?? []));
    void supabase.rpc("admin_demo_summary").then(({ data }) => !off && setDemo((data as Record<string, number>) ?? null));
    void supabase.rpc("admin_integration_status").then(({ data }) => !off && setKeys((data as Record<string, { set: boolean }>) ?? null));
    for (const k of ["listings", "feed_posts", "qc_checks"]) {
      void supabase.rpc("admin_moderation", { p_kind: k, p_include_hidden: false }).then(({ data, error }) => {
        if (!off) setQueues((q) => ({ ...q, [k]: error ? null : Array.isArray(data) ? data.filter((r: Json) => !r.hidden_at && !r.reviewed_at).length : 0 }));
      });
    }
    return () => { off = true; };
  }, []);
  if (err) return <Err e={err} />;
  if (!s) return <p className="mt-6 text-sm text-slate">Loading…</p>;
  return (
    <>
      <p className="mt-6 max-w-[80ch] text-sm text-slate">Everything that runs the platform, in one place. Reads here are live from the database; the tiles below open the section that owns each setting.</p>
      <FlagsAndFees s={s} />
      <ViewAs accounts={accounts} />
      <Credentials />
      <ProfileAiCard />
      <Operations s={s} demo={demo} keys={keys} queues={queues} />
    </>
  );
}
