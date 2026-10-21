/**
 * FOLIO 09 — THE SCHOOL. `/app/learn`
 * Transcript & readiness surface: 8 credential chips, six tracks A–F,
 * the ≥80% quiz → certification loop with remedy states, and
 * Vietnamese-first / audio-primary / offline Track D.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { listPacks, speak } from "@/lib/offline";
import { Certificates, OfflinePacks, issueCertificate } from "@/components/oss/LearnOps";
import { useSearchParams } from "react-router-dom";
import AppSurface, { Drawer } from "@/components/primitives/chrome";
import {
  INITIAL_CREDENTIALS,
  MENTORS,
  TIER_COLOR,
  quizFor,
  useCurriculum,
  usePersona,
} from "@/components/primitives/data";
import type { Credential, Lesson, Track } from "@/components/primitives/data";
import WaxSeal from "@/components/WaxSeal";
import GhostButton from "@/components/GhostButton";
import { OssCreditForTool } from "@/components/oss/oss";
import {
  enrollCourse,
  readSessionJSON,
  resolveCourseId,
  writeSessionJSON,
} from "@/components/app/communityWrites";

const DOCTRINE =
  "PRODUCER_ONBOARDED IS ADVISORY AND NEVER GATES PAYMENT. NO CREDENTIAL MAY GATE A FLOOR PAYMENT. EDUCATION DOES NOT FEED THE TRUST SCORE.";

const TRACK_CREDENTIAL: Record<string, string> = {
  A: "CUPPER_TIER_2",
  B: "SAMPLE_CUSTODY",
  C: "EXCEPTION_ADJUDICATOR",
  D: "PRODUCER_ONBOARDED",
  E: "DOC_OPERATOR",
};

const INITIAL_DONE = ["A1", "A2", "A3", "A4", "B1", "B2", "C1", "D1"];

/* ---------------- Doctrine line — types in once, then rests ---------------- */

function DoctrineLine() {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= DOCTRINE.length) return;
    const t = setTimeout(() => setN((v) => v + 1), 16);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <p className="mt-4 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate">
      {DOCTRINE.slice(0, n)}
      {n < DOCTRINE.length && <span className="animate-caret-blink text-oxblood">▌</span>}
    </p>
  );
}

/* ---------------- Credential chip (S1) ---------------- */

const STATE_STYLE: Record<Credential["state"], { border: string; color: string; bg: string }> = {
  active: { border: "var(--status-verified)", color: "var(--status-verified)", bg: "rgb(47 125 70 / 0.06)" },
  expiring: { border: "var(--status-review)", color: "var(--status-review)", bg: "rgb(183 121 31 / 0.06)" },
  stale: { border: "var(--hairline)", color: "var(--slate)", bg: "transparent" },
  lapsed: { border: "var(--oxblood)", color: "var(--oxblood)", bg: "rgb(140 47 34 / 0.05)" },
};

function CredentialChip({ cred, index }: { cred: Credential; index: number }) {
  const [stamped, setStamped] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setStamped(true), index * 60);
    return () => clearTimeout(t);
  }, [index]);
  const s = STATE_STYLE[cred.state];
  return (
    <div
      title={`${cred.code} — ${cred.detail}`}
      className="border px-3 py-2 transition-all duration-300"
      style={{
        borderColor: s.border,
        backgroundColor: s.bg,
        opacity: stamped ? 1 : 0,
        transform: stamped ? "rotate(0deg) scale(1)" : "rotate(1deg) scale(0.96)",
        transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
      }}
    >
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em]" style={{ color: s.color }}>
        {cred.state === "active" && "✓ "}
        {cred.code}
      </p>
      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-slate">{cred.note}</p>
      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em]" style={{ color: s.color }}>
        {cred.detail}
      </p>
    </div>
  );
}

/* ---------------- Track block (S2) ---------------- */

