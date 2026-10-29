/**
 * Admin → Platform settings → AI BACKGROUNDS: the on/off switch, the platform's monthly cap, per-member
 * caps, who can generate, the model allowlist and prices — plus this month's spend and the report queue.
 * Every write goes through admin_set_profile_ai_settings / admin_resolve_profile_media (both audited).
 * There is no notification system, so the 80% and 100% alerts are banners on the admin dashboard.
 */
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { safeImageUrl } from "@/lib/appearance";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const btn = "border border-[var(--hairline)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-ink hover:border-ink disabled:opacity-40";
const input = "w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-sm text-ink";
const lbl = "font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate";
const Card = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="mt-6 border border-[var(--hairline)] p-5">
    <p className="kicker">{title}</p>
    {note && <p className="mt-2 max-w-[80ch] text-sm text-slate">{note}</p>}
    <div className="mt-3">{children}</div>
  </section>
);

/** 80% and 100% banner, shown at the top of every admin section. */
export function AiSpendBanner() {
  const [m, setM] = useState<Json | null>(null);
  useEffect(() => {
    void supabase.rpc("admin_profile_ai_settings").then(({ data }) => setM((data as Json)?.month ?? null));
  }, []);
  if (!m || m.level === "ok") return null;
  const paused = m.level === "paused";
  return (
    <p role="status" className="mt-4 border px-4 py-2 font-mono text-[11px] uppercase tracking-[0.12em]"
      style={{ borderColor: paused ? "var(--oxblood, #7a1f1f)" : "var(--gold, #b8860b)", color: paused ? "var(--oxblood, #7a1f1f)" : "var(--ink)" }}>
      AI BACKGROUNDS — ${Number(m.spendUsd).toFixed(2)} THIS MONTH ({m.pct}% OF THE CAP).{" "}
      {paused ? "GENERATION IS PAUSED FOR EVERYONE UNTIL NEXT MONTH; UPLOADS STILL WORK." : "GENERATION PAUSES AT 100%."}{" "}
      RESETS {String(m.resetsAt ?? "").slice(0, 10)}. <a href="/app/admin?section=settings#ai-backgrounds" className="underline">SETTINGS →</a>
    </p>
  );
}

