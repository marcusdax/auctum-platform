/**
 * /app/settings — everything about the member's account in one place.
 *
 *  Profile        photo, logo, names, bio, location, website and social links
 *  Appearance     profile cover, storefront background, loop video; AI drafts (sunra.ai via profile-ai)
 *  Contact        phone (optionally public), timezone, default currency
 *  Website        links and embed snippets (review widget, storefront)
 *  Affiliate      disclosed third-party affiliate links on the public profile (Funnel Phase 3)
 *  Email          notification email, reply-to for customer emails
 *  Getting paid   payment instructions printed on invoices; Stripe checkout status
 *  Plan           current plan, manage billing
 *  POS            link an external POS (token + endpoint) — Shop Pro
 *  Copartner      the AI guide: today's usage, what it can do
 *  Security       email, password, other sessions, data export
 *  Platform       (platform admins) AI, email, Stripe and Google keys kept in Vault
 *
 * ?section=<id> opens a section.
 */
import { AVATAR_PRESET, IMAGE_ACCEPT, LOGO_PRESET, extFor, resizeImage } from "@/lib/imageResize";
import type { EditableProfile } from "@/lib/profile";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AppSurface from "@/components/primitives/chrome";
import { TIER_COLOR, usePersona } from "@/components/primitives/data";
import { DataPrivacySection } from "@/components/settings/DataPrivacySection";
import { SUPABASE_URL, slugify, supabase } from "@/lib/supabase";
import MapSettings from "@/components/map/MapSettings";
import { useAuth } from "@/lib/auth";
import { PLANS, fmtPlanPrice, planByCode } from "@/lib/plans";
import ConnectCard from "@/components/payments/ConnectCard";
import { downloadText } from "@/lib/zip";
import { Btn, Cap, Err, In, Lbl, Receipt, Sel, Table, fmtDate } from "@/components/oss/kit";
import { DEFAULT_AFFILIATE_SETTINGS, affiliateUrlOk, canAddLink } from "@/lib/affiliate";
import AppearanceSettings from "@/components/profile/AppearanceSettings";
import { FabricTextureControl } from "@/components/settings/FabricTextureControl";
import { isBusinessPersona, useIdentity, useIsPartner } from "@/lib/identity";
import type { AffiliateLink, AffiliateProgram, AffiliateSettings } from "@/lib/affiliate";

import { openThemeStudio } from "@/lib/fabricTheme";
import { PERSONA_DESKS, deskById, useActiveDesk, type ActiveSpecialistDesk } from "@/lib/personaDesks";

const errText = (e: { message?: string } | null) => e?.message?.replace(/^.*?:\s*/, "") ?? "unreachable";

const SECTIONS: [string, string][] = [
  ["profile", "PROFILE"],
  ["appearance", "APPEARANCE"],
  ["contact", "CONTACT & PHONE"],
  ["website", "WEBSITE & LINKS"],
  ["affiliate", "AFFILIATE LINKS"],
  ["map", "MAP LOCATION"],
  ["email", "EMAIL & NOTIFICATIONS"],
  ["paid", "GETTING PAID"],
  ["plan", "PLAN & BILLING"],
  ["pos", "POS LINKING"],
  ["copartner", "COPARTNER (AI)"],
  ["security", "SECURITY"],
  ["platform", "PLATFORM KEYS"],
];

interface Account { user_id: string; persona_tier: string; display_name: string; business_name: string | null; profile_id: string | null; notify_email: boolean; certificate_name: string | null; phone: string | null; show_phone: boolean; reply_to_email: string | null; invoice_payment_instructions: string; default_currency: string; timezone: string }
type Profile = EditableProfile;

