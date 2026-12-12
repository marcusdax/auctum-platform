/**
 * LEARN · authoring + cohorts (frappe/lms)
 *
 *  LessonAuthoring  QC managers edit a lesson in a locale; each save is a
 *                   new content version (other locales carried forward and
 *                   marked outdated). A material change also bumps the course
 *                   version, which re-certifies holders at the nightly scan.
 *                   Media attachments upload to the lesson-media bucket and
 *                   register via edu_add_lesson_media — no version bump.
 *  Cohorts          a mentor opens a cohort on one track and shares a code;
 *                   learners join; the mentor sees progress and credential
 *                   state — never drift data.
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { LOCALES, type LocaleCode } from "@/lib/education/i18n";
import type { ViewCourse } from "@/lib/education/api";
import { Btn, Cap, Err, In, Receipt, Sel, Table, fmtDate } from "@/components/oss/kit";

const errText = (e: { message?: string } | null) => e?.message?.replace(/^.*?:\s*/, "") ?? "unreachable";

export function LessonAuthoring({ catalog, accent }: { catalog: ViewCourse[]; accent: string }) {
  const lessons = catalog.flatMap((c) => c.modules.flatMap((m) => m.lessons.map((l) => ({ id: l.id, label: `${c.track} · ${m.code} · ${l.title}`, track: c.track, media: l.media ?? [] }))));
  const [lesson, setLesson] = useState("");
  const [locale, setLocale] = useState<LocaleCode>("en");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [meta, setMeta] = useState<{ contentVersion: number; status: string } | null>(null);
  const [material, setMaterial] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [added, setAdded] = useState<{ kind: string; url: string; bytes: number; locale: string }[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    setMeta(null);
    if (!lesson) return;
    const { data, error } = await supabase.rpc("edu_lesson_source", { p_lesson: lesson, p_locale: locale });
    if (error) return setErr(errText(error));
    const d = data as { title: string; bodyMd: string; contentVersion: number; status: string } | null;
    setTitle(d?.title ?? "");
    setBody(d?.bodyMd ?? "");
    setMeta(d ? { contentVersion: d.contentVersion, status: d.status } : null);
  }, [lesson, locale]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    setAdded([]);
  }, [lesson]);

  const save = async () => {
    setErr(null);
    const { data, error } = await supabase.rpc("edu_author_lesson", { p_lesson: lesson, p_locale: locale, p_title: title, p_body_md: body, p_material: material });
    if (error) return setErr(errText(error));
    const d = data as { contentVersion: number; courseVersion: number; material: boolean };
    setMsg(`SAVED AS LESSON v${d.contentVersion}${d.material ? ` · COURSE NOW v${d.courseVersion} — HOLDERS RE-CERTIFY AT THE NIGHTLY SCAN` : ""}`);
    setMaterial(false);
    void load();
  };

  const selected = lessons.find((l) => l.id === lesson);
  const media = [...(selected?.media ?? []), ...added];

  const attach = async (f: File | undefined) => {
    if (!f || !lesson) return;
    setErr(null);
    const kind = f.type.startsWith("audio/") ? "audio" : f.type.startsWith("image/") ? "image" : null;
    if (!kind) return setErr("AUDIO OR IMAGE ONLY — MP3/OGG/WEBM, JPEG/PNG/WEBP (NO VIDEO)");
    if (f.size > 2 * 1024 * 1024) return setErr("UP TO 2 MB PER FILE (LESSON-MEDIA BUCKET LIMIT)");
    const total = media.reduce((s, m) => s + m.bytes, 0);
    if (selected?.track === "D" && total + f.size > 1572864) return setErr(`TRACK D LESSONS STAY UNDER 1.5 MB OF MEDIA (NOW ${total} BYTES) — FIELD PHONES, MOBILE DATA`);
    setBusy(true);
    const path = `${lesson}/${crypto.randomUUID()}.${(f.name.split(".").pop() ?? "bin").toLowerCase()}`;
    const up = await supabase.storage.from("lesson-media").upload(path, f, { contentType: f.type });
    if (up.error) {
      setBusy(false);
      return setErr(`UPLOAD FAILED — ${up.error.message.toUpperCase()}`);
    }
    const url = supabase.storage.from("lesson-media").getPublicUrl(path).data.publicUrl;
    const { data, error } = await supabase.rpc("edu_add_lesson_media", { p_lesson: lesson, p_kind: kind, p_url: url, p_bytes: f.size, p_locale: locale });
    setBusy(false);
    if (error) return setErr(errText(error));
    const d = data as { lesson: string; bytes: number };
    setAdded((a) => [...a, { kind, url, bytes: f.size, locale }]);
    setMsg(`MEDIA ATTACHED — LESSON NOW CARRIES ${Math.round(d.bytes / 1024)} KB OF MEDIA`);
  };

  return (
    <section className="mt-6 border border-[var(--hairline)] p-4 md:p-5" aria-label="Course authoring">
      <p className="kicker" style={{ color: accent }}>COURSE AUTHORING — QC MANAGERS</p>
      <div className="mt-3 grid gap-2 md:grid-cols-[1fr_160px]">
        <Sel value={lesson} onChange={(e) => setLesson(e.target.value)} aria-label="Lesson">
          <option value="">— choose a lesson —</option>
          {lessons.map((l) => (
            <option key={l.id} value={l.id}>{l.label}</option>
          ))}
        </Sel>
        <Sel value={locale} onChange={(e) => setLocale(e.target.value as LocaleCode)} aria-label="Locale">
          {LOCALES.map((l) => (
            <option key={l.code} value={l.code}>{l.label}</option>
          ))}
        </Sel>
      </div>
      {lesson && (
        <>
          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
            {meta ? `CURRENT v${meta.contentVersion} · ${meta.status.toUpperCase()}` : `NO ${locale.toUpperCase()} TEXT AT THE CURRENT VERSION${locale === "en" ? "" : " — EDIT ENGLISH FIRST, THEN TRANSLATE"}`}
          </p>
          <In value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Lesson title" className="mt-2" aria-label="Lesson title" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} className="mt-2 w-full border border-[var(--hairline)] bg-transparent p-2 font-mono text-xs leading-relaxed text-ink" aria-label="Lesson body (markdown)" />
          <label className="mt-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            <input type="checkbox" checked={material} onChange={(e) => setMaterial(e.target.checked)} />
            MATERIAL CHANGE — POLICY OR NUMBERS CHANGED (BUMPS THE COURSE VERSION; HOLDERS RE-CERTIFY)
          </label>
          <div className="mt-2">
            <Btn accent={accent} solid disabled={title.trim().length < 3 || body.trim().length < 20} onClick={() => void save()}>SAVE NEW VERSION</Btn>
          </div>
          <div className="mt-3 border-t border-[var(--hairline)] pt-3">
            <Cap>LESSON MEDIA — AUDIO / IMAGES ON THE PUBLIC LESSON-MEDIA BUCKET</Cap>
            {media.length > 0 && (
              <ul className="mt-1 space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                {media.map((m, i) => (
                  <li key={m.url ?? i}>
                    {m.kind.toUpperCase()} · {(m.locale ?? "—").toUpperCase()} · {Math.max(1, Math.round(m.bytes / 1024))} KB{m.url ? <> · <a href={m.url} target="_blank" rel="noreferrer" className="underline" style={{ color: accent }}>OPEN</a></> : null}
                  </li>
                ))}
              </ul>
            )}
            <input
              type="file"
              accept="audio/mpeg,audio/ogg,audio/webm,image/jpeg,image/png,image/webp"
              aria-label="Attach lesson media"
              disabled={busy}
              onChange={(e) => {
                void attach(e.target.files?.[0]);
                e.target.value = "";
              }}
              className="mt-2 block w-full font-mono text-[10px] uppercase tracking-[0.12em] text-slate file:mr-2 file:border file:border-[var(--hairline)] file:bg-transparent file:px-2 file:py-1 file:font-mono file:text-[10px] file:uppercase file:tracking-[0.12em] file:text-ink"
            />
            <Cap className="mt-1">ATTACHING MEDIA DOES NOT BUMP THE LESSON VERSION. TRACK D: AT MOST 1.5 MB OF MEDIA PER LESSON.</Cap>
          </div>
        </>
      )}
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
      <Cap className="mt-3">MARKDOWN ONLY — HTML IS REFUSED BY THE DATABASE.</Cap>
    </section>
  );
}