export function ProfileAiCard() {
  const [d, setD] = useState<Json | null>(null);
  const [f, setF] = useState<Json | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("admin_profile_ai_settings");
    if (error) return setErr(error.message);
    setD(data);
    const s = (data as Json).settings;
    setF({
      enabled: s.enabled, monthly_cap_usd: s.monthly_cap_usd, alert_pct: s.alert_pct,
      images_per_member: s.images_per_member, videos_per_member: s.videos_per_member,
      image_model: s.image_model, video_model: s.video_model,
      model_allowlist: (s.model_allowlist ?? []).join("\n"),
      model_prices: JSON.stringify(s.model_prices ?? {}, null, 1),
      eligible_personas: (s.eligible_personas ?? []).join(", "),
      paid_plans_eligible: s.paid_plans_eligible, video_paid_only: s.video_paid_only,
      marketing_enabled: s.marketing_enabled ?? true,
      draft_retention_days: s.draft_retention_days,
    });
  }, []);
  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const save = async () => {
    setErr(null);
    setMsg(null);
    let prices: Json;
    try {
      prices = JSON.parse(f.model_prices);
    } catch {
      return setErr("Prices must be JSON, e.g. {\"bytedance/seedream-5.0-pro/text-to-image\": 0.045}");
    }
    const p = {
      enabled: !!f.enabled,
      monthly_cap_usd: Number(f.monthly_cap_usd), alert_pct: Number(f.alert_pct),
      images_per_member: Number(f.images_per_member), videos_per_member: Number(f.videos_per_member),
      image_model: f.image_model.trim(), video_model: f.video_model.trim(),
      model_allowlist: f.model_allowlist.split(/\s+/).map((x: string) => x.trim()).filter(Boolean),
      model_prices: prices,
      eligible_personas: f.eligible_personas.split(/[\s,]+/).map((x: string) => x.trim().toLowerCase()).filter(Boolean),
      paid_plans_eligible: !!f.paid_plans_eligible, video_paid_only: !!f.video_paid_only,
      draft_retention_days: Number(f.draft_retention_days),
    };
    const { error } = await supabase.rpc("admin_set_profile_ai_settings", { p });
    if (error) return setErr(error.message);
    const mk = await supabase.rpc("admin_set_marketing_ai", { p_enabled: !!f.marketing_enabled });
    if (mk.error) return setErr(mk.error.message);
    setMsg("SAVED — RECORDED IN THE ADMIN AUDIT");
    void load();
  };

  if (err && !d) return <Card title="AI BACKGROUNDS"><p role="alert" className="text-sm text-oxblood">{err}</p></Card>;
  if (!d || !f) return <Card title="AI BACKGROUNDS"><p className="text-sm text-slate">Loading…</p></Card>;
  const m = d.month;
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
  const num = (k: string, label: string, step = "1") => (
    <label className="block"><span className={lbl}>{label}</span><input type="number" min={0} step={step} className={input} value={f[k]} onChange={set(k)} /></label>
  );
  const box = (k: string, label: string) => (
    <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={!!f[k]} onChange={set(k)} /> {label}</label>
  );
  return (
    <div id="ai-backgrounds">
      <Card title="AI BACKGROUNDS" note="Profile covers, storefront backgrounds, Space covers and loop videos made with sunra.ai, called only from the profile-ai Edge Function. Included in plans; no credits are sold. Every result is a private draft the member approves, labeled AI-GENERATED. Patron pages, Foundry provenance, Cupper scores and Spaces linked to a lot or cupping table stay real photos only.">
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            ["THIS MONTH", `$${Number(m.spendUsd).toFixed(2)} / $${Number(d.settings.monthly_cap_usd).toFixed(0)}`],
            ["OF THE CAP", `${m.pct}% · ${String(m.level).toUpperCase()}`],
            ["IMAGES · VIDEOS", `${m.images} · ${m.videos}`],
            ["MEMBERS · OPEN DRAFTS", `${m.members} · ${m.drafts}`],
          ].map(([k, v]) => (
            <div key={k} className="border border-[var(--hairline)] p-3"><p className={lbl}>{k}</p><p className="mt-1 font-mono text-lg text-ink">{v}</p></div>
          ))}
        </div>
        <div className="mt-2 h-2 w-full bg-[var(--hairline)]" aria-hidden="true">
          <div className="h-2" style={{ width: `${Math.min(100, Number(m.pct))}%`, background: m.level === "paused" ? "var(--oxblood, #7a1f1f)" : m.level === "alert" ? "var(--gold, #b8860b)" : "var(--status-verified, #2f6b3a)" }} />
        </div>
        {(d.top ?? []).length > 0 && (
          <p className="mt-2 text-sm text-slate">Top this month: {(d.top as Json[]).map((t) => `${t.member} (${t.requests}, $${Number(t.usd).toFixed(2)})`).join(" · ")}</p>
        )}

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-3 flex flex-wrap gap-6">
            {box("enabled", "Generation on")}
            {box("paid_plans_eligible", "Every paid plan can generate")}
            {box("video_paid_only", "Loop videos on paid plans only")}
            {box("marketing_enabled", "Marketing Studio images and videos (same caps; Shop and Roaster follow the personas below)")}
          </div>
          {num("monthly_cap_usd", "PLATFORM CAP · USD / MONTH", "1")}
          {num("alert_pct", "ALERT AT % OF CAP")}
          {num("draft_retention_days", "DELETE UNAPPROVED DRAFTS AFTER · DAYS")}
          {num("images_per_member", "IMAGES PER MEMBER / MONTH")}
          {num("videos_per_member", "VIDEOS PER PAID MEMBER / MONTH")}
          <label className="block"><span className={lbl}>ALSO ELIGIBLE · PERSONAS</span><input className={input} value={f.eligible_personas} onChange={set("eligible_personas")} placeholder="roaster, shop" /></label>
          <label className="block sm:col-span-3"><span className={lbl}>IMAGE MODEL (ALWAYS 1K)</span><input className={input} value={f.image_model} onChange={set("image_model")} /></label>
          <label className="block sm:col-span-3"><span className={lbl}>VIDEO MODEL (720P, 5 S)</span><input className={input} value={f.video_model} onChange={set("video_model")} /></label>
          <label className="block sm:col-span-3"><span className={lbl}>MODEL ALLOWLIST · ONE PER LINE</span><textarea rows={4} className={input} value={f.model_allowlist} onChange={set("model_allowlist")} /></label>
          <label className="block sm:col-span-3"><span className={lbl}>PRICE PER REQUEST · USD (USED TO RESERVE BUDGET BEFORE EACH CALL)</span><textarea rows={4} className={`${input} font-mono text-xs`} value={f.model_prices} onChange={set("model_prices")} /></label>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button type="button" className={btn} onClick={() => void save()}>SAVE AI SETTINGS</button>
          {msg && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</span>}
        </div>
        {err && <p role="alert" className="mt-2 text-sm text-oxblood">{err}</p>}
        <p className="mt-3 text-sm text-slate">The sunra.ai key is the Edge Function secret SUNRA_KEY (or the Vault key of the same name). Loop videos also need the Cloudflare Stream keys.</p>
      </Card>
      <MediaReports />
    </div>
  );
}