function Section({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="bg-burlap-card border border-[var(--hairline)] p-5">
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-ink">{title}</p>
      {note && <p className="mt-1 text-sm text-slate">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function useAccount() {
  const { user } = useAuth();
  const [account, setAccount] = useState<Account | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const load = useCallback(async () => {
    if (!user) return;
    const { data: a } = await supabase.from("accounts").select("*").eq("user_id", user.id).maybeSingle();
    setAccount(a as Account | null);
    if (a?.profile_id) {
      const { data: p } = await supabase.from("profiles").select("*").eq("id", a.profile_id).maybeSingle();
      setProfile(p as Profile | null);
    }
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);
  return { account, profile, load };
}

/* ---------------------------------------------------------------- profile */

function ImageUpload({ label, url, onUrl, accent, round }: { label: string; url: string | null; onUrl: (u: string | null) => void; accent: string; round?: boolean }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const upload = async (f: File | undefined) => {
    if (!f || !user) return;
    setBusy(true);
    setErr(null);
    let blob: Blob = f;
    try {
      // SVG logos upload as-is; every photo is resized and re-encoded to fit the 2 MB avatars bucket
      if (!(f.type === "image/svg+xml" && f.size <= 2 * 1024 * 1024)) blob = await resizeImage(f, round ? AVATAR_PRESET : LOGO_PRESET);
    } catch (e) {
      setBusy(false);
      return setErr((e as Error).message);
    }
    const ext = blob === f ? "svg" : extFor(blob);
    const path = `${user.id}/${label.toLowerCase().replace(/\W+/g, "-")}-${Date.now()}.${ext}`;
    const up = await supabase.storage.from("avatars").upload(path, blob, { contentType: blob.type || "image/svg+xml", upsert: true });
    setBusy(false);
    if (up.error) return setErr(up.error.message.toUpperCase());
    onUrl(supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl);
  };
  return (
    <div className="flex items-center gap-3">
      <div className={`bg-fabric-deep flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden border border-[var(--hairline)] ${round ? "rounded-full" : ""}`}>
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <span className="font-mono text-[9px] uppercase text-slate">NONE</span>}
      </div>
      <div className="space-y-1">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">{label}</p>
        <label className="bg-burlap-card inline-block cursor-pointer border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ borderColor: accent, color: accent }}>
          {busy ? "UPLOADING…" : "UPLOAD"}
          <input type="file" accept={`${IMAGE_ACCEPT},image/svg+xml`} className="hidden" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {url && <button type="button" onClick={() => onUrl(null)} className="ml-2 font-mono text-[10px] uppercase underline text-slate">REMOVE</button>}
        {err && <p className="font-mono text-[9px] uppercase text-oxblood">{err}</p>}
        <p className="font-mono text-[9px] uppercase text-slate">JPEG, PNG, WEBP, HEIC OR SVG · LARGE PHOTOS ARE RESIZED AUTOMATICALLY</p>
      </div>
    </div>
  );
}

function ProfileSection({ accent, account, profile, reload }: { accent: string; account: Account; profile: Profile | null; reload: () => void }) {
  const [f, setF] = useState({ display_name: account.display_name, business_name: account.business_name ?? "", certificate_name: account.certificate_name ?? "", bio: profile?.bio ?? "", location: profile?.location ?? "", country: profile?.country ?? "", avatar_url: profile?.avatar_url ?? null, logo_url: profile?.logo_url ?? null });
  const { entitlements } = useAuth();
  const identity = useIdentity();
  const [activeDesk, setActiveDesk] = useActiveDesk();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const effectiveDesk = deskById(
    activeDesk === "collector"
      ? "collector"
      : activeDesk === "steward"
        ? "steward"
        : activeDesk === "warehouse"
          ? "warehouse"
          : account.persona_tier,
  );
  const save = async () => {
    setErr(null);
    setMsg(null);
    if (f.display_name.trim().length < 2) return setErr("YOUR NAME IS REQUIRED.");
    const a = await supabase.from("accounts").update({ display_name: f.display_name.trim(), business_name: f.business_name.trim() || null, certificate_name: f.certificate_name.trim() || null }).eq("user_id", account.user_id);
    if (a.error) return setErr(errText(a.error).toUpperCase());
    if (profile) {
      const p = await supabase.from("profiles").update({ display_name: f.display_name.trim(), business_name: f.business_name.trim() || null, bio: f.bio.trim() || null, location: f.location.trim() || null, country: f.country.trim() || null, avatar_url: f.avatar_url, logo_url: f.logo_url }).eq("id", profile.id);
      if (p.error) return setErr(errText(p.error).toUpperCase());
    }
    setMsg("PROFILE SAVED — YOUR PUBLIC PAGE, POSTS AND INVOICES USE IT");
    reload();
  };
  return (
    <Section title="PROFILE" note="How you appear on your public page, in the Feed, on products, invoices and customer emails.">
      <div className="grid gap-4 sm:grid-cols-2">
        <ImageUpload label="YOUR PHOTO" url={f.avatar_url} onUrl={(u) => setF({ ...f, avatar_url: u })} accent={accent} round />
        {isBusinessPersona(entitlements.persona) && <ImageUpload label="BUSINESS LOGO" url={f.logo_url} onUrl={(u) => setF({ ...f, logo_url: u })} accent={accent} />}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Lbl label="YOUR NAME"><In value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} autoComplete="name" /></Lbl>
        {isBusinessPersona(entitlements.persona) && (
          <Lbl label={entitlements.persona === "farmer" ? "FARM NAME" : "BUSINESS NAME"}><In value={f.business_name} onChange={(e) => setF({ ...f, business_name: e.target.value })} autoComplete="organization" /></Lbl>
        )}
        <Lbl label="LOCATION (TOWN, PROVINCE)"><In value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></Lbl>
        <Lbl label="COUNTRY"><In value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} autoComplete="country-name" /></Lbl>
        <Lbl label="NAME ON CERTIFICATES"><In value={f.certificate_name} onChange={(e) => setF({ ...f, certificate_name: e.target.value })} placeholder={f.display_name} /></Lbl>
      </div>
      <Lbl label="ABOUT (SHOWN ON YOUR PUBLIC PAGE)">
        <textarea value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} rows={3} maxLength={600} className="bg-burlap-input w-full border border-[var(--hairline)] p-2 text-sm text-ink" />
      </Lbl>
      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
        BASE TIER: {identity ?? account.persona_tier.toUpperCase()} · ACTIVE DESK: {effectiveDesk.name.toUpperCase()} · PUBLIC PAGE: <Link to={`/p/${slugify(f.display_name)}`} className="underline">/p/{slugify(f.display_name)}</Link>
      </p>

      <div className="bg-fabric-deep mt-5 border border-[var(--hairline)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              SPECIALIST DESK LENS &amp; EIGHT-DESK DIRECTORY
            </p>
            <p className="mt-1 text-xs text-slate">
              Switch between your standard account desk, the Origin Collector Field Desk (80/20 split register), Door 06: The Steward (EUDR &amp; 4-Ring Firewall), or the Warehouse Partner Desk.
            </p>
          </div>
          <button
            type="button"
            onClick={openThemeStudio}
            className="bg-burlap-card border border-[var(--hairline)] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink hover:border-[var(--ink)]"
          >
            OPEN PALETTE &amp; WEAVE STUDIO →
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {([
            ["standard", "STANDARD ACCOUNT DESK"],
            ["collector", "ORIGIN COLLECTOR DESK"],
            ["steward", "DOOR 06: THE STEWARD"],
            ["warehouse", "PARTNER DESK: WAREHOUSE"],
          ] as [ActiveSpecialistDesk, string][]).map(([id, label]) => {
            const on = activeDesk === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveDesk(id)}
                className="border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em]"
                style={{
                  borderColor: on ? accent : "var(--hairline)",
                  backgroundColor: on ? accent : undefined,
                  color: on ? "var(--parchment)" : "var(--ink)",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {PERSONA_DESKS.map((desk) => (
            <Link
              key={desk.id}
              to={desk.route}
              className="bg-burlap-card block border border-[var(--hairline)] p-2.5 transition-colors hover:border-[var(--ink)]"
            >
              <span className="block font-mono text-[9px] uppercase tracking-[0.12em]" style={{ color: desk.accent }}>
                {desk.doorCode}
              </span>
              <span className="mt-0.5 block font-display text-sm text-ink">{desk.shortLabel}</span>
              <span className="mt-0.5 block text-[11px] text-slate">{desk.audience}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <Btn accent={accent} solid onClick={() => void save()}>SAVE PROFILE</Btn>
      </div>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
    </Section>
  );
}

function ContactSection({ accent, account, reload }: { accent: string; account: Account; reload: () => void }) {
  const [f, setF] = useState({ phone: account.phone ?? "", show_phone: account.show_phone, timezone: account.timezone, default_currency: account.default_currency });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["Asia/Ho_Chi_Minh", "UTC"];
  const save = async () => {
    setErr(null);
    const { error } = await supabase.from("accounts").update({ phone: f.phone.trim() || null, show_phone: f.show_phone && !!f.phone.trim(), timezone: f.timezone, default_currency: f.default_currency.toUpperCase() }).eq("user_id", account.user_id);
    if (error) return setErr(/phone/.test(error.message) ? "PHONE: DIGITS, SPACES, + ( ) - ONLY" : errText(error).toUpperCase());
    setMsg(f.show_phone ? "SAVED — YOUR PHONE SHOWS ON YOUR PUBLIC PAGE" : "SAVED — YOUR PHONE STAYS PRIVATE");
    reload();
  };
  return (
    <Section title="CONTACT & PHONE" note="Your phone links POS tickets and loyalty to you and appears on invoices you send. It is private unless you choose to show it.">
      <div className="grid gap-3 sm:grid-cols-2">
        <Lbl label="PHONE"><In value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+84 912 345 678" autoComplete="tel" inputMode="tel" /></Lbl>
        <label className="mt-5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          <input type="checkbox" checked={f.show_phone} onChange={(e) => setF({ ...f, show_phone: e.target.checked })} /> SHOW ON MY PUBLIC PAGE
        </label>
        <Lbl label="TIMEZONE">
          <Sel value={f.timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })}>{zones.map((z) => <option key={z} value={z}>{z}</option>)}</Sel>
        </Lbl>
        <Lbl label="DEFAULT CURRENCY FOR NEW PRODUCTS">
          <Sel value={f.default_currency} onChange={(e) => setF({ ...f, default_currency: e.target.value })}>{["USD", "VND", "EUR", "GBP", "BRL", "COP", "CNY", "JPY", "AUD"].map((c) => <option key={c} value={c}>{c}</option>)}</Sel>
        </Lbl>
      </div>
      <div className="mt-3"><Btn accent={accent} solid onClick={() => void save()}>SAVE</Btn></div>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
    </Section>
  );
}

function WebsiteSection({ accent, profile, reload }: { accent: string; profile: Profile | null; reload: () => void }) {
  const [f, setF] = useState({ website: profile?.website ?? "", instagram: profile?.instagram ?? "", facebook: profile?.facebook ?? "", tiktok: profile?.tiktok ?? "", whatsapp: profile?.whatsapp ?? "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!profile) return <Section title="WEBSITE & LINKS"><p className="text-sm text-slate">Your public profile isn't set up yet.</p></Section>;
  const save = async () => {
    setErr(null);
    let website = f.website.trim();
    if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
    const { error } = await supabase.from("profiles").update({ website: website || null, instagram: f.instagram.trim() || null, facebook: f.facebook.trim() || null, tiktok: f.tiktok.trim() || null, whatsapp: f.whatsapp.trim() || null }).eq("id", profile.id);
    if (error) return setErr(/website/.test(error.message) ? "WEBSITE MUST BE A WEB ADDRESS (https://…)" : errText(error).toUpperCase());
    setMsg("LINKS SAVED — THEY SHOW ON YOUR PUBLIC PAGE");
    reload();
  };
  const widget = `${SUPABASE_URL}/functions/v1/review-widget?profile=${profile.id}`;
  const page = `${location.origin}/p/${slugify(profile.display_name)}`;
  const snippets: [string, string][] = [
    ["YOUR AUCTUM PAGE (PRODUCTS, REVIEWS, LOTS)", page],
    ["REVIEW WIDGET — SCRIPT", `<script src="${widget}&format=js" async></script>`],
    ["REVIEW WIDGET — IFRAME", `<iframe src="${widget}" title="Reviews" width="420" height="360" style="border:0"></iframe>`],
    ["BUTTON TO YOUR AUCTUM SHOP", `<a href="${page}" target="_blank" rel="noopener">Order on AUCTUM</a>`],
  ];
  return (
    <Section title="WEBSITE & LINKS" note="Link your own website and social accounts, and put AUCTUM on your website: a reviews widget and a link to your AUCTUM shop.">
      <div className="grid gap-3 sm:grid-cols-2">
        <Lbl label="WEBSITE"><In value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} placeholder="https://yourfarm.vn" inputMode="url" /></Lbl>
        <Lbl label="INSTAGRAM"><In value={f.instagram} onChange={(e) => setF({ ...f, instagram: e.target.value })} placeholder="@handle" /></Lbl>
        <Lbl label="FACEBOOK"><In value={f.facebook} onChange={(e) => setF({ ...f, facebook: e.target.value })} placeholder="page name or link" /></Lbl>
        <Lbl label="TIKTOK"><In value={f.tiktok} onChange={(e) => setF({ ...f, tiktok: e.target.value })} placeholder="@handle" /></Lbl>
        <Lbl label="WHATSAPP / ZALO"><In value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} placeholder="+84…" /></Lbl>
      </div>
      <div className="mt-3"><Btn accent={accent} solid onClick={() => void save()}>SAVE LINKS</Btn></div>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
      <div className="mt-5 space-y-2">
        <Cap>ADD AUCTUM TO YOUR WEBSITE</Cap>
        {snippets.map(([k, v]) => (
          <div key={k}>
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{k}</p>
            <div className="flex items-center gap-2">
              <code tabIndex={0} className="flex-1 overflow-x-auto whitespace-nowrap border border-[var(--hairline)] px-2 py-1 font-mono text-[11px] text-ink">{v}</code>
              <button type="button" className="font-mono text-[10px] uppercase underline" style={{ color: accent }} onClick={() => void navigator.clipboard.writeText(v)}>COPY</button>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function AffiliateSection({ accent }: { accent: string }) {
  const [links, setLinks] = useState<AffiliateLink[] | null>(null);
  const [settings, setSettings] = useState<AffiliateSettings>(DEFAULT_AFFILIATE_SETTINGS);
  const [programs, setPrograms] = useState<AffiliateProgram[]>([]);
  const [f, setF] = useState({ label: "", url: "", program: "", disclosure: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [m, p] = await Promise.all([supabase.rpc("affiliate_mine"), supabase.from("affiliate_programs").select("*").order("sort")]);
    if (m.error) return setErr("AFFILIATE LINKS AREN'T ON THIS PROJECT YET");
    setLinks((m.data?.links as AffiliateLink[]) ?? []);
    if (m.data?.settings) setSettings(m.data.settings as AffiliateSettings);
    if (!p.error) setPrograms(p.data as AffiliateProgram[]);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const add = async () => {
    setErr(null);
    setMsg(null);
    if (!affiliateUrlOk(f.url)) return setErr("LINK MUST BE A FULL https:// ADDRESS");
    const { error } = await supabase.rpc("affiliate_link_save", { p_id: null, p_label: f.label, p_url: f.url.trim(), p_program: f.program || null, p_disclosure: f.disclosure || null, p_public: true });
    if (error) return setErr(errText(error).toUpperCase());
    setF({ label: "", url: "", program: "", disclosure: "" });
    setMsg("LINK ADDED — IT SHOWS ON YOUR PUBLIC PAGE WITH ITS DISCLOSURE");
    void load();
  };
  const update = async (l: AffiliateLink, pub: boolean) => {
    const { error } = await supabase.rpc("affiliate_link_save", { p_id: l.id, p_label: l.label, p_url: l.url, p_program: l.program_id, p_disclosure: l.disclosure, p_public: pub });
    if (error) setErr(errText(error).toUpperCase());
    void load();
  };
  const remove = async (id: string) => {
    const { error } = await supabase.rpc("affiliate_link_delete", { p_id: id });
    if (error) setErr(errText(error).toUpperCase());
    void load();
  };
  return (
    <Section title="AFFILIATE LINKS" note="Your own links into third-party programs (Amazon Associates, Kit, Shopify…). They show on your public page with a disclosure. AUCTUM never changes or tags them. Find programs in Funnel → Partner Directory.">
      {links === null ? <p className="text-sm text-slate">Loading…</p> : (
        <>
          <Table head={["LINK", "CLICKS", "VISIBLE", ""]} empty="NO AFFILIATE LINKS YET." rows={links.map((l) => [
            <span key="l"><span className="text-ink">{l.label}</span><br /><span className="break-all font-mono text-[10px] text-slate">{l.url}</span>{l.status === "hidden" && <span className="block text-xs text-oxblood">Hidden by AUCTUM{l.hidden_reason ? `: ${l.hidden_reason}` : ""}</span>}</span>,
            String(l.clicks),
            <button key="v" type="button" className="font-mono text-[10px] uppercase underline" style={{ color: accent }} onClick={() => void update(l, !l.public)}>{l.public ? "PUBLIC" : "PRIVATE"}</button>,
            <button key="d" type="button" className="font-mono text-[10px] uppercase underline text-slate" onClick={() => void remove(l.id)}>REMOVE</button>,
          ])} />
          {canAddLink(links.length, settings) ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Lbl label="LABEL"><In value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="My grinder pick" /></Lbl>
              <Lbl label="LINK"><In value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://amzn.to/…" inputMode="url" /></Lbl>
              <Lbl label="PROGRAM (OPTIONAL)">
                <Sel value={f.program} onChange={(e) => setF({ ...f, program: e.target.value })}>
                  <option value="">Other / not listed</option>
                  {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Sel>
              </Lbl>
              <Lbl label="DISCLOSURE"><In value={f.disclosure} onChange={(e) => setF({ ...f, disclosure: e.target.value })} placeholder={settings.default_disclosure} /></Lbl>
              <div><Btn accent={accent} solid disabled={f.label.trim().length < 2 || !f.url} onClick={() => void add()}>ADD LINK</Btn></div>
            </div>
          ) : <p className="mt-3 text-sm text-slate">You've reached the limit of {settings.max_links_per_user} links.</p>}
        </>
      )}
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
    </Section>
  );
}

function EmailSection({ accent, account, reload }: { accent: string; account: Account; reload: () => void }) {
  const [notify, setNotify] = useState(account.notify_email);
  const [reply, setReply] = useState(account.reply_to_email ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null);
    const r1 = await supabase.rpc("set_notify_email", { p_on: notify });
    const r2 = await supabase.from("accounts").update({ reply_to_email: reply.trim() || null }).eq("user_id", account.user_id);
    if (r1.error || r2.error) return setErr(/reply_to/.test(r2.error?.message ?? "") ? "REPLY-TO MUST BE AN EMAIL ADDRESS" : errText(r1.error ?? r2.error).toUpperCase());
    setMsg("EMAIL SETTINGS SAVED");
    reload();
  };
  return (
    <Section title="EMAIL & NOTIFICATIONS" note="Customer emails (order updates, invoices, quotes, campaigns) are sent as “your business via AUCTUM”. Replies go to your reply-to address.">
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Email me my notifications too (orders, leads, comments, task reminders) — they always show in AUCTUM
      </label>
      <div className="mt-3 max-w-md"><Lbl label="REPLY-TO FOR CUSTOMER EMAILS"><In type="email" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="orders@yourfarm.vn" /></Lbl></div>
      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SENDER NAME: {(account.business_name || account.display_name).toUpperCase()} VIA AUCTUM · CAMPAIGNS: CUSTOMER FEED / BUYERS CRM</p>
      <div className="mt-3"><Btn accent={accent} solid onClick={() => void save()}>SAVE</Btn></div>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
    </Section>
  );
}

function PaidSection({ accent, account, reload }: { accent: string; account: Account; reload: () => void }) {
  const [text, setText] = useState(account.invoice_payment_instructions);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null);
    const { error } = await supabase.from("accounts").update({ invoice_payment_instructions: text.trim() }).eq("user_id", account.user_id);
    if (error) return setErr(errText(error).toUpperCase());
    setMsg("SAVED — PRINTED ON EVERY NEW INVOICE AND IN THE INVOICE EMAIL");
    reload();
  };
  return (
    <Section title="GETTING PAID" note="Buyers pay you by invoice — bank transfer, cash or mobile money, which you mark paid in Orders & Invoices — or by card once you connect Stripe below.">
      <Lbl label="PAYMENT INSTRUCTIONS ON YOUR INVOICES">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={1000} placeholder={"Bank: Vietcombank · Account name: … · Account no.: …\nMoMo: 09…\nPlease quote the invoice number."} className="bg-burlap-input w-full border border-[var(--hairline)] p-2 text-sm text-ink" />
      </Lbl>
      <div className="mt-3"><Btn accent={accent} solid onClick={() => void save()}>SAVE</Btn></div>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
      <div className="mt-5 border-t border-[var(--hairline)] pt-3">
        <Cap>CARD PAYMENTS (STRIPE)</Cap>
        <div className="mt-2"><ConnectCard accent={accent} /></div>
      </div>
    </Section>
  );
}

function PlanSection({ accent }: { accent: string }) {
  const { entitlements } = useAuth();
  const sub = entitlements.subscription;
  return (
    <Section title="PLAN & BILLING">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-[0.1em]">
        <dt className="text-slate">PLAN</dt>
        <dd className="text-ink">{sub?.plan_code ? `${planByCode(sub.plan_code)?.name ?? sub.plan_code} · ${sub.status}` : entitlements.persona === "farmer" || entitlements.persona === "consumer" ? "FREE FOREVER" : entitlements.persona === "patron" ? "BY APPROVAL, NO PLAN" : "NO PLAN YET"}</dd>
        {sub?.current_period_end && (
          <>
            <dt className="text-slate">{sub.cancel_at_period_end ? "ENDS" : "RENEWS"}</dt>
            <dd className="text-ink">{sub.current_period_end.slice(0, 10)}</dd>
          </>
        )}
        <dt className="text-slate">FEATURES</dt>
        <dd className="text-ink">{entitlements.features.size}</dd>
      </dl>
      <Link to="/account" className="mt-3 inline-block border px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em]" style={{ borderColor: accent, color: accent }}>CHANGE PLAN OR MANAGE BILLING →</Link>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">CARDS, INVOICES AND CANCELLATION ARE HANDLED IN STRIPE'S CUSTOMER PORTAL</p>
    </Section>
  );
}

/* ---------------------------------------------------------------- POS */

interface PosLink { id: string; provider: string; label: string; token_last4: string; last_used_at: string | null; sales_imported: number; revoked_at: string | null; created_at: string }

function PosSection({ accent }: { accent: string }) {
  const { can } = useAuth();
  const [links, setLinks] = useState<PosLink[]>([]);
  const [provider, setProvider] = useState("square");
  const [label, setLabel] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from("pos_links").select("*").order("created_at", { ascending: false });
    setLinks((data as PosLink[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const endpoint = `${SUPABASE_URL}/functions/v1/pos-ingest`;
  const create = async () => {
    setErr(null);
    const { data, error } = await supabase.rpc("create_pos_link", { p_provider: provider, p_label: label });
    if (error) return setErr(errText(error).toUpperCase());
    setFresh((data as { token: string }).token);
    setLabel("");
    void load();
  };
  const revoke = async (id: string) => {
    await supabase.rpc("revoke_pos_link", { p_link: id });
    void load();
  };
  const example = `curl -X POST ${endpoint} \\\n  -H "Authorization: Bearer ${fresh ?? "<your link token>"}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"sales":[{"external_id":"sale-1001-1","sku":"ESP-014","qty":2,"unit_price":3.5,"sold_at":"2026-10-22T08:15:00Z"}]}'`;
  if (!can("tool:pos-integration")) {
    return <Section title="POS LINKING" note="Bring sales from your till (Square, Toast, Clover, Lightspeed, Sapo, KiotViet…) into Menu Engineering, margins and loyalty."><p className="text-sm text-slate">POS linking is part of Shop Pro. AUCTUM's own register is in POS Integration.</p></Section>;
  }
  return (
    <Section title="POS LINKING" note="Send sales from your till into AUCTUM so Menu Engineering, margins and loyalty see them. Each link has its own token; matching is by SKU or barcode, and resending the same sale never double-counts.">
      <div className="grid gap-2 sm:grid-cols-[160px_1fr_auto]">
        <Sel value={provider} onChange={(e) => setProvider(e.target.value)} aria-label="POS provider">
          {["square", "toast", "clover", "lightspeed", "sapo", "kiotviet", "other"].map((p) => <option key={p} value={p}>{p.toUpperCase()}</option>)}
        </Sel>
        <In value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label, e.g. Front counter" aria-label="Link label" />
        <Btn accent={accent} solid onClick={() => void create()}>CREATE LINK</Btn>
      </div>
      {fresh && (
        <div className="mt-3 border p-3" style={{ borderColor: accent }}>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: accent }}>YOUR LINK TOKEN — SHOWN ONCE. PASTE IT INTO YOUR POS'S WEBHOOK / INTEGRATION SETTINGS NOW.</p>
          <code className="mt-1 block break-all font-mono text-[12px] text-ink">{fresh}</code>
          <button type="button" className="mt-1 font-mono text-[10px] uppercase underline" onClick={() => void navigator.clipboard.writeText(fresh)}>COPY TOKEN</button>
        </div>
      )}
      <Err msg={err} />
      <div className="mt-4">
        <Table
          head={["POS", "LABEL", "TOKEN", "LAST SALE", "IMPORTED", ""]}
          rows={links.map((l) => [l.provider.toUpperCase(), l.label || "—", `…${l.token_last4}`, l.last_used_at ? fmtDate(l.last_used_at) : "NEVER", l.sales_imported,
            l.revoked_at ? "REVOKED" : <button key="r" type="button" className="font-mono text-[10px] uppercase underline text-oxblood" onClick={() => void revoke(l.id)}>REVOKE</button>])}
          empty="NO LINKS YET."
        />
      </div>
      <div className="mt-4">
        <Cap>ENDPOINT FOR YOUR POS OR INTEGRATOR</Cap>
        <pre tabIndex={0} className="bg-fabric-deep mt-1 overflow-x-auto border border-[var(--hairline)] p-3 font-mono text-[11px] leading-relaxed text-ink">{example}</pre>
        <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">UP TO 500 SALES PER REQUEST · QTY IS A WHOLE NUMBER · SKU OR BARCODE MUST MATCH A MENU ITEM · REPLY LISTS ANY SKIPPED LINES</p>
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- Copartner */

function CopartnerSection({ accent }: { accent: string }) {
  const [usage, setUsage] = useState<{ day: string; requests: number; input_tokens: number; output_tokens: number }[]>([]);
  useEffect(() => {
    void supabase.from("copartner_usage").select("day,requests,input_tokens,output_tokens").order("day", { ascending: false }).limit(14).then(({ data }) => setUsage((data as typeof usage) ?? []));
  }, []);
  const today = usage.find((u) => u.day === new Date().toISOString().slice(0, 10));
  return (
    <Section title="COPARTNER (AI)" note="Your expert guide on every page: coffee from seed to cup, and every AUCTUM tool — it can set things up for you after you confirm each change. Open it from the COPARTNER button at the bottom right.">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-[0.1em]">
        <dt className="text-slate">TODAY</dt>
        <dd className="text-ink">{today?.requests ?? 0} REQUESTS (RESETS 00:00 UTC)</dd>
        <dt className="text-slate">LAST 14 DAYS</dt>
        <dd className="text-ink">{usage.reduce((a, u) => a + u.requests, 0)} REQUESTS</dd>
      </dl>
      <p className="mt-3 text-sm text-slate">Conversations stay in this browser. It answers in your language. When the main AI is unavailable, a backup model answers and says so.</p>
      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em]" style={{ color: accent }}>THE AI KEYS ARE SET BY THE PLATFORM ADMIN (PLATFORM KEYS) — MEMBERS NEVER NEED THEIR OWN</p>
    </Section>
  );
}

/* ---------------------------------------------------------------- security */

function SecuritySection({ accent }: { accent: string }) {
  const { user, signOut } = useAuth();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!user) return null;
  const changeEmail = async () => {
    setErr(null);
    setMsg(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setErr("ENTER A VALID EMAIL");
    const { error } = await supabase.auth.updateUser({ email: email.trim() });
    if (error) return setErr(error.message.toUpperCase());
    setMsg("CHECK BOTH INBOXES — THE CHANGE COMPLETES WHEN YOU CONFIRM THE LINKS");
    setEmail("");
  };
  const changePw = async () => {
    setErr(null);
    setMsg(null);
    if (pw.next.length < 10) return setErr("NEW PASSWORD: AT LEAST 10 CHARACTERS");
    if (pw.next !== pw.again) return setErr("THE NEW PASSWORDS DON'T MATCH");
    // confirm the current password before changing it
    const check = await supabase.auth.signInWithPassword({ email: user.email ?? "", password: pw.current });
    if (check.error) return setErr("YOUR CURRENT PASSWORD IS NOT RIGHT");
    const { error } = await supabase.auth.updateUser({ password: pw.next });
    if (error) return setErr(error.message.toUpperCase());
    setPw({ current: "", next: "", again: "" });
    setMsg("PASSWORD CHANGED");
  };
  const otherSessions = async () => {
    const { error } = await supabase.auth.signOut({ scope: "others" });
    setMsg(error ? null : "SIGNED OUT OF EVERY OTHER DEVICE");
    if (error) setErr(error.message.toUpperCase());
  };
  const exportData = async () => {
    const tables = ["accounts", "products", "sales_orders", "invoices", "crm_contacts", "crm_tasks", "crm_quotes", "subscribers", "campaigns", "automations", "farm_logs", "harvest_logs", "certificates", "notifications", "space_posts"];
    const out: Record<string, unknown> = { exported_at: new Date().toISOString(), email: user.email };
    for (const t of tables) {
      const { data } = await supabase.from(t).select("*").limit(5000);
      out[t] = data ?? [];
    }
    downloadText(`auctum-my-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(out, null, 2), "application/json");
  };
  return (
    <Section title="SECURITY" note={`Signed in as ${user.email}.`}>
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <Cap>CHANGE PASSWORD</Cap>
          <div className="mt-2 space-y-2">
            <In type="password" autoComplete="current-password" placeholder="Current password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} aria-label="Current password" />
            <In type="password" autoComplete="new-password" placeholder="New password (10+ characters)" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} aria-label="New password" />
            <In type="password" autoComplete="new-password" placeholder="New password again" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} aria-label="Repeat new password" />
            <Btn accent={accent} solid onClick={() => void changePw()}>CHANGE PASSWORD</Btn>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <Cap>CHANGE EMAIL</Cap>
            <div className="mt-2 flex gap-2">
              <In type="email" autoComplete="email" placeholder="new@email.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="New email" />
              <Btn accent={accent} onClick={() => void changeEmail()}>SEND LINK</Btn>
            </div>
          </div>
          <div>
            <Cap>SESSIONS</Cap>
            <div className="mt-2 flex flex-wrap gap-2">
              <Btn accent={accent} onClick={() => void otherSessions()}>SIGN OUT OTHER DEVICES</Btn>
              <Btn accent="var(--slate)" onClick={() => void signOut()}>SIGN OUT HERE</Btn>
            </div>
          </div>
          <div>
            <Cap>YOUR DATA</Cap>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Btn accent={accent} onClick={() => void exportData()}>DOWNLOAD MY DATA (JSON)</Btn>
              <span className="text-xs text-slate">To close your account, email AUCTUM from this address.</span>
            </div>
          </div>
        </div>
      </div>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
    </Section>
  );
}

/* ---------------------------------------------------------------- platform keys */

type KeyStatus = Record<string, { set: boolean; last4: string | null; updated: string | null }>;
const KEY_GROUPS: { title: string; note: string; keys: { name: string; label: string; secret: boolean; options?: string[]; placeholder?: string }[] }[] = [
  {
    title: "GEMINI AI (OVERALL AI CONNECTOR)",
    note: "One Google AI Studio key powers the Copartner chatbot and every Biz AI tool (Procurement Advisor, Market Intelligence, AI Menu Copy, Customer Insights, and tool assist tabs) automatically whenever Claude or K-Dense is not configured.",
    keys: [
      { name: "GEMINI_API_KEY", label: "Gemini API key", secret: true, placeholder: "AIza…" },
      { name: "GEMINI_MODEL", label: "Gemini model (optional)", secret: false, placeholder: "gemini-2.5-flash" },
    ],
  },
  {
    title: "COPARTNER (CLAUDE / BACKUP AI)",
    note: "Optional primary Claude key for the Copartner. If unset, Gemini AI above answers automatically.",
    keys: [
      { name: "ANTHROPIC_API_KEY", label: "Anthropic API key", secret: true, placeholder: "sk-ant-…" },
      { name: "COPARTNER_DAILY_LIMIT", label: "Requests per member per day", secret: false, placeholder: "150" },
      { name: "FALLBACK_AI_PROVIDER", label: "Backup provider", secret: false, options: ["", "gemini", "groq", "openrouter"] },
      { name: "FALLBACK_AI_API_KEY", label: "Backup API key", secret: true },
      { name: "FALLBACK_AI_MODEL", label: "Backup model (optional)", secret: false, placeholder: "provider default" },
    ],
  },
  {
    title: "K-DENSE AI (BIZ TOOLS)",
    note: "Optional dedicated K-Dense BYOK AG-UI endpoint. When unset, Biz AI tools automatically use Gemini AI (or Anthropic / Backup AI) above.",
    keys: [
      { name: "KDENSE_AGUI_ENDPOINT", label: "AG-UI SSE endpoint URL", secret: false, placeholder: "https://…/agui" },
      { name: "KDENSE_API_KEY", label: "K-Dense API key", secret: true },
    ],
  },
  {
    title: "MASTERNEX MCP (NADE & AUDIT)",
    note: "Optional MASTERNEX MCP server for NADE-2.0 anomaly detection and audit verification. When unset, tools use the built-in local z-score detector.",
    keys: [
      { name: "MASTERNEX_MCP_ENDPOINT", label: "MCP endpoint URL", secret: false, placeholder: "https://…/mcp" },
      { name: "MASTERNEX_API_KEY", label: "MASTERNEX API key", secret: true },
    ],
  },
  {
    title: "TRACES-NT (EUDR B2G)",
    note: "Server-side EUDR Due Diligence Statement relay (avoids browser CORS). Defaults to the EU TRACES-NT acceptance sandbox when unset.",
    keys: [
      { name: "TRACES_NT_ENDPOINT", label: "TRACES-NT DDS endpoint URL", secret: false, placeholder: "EU sandbox default" },
      { name: "TRACES_NT_API_KEY", label: "TRACES-NT API key", secret: true },
    ],
  },
  {
    title: "EMAIL",
    note: "Opt-ins, campaigns, order updates, invoices and notifications. Verify your sending domain (SPF/DKIM) with the provider first. Until a provider is set, emails wait in the queue.",
    keys: [
      { name: "EMAIL_PROVIDER", label: "Provider", secret: false, options: ["", "resend", "postmark"] },
      { name: "RESEND_API_KEY", label: "Resend API key", secret: true, placeholder: "re_…" },
      { name: "POSTMARK_SERVER_TOKEN", label: "Postmark server token", secret: true },
      { name: "EMAIL_FROM", label: "From address", secret: false, placeholder: "hello@yourdomain.com" },
    ],
  },
  {
    title: "STRIPE (SUBSCRIPTIONS)",
    note: "",
    keys: [
      { name: "STRIPE_SECRET_KEY", label: "Stripe secret key", secret: true, placeholder: "sk_live_… or sk_test_…" },
      { name: "STRIPE_WEBHOOK_SECRET", label: "Webhook signing secret", secret: true, placeholder: "whsec_…" },
    ],
  },
  {
    title: "STRIPE CONNECT (CARD PAYMENTS TO SELLERS)",
    note: "Buyers pay roasters and shops by card; each seller connects their own Stripe account (direct charges — the seller is merchant of record). Turn on Connect in Stripe, add a Connect webhook endpoint for payments-webhook (events: payment_intent.succeeded / processing / payment_failed, charge.refunded, charge.dispute.created / closed, account.updated, payout.paid / failed). Empty fee fields use the defaults shown. Keep PAYMENTS_ENABLED false until the $1 live rehearsal passes.",
    keys: [
      { name: "STRIPE_PUBLISHABLE_KEY", label: "Publishable key", secret: false, placeholder: "pk_live_… or pk_test_…" },
      { name: "STRIPE_CONNECT_WEBHOOK_SECRET", label: "Connect webhook signing secret", secret: true, placeholder: "whsec_…" },
      { name: "PAYMENTS_ENABLED", label: "Card payments on", secret: false, options: ["", "true", "false"] },
      { name: "MARKETPLACE_TAKE_PCT", label: "Marketplace take % (new sellers)", secret: false, placeholder: "2.0" },
      { name: "FOUNDING_TAKE_PCT", label: "Founding take %", secret: false, placeholder: "1.25" },
      { name: "FOUNDING_WINDOW_OPEN", label: "Founding window open", secret: false, options: ["", "true", "false"] },
      { name: "PAYMENTS_PLATFORM_MARGIN_BPS", label: "Platform margin (basis points)", secret: false, placeholder: "0 — founder decision" },
      { name: "PAYMENTS_PROCESSING_FEE_PCT", label: "Processing % shown to buyers", secret: false, placeholder: "2.9" },
      { name: "PAYMENTS_PROCESSING_FEE_FLAT_CENTS", label: "Processing flat ¢ shown to buyers", secret: false, placeholder: "30" },
    ],
  },
  {
    title: "GOOGLE (REVIEW SYNC)",
    note: "An OAuth web client with the Business Profile API enabled (Google must approve business.manage). The web build also needs VITE_GOOGLE_CLIENT_ID.",
    keys: [
      { name: "GOOGLE_CLIENT_ID", label: "OAuth client id", secret: false },
      { name: "GOOGLE_CLIENT_SECRET", label: "OAuth client secret", secret: true },
    ],
  },
  {
    title: "CLOUDFLARE STREAM (VIDEO AND LIVE)",
    note: "Uploaded videos and live broadcasts in Spaces. Subscribe to Stream in your Cloudflare account, then create an API token with the Stream: Edit permission. The account id is on the dashboard's overview page.",
    keys: [
      { name: "CLOUDFLARE_ACCOUNT_ID", label: "Account id", secret: false },
      { name: "CLOUDFLARE_STREAM_TOKEN", label: "API token (Stream: Edit)", secret: true },
    ],
  },
  {
    title: "SATELLITE IMAGERY (SENTINEL HUB)",
    note: "Powers the satellite crop view in Field Intelligence (vegetation reading from Sentinel-2, free Copernicus imagery). Create an account at Sentinel Hub / the Copernicus Data Space Ecosystem, then an OAuth client under Account Settings.",
    keys: [
      { name: "SENTINEL_HUB_CLIENT_ID", label: "OAuth client id", secret: false },
      { name: "SENTINEL_HUB_CLIENT_SECRET", label: "OAuth client secret", secret: true },
    ],
  },
  {
    title: "DEFORESTATION SCREEN (GLOBAL FOREST WATCH)",
    note: "Gives Risk Reviewers (Admin → Deforestation risk review) two independent forest-loss datasets to read before they record a plot's check — never written automatically. Free API key at globalforestwatch.org (My GFW account → Developer settings).",
    keys: [{ name: "GFW_API_KEY", label: "API key", secret: true }],
  },
  {
    title: "SITE",
    note: "The public address of the app (used for checkout returns and links in widgets).",
    keys: [{ name: "SITE_URL", label: "Site URL", secret: false, placeholder: "https://auctum.app" }],
  },
];

function PlatformSection({ accent }: { accent: string }) {
  const [status, setStatus] = useState<KeyStatus | null>(null);
  const [live, setLive] = useState<{ keys: Record<string, string | null>; services: Record<string, string> } | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [health, setHealth] = useState<{ calls: number; errors: number; byProvider: Record<string, number>; medianFirstTextMs: number | null; medianTotalMs: number | null; inputTokens: number; cacheReadTokens: number; outputTokens: number; lastError: string | null } | null>(null);
  const load = useCallback(async () => {
    void supabase.rpc("copartner_health").then(({ data }) => setHealth(data as typeof health));
    const { data, error } = await supabase.rpc("admin_integration_status");
    if (error) return setErr(errText(error).toUpperCase());
    setStatus(data as KeyStatus);
    // what the server functions actually use right now (function secret or these settings)
    const r = await supabase.functions.invoke("platform-check", { method: "GET" });
    if (!r.error) setLive(r.data as typeof live);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const save = async (name: string, value: string) => {
    setErr(null);
    setMsg(null);
    const { error } = await supabase.rpc("admin_set_integration_key", { p_name: name, p_value: value });
    if (error) return setErr(errText(error).toUpperCase());
    setVals({ ...vals, [name]: "" });
    setMsg(value ? `${name} SAVED — IN USE WITHIN A MINUTE` : `${name} CLEARED`);
    void load();
  };
  const hook = `${SUPABASE_URL}/functions/v1/stripe-webhook`;
  return (
    <Section title="PLATFORM KEYS — ADMINS ONLY" note="Saved encrypted in Supabase Vault and read only by AUCTUM's server functions. Values are never shown again — only whether each is set. A secret set with `supabase secrets set` takes precedence.">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">LIVE SERVICE STATUS</span>
        <Btn accent={accent} onClick={() => { setMsg("TESTING CONNECTIONS…"); void load().then(() => setMsg("CONNECTION STATUS REFRESHED")); }}>
          TEST CONNECTIONS
        </Btn>
      </div>
      {live && (
        <div className="mb-5 grid gap-2 sm:grid-cols-4">
          {Object.entries(live.services).map(([k, v]) => (
            <div key={k} className="border border-[var(--hairline)] p-2">
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{k.replace(/_/g, " ")}</p>
              <p className="font-mono text-[11px] font-semibold uppercase" style={{ color: v.startsWith("ready") ? "var(--status-verified)" : v === "off" ? "var(--slate)" : "var(--status-review)" }}>{v}</p>
            </div>
          ))}
        </div>
      )}
      {health && health.calls > 0 && (
        <div className="mb-5 border border-[var(--hairline)] p-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">COPARTNER — LAST 7 DAYS</p>
          <p className="mt-1 font-mono text-[11px] text-ink">
            {health.calls} CALLS · {Object.entries(health.byProvider).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(" · ")} · {health.errors} ERRORS
            {health.medianFirstTextMs ? ` · FIRST WORDS ${(health.medianFirstTextMs / 1000).toFixed(1)} S` : ""}{health.medianTotalMs ? ` · FULL ANSWER ${(health.medianTotalMs / 1000).toFixed(1)} S` : ""}
          </p>
          <p className="font-mono text-[10px] text-slate">TOKENS IN {health.inputTokens.toLocaleString()} · FROM CACHE {health.cacheReadTokens.toLocaleString()} · OUT {health.outputTokens.toLocaleString()}</p>
          {health.lastError && <p className="mt-1 font-mono text-[10px] text-oxblood">LAST ERROR: {health.lastError}</p>}
        </div>
      )}
      {KEY_GROUPS.map((g) => (
        <div key={g.title} className="mb-6 border-t border-[var(--hairline)] pt-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">{g.title}</p>
          {g.note && <p className="mt-1 text-sm text-slate">{g.note}</p>}
          {g.title === "STRIPE (SUBSCRIPTIONS)" && (
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink">
              <li>
                In Stripe, create a monthly price for each paid plan with price metadata <code>plan_code</code> — the amount must equal the catalog or checkout refuses it:{" "}
                {PLANS.filter((p) => p.amount_cents > 0).map((p) => `${p.name} ${fmtPlanPrice(p)} (${p.code})`).join(" · ")}. Shop prices are per location (checkout quantity).
              </li>
              <li>Add a webhook endpoint <code className="break-all">{hook}</code> with events checkout.session.completed, customer.subscription.created / updated / deleted, price.created / updated; paste its signing secret below.</li>
              <li>Turn on the Customer Portal (plan switching and cancellation).</li>
              <li>Paste the secret key below. Test with test-mode keys first.</li>
            </ol>
          )}
          {g.title.startsWith("GOOGLE") && <p className="mt-1 font-mono text-[10px] text-slate">REDIRECT URI: {location.origin}/app/biz</p>}
          {g.title.startsWith("STRIPE CONNECT") && <p className="mt-1 break-all font-mono text-[10px] text-slate">CONNECT WEBHOOK URL: {SUPABASE_URL}/functions/v1/payments-webhook</p>}
          <div className="mt-2 space-y-2">
            {g.keys.map((k) => {
              const st = status?.[k.name];
              return (
                <div key={k.name} className="grid items-center gap-2 sm:grid-cols-[220px_1fr_auto_auto]">
                  <span className="text-sm text-ink">
                    {k.label}
                    <span className="block font-mono text-[9px] uppercase tracking-[0.1em]" style={{ color: st?.set ? "var(--status-verified)" : "var(--slate)" }}>
                      {st?.set ? `SET${st.last4 ? ` · ${k.secret ? "…" : ""}${st.last4}` : ""}${st.updated ? ` · ${fmtDate(st.updated)}` : ""}` : "NOT SET HERE"}
                      {live?.keys[k.name] === "function secret" ? " · IN USE: FUNCTION SECRET (WINS)" : live?.keys[k.name] === "settings" ? " · IN USE" : ""}
                    </span>
                  </span>
                  {k.options ? (
                    <Sel value={vals[k.name] ?? ""} onChange={(e) => setVals({ ...vals, [k.name]: e.target.value })} aria-label={k.label}>
                      {k.options.map((o) => <option key={o} value={o}>{o ? o.toUpperCase() : "— choose —"}</option>)}
                    </Sel>
                  ) : (
                    <In type={k.secret ? "password" : "text"} autoComplete="off" spellCheck={false} placeholder={k.placeholder ?? ""} value={vals[k.name] ?? ""} onChange={(e) => setVals({ ...vals, [k.name]: e.target.value })} aria-label={k.label} />
                  )}
                  <Btn accent={accent} disabled={!(vals[k.name] ?? "").trim()} onClick={() => void save(k.name, (vals[k.name] ?? "").trim())}>SAVE</Btn>
                  {st?.set ? <button type="button" className="font-mono text-[10px] uppercase underline text-slate" onClick={() => void save(k.name, "")}>CLEAR</button> : <span />}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
    </Section>
  );
}

/* ---------------------------------------------------------------- page */

export default function Settings() {
  const [tier, setTier] = usePersona();
  const accent = TIER_COLOR[tier];
  const { user, loading, entitlements } = useAuth();
  const [params, setParams] = useSearchParams();
  const { account, profile, load } = useAccount();
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (user) void supabase.rpc("is_platform_admin").then(({ data }) => setAdmin(data === true));
  }, [user]);
  const business = isBusinessPersona(entitlements.persona);
  const partner = useIsPartner();
  const cupper = entitlements.plans.includes("cupper_pro");
  const sections = SECTIONS.filter(([id]) =>
    (id !== "platform" || admin) &&
    (id !== "pos" || entitlements.persona === "shop") &&
    (id !== "paid" || business || cupper || partner));
  // ?section= is canonical; ?tab= is accepted so older links (and the guides) open the right section
  const wanted = params.get("section") ?? params.get("tab");
  const current = sections.find(([id]) => id === wanted)?.[0] ?? "profile";
  const open = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("section", id);
    next.delete("tab");
    setParams(next, { replace: true });
  };

  return (
    <AppSurface folio="10" section="SETTINGS" pillar="biz" tier={tier} onTier={setTier}>
      <p className="kicker" style={{ color: accent }}>SETTINGS</p>
      <hr className="rule mt-4" />
      <h1 className="statement mt-8 text-[40px] leading-tight text-ink">Your account, your way.</h1>
      {loading ? (
        <p className="mt-6 font-mono text-xs uppercase tracking-[0.18em] text-slate">OPENING…</p>
      ) : !user ? (
        <div className="mt-6 space-y-6">
          <p className="text-sm text-slate"><Link to="/account?next=%2Fapp%2Fsettings" className="underline">Sign in</Link> to manage your account settings. Browser display preferences below take effect immediately.</p>
          <div className="max-w-3xl">
            <Section title="CANVAS & FABRIC TEXTURE" note="Adjust the woven coffee-sack linen opacity across pages, modals, and drawers to balance readability with the tactile AUCTUM aesthetic.">
              <FabricTextureControl accent={accent} />
            </Section>
          </div>
        </div>
      ) : !account ? (
        <div className="mt-6 space-y-6">
          <p className="text-sm text-slate">Loading your account…</p>
          <div className="max-w-3xl">
            <Section title="CANVAS & FABRIC TEXTURE" note="Adjust the woven coffee-sack linen opacity across pages, modals, and drawers to balance readability with the tactile AUCTUM aesthetic.">
              <FabricTextureControl accent={accent} />
            </Section>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[220px_1fr]">
          <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto lg:flex-col">
            {sections.map(([id, label]) => (
              <button key={id} type="button" onClick={() => open(id)} aria-current={current === id}
                className="whitespace-nowrap border-l-2 px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.14em]"
                style={{ borderColor: current === id ? accent : "transparent", color: current === id ? accent : "var(--slate)" }}>
                {label}
              </button>
            ))}
          </nav>
          <div className="min-w-0">
            {current === "profile" && <ProfileSection key={account.user_id + (profile?.id ?? "")} accent={accent} account={account} profile={profile} reload={() => void load()} />}
            {current === "appearance" && (
              <div className="space-y-6">
                <Section title="CANVAS & FABRIC TEXTURE" note="Adjust the woven coffee-sack linen opacity across pages, modals, and drawers to balance readability with the tactile AUCTUM aesthetic.">
                  <FabricTextureControl accent={accent} />
                </Section>
                <Section title="PUBLIC PROFILE APPEARANCE" note="Your cover, storefront background and loop video on your public profile.">
                  <AppearanceSettings key={profile?.id ?? "none"} accent={accent} persona={account.persona_tier} raw={profile?.appearance} handle={profile ? slugify(profile.display_name) : null} reload={() => void load()} />
                </Section>
              </div>
            )}
            {current === "contact" && <ContactSection accent={accent} account={account} reload={() => void load()} />}
            {current === "website" && <WebsiteSection key={profile?.id} accent={accent} profile={profile} reload={() => void load()} />}
            {current === "affiliate" && <AffiliateSection accent={accent} />}
            {current === "map" && <Section title="MAP LOCATION" note="Where you appear on the member map (Market → Map), and how precisely."><MapSettings accent={accent} profileId={account.profile_id} persona={account.persona_tier} /></Section>}
            {current === "email" && <EmailSection accent={accent} account={account} reload={() => void load()} />}
            {current === "paid" && <PaidSection accent={accent} account={account} reload={() => void load()} />}
            {current === "plan" && <PlanSection accent={accent} />}
            {current === "pos" && <PosSection accent={accent} />}
            {current === "copartner" && <CopartnerSection accent={accent} />}
            {current === "security" && (
              <>
                <SecuritySection accent={accent} />
                <DataPrivacySection accent={accent} />
              </>
            )}
            {current === "platform" && admin && <PlatformSection accent={accent} />}
          </div>
        </div>
      )}
    </AppSurface>
  );
}
