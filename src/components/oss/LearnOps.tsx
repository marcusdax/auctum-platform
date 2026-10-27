/**
 * LEARN · offline packs + certificates
 *
 *  OfflinePacks (learningequality/kolibri): download a track as a content
 *    pack into the Cache API; the service worker serves the app shell offline;
 *    lessons read from the pack when the network is gone.
 *  Channels (learningequality/kolibri): a co-op curates an ordered set of
 *    tracks with an announcement and shares one link (/app/learn?channel=).
 *  Certificates (frappe/lms): when the server issues a credential (graded
 *    server-side, src/lib/education) the database issues the certificate,
 *    bound to the account and its certificate name; its SHA-256 hash is a
 *    leaf in the transparency log; anyone verifies a certificate by hash
 *    (verify_certificate), only the holder lists their own.
 */
import { useCallback, useEffect, useState } from "react";
import { useTable, insertRow } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { SEED_CERTIFICATES, type Certificate } from "@/lib/oss-seeds";
import { canonicalJson, toHex } from "@/lib/merkle";
import { cacheMedia, listPacks, removePack, savePack, useOnline } from "@/lib/offline";
import { downloadText } from "@/lib/zip";
import { myChannels, saveChannel, storedLocale, type Channel, type ViewCourse } from "@/lib/education/api";
import { useAuth } from "@/lib/auth";
import { Btn, Cap, Err, In, ModeNote, Receipt, Table, fmtDate } from "@/components/oss/kit";

const NAME_KEY = "auctum:learner-name";

export function learnerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) || "AUCTUM learner";
  } catch {
    return "AUCTUM learner";
  }
}

async function sha256Hex(s: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
}

export function certBody(c: Pick<Certificate, "holder_label" | "course_id" | "course_title" | "score_pct" | "issued_at">) {
  return canonicalJson({ holder: c.holder_label, course_id: c.course_id, course: c.course_title, score_pct: c.score_pct, issued_at: c.issued_at, issuer: "Auctum Learn" });
}

/** Demo/offline only: signed-in accounts get their certificate from the database with the credential. */
export async function issueCertificate(input: { courseId: string; courseTitle: string; scorePct: number }): Promise<Certificate | null> {
  const { data: s } = await supabase.auth.getSession();
  if (s.session) return null;
  const base = { holder_label: learnerName(), course_id: input.courseId, course_title: input.courseTitle, score_pct: input.scorePct, issued_at: new Date().toISOString() };
  const cert_hash = await sha256Hex(certBody(base));
  const r = await insertRow<Certificate>("certificates", { ...base, cert_hash });
  return r.row;
}

