/**
 * LEARN · authoring + cohorts (frappe/lms)
 *
 *  LessonAuthoring  QC managers edit a lesson in a locale; each save is a
 *                   new content version (other locales carried forward and
 *                   marked outdated). A material change also bumps the course
 *                   version, which re-certifies holders at the nightly scan.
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
  const lessons = catalog.flatMap((c) => c.modules.flatMap((m) => m.lessons.map((l) => ({ id: l.id, label: `${c.track} · ${m.code} · ${l.title}` }))));
  const [lesson, setLesson] = useState("");
  const [locale, setLocale] = useState<LocaleCode>("en");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [meta, setMeta] = useState<{ contentVersion: number; status: string } | null>(null);
  const [material, setMaterial] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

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

  const save = async () => {
    setErr(null);
    const { data, error } = await supabase.rpc("edu_author_lesson", { p_lesson: lesson, p_locale: locale, p_title: title, p_body_md: body, p_material: material });
    if (error) return setErr(errText(error));
    const d = data as { contentVersion: number; courseVersion: number; material: boolean };
    setMsg(`SAVED AS LESSON v${d.contentVersion}${d.material ? ` · COURSE NOW v${d.courseVersion} — HOLDERS RE-CERTIFY AT THE NIGHTLY SCAN` : ""}`);
    setMaterial(false);
    void load();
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
        </>
      )}
      <Receipt msg={msg} accent={accent} />
      <Err msg={err} />
      <Cap className="mt-3">MARKDOWN ONLY — HTML IS REFUSED BY THE DATABASE. PATTERN: FRAPPE LMS COURSE BUILDER (AGPL, REIMPLEMENTED)</Cap>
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