function MediaReports() {
  const [rows, setRows] = useState<Json[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => {
    void supabase.rpc("admin_profile_media_reports").then(({ data, error }) => (error ? setErr(error.message) : setRows((data as Json[]) ?? [])));
  }, []);
  useEffect(load, [load]);
  const resolve = async (id: string, hide: boolean) => {
    const { error } = await supabase.rpc("admin_resolve_profile_media", { p_report: id, p_hide: hide });
    if (error) setErr(error.message);
    load();
  };
  const seen = new Set<string>();
  const unique = (rows ?? []).filter((r) => (seen.has(r.target + r.media_ref) ? false : (seen.add(r.target + r.media_ref), true)));
  return (
    <Card title="REPORTED BACKGROUNDS" note="Uploads publish straight away; members report what doesn't belong. Hide removes it from the page (it can't be set again); dismiss keeps it.">
      {err && <p role="alert" className="text-sm text-oxblood">{err}</p>}
      {!rows ? <p className="text-sm text-slate">Loading…</p> : unique.length === 0 ? <p className="text-sm text-slate">No open reports.</p> : (
        <ul className="space-y-3">
          {unique.map((r) => {
            const img = safeImageUrl(r.media_ref) ?? (r.target === "space_cover" ? supabase.storage.from("space-images").getPublicUrl(r.media_ref).data.publicUrl : null);
            return (
              <li key={r.id} className="flex flex-wrap items-start gap-3 border-b border-[var(--hairline)] pb-3">
                {img && r.target !== "video" ? <img src={img} alt="" className="h-16 w-32 object-cover" /> : <span className="font-mono text-[10px] text-slate">VIDEO {String(r.media_ref).slice(0, 8)}</span>}
                <div className="min-w-0 flex-1 text-sm">
                  <p className="text-ink">{r.subject ?? "—"} · <span className={lbl}>{r.target}</span> · {r.reports} REPORT{r.reports > 1 ? "S" : ""}</p>
                  <p className="text-slate">{r.reason}</p>
                </div>
                <button type="button" className={btn} onClick={() => void resolve(r.id, true)}>HIDE</button>
                <button type="button" className={btn} onClick={() => void resolve(r.id, false)}>DISMISS</button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