/** Track-key → set of lesson ids cached for offline. */
export function useCachedTracks() {
  const [cached, setCached] = useState<Set<string>>(new Set());
  const refresh = useCallback(async () => setCached(new Set(await listPacks())), []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { cached, refresh };
}

export function OfflinePacks({ tracks, accent }: { tracks: ViewCourse[]; accent: string }) {
  const { cached, refresh } = useCachedTracks();
  const online = useOnline();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sw, setSw] = useState<"active" | "none" | "unsupported">("none");

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      setSw("unsupported");
      return;
    }
    void navigator.serviceWorker.getRegistration().then((r) => setSw(r?.active ? "active" : "none"));
  }, []);

  const lessonCount = (t: ViewCourse) => t.modules.reduce((n, m) => n + m.lessons.length, 0);
  const save = async (t: ViewCourse) => {
    setErr(null);
    setMsg(null);
    const ok = await savePack(`track-${t.track}`, { ...t, saved_at: new Date().toISOString() });
    // lesson audio and images (Kolibri content channels carry media, not just text)
    const urls = t.modules.flatMap((m) => m.lessons).flatMap((l) => (l.media ?? []).filter((x) => x.url && x.kind !== "tts").map((x) => x.url!));
    const media = await cacheMedia(urls);
    await refresh();
    if (ok) setMsg(`TRACK ${t.track} SAVED FOR OFFLINE — ${lessonCount(t)} LESSONS${urls.length ? ` · ${media.cached}/${urls.length} MEDIA FILES (${Math.round(media.bytes / 1024)} KB)` : ""}${media.failed ? ` · ${media.failed} MEDIA FAILED — RETRY ON BETTER SIGNAL` : ""}`);
    else setErr("THIS BROWSER BLOCKS OFFLINE STORAGE (PRIVATE MODE?) — LESSONS NEED A CONNECTION.");
  };

  const remove = async (t: ViewCourse) => {
    await removePack(`track-${t.track}`);
    await refresh();
    setMsg(`TRACK ${t.track} REMOVED FROM THIS DEVICE`);
  };

  return (
    <section className="border border-[var(--hairline)] p-4" aria-label="Offline lesson packs">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="kicker" style={{ color: accent }}>
          OFFLINE PACKS
        </p>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: online ? "var(--status-verified)" : "var(--status-review)" }}>
          {online ? "ONLINE" : "OFFLINE — LESSONS SERVED FROM THIS DEVICE"} · SHELL {sw === "active" ? "CACHED" : sw === "unsupported" ? "UNSUPPORTED" : "CACHES AFTER FIRST LOAD"}
        </span>
      </div>
      <ul className="mt-3 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {tracks.map((t) => {
          const has = cached.has(`track-${t.track}`);
          return (
            <li key={t.track} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="font-mono text-[11px] text-ink">
                TRACK {t.track} · {t.title} · {lessonCount(t)} LESSONS
              </span>
              {has ? (
                <span className="flex items-center gap-2">
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em]" style={{ color: "var(--status-verified)" }}>
                    ON DEVICE ✓
                  </span>
                  <Btn accent="var(--oxblood)" onClick={() => void remove(t)}>
                    REMOVE
                  </Btn>
                </span>
              ) : (
                <Btn accent={accent} onClick={() => void save(t)} disabled={!online}>
                  SAVE FOR OFFLINE
                </Btn>
              )}
            </li>
          );
        })}
      </ul>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
      <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">CONTENT PACKS KEEP WORKING OFFLINE ONCE DOWNLOADED</p>
    </section>
  );
}

/** Co-op content channels — curate tracks, write an announcement, share a link. */
export function Channels({ tracks, accent }: { tracks: ViewCourse[]; accent: string }) {
  const { user } = useAuth();
  const [mine, setMine] = useState<Channel[]>([]);
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [pick, setPick] = useState<string[]>([]);
  const [published, setPublished] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const refresh = useCallback(() => void myChannels().then(setMine), []);
  useEffect(() => {
    if (user) refresh();
  }, [user, refresh]);
  if (!user) return <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SIGN IN TO CURATE A CHANNEL FOR YOUR CO-OP OR CAFE STAFF.</p>;

  const toggle = (id: string) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const edit = (c: Channel) => {
    setSlug(c.slug);
    setName(c.name);
    setText(c.announcement_md);
    setPick(c.course_ids);
    setPublished(c.published);
  };
  const link = (s: string) => `${location.origin}/app/learn?channel=${s}`;
  const save = async () => {
    setErr(null);
    const r = await saveChannel({ slug: slug.trim().toLowerCase(), name, announcement: text, locale: storedLocale() ?? "vi", courseIds: pick, published });
    if (r.error) return setErr(r.error);
    setMsg(`CHANNEL SAVED — SHARE ${link(r.channel!.slug)}`);
    refresh();
  };

  return (
    <div>
      <Cap>NEW OR EDIT CHANNEL</Cap>
      <div className="mt-2 grid gap-2 md:grid-cols-2">
        <In value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="link name, e.g. ea-tam-coop" aria-label="Channel link name" />
        <In value={name} onChange={(e) => setName(e.target.value)} placeholder="Channel title" aria-label="Channel title" />
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Announcement (markdown, no HTML) — e.g. harvest starts 1 Nov; finish Track D before weigh day." className="mt-2 w-full border border-[var(--hairline)] bg-transparent p-2 font-mono text-xs" aria-label="Announcement" />
      <div className="mt-2 flex flex-wrap gap-2">
        {tracks.map((t) => {
          const n = pick.indexOf(t.id);
          return (
            <button key={t.id} type="button" onClick={() => toggle(t.id)} className="border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ borderColor: n >= 0 ? accent : "var(--hairline)", color: n >= 0 ? "var(--ink)" : "var(--slate)" }}>
              {n >= 0 ? `${n + 1}. ` : ""}TRACK {t.track} · {t.title}
            </button>
          );
        })}
      </div>
      <label className="mt-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
        <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> PUBLISHED (ANYONE WITH THE LINK)
      </label>
      <div className="mt-2">
        <Btn accent={accent} solid disabled={!pick.length || slug.trim().length < 3 || name.trim().length < 3} onClick={() => void save()}>
          SAVE CHANNEL
        </Btn>
      </div>
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
      {mine.length > 0 && (
        <div className="mt-4">
          <Table
            head={["CHANNEL", "TRACKS", "STATE", "LINK", ""]}
            rows={mine.map((c) => [
              c.name,
              c.course_ids.map((id) => tracks.find((t) => t.id === id)?.track ?? "?").join(" → "),
              c.published ? "PUBLISHED" : "DRAFT",
              <a key="l" href={link(c.slug)} className="underline">?channel={c.slug}</a>,
              <button key="e" type="button" onClick={() => edit(c)} className="font-mono text-[10px] uppercase underline">EDIT</button>,
            ])}
          />
        </div>
      )}
    </div>
  );
}