function TrackBlock({
  track,
  doneIds,
  open,
  onToggle,
  onOpenLesson,
  onEnroll,
  index,
}: {
  track: Track;
  doneIds: Set<string>;
  open: boolean;
  onToggle: () => void;
  onOpenLesson: (t: Track, l: Lesson) => void;
  onEnroll: (t: Track, pct: number) => void;
  index: number;
}) {
  const done = track.lessons.filter((l) => doneIds.has(l.id)).length;
  const pct = Math.round((done / track.lessons.length) * 100);
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => setGrown(true), 60);
      return () => clearTimeout(t);
    }
  }, [open]);

  return (
    <section
      className="border border-[var(--hairline)] transition-all duration-500"
      style={{ transitionDelay: `${index * 100}ms` }}
    >
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full p-4 text-left md:p-5">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="font-mono text-xs tracking-[0.14em] text-slate">TRACK {track.key}</span>
          <span className="font-display text-2xl leading-tight text-ink">{track.title}</span>
          {track.optional && (
            <span className="border border-[var(--hairline)] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
              OPTIONAL
            </span>
          )}
          <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            {track.lessons.length} LESSONS · {track.assessment} · {track.credential}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEnroll(track, pct);
            }}
            className="border px-2 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] transition-colors hover:bg-[var(--parchment-deep)]"
            style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }}
          >
            ENROLL →
          </button>
          <span className="font-mono text-sm transition-transform duration-200" style={{ transform: open ? "rotate(90deg)" : "none" }}>
            →
          </span>
        </div>
        {track.fieldFirst && (
          <p className="mt-2 font-mono text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--c-farmer)" }}>
            VIETNAMESE-FIRST · AUDIO-PRIMARY · OFFLINE PRE-CACHE · CHEAP-ANDROID-FIRST
          </p>
        )}
        {track.fieldFirst && (
          <div onClick={(e) => e.stopPropagation()}>
            <OssCreditForTool toolSlug="learn-catalog" repos={["learningequality/kolibri"]} className="mt-2" />
          </div>
        )}
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 bg-[var(--parchment-deep)]">
            <div
              className="h-full bg-[var(--sage)] transition-all duration-700"
              style={{ width: grown || !open ? `${pct}%` : "0%", transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
            />
          </div>
          <span className="font-mono text-[11px] font-semibold text-ink">{pct}%</span>
        </div>
      </button>

      <div
        className="grid transition-[grid-template-rows] duration-[250ms] ease-out"
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <ul className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
            {track.lessons.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  onClick={() => onOpenLesson(track, l)}
                  className="group flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-[var(--parchment-deep)] md:px-5"
                >
                  <span className="w-8 shrink-0 font-mono text-xs tracking-[0.12em] text-slate">{l.index}</span>
                  <span className="min-w-0 flex-1 truncate font-display text-lg text-ink">{l.title}</span>
                  <span className="hidden font-mono text-[10px] uppercase tracking-[0.12em] text-slate sm:block">
                    {doneIds.has(l.id) ? "DONE ✓" : `${l.minutes} MIN`}
                    {l.audio ? " · AUDIO ✓" : ""}
                    {l.offline ? " · OFFLINE PACK" : ""}
                  </span>
                  <span className="font-mono text-sm transition-transform duration-200 group-hover:translate-x-1">→</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Lesson drawer (S3) ---------------- */

function WorkedReceiptExhibit() {
  return (
    <div className="border border-[var(--hairline)]">
      <header className="flex h-7 items-center justify-between bg-[var(--sage)] px-3">
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">
          TRUE PRICE RECEIPT — 1,000 LB @ 84 PTS
        </span>
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">AUCTUM</span>
      </header>
      <dl className="px-4 py-2">
        {[
          ["FLOOR — 1,000 LB × $3.00", "$3,000"],
          ["REVENUE SHARE — CUP 84 → 35%", "$420"],
          ["TOTAL", "$3,420 = $3.42/LB"],
        ].map(([k, v], i) => (
          <div
            key={k}
            className={`flex items-baseline justify-between gap-3 py-2 ${i < 2 ? "border-b border-dotted border-[var(--hairline)]" : ""}`}
          >
            <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate">{k}</dt>
            <dd className={`font-mono text-sm ${i === 2 ? "font-semibold text-ink" : "text-ink"}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <footer className="mx-3 mb-3 border border-[var(--oxblood)] px-3 py-1.5 text-center">
        <span className="font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-oxblood">
          SETTLED ≤15 BD · NEVER CLAWED BACK EXCEPT CONFIRMED FRAUD
        </span>
      </footer>
    </div>
  );
}

function Quiz({
  lesson,
  accent,
  onPass,
}: {
  lesson: Lesson;
  accent: string;
  onPass: (pct: number) => void;
}) {
  const questions = useMemo(() => quizFor(lesson), [lesson]);
  const [answers, setAnswers] = useState<(number | null)[]>(questions.map(() => null));
  const [result, setResult] = useState<number | null>(null);
  const [attempts, setAttempts] = useState(0);

  const submit = () => {
    const correct = questions.reduce((sum, q, i) => sum + (answers[i] === q.correct ? 1 : 0), 0);
    const pct = Math.round((correct / questions.length) * 100);
    setResult(pct);
    setAttempts((a) => a + 1);
    if (pct >= 80) onPass(pct);
  };

  const coolDown = attempts >= 3 && (result ?? 0) < 80;

  if (result !== null) {
    const passed = result >= 80;
    return (
      <div className="mt-6 flex flex-col items-center border border-[var(--hairline)] p-8 text-center">
        <div style={{ animation: "stampIn 0.35s cubic-bezier(0.22,1,0.36,1)" }}>
          <style>{`@keyframes stampIn { from { transform: scale(1.3) rotate(-4deg); opacity: 0; } to { transform: scale(1) rotate(0deg); opacity: 1; } }`}</style>
          <WaxSeal variant={passed ? "light" : "light"} size={72} spinning={passed} />
        </div>
        <p
          className="mt-4 font-mono text-lg font-semibold uppercase tracking-[0.14em]"
          style={{ color: passed ? "var(--status-verified)" : "var(--status-review)" }}
        >
          {passed ? `PASSED — ${result}%` : `NOT YET — ${result}%`}
        </p>
        {passed ? (
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            THE STAMP IS THE CELEBRATION — YOUR TRANSCRIPT IS UPDATED.
          </p>
        ) : (
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            REMEDY: REVIEW BLOCKS 2–3 → THEN RE-SIT. EVERY BLOCK STATES ITS REMEDY.
          </p>
        )}
        {coolDown && (
          <p className="mt-2 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-oxblood">
            3 ATTEMPTS — COOL-DOWN. REMEDY: REVIEW THE LESSON AND RETURN TOMORROW.
          </p>
        )}
        {!passed && !coolDown && (
          <div className="mt-5">
            <GhostButton
              accent={accent}
              onClick={() => {
                setResult(null);
                setAnswers(questions.map(() => null));
              }}
            >
              RE-SIT THE QUIZ
            </GhostButton>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mt-6 border border-[var(--hairline)] p-4 md:p-6">
      <p className="caption">QUIZ · PASS ≥80% · 3 ATTEMPTS BEFORE COOL-DOWN · ATTEMPT {attempts + 1}</p>
      <div className="mt-4 space-y-6">
        {questions.map((q, qi) => (
          <fieldset key={qi}>
            <legend className="font-display text-lg leading-snug text-ink">
              {qi + 1}. {q.q}
            </legend>
            <div className="mt-2 space-y-1">
              {q.answers.map((a, ai) => (
                <button
                  key={ai}
                  type="button"
                  onClick={() => setAnswers((prev) => prev.map((v, i) => (i === qi ? ai : v)))}
                  className="block w-full border px-3 py-2 text-left font-mono text-xs transition-colors"
                  style={{
                    borderColor: answers[qi] === ai ? accent : "var(--hairline)",
                    backgroundColor: answers[qi] === ai ? `color-mix(in srgb, ${accent} 8%, transparent)` : "transparent",
                    color: answers[qi] === ai ? "var(--ink)" : "var(--slate)",
                  }}
                >
                  {String.fromCharCode(65 + ai)} — {a}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <div className="mt-6">
        <GhostButton accent={accent} onClick={submit}>
          SUBMIT — PASS ≥80%
        </GhostButton>
      </div>
    </div>
  );
}

function LessonDrawerBody({
  lesson,
  accent,
  onPass,
}: {
  lesson: Lesson;
  accent: string;
  onPass: (l: Lesson, pct: number) => void;
}) {
  const [quizOpen, setQuizOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [voice, setVoice] = useState<string | null>(null);
  const [cached, setCached] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [playing]);

  /* the OFFLINE ✓ mark is only shown when the track pack is really on this device */
  useEffect(() => {
    void listPacks().then((keys) => setCached(keys.includes(`track-${lesson.index[0]}`)));
  }, [lesson.index]);

  useEffect(() => () => stopRef.current?.(), []);

  /* device text-to-speech — Vietnamese narration where written, English otherwise; works offline */
  const togglePlay = () => {
    if (playing) {
      stopRef.current?.();
      setPlaying(false);
      return;
    }
    const text = lesson.vi ?? `${lesson.title}. ${lesson.desc}`;
    const res = speak(text, lesson.vi ? "vi-VN" : "en-US", () => setPlaying(false));
    if (!res) {
      setVoice("THIS DEVICE HAS NO SPEECH ENGINE — READ THE TEXT BELOW");
      return;
    }
    stopRef.current = res.stop;
    setVoice(res.usedLang);
    setSeconds(0);
    setPlaying(true);
  };

  const timecode = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div>
      {/* audio-primary lessons lead with the play control */}
      {lesson.audio && (
        <div className="flex items-center gap-4 border border-[var(--hairline)] p-4">
          <button
            type="button"
            aria-label={playing ? "Stop audio" : "Play audio"}
            onClick={togglePlay}
            className="flex h-16 w-16 shrink-0 items-center justify-center border-[1.5px] transition-colors"
            style={{ borderColor: "var(--c-farmer)", color: "var(--c-farmer)" }}
          >
            {playing ? (
              <span className="font-mono text-lg">❚❚</span>
            ) : (
              <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
                <path d="M7 4.5v15l13-7.5Z" />
              </svg>
            )}
          </button>
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink">
              AUDIO — {lesson.vi ? "TIẾNG VIỆT" : "ENGLISH"} · {lesson.minutes} MIN ·{" "}
              {cached ? "SAVED FOR OFFLINE ✓" : "SAVE THE TRACK FOR OFFLINE BELOW"}
            </p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              {playing ? `PLAYING — ${timecode}${voice ? ` · ${voice}` : ""}` : voice ?? "DEVICE VOICE — PLAYS WITHOUT A CONNECTION"}
            </p>
            {lesson.vi && <p className="mt-2 text-sm leading-relaxed text-ink">{lesson.vi}</p>}
          </div>
        </div>
      )}

      {/* lesson blocks — Fraunces prose alternating with mono exhibits */}
      <div className="mt-6 space-y-6">
        <p className="font-display text-xl leading-relaxed text-ink">{lesson.desc}</p>
        <p className="text-base leading-relaxed text-slate">
          Written down means written down: this lesson is a ledger entry in your transcript. Read it, hear it, or
          cache it — then prove it at the quiz. The pass mark is 80%, and a miss always names its remedy.
        </p>
        {lesson.id === "D2" ? (
          <WorkedReceiptExhibit />
        ) : (
          <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)] p-4">
            <p className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate">
              EXHIBIT — {lesson.index} · IF YOU DID NOT WRITE IT DOWN, IT DID NOT HAPPEN · NUMBERS BEFORE ADJECTIVES
            </p>
          </div>
        )}
        <p className="text-base leading-relaxed text-slate">
          When you are ready, the quiz waits below. Three attempts before cool-down; the transcript keeps the highest
          stamp.
        </p>
      </div>

      {/* quiz entry */}
      {!quizOpen ? (
        <button
          type="button"
          onClick={() => setQuizOpen(true)}
          className="mt-8 flex w-full items-center justify-between border border-[var(--hairline)] p-4 text-left transition-colors hover:bg-[var(--parchment-deep)]"
        >
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink">
            QUIZ · PASS ≥80% · 3 ATTEMPTS BEFORE COOL-DOWN
          </span>
          <span className="font-mono text-sm" style={{ color: accent }}>
            BEGIN →
          </span>
        </button>
      ) : (
        <Quiz lesson={lesson} accent={accent} onPass={(pct) => onPass(lesson, pct)} />
      )}

      {/* persistent mini-bar while audio plays */}
      {playing && (
        <div className="fixed inset-x-0 bottom-14 z-[75] flex items-center justify-between border-t border-[var(--hairline)] bg-[var(--parchment)] px-4 py-2 md:bottom-0 md:left-[72px]">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
            ▶ {lesson.index} — TIẾNG VIỆT
          </span>
          <span className="font-mono text-[10px] tabular-nums text-slate">{timecode}</span>
          <button
            type="button"
            onClick={() => {
              stopRef.current?.();
              setPlaying(false);
            }}
            className="font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood"
          >
            STOP
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Mentorship rail (S4) ---------------- */

function MentorshipRail({ accent }: { accent: string }) {
  const [requested, setRequested] = useState<Set<string>>(new Set());
  return (
    <aside className="border border-[var(--hairline)] p-4 md:p-5 lg:sticky lg:top-16">
      <p className="kicker">MENTORSHIP</p>
      <ul className="mt-4 space-y-4">
        {MENTORS.map((m) => {
          const on = requested.has(m.name);
          return (
            <li key={m.name} className="flex items-center gap-3 border-b border-[var(--hairline)] pb-4 last:border-b-0">
              <WaxSeal variant="light" size={40} spinning={false} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg leading-tight text-ink">{m.name}</p>
                <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                  {m.credential} · {m.langs} · {m.slots} SLOT{m.slots === 1 ? "" : "S"}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setRequested((prev) => {
                    const next = new Set(prev);
                    if (next.has(m.name)) next.delete(m.name);
                    else next.add(m.name);
                    return next;
                  })
                }
                className="whitespace-nowrap border px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors"
                style={
                  on
                    ? { borderColor: "var(--status-verified)", color: "var(--status-verified)" }
                    : { borderColor: accent, color: accent }
                }
              >
                {on ? "REQUESTED ✓" : "REQUEST →"}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        MENTORS ARE CREDENTIALED — CUPPER_TIER_1 OR PANEL.
      </p>
    </aside>
  );
}

/* ================================================================== */
/* Main page                                                           */
/* ================================================================== */

export default function Learn() {
  const [tier, setTier] = usePersona();
  const accent = TIER_COLOR[tier];
  const [params] = useSearchParams();
  const tracks = useCurriculum();
  const [creds, setCreds] = useState<Credential[]>(INITIAL_CREDENTIALS);
  /* progress persists per session; enrollment rows land in Supabase */
  const [doneIds, setDoneIds] = useState<Set<string>>(
    () => new Set(readSessionJSON<string[]>("auctum:learn:done", INITIAL_DONE))
  );
  const [openTrack, setOpenTrack] = useState<string | null>("A");
  const [lesson, setLesson] = useState<{ track: Track; lesson: Lesson } | null>(null);
  const [ledgerNote, setLedgerNote] = useState<{ note: string; ok: boolean } | null>(null);
  /* bumps when a certificate is issued so the register re-reads its table */
  const [certTick, setCertTick] = useState(0);

  const firstLoginFarmer = tier === "farmer" && params.get("first") === "1";

  const persistDone = (next: Set<string>) => {
    setDoneIds(next);
    writeSessionJSON("auctum:learn:done", [...next]);
  };

  /* ENROLL — real row in `enrollments` (profile_id null allowed) */
  const handleEnroll = (t: Track, pct: number) => {
    void (async () => {
      const courseId = await resolveCourseId(t.lessons[0]?.id ?? `${t.key}1`);
      if (!courseId) {
        setLedgerNote({ note: "ENROLLED LOCALLY — CATALOG UNREACHABLE", ok: false });
        return;
      }
      const res = await enrollCourse({ profileId: null, courseId, progress: pct });
      setLedgerNote({
        note: res.ok
          ? `ENROLLED — TRACK ${t.key} · PROGRESS ${pct}% · WRITTEN TO THE LEDGER`
          : res.note,
        ok: res.ok,
      });
    })();
  };

  const handlePass = (l: Lesson, pct: number) => {
    persistDone(new Set(doneIds).add(l.id));
    const trackKey = l.id[0];
    const track = tracks.find((t) => t.key === trackKey);
    if (track && track.lessons[track.lessons.length - 1]?.id === l.id) {
      const code = TRACK_CREDENTIAL[trackKey];
      if (code) {
        const today = new Date().toISOString().slice(0, 10);
        setCreds((prev) =>
          prev.map((c) =>
            c.code === code ? { ...c, state: "active", detail: `ISSUED ${today} · QUIZ ${pct}%` } : c
          )
        );
      }
    }
    /* completion → enrollment row at 100% with completed_at */
    void (async () => {
      const courseId = await resolveCourseId(l.id);
      if (!courseId) return;
      /* final lesson of a track → hash-identified certificate (Frappe LMS pattern) */
      if (track && track.lessons[track.lessons.length - 1]?.id === l.id) {
        const cert = await issueCertificate({ courseId, courseTitle: `Track ${track.key} · ${track.title}`, scorePct: pct });
        if (cert) setCertTick((n) => n + 1);
      }
      const res = await enrollCourse({ profileId: null, courseId, progress: 100 });
      setLedgerNote({
        note: res.ok
          ? `COMPLETED — ${l.id} · PROGRESS 100% · ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ✓`
          : res.note,
        ok: res.ok,
      });
    })();
  };

  return (
    <AppSurface folio="09" section="THE SCHOOL" pillar="learn" tier={tier} onTier={setTier}>
      {/* first-login farmer welcome */}
      {firstLoginFarmer && (
        <p className="mb-6 border border-[var(--c-farmer)] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--c-farmer)" }}>
          LEARN FREE — START WITH TRACK D.
        </p>
      )}

      {/* S1 — header + readiness strip */}
      <header>
        <p className="kicker" style={{ color: accent }}>
          LEARN — THE SCHOOL
        </p>
        <hr className="rule mt-4" />
        <h1 className="statement mt-8 text-[40px] leading-tight text-ink">
          {tier === "farmer" ? "Grow more. Learn free." : "Certified, in writing."}
        </h1>

        <section className="mt-8 border border-[var(--hairline)] p-4 md:p-5" aria-label="Transcript">
          <p className="caption">TRANSCRIPT</p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {creds.map((c, i) => (
              <CredentialChip key={c.code} cred={c} index={i} />
            ))}
          </div>
          <OssCreditForTool toolSlug="learn-catalog" repos={["frappe/lms"]} className="mt-4" />
          {ledgerNote && (
            <p
              className="mt-3 inline-block border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
              style={{
                borderColor: ledgerNote.ok ? "var(--status-verified)" : "var(--status-review)",
                color: ledgerNote.ok ? "var(--status-verified)" : "var(--status-review)",
                animation: "stampIn 0.35s cubic-bezier(0.22,1,0.36,1)",
              }}
            >
              {ledgerNote.note}
              <button
                type="button"
                onClick={() => setLedgerNote(null)}
                className="ml-3 text-slate hover:text-ink"
                aria-label="Dismiss"
              >
                ×
              </button>
            </p>
          )}
          <DoctrineLine />
        </section>
      </header>

      {/* S2 — the six tracks + S4 mentorship rail */}
      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {tracks.map((t, i) => (
            <TrackBlock
              key={t.key}
              track={t}
              index={i}
              doneIds={doneIds}
              open={openTrack === t.key}
              onToggle={() => setOpenTrack((v) => (v === t.key ? null : t.key))}
              onOpenLesson={(track, l) => setLesson({ track, lesson: l })}
              onEnroll={handleEnroll}
            />
          ))}
        </div>
        <MentorshipRail accent={accent} />
      </div>

      {/* Kolibri pattern — offline packs · Frappe LMS pattern — certificates */}
      <div className="mt-12 grid gap-6 lg:grid-cols-2">
        <OfflinePacks tracks={tracks} accent={accent} />
        <Certificates key={certTick} accent={accent} />
      </div>

      {/* S5 — field doctrine footer */}
      <footer className="mt-16 border-y border-[var(--hairline)] bg-[var(--parchment-deep)] px-4 py-5 text-center">
        <p className="mx-auto max-w-3xl font-mono text-[10px] font-medium uppercase leading-relaxed tracking-[0.14em] text-slate">
          EVERY BLOCK EXPLAINS ITSELF AND STATES ITS REMEDY IN THE SAME BREATH. · VIETNAMESE-FIRST, AUDIO-PRIMARY,
          OFFLINE-FIRST. · FREE — FOREVER — FOR PRODUCERS.
        </p>
      </footer>

      {/* S3 — lesson drawer */}
      <Drawer
        open={lesson !== null}
        onClose={() => setLesson(null)}
        kicker={lesson ? `LESSON ${lesson.lesson.index} — ${lesson.lesson.title.toUpperCase()}` : "LESSON"}
        accent={accent}
      >
        {lesson && (
          <LessonDrawerBody
            key={lesson.lesson.id}
            lesson={lesson.lesson}
            accent={lesson.track.fieldFirst ? "var(--c-farmer)" : accent}
            onPass={handlePass}
          />
        )}
      </Drawer>
    </AppSurface>
  );
}
