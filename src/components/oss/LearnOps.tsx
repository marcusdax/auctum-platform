/**
 * LEARN · offline packs + certificates
 *
 *  OfflinePacks (learningequality/kolibri): download a track as a content
 *    pack into the Cache API; the service worker serves the app shell offline;
 *    lessons read from the pack when the network is gone.
 *  Certificates (frappe/lms): when the server issues a credential (graded
 *    server-side, src/lib/education), a certificate whose SHA-256 hash is
 *    stored becomes a leaf in the transparency log; anyone can verify a
 *    certificate by its hash.
 */
import { useCallback, useEffect, useState } from "react";
import { useTable, insertRow } from "@/lib/store";
import { SEED_CERTIFICATES, type Certificate } from "@/lib/oss-seeds";
import { canonicalJson, toHex } from "@/lib/merkle";
import { listPacks, removePack, savePack, useOnline } from "@/lib/offline";
import { downloadText } from "@/lib/zip";
import type { ViewCourse } from "@/lib/education/api";
import { Btn, Cap, Err, In, ModeNote, Receipt, Table, fmtDate } from "@/components/oss/kit";

const NAME_KEY = "auctum:learner-name";

export function learnerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) || "Auctum learner";
  } catch {
    return "Auctum learner";
  }
}

async function sha256Hex(s: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
}

export function certBody(c: Pick<Certificate, "holder_label" | "course_id" | "course_title" | "score_pct" | "issued_at">) {
  return canonicalJson({ holder: c.holder_label, course_id: c.course_id, course: c.course_title, score_pct: c.score_pct, issued_at: c.issued_at, issuer: "Auctum Learn" });
}

/** Record a certificate for a credential the server has just issued. */
export async function issueCertificate(input: { courseId: string; courseTitle: string; scorePct: number }): Promise<Certificate | null> {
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
    await refresh();
    if (ok) setMsg(`TRACK ${t.track} SAVED FOR OFFLINE — ${lessonCount(t)} LESSONS`);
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
      <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">PATTERN — KOLIBRI CONTENT PACKS + OFFLINE SHELL (MIT)</p>
    </section>
  );
}

function certificateHtml(c: Certificate): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] ?? ch);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Auctum certificate — ${esc(c.course_title)}</title>
<style>body{margin:0;background:#F1F2EA;color:#17231D;font-family:Georgia,serif}main{max-width:720px;margin:48px auto;border:1px solid rgba(23,35,29,.3);padding:48px}
.k{font:600 11px/1.4 "IBM Plex Mono",monospace;letter-spacing:.16em;color:#8C2F22;text-transform:uppercase}h1{font-size:40px;margin:16px 0 8px}p{font-size:18px}
.m{font:11px/1.6 "IBM Plex Mono",monospace;word-break:break-all;color:#5B6A5F}</style></head><body><main>
<p class="k">AUCTUM LEARN — CERTIFICATE OF COMPLETION</p><h1>${esc(c.holder_label)}</h1>
<p>completed <strong>${esc(c.course_title)}</strong>; final graded score <strong>${c.score_pct}%</strong>, graded by the Auctum server against the policy pass mark.</p>
<p class="m">ISSUED ${esc(c.issued_at)}<br>CERTIFICATE HASH (SHA-256) ${esc(c.cert_hash)}<br>VERIFY: recompute SHA-256 over the canonical JSON of holder, course_id, course, score_pct, issued_at, issuer — or paste the hash into Auctum Learn → Certificates → Verify.</p>
</main></body></html>`;
}

export function Certificates({ accent }: { accent: string }) {
  const certs = useTable<Certificate>("certificates", SEED_CERTIFICATES, { column: "issued_at" });
  const [name, setName] = useState(learnerName());
  const [check, setCheck] = useState("");
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);

  const saveName = (v: string) => {
    setName(v);
    try {
      localStorage.setItem(NAME_KEY, v.trim() || "Auctum learner");
    } catch {
      /* ignore */
    }
  };

  const verify = async () => {
    const h = check.trim().toLowerCase();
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
          <In value={name} onChange={(e) => saveName(e.target.value)} className="mt-1" />
        </label>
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