function certificateHtml(c: Certificate): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] ?? ch);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM.COFFEE certificate — ${esc(c.course_title)}</title>
<style>body{margin:0;background:#F1F2EA;color:#17231D;font-family:Georgia,serif}main{max-width:720px;margin:48px auto;border:1px solid rgba(23,35,29,.3);padding:48px}
.k{font:600 11px/1.4 "IBM Plex Mono",monospace;letter-spacing:.16em;color:#8C2F22;text-transform:uppercase}h1{font-size:40px;margin:16px 0 8px}p{font-size:18px}
.m{font:11px/1.6 "IBM Plex Mono",monospace;word-break:break-all;color:#5B6A5F}</style></head><body><main>
<p class="k">AUCTUM.COFFEE · LEARN — CERTIFICATE OF COMPLETION</p><h1>${esc(c.holder_label)}</h1>
<p>completed <strong>${esc(c.course_title)}</strong>; final graded score <strong>${c.score_pct}%</strong>, graded by the AUCTUM server against the policy pass mark.</p>
<p class="m">ISSUED ${esc(c.issued_at)}<br>CERTIFICATE HASH (SHA-256) ${esc(c.cert_hash)}<br>VERIFY: recompute SHA-256 over the canonical JSON of holder, course_id, course, score_pct, issued_at, issuer — or paste the hash into AUCTUM Learn → Certificates → Verify.</p>
</main></body></html>`;
}

export function Certificates({ accent }: { accent: string }) {
  const certs = useTable<Certificate>("certificates", SEED_CERTIFICATES, { column: "issued_at" });
  const { user } = useAuth();
  const server = certs.mode === "LIVE" && !!user;
  const [name, setName] = useState(learnerName());
  const [check, setCheck] = useState("");
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (!server || !user) return;
    void supabase.from("accounts").select("certificate_name,display_name").eq("user_id", user.id).maybeSingle().then(({ data }) => {
      const a = data as { certificate_name: string | null; display_name: string } | null;
      if (a) setName(a.certificate_name || a.display_name);
    });
  }, [server, user]);

  const saveName = (v: string) => {
    setName(v);
    try {
      localStorage.setItem(NAME_KEY, v.trim() || "AUCTUM learner");
    } catch {
      /* ignore */
    }
  };
  const saveServerName = async () => {
    const { data } = await supabase.rpc("set_certificate_name", { p_name: name });
    if (data) setVerdict({ ok: true, text: `NEW CERTIFICATES WILL READ “${String(data).toUpperCase()}”` });
  };

  const verify = async () => {
    const h = check.trim().toLowerCase();
    if (certs.mode === "LIVE") {
      const { data } = await supabase.rpc("verify_certificate", { p_hash: h });
      const v = data as { found: boolean; holder?: string; course?: string; scorePct?: number; issuedAt?: string; recomputed?: string; credentialState?: string; currentVersion?: boolean } | null;
      if (!v?.found) return setVerdict({ ok: false, text: "NO CERTIFICATE WITH THIS HASH IN THE LEDGER." });
      if (v.recomputed !== h) return setVerdict({ ok: false, text: "HASH MISMATCH — THE STORED RECORD WAS ALTERED AFTER ISSUE." });
      return setVerdict({
        ok: v.credentialState === "active" || v.credentialState === "sample",
        text: `VALID — ${v.holder?.toUpperCase()} · ${v.course?.toUpperCase()} · ${v.scorePct}% · ${fmtDate(v.issuedAt)} · CREDENTIAL ${v.credentialState?.toUpperCase()}${v.currentVersion === false ? " · EARNED ON SUPERSEDED CONTENT" : ""}`,
      });
    }
    const c = certs.rows.find((x) => x.cert_hash === h);
    if (!c) return setVerdict({ ok: false, text: "NO CERTIFICATE WITH THIS HASH IN THE LEDGER." });
    const recomputed = await sha256Hex(certBody(c));
    setVerdict(
      recomputed === c.cert_hash
        ? { ok: true, text: `VALID — ${c.holder_label.toUpperCase()} · ${c.course_title.toUpperCase()} · ${c.score_pct}% · ${fmtDate(c.issued_at)}` }
        : { ok: false, text: "HASH MISMATCH — THE STORED RECORD WAS ALTERED AFTER ISSUE." }
    );
  };

  return (
    <section className="border border-[var(--hairline)] p-4" aria-label="Certificates">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="kicker" style={{ color: accent }}>
          CERTIFICATES
        </p>
        <ModeNote mode={certs.mode} table="certificates" />
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">NAME PRINTED ON NEW CERTIFICATES</span>
          <In value={name} onChange={(e) => (server ? setName(e.target.value) : saveName(e.target.value))} className="mt-1" />
        </label>
        {server && <Btn accent={accent} onClick={() => void saveServerName()} disabled={name.trim().length < 2}>SAVE NAME</Btn>}
      </div>
      <div className="mt-3">
        <Table
          head={["COURSE", "HOLDER", "SCORE", "ISSUED", "HASH", ""]}
          rows={[...certs.rows]
            .sort((a, b) => b.issued_at.localeCompare(a.issued_at))
            .map((c) => [
              c.course_title,
              c.holder_label,
              `${c.score_pct}%`,
              fmtDate(c.issued_at),
              <span key="h" className="text-[10px]">{c.cert_hash.slice(0, 12)}…</span>,
              <Btn key="d" accent={accent} onClick={() => downloadText(`auctum-certificate-${c.cert_hash.slice(0, 8)}.html`, certificateHtml(c), "text/html")}>
                DOWNLOAD
              </Btn>,
            ])}
          empty="NONE YET — ONE IS RECORDED EACH TIME THE SERVER ISSUES YOU A CREDENTIAL."
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <In value={check} onChange={(e) => setCheck(e.target.value)} placeholder="Paste a certificate hash to verify" className="max-w-md" />
        <Btn accent={accent} onClick={() => void verify()} disabled={!check.trim()}>
          VERIFY
        </Btn>
      </div>
      {verdict && (
        <p className="mt-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: verdict.ok ? "var(--status-verified)" : "var(--status-flagged)" }}>
          {verdict.text}
        </p>
      )}
      <Cap className="mt-3">
        CERTIFICATES ARE RECORDED AS LEAVES IN THE TRANSPARENCY LOG — A RECORD, NOT A SCORE: EDUCATION NEVER FEEDS THE TRUST SCORE OR GATES A FLOOR PAYMENT · PATTERN: FRAPPE LMS CERTIFICATION (AGPL, REIMPLEMENTED)
      </Cap>
    </section>
  );
}