interface Cohort { id: string; name: string; course_id: string; starts_on: string; ends_on: string | null; join_code: string; mentor_id: string }
interface Progress { cohort: string; lessons: number; assessments: number; members: { name: string; joinedAt: string; lessonsDone: number; assessmentsPassed: number; credential: string | null; lastActive: string | null }[] }

export function Cohorts({ tracks, accent }: { tracks: ViewCourse[]; accent: string }) {
  const { user } = useAuth();
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [prog, setProg] = useState<Progress | null>(null);
  const [nf, setNf] = useState({ name: "", course: "", ends: "" });
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("edu_cohorts").select("id,name,course_id,starts_on,ends_on,join_code,mentor_id").order("created_at", { ascending: false });
    setCohorts((data as Cohort[]) ?? []);
  }, []);
  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  useEffect(() => {
    if (!open) return setProg(null);
    void supabase.rpc("edu_cohort_progress", { p_cohort: open }).then(({ data, error }) => (error ? setErr(errText(error)) : setProg(data as Progress)));
  }, [open]);
  if (!user) return null;

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const { data, error } = await supabase.from("edu_cohorts").insert({ name: nf.name.trim(), course_id: nf.course, ends_on: nf.ends || null }).select("join_code").single();
    if (error) return setErr(errText(error));
    setMsg(`COHORT OPEN — SHARE CODE ${(data as { join_code: string }).join_code}`);
    setNf({ name: "", course: "", ends: "" });
    void load();
  };
  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const { data, error } = await supabase.rpc("edu_join_cohort", { p_code: code });
    if (error) return setErr(errText(error));
    setMsg(`JOINED ${(data as { name: string }).name.toUpperCase()}`);
    setCode("");
    void load();
  };
  const track = (id: string) => tracks.find((t) => t.id === id);
  const mentoring = cohorts.filter((c) => c.mentor_id === user.id);
  const joined = cohorts.filter((c) => c.mentor_id !== user.id);

  return (
    <section className="border border-[var(--hairline)] p-4" aria-label="Cohorts">
      <p className="kicker" style={{ color: accent }}>COHORTS — LEARN TOGETHER, WITH A MENTOR</p>
      <form onSubmit={join} className="mt-3 flex gap-2">
        <In value={code} onChange={(e) => setCode(e.target.value)} placeholder="Join code from your mentor" aria-label="Join code" className="max-w-[220px]" />
        <Btn type="submit" accent={accent} disabled={code.trim().length < 6}>JOIN</Btn>
      </form>
      {joined.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {joined.map((c) => (
            <li key={c.id} className="text-ink">{c.name} · <span className="font-mono text-[10px] uppercase text-slate">TRACK {track(c.course_id)?.track ?? "?"}{c.ends_on ? ` · ENDS ${fmtDate(c.ends_on)}` : ""}</span></li>
          ))}
        </ul>
      )}
      <form onSubmit={create} className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_150px_auto]">
        <In value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} placeholder="Cohort name — e.g. Ea Tam Nov intake" aria-label="Cohort name" />
        <Sel value={nf.course} onChange={(e) => setNf({ ...nf, course: e.target.value })} aria-label="Track">
          <option value="">— track —</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>TRACK {t.track} · {t.title}</option>
          ))}
        </Sel>
        <In type="date" value={nf.ends} onChange={(e) => setNf({ ...nf, ends: e.target.value })} aria-label="Ends on" />
        <Btn type="submit" accent={accent} disabled={nf.name.trim().length < 3 || !nf.course}>MENTOR A COHORT</Btn>
      </form>
      {mentoring.length > 0 && (
        <div className="mt-3">
          <Table
            head={["COHORT", "TRACK", "CODE", ""]}
            rows={mentoring.map((c) => [c.name, track(c.course_id)?.track ?? "?", <span key="c" className="font-mono">{c.join_code}</span>,
              <button key="p" type="button" className="font-mono text-[10px] uppercase underline" style={{ color: accent }} onClick={() => setOpen(open === c.id ? null : c.id)}>{open === c.id ? "HIDE" : "PROGRESS"}</button>])}
          />
        </div>
      )}
      {prog && (
        <div className="mt-3">
          <Cap>{prog.cohort.toUpperCase()} — {prog.members.length} LEARNERS · {prog.lessons} LESSONS · {prog.assessments} ASSESSMENTS</Cap>
          <Table
            head={["LEARNER", "LESSONS", "ASSESSMENTS", "CREDENTIAL", "LAST ACTIVE"]}
            rows={prog.members.map((m) => [m.name, `${m.lessonsDone}/${prog.lessons}`, `${m.assessmentsPassed}/${prog.assessments}`, (m.credential ?? "not yet").toUpperCase(), fmtDate(m.lastActive)])}
            empty="NO ONE HAS JOINED YET — SHARE THE CODE."
          />
          <Cap className="mt-1">PROGRESS ONLY. CALIBRATION DRIFT STAYS WITH THE LEARNER AND THE QC MANAGER.</Cap>
        </div>
      )}
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
    </section>
  );
}
