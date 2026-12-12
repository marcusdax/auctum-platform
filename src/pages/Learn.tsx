/**
 * FOLIO 09 — THE SCHOOL. `/app/learn`
 *
 * A readiness surface first, a catalog second (curriculum spec v1 §13):
 * what you hold, what expires, what you are blocked from and the shortest
 * path through — then the six tracks A–F with their real modules, lessons
 * and assessments (src/lib/education). Assessments are graded on the server;
 * lesson completion queues offline; Track D is Vietnamese-first and
 * audio-primary.
 *
 * Query params: ?tier=<persona>  ?module=<A5>  ?first=1 (farmer welcome)
 *               ?channel=<slug> (a co-op's curated channel — Kolibri pattern)
 */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import AppSurface, { Drawer } from "@/components/primitives/chrome";
import { TIER_COLOR, usePersona } from "@/components/primitives/data";
import { Certificates, OfflinePacks, issueCertificate } from "@/components/oss/LearnOps";
import { Cohorts, LessonAuthoring } from "@/components/oss/LearnCohorts";
import { Btn, Err, In, Receipt, Sel } from "@/components/oss/kit";
import OmniExpertStudio from "@/components/cloud/OmniExpertStudio";
import { useAuth } from "@/lib/auth";
import { speak, useOnline } from "@/lib/offline";
import { SafeMarkdown } from "@/lib/education/markdown";
import { CONSTANTS, GATED_ACTIONS, parseHundredths, sharePctForScore } from "@/lib/education/policy";
import { LOCALES, localeSpec, matchLocale, t, type LocaleCode } from "@/lib/education/i18n";
import {
  forgetAttempt,
  grantOverride,
  loadChannel,
  queueOfflineAnswers,
  saveAttemptForOffline,
  savedAttempts,
  type Channel,
  recordCalibration,
  recordPractical,
  storeLocale,
  storedLocale,
  useEducation,
  type Attempt,
  type GradeResult,
  type Readiness,
  type ReadinessAction,
  type ViewCourse,
  type ViewModule,
} from "@/lib/education/api";

type Edu = ReturnType<typeof useEducation>;

const RECOMMENDED: Record<string, ViewCourse["track"]> = { farmer: "D", roaster: "A", shop: "F", consumer: "F" };

const STATE_STYLE: Record<string, { border: string; color: string; bg: string }> = {
  active: { border: "var(--status-verified)", color: "var(--status-verified)", bg: "rgb(47 125 70 / 0.06)" },
  expiring: { border: "var(--status-review)", color: "var(--status-review)", bg: "rgb(183 121 31 / 0.06)" },
  stale: { border: "var(--status-review)", color: "var(--status-review)", bg: "transparent" },
  probation: { border: "var(--status-review)", color: "var(--status-review)", bg: "rgb(183 121 31 / 0.06)" },
  lapsed: { border: "var(--oxblood)", color: "var(--oxblood)", bg: "rgb(140 47 34 / 0.05)" },
  not_held: { border: "var(--hairline)", color: "var(--slate)", bg: "transparent" },
};

const MODE_COLOR: Record<string, string> = {
  block: "var(--oxblood)",
  warn: "var(--status-review)",
  override: "var(--status-review)",
  ok: "var(--status-verified)",
  signed_out: "var(--slate)",
};

function SurfaceLink({ action, surface, accent }: { action: string; surface: string | null | undefined; accent: string }) {
  const link = useSurfaceLink(action);
  return link ? (
    <Link to={link} className="mt-1 inline-block font-mono text-[9px] uppercase tracking-[0.12em] underline" style={{ color: accent }}>{surface} →</Link>
  ) : (
    <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{surface} (ROASTER ACCOUNTS)</p>
  );
}

/** Where a gated action lives in the platform today (spec §11). */
const SURFACE_LINK: Record<string, string> = {
  "cupping.independent_standard_check": "/app/biz?tier=roaster&tool=lot-verify&tab=intake-qc",
};
// the surfaces above are roaster tools: link them for roasters and visitors; other members see where it is enforced
function useSurfaceLink(action: string): string | null {
  const { user, entitlements } = useAuth();
  const link = SURFACE_LINK[action];
  if (!link) return null;
  return !user || entitlements.persona === "roaster" ? link : null;
}

const plain = (md: string) => md.replace(/[*`]/g, "").replace(/\s+/g, " ").trim();
const fmtDate = (iso: string | null, locale: LocaleCode) =>
  iso ? new Date(iso).toLocaleDateString(localeSpec(locale)?.speech ?? "en-US", { year: "numeric", month: "short", day: "numeric" }) : "";

/* ================================================================== */
/* Readiness (S1) — the first thing on the page                        */
/* ================================================================== */

function ReadinessPanel({
  r,
  locale,
  edu,
  signedIn,
  accent,
  onGoTo,
}: {
  r: Readiness;
  locale: LocaleCode;
  edu: Edu;
  signedIn: boolean;
  accent: string;
  onGoTo: (code: string) => void;
}) {
  const location = useLocation();
  const flagged = r.actions.filter((a) => a.mode !== "ok" || a.state === "expiring");
  return (
    <section className="mt-8 border border-[var(--hairline)] bg-burlap-card p-4 md:p-5" aria-label={t(locale, "ui.readiness")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="caption">{t(locale, "ui.readiness").toUpperCase()}</p>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
          {edu.mode === "live" ? "LIVE — GRADED ON THE SERVER" : "BUNDLED CATALOG — " + t(locale, "ui.pending_migration").toUpperCase()}
          {!edu.online && ` · ${t(locale, "ui.offline").toUpperCase()}`}
        </span>
      </div>
      <p className="mt-2 text-sm text-slate">{t(locale, "ui.readiness_lead")}</p>
      {r.preview && (
        <p className="mt-3 border border-[var(--hairline)] bg-fabric-deep px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          {t(locale, "ui.demo_readiness")}{" "}
          {!signedIn && (
            <Link to={`/account?next=${encodeURIComponent(location.pathname + location.search)}`} className="underline" style={{ color: accent }}>
              /account →
            </Link>
          )}
        </p>
      )}

      {/* what is blocked or warned — every block states its remedy in the same breath */}
      <h2 className="mt-5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">{t(locale, "ui.blocked")}</h2>
      {flagged.length === 0 ? (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: "var(--status-verified)" }}>
          {t(locale, "ui.none_blocked")}
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {flagged.map((a) => (
            <ActionRow key={a.action} a={a} locale={locale} onGoTo={onGoTo} />
          ))}
        </ul>
      )}

      {/* what you hold */}
      <h2 className="mt-6 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">{t(locale, "ui.credentials")}</h2>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {r.credentials.map((c) => {
          const s = STATE_STYLE[c.state] ?? STATE_STYLE.not_held;
          return (
            <div key={c.type} className="border bg-burlap-card px-3 py-2" style={{ borderColor: s.border, backgroundColor: s.bg !== "transparent" ? s.bg : undefined }} title={c.type}>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em]" style={{ color: s.color }}>
                {c.state === "active" && "✓ "}
                {c.label}
              </p>
              <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-slate">{c.type}</p>
              <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.1em]" style={{ color: s.color }}>
                {c.stateLabel}
                {c.expiresAt ? ` · ${t(locale, "ui.expires", { date: fmtDate(c.expiresAt, locale) })}` : c.state !== "not_held" ? ` · ${t(locale, "ui.no_expiry")}` : ""}
                {!c.isGating && ` · ${t(locale, "ui.advisory")}`}
              </p>
            </div>
          );
        })}
      </div>
      {r.learnerId && (
        <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
          LEARNER ID — GIVE IT TO YOUR ASSESSOR FOR PRACTICALS: <span className="select-all normal-case text-ink">{r.learnerId}</span>
        </p>
      )}
      {edu.queued > 0 && (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: "var(--status-review)" }}>
          {edu.queued} × {t(locale, "ui.queued")}
        </p>
      )}
      <p className="mt-4 font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate">{t(locale, "ui.doctrine")}</p>
    </section>
  );
}

function ActionRow({ a, locale, onGoTo }: { a: ReadinessAction; locale: LocaleCode; onGoTo: (code: string) => void }) {
  const color = MODE_COLOR[a.mode] ?? "var(--slate)";
  const where = useSurfaceLink(a.action);
  return (
    <li className="border-l-2 py-1 pl-3" style={{ borderColor: color }}>
      <p className="text-sm leading-relaxed text-ink">{a.sentence}</p>
      <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[9px] uppercase tracking-[0.12em]">
        <span style={{ color }}>{a.mode === "block" ? "BLOCKS" : a.mode === "override" ? "OVERRIDE ACTIVE" : "WARNS"}{a.moneyAdjacent ? " · MONEY-ADJACENT" : ""}</span>
        {a.remedy && (
          <button type="button" onClick={() => onGoTo(a.remedy!.module)} className="underline" style={{ color: "var(--oxblood)" }}>
            {t(locale, "ui.go_to", { module: a.remedy.module })} →
          </button>
        )}
        {!where && SURFACE_LINK[a.action] && <span className="text-slate">ENFORCED AT {a.surface?.toUpperCase()} (ROASTER ACCOUNTS)</span>}
        {where && (
          <Link to={where} className="text-slate underline">
            ENFORCED AT {a.surface?.toUpperCase()} →
          </Link>
        )}
      </div>
    </li>
  );
}

/* ================================================================== */
/* Tracks (S2)                                                         */
/* ================================================================== */

function moduleDone(m: ViewModule, r: Readiness) {
  const lessons = m.lessons.every((l) => r.completedLessons.includes(l.id));
  const checks = m.assessments.filter((a) => !a.recurring).every((a) => r.passedAssessments.includes(a.id));
  return lessons && checks;
}

function TrackBlock({
  course,
  r,
  locale,
  open,
  recommended,
  onToggle,
  onOpenModule,
}: {
  course: ViewCourse;
  r: Readiness;
  locale: LocaleCode;
  open: boolean;
  recommended: boolean;
  onToggle: () => void;
  onOpenModule: (m: ViewModule) => void;
}) {
  const lessons = course.modules.flatMap((m) => m.lessons);
  const done = lessons.filter((l) => r.completedLessons.includes(l.id)).length;
  const pct = lessons.length ? Math.round((done / lessons.length) * 100) : 0;
  const cred = r.credentials.find((c) => c.type === course.credentialType);
  const field = course.track === "D";
  return (
    <section className="border border-[var(--hairline)] bg-burlap-card">
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full p-4 text-left md:p-5">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="font-mono text-xs tracking-[0.14em] text-slate">TRACK {course.track}</span>
          <span className="font-display text-2xl leading-tight text-ink">{course.title}</span>
          {recommended && (
            <span className="border bg-fabric-deep px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em]" style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }}>
              START HERE
            </span>
          )}
          {course.optional && (
            <span className="border border-[var(--hairline)] bg-fabric-deep px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
              {t(locale, "ui.optional")}
            </span>
          )}
          <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            {t(locale, "ui.lessons", { n: lessons.length })} · {course.modules.length} MODULES
            {course.credentialType ? ` · ${course.credentialType}` : ""}
            {cred && cred.state !== "not_held" ? ` · ${cred.stateLabel}` : ""}
          </span>
          <span className="font-mono text-sm transition-transform duration-200" style={{ transform: open ? "rotate(90deg)" : "none" }}>
            →
          </span>
        </div>
        {field && (
          <p className="mt-2 font-mono text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--c-farmer)" }}>
            VIETNAMESE-FIRST · AUDIO-PRIMARY · OFFLINE PRE-CACHE · NEVER GATES A FLOOR PAYMENT
          </p>
        )}
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 bg-fabric-deep border border-[var(--hairline)]">
            <div className="h-full bg-[var(--sage)] transition-all duration-700" style={{ width: `${pct}%` }} />
          </div>
          <span className="font-mono text-[11px] font-semibold text-ink">{pct}%</span>
        </div>
      </button>
      {open && (
        <ul className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
          {course.modules.map((m) => {
            const finished = moduleDone(m, r);
            const minutes = m.lessons.reduce((n, l) => n + l.estMinutes, 0);
            const kinds = [...new Set(m.assessments.map((a) => t(locale, `kind.${a.kind}`)))].join(" + ");
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => onOpenModule(m)}
                  className="group flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-fabric-deep md:px-5"
                >
                  <span className="w-8 shrink-0 font-mono text-xs tracking-[0.12em] text-slate">{m.code}</span>
                  <span className="min-w-0 flex-1 truncate font-display text-lg text-ink">{m.title}</span>
                  <span className="hidden font-mono text-[10px] uppercase tracking-[0.12em] text-slate sm:block">
                    {finished ? `${t(locale, "ui.completed")} ✓` : t(locale, "unit.minutes", { n: minutes })}
                    {kinds ? ` · ${kinds}` : ""}
                  </span>
                  <span className="font-mono text-sm transition-transform duration-200 group-hover:translate-x-1">→</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ================================================================== */
/* Module drawer (S3): lessons, assessment, attestation                */
/* ================================================================== */

function WorkedReceipt() {
  // the D2 worked example, computed from policy — never typed numbers
  const lb = 1000;
  const score = 84;
  const floorPerLb = parseHundredths(CONSTANTS.floorPerLb) / 100;
  const floor = lb * floorPerLb;
  const net = 1200;
  const pct = sharePctForScore(score);
  const share = (net * pct) / 100;
  const total = floor + share;
  const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  return (
    <div className="border border-[var(--hairline)] bg-burlap-card">
      <header className="flex h-7 items-center justify-between bg-[var(--sage)] px-3">
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">
          WORKED RECEIPT — {lb.toLocaleString("en-US")} LB @ {score} PTS
        </span>
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">AUCTUM.COFFEE</span>
      </header>
      <dl className="px-4 py-2">
        {[
          [`FLOOR — ${lb.toLocaleString("en-US")} LB × $${CONSTANTS.floorPerLb}`, usd(floor)],
          [`REVENUE SHARE — CUP ${score} → ${pct}% OF ${usd(net)} NET`, usd(share)],
          ["TOTAL", `${usd(total)} = $${(total / lb).toFixed(2)}/LB`],
        ].map(([k, v], i) => (
          <div key={k} className={`flex items-baseline justify-between gap-3 py-2 ${i < 2 ? "border-b border-dotted border-[var(--hairline)]" : ""}`}>
            <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate">{k}</dt>
            <dd className={`font-mono text-sm ${i === 2 ? "font-semibold" : ""} text-ink`}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function LessonView({
  lesson,
  locale,
  edu,
  signedIn,
  done,
  accent,
  onCredential,
}: {
  lesson: ViewModule["lessons"][number];
  locale: LocaleCode;
  edu: Edu;
  signedIn: boolean;
  done: boolean;
  accent: string;
  onCredential: (c: GradeResult["credential"]) => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [voice, setVoice] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const opened = useRef(0);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => {
    opened.current = Date.now();
    return () => stop.current?.();
  }, []);
  const location = useLocation();
  const lang = localeSpec(lesson.locale)?.speech ?? "en-US";

  const toggle = () => {
    if (playing) {
      stop.current?.();
      setPlaying(false);
      return;
    }
    const res = speak(`${lesson.title}. ${plain(lesson.bodyMd)}`, lang, () => setPlaying(false));
    if (!res) return setVoice("THIS DEVICE HAS NO SPEECH ENGINE — READ THE TEXT BELOW");
    stop.current = res.stop;
    setVoice(res.usedLang);
    setPlaying(true);
  };

  const complete = async () => {
    const seconds = Math.round((Date.now() - opened.current) / 1000);
    const res = await edu.completeLesson(lesson.id, seconds);
    if (res.state === "done") {
      setNote(t(locale, "ui.completed"));
      if (res.credential?.event) onCredential(res.credential);
    } else if (res.state === "queued") setNote(t(locale, "ui.queued"));
  };

  return (
    <article className="border-b border-[var(--hairline)] pb-6">
      <h3 className="font-display text-2xl leading-snug text-ink">{lesson.title}</h3>
      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        {t(locale, "unit.minutes", { n: lesson.estMinutes })} · SOURCE {lesson.sourceRef} · {lesson.locale.toUpperCase()}
      </p>
      {lesson.localeResolvedFrom && (
        <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em]" style={{ color: "var(--status-review)" }}>
          {t(locale, "ui.fallback_note", { locale: localeSpec(lesson.localeResolvedFrom)?.label ?? lesson.localeResolvedFrom })}
        </p>
      )}
      {lesson.translationStatus === "machine" && (
        <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em]" style={{ color: "var(--status-review)" }}>{t(locale, "ui.machine_note")}</p>
      )}
      {lesson.legalReviewRequired && lesson.locale !== "en" && (
        <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-oxblood">{t(locale, "ui.legal_note")}</p>
      )}

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? t(locale, "ui.stop") : t(locale, "ui.listen")}
          className="flex h-12 w-12 shrink-0 items-center justify-center border-[1.5px] bg-burlap-card"
          style={{ borderColor: accent, color: accent }}
        >
          {playing ? <span className="font-mono">❚❚</span> : <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5Z" /></svg>}
        </button>
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          {playing ? `${t(locale, "ui.stop")} · ${voice ?? lang}` : `${t(locale, "ui.listen")} — ${voice ?? lang} · DEVICE VOICE, WORKS OFFLINE`}
        </p>
      </div>

      <SafeMarkdown source={lesson.bodyMd} className="mt-4 text-base leading-relaxed text-ink" />
      {(lesson.media ?? []).filter((m) => m.url).map((m) =>
        m.kind === "audio" ? (
          <audio key={m.url} controls preload="none" src={m.url} className="mt-3 w-full" aria-label={`${lesson.title} — audio`} />
        ) : (
          <img key={m.url} src={m.url} alt="" loading="lazy" className="mt-3 max-h-80 border border-[var(--hairline)]" />
        ),
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {done ? (
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--status-verified)" }}>
            {t(locale, "ui.completed")} ✓
          </span>
        ) : signedIn ? (
          <Btn accent={accent} onClick={() => void complete()}>{t(locale, "ui.complete_lesson")}</Btn>
        ) : (
          <Link to={`/account?next=${encodeURIComponent(location.pathname + location.search)}`} className="font-mono text-[10px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>
            {t(locale, "ui.sign_in_to_sit")} →
          </Link>
        )}
        <Receipt msg={note} accent={accent} />
      </div>
    </article>
  );
}

function AssessmentPanel({
  assessment,
  locale,
  edu,
  signedIn,
  passed,
  accent,
  onCredential,
}: {
  assessment: ViewModule["assessments"][number];
  locale: LocaleCode;
  edu: Edu;
  signedIn: boolean;
  passed: boolean;
  accent: string;
  onCredential: (c: GradeResult["credential"], score: string) => void;
}) {
  // an attempt saved for offline survives reloads (items only — the key never leaves the server)
  const [attempt, setAttempt] = useState<Attempt | null>(() => savedAttempts()[assessment.id] ?? null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<GradeResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const online = useOnline();
  const location = useLocation();
  const kind = t(locale, `kind.${assessment.kind}`);
  const sittable = assessment.kind === "knowledge_check" || assessment.kind === "scenario";

  const header = (
    <p className="caption">
      {kind.toUpperCase()} · {assessment.title.toUpperCase()}
      {sittable ? ` · ${assessment.itemCount} ITEMS` : ""}
      {passed ? ` · ${t(locale, "ui.passed").toUpperCase()} ✓` : ""}
    </p>
  );

  if (!sittable) {
    return (
      <div className="border border-[var(--hairline)] bg-burlap-card p-4">
        {header}
        <p className="mt-2 text-sm text-slate">{t(locale, assessment.kind === "practical" ? "ui.practical_note" : "ui.calibration_note")}</p>
      </div>
    );
  }

  const start = async () => {
    setErr(null);
    setBusy(true);
    const r = await edu.startAttempt(assessment.id);
    setBusy(false);
    if (r.error) return setErr(r.error);
    setAttempt(r.attempt!);
    setAnswers({});
    setResult(null);
  };

  const saveOffline = async () => {
    setErr(null);
    setBusy(true);
    const r = await saveAttemptForOffline(assessment.id, locale);
    setBusy(false);
    if (r.error) return setErr(r.error);
    setAttempt(r.attempt!);
    setAnswers({});
    setNote("SAVED ON THIS DEVICE — ANSWER ANY TIME, EVEN WITHOUT SIGNAL. GRADED BY THE SERVER WHEN YOU RECONNECT.");
  };

  const submit = async () => {
    if (!attempt) return;
    if (!online) {
      queueOfflineAnswers(assessment.id, attempt, answers);
      setAttempt(null);
      setNote("ANSWERS QUEUED — THE SERVER GRADES THEM WHEN THIS DEVICE IS BACK ONLINE.");
      return;
    }
    setBusy(true);
    const r = await edu.submitAttempt(attempt.attemptId, answers);
    setBusy(false);
    if (r.error) return setErr(r.error);
    forgetAttempt(assessment.id);
    setNote(null);
    setResult(r.result!);
    setAttempt(null);
    if (r.result!.credential?.event) onCredential(r.result!.credential, r.result!.score);
  };

  return (
    <div className="border border-[var(--hairline)] bg-burlap-card p-4 md:p-5">
      {header}
      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{t(locale, "ui.graded_on_server")}</p>

      {result && (
        <div className="mt-4">
          <p className="font-mono text-lg font-semibold uppercase tracking-[0.14em]" style={{ color: result.passed ? "var(--status-verified)" : "var(--status-review)" }}>
            {result.passed ? t(locale, "ui.passed") : t(locale, "ui.not_yet")} — {result.score}%
            {result.passMark ? <span className="ml-2 text-[10px] text-slate">/ {result.passMark}%</span> : null}
          </p>
          {!result.passed && (
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              REMEDY: RE-READ THE LESSON ABOVE, THEN RE-SIT. ITEMS MISSED: {result.items.filter((i) => !i.correct).length} OF {result.items.length}.
            </p>
          )}
          {result.credential?.event && (
            <p className="mt-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--status-verified)" }}>
              {result.credential.credentialType} {result.credential.event.toUpperCase()} ✓
            </p>
          )}
        </div>
      )}

      {attempt ? (
        <div className="mt-4 space-y-5">
          {attempt.items.map((it, qi) => (
            <fieldset key={it.id}>
              <legend className="font-display text-lg leading-snug text-ink">
                {qi + 1}. {it.prompt}
              </legend>
              {it.itemType === "single_choice" && it.options ? (
                <div className="mt-2 space-y-1">
                  {it.options.map((o, oi) => {
                    const on = answers[it.id] === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => setAnswers((a) => ({ ...a, [it.id]: o.id }))}
                        className={`block w-full border px-3 py-2 text-left font-mono text-xs ${on ? "bg-fabric-deep" : "bg-burlap-card"}`}
                        style={{ borderColor: on ? accent : "var(--hairline)", color: on ? "var(--ink)" : "var(--slate)" }}
                      >
                        {String.fromCharCode(65 + oi)} — {o.text}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <In inputMode="decimal" value={answers[it.id] ?? ""} onChange={(e) => setAnswers((a) => ({ ...a, [it.id]: e.target.value }))} className="mt-2 max-w-[160px]" placeholder="0.00" />
              )}
            </fieldset>
          ))}
          <Btn accent={accent} solid disabled={busy || attempt.items.some((i) => !answers[i.id])} onClick={() => void submit()}>
            {online ? t(locale, "ui.submit") : `${t(locale, "ui.submit")} · OFFLINE — QUEUE`}
          </Btn>
        </div>
      ) : (
        <div className="mt-4">
          {!signedIn ? (
            <Link to={`/account?next=${encodeURIComponent(location.pathname + location.search)}`} className="font-mono text-[10px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>
              {t(locale, "ui.sign_in_to_sit")} →
            </Link>
          ) : edu.mode !== "live" ? (
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{t(locale, "ui.pending_migration")}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Btn accent={accent} disabled={busy || !online} onClick={() => void start()}>
                {result || passed ? t(locale, "ui.retry") : t(locale, "ui.start_assessment")}
              </Btn>
              <Btn accent={accent} disabled={busy || !online} onClick={() => void saveOffline()}>
                SAVE TO SIT OFFLINE
              </Btn>
            </div>
          )}
        </div>
      )}
      <Receipt msg={note} accent={accent} />
      <Err msg={err} />
    </div>
  );
}

function AttestationPanel({ locale, edu, r, accent, onCredential }: { locale: LocaleCode; edu: Edu; r: Readiness; accent: string; onCredential: (c: GradeResult["credential"]) => void }) {
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const signed = r.attestations.some((a) => a.type === "collector_passthrough");
  const sign = async () => {
    setErr(null);
    const res = await edu.signAttestation(name);
    if (res.error) return setErr(res.error);
    if (res.credential?.event) onCredential(res.credential);
  };
  return (
    <div className="border bg-burlap-card p-4" style={{ borderColor: "var(--c-farmer)" }}>
      <p className="caption">{t(locale, "ui.attestation").toUpperCase()} · EXHIBIT C</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
        <li>≥ {CONSTANTS.collectorPassThroughPct}% of every revenue-share dollar passes through to the named farmer.</li>
        <li>≤ {CONSTANTS.collectorRetainMaxPct}% is retained by the collector.</li>
        <li>The farmer's floor is remitted within {CONSTANTS.floorRemitBusinessDays} business days. Farmers keep the audit and direct-contact rights.</li>
      </ul>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-oxblood">{t(locale, "ui.legal_note")}</p>
      {signed ? (
        <p className="mt-3 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--status-verified)" }}>{t(locale, "ui.signed")} ✓</p>
      ) : edu.mode !== "live" || r.preview ? (
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{r.preview ? t(locale, "ui.sign_in_to_sit") : t(locale, "ui.pending_migration")}</p>
      ) : (
        <div className="mt-3 space-y-2">
          <label className="block">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">{t(locale, "ui.attest_name")}</span>
            <In value={name} onChange={(e) => setName(e.target.value)} className="mt-1 max-w-sm" />
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> {t(locale, "ui.attest_confirm")}
          </label>
          <Btn accent={accent} solid disabled={!agree || name.trim().length < 3} onClick={() => void sign()}>{t(locale, "ui.sign")}</Btn>
          <Err msg={err} />
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* Assessor + QC desk — practicals, calibration, overrides              */
/* ================================================================== */

function AssessorDesk({ catalog, r, accent }: { catalog: ViewCourse[]; r: Readiness; accent: string }) {
  const held = (type: string) => ["active", "expiring"].includes(r.credentials.find((c) => c.type === type)?.state ?? "");
  const canA = held("CUPPER_TIER_1");
  const canB = held("SAMPLE_CUSTODY");
  const practicals = catalog
    .filter((c) => (c.track === "A" && canA) || (c.track === "B" && canB))
    .flatMap((c) => c.modules.flatMap((m) => m.assessments.filter((a) => a.kind === "practical" || a.kind === "calibration").map((a) => ({ a, code: m.code }))));
  const [subject, setSubject] = useState("");
  const [pick, setPick] = useState(practicals[0]?.a.id ?? "");
  const [m, setM] = useState({ identified: "", presented: "20", selfVariance: "", panelDelta: "", pass: false });
  const [cal, setCal] = useState({ kind: "cupping" as "cupping" | "documents", lines: "" });
  const [ov, setOv] = useState({ action: GATED_ACTIONS[0].action, reason: "", hours: "4" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!r.qcManager && practicals.length === 0) return null;
  const chosen = practicals.find((p) => p.a.id === pick);

  const record = async () => {
    setErr(null);
    setMsg(null);
    const measured: Record<string, unknown> =
      chosen?.code === "A2" ? { identified: Number(m.identified), presented: Number(m.presented) }
      : chosen?.a.kind === "calibration" ? { selfVariance: Number(m.selfVariance), panelDelta: Number(m.panelDelta) }
      : { note: "witnessed" };
    const res = await recordPractical(pick, subject.trim(), measured, m.pass);
    if (res.error) return setErr(res.error);
    setMsg(`${chosen?.code} RECORDED — ${res.result!.passed ? "PASS" : "NOT YET"}${res.result!.credential?.event ? ` · ${res.result!.credential.credentialType} ${res.result!.credential.event.toUpperCase()}` : ""}`);
  };

  const calibrate = async () => {
    setErr(null);
    setMsg(null);
    const points = cal.lines.split("\n").map((l) => l.split(",").map((x) => x.trim())).filter((x) => x.length === 3 && x[0])
      .map(([ref, expected, observed]) => ({ [cal.kind === "cupping" ? "lotCode" : "documentRef"]: ref, expected: Number(expected), observed: Number(observed) }));
    if (!points.length) return setErr("ENTER ONE POINT PER LINE: REF, EXPECTED, OBSERVED");
    const res = await recordCalibration(cal.kind, subject.trim(), points);
    if (res.error) return setErr(res.error);
    setMsg(`CALIBRATION RECORDED — ${JSON.stringify(res.result).slice(0, 160)}`);
  };

  const override = async () => {
    setErr(null);
    setMsg(null);
    const res = await grantOverride(subject.trim(), ov.action, ov.reason, Number(ov.hours));
    if (res.error) return setErr(res.error);
    setMsg(`OVERRIDE GRANTED FOR ${ov.hours} H — AUDITED`);
  };

  return (
    <section className="mt-10 border border-[var(--hairline)] bg-burlap-card p-4 md:p-5" aria-label="Assessor desk">
      <p className="kicker" style={{ color: accent }}>ASSESSOR DESK</p>
      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        THE PLATFORM IS A WITNESS, NOT THE EXAMINER. DRIFT DATA IS VISIBLE ONLY TO THE LEARNER AND THE QC MANAGER.
      </p>
      <label className="mt-3 block">
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">LEARNER ID</span>
        <In value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="from the learner's readiness panel" className="mt-1 max-w-md" />
      </label>

      {practicals.length > 0 && (
        <div className="mt-4 border-t border-[var(--hairline)] pt-3">
          <p className="caption">RECORD A PRACTICAL</p>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Sel aria-label="Practical to record" value={pick} onChange={(e) => setPick(e.target.value)} className="max-w-xs">
              {practicals.map((p) => <option key={p.a.id} value={p.a.id}>{p.code} — {p.a.title}</option>)}
            </Sel>
            {chosen?.code === "A2" && (
              <>
                <In value={m.identified} onChange={(e) => setM({ ...m, identified: e.target.value })} placeholder="identified" className="w-28" />
                <In value={m.presented} onChange={(e) => setM({ ...m, presented: e.target.value })} placeholder="presented" className="w-28" />
              </>
            )}
            {chosen?.a.kind === "calibration" && (
              <>
                <In value={m.selfVariance} onChange={(e) => setM({ ...m, selfVariance: e.target.value })} placeholder="self-variance" className="w-32" />
                <In value={m.panelDelta} onChange={(e) => setM({ ...m, panelDelta: e.target.value })} placeholder="Δ panel avg" className="w-32" />
              </>
            )}
            {chosen?.code !== "A2" && chosen?.a.kind !== "calibration" && (
              <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
                <input type="checkbox" checked={m.pass} onChange={(e) => setM({ ...m, pass: e.target.checked })} /> PASS
              </label>
            )}
            <Btn accent={accent} disabled={!subject.trim() || !pick} onClick={() => void record()}>RECORD</Btn>
          </div>
        </div>
      )}

      {r.qcManager && (
        <>
          <div className="mt-4 border-t border-[var(--hairline)] pt-3">
            <p className="caption">CALIBRATION SESSION</p>
            <div className="mt-2 flex flex-wrap items-start gap-2">
              <Sel aria-label="Calibration kind" value={cal.kind} onChange={(e) => setCal({ ...cal, kind: e.target.value as "cupping" | "documents" })} className="max-w-[180px]">
                <option value="cupping">Cupping — drift</option>
                <option value="documents">Documents — Track E agreement</option>
              </Sel>
              <textarea
                value={cal.lines}
                onChange={(e) => setCal({ ...cal, lines: e.target.value })}
                rows={4}
                placeholder={"LOT-26-007, 84.50, 85.25\nLOT-26-014, 82.75, 82.50"}
                className="min-w-[260px] flex-1 border border-[var(--hairline)] bg-burlap-input px-3 py-2 font-mono text-xs text-ink"
              />
              <Btn accent={accent} disabled={!subject.trim()} onClick={() => void calibrate()}>RECORD SESSION</Btn>
            </div>
          </div>
          <div className="mt-4 border-t border-[var(--hairline)] pt-3">
            <p className="caption">OVERRIDE A BLOCK — REASON REQUIRED, AUDITED, ≤ 72 H</p>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <Sel aria-label="Gated action to override" value={ov.action} onChange={(e) => setOv({ ...ov, action: e.target.value })} className="max-w-xs">
                {GATED_ACTIONS.map((g) => <option key={g.action} value={g.action}>{g.label}</option>)}
              </Sel>
              <In value={ov.reason} onChange={(e) => setOv({ ...ov, reason: e.target.value })} placeholder="reason (10+ characters)" className="min-w-[240px] flex-1" />
              <In aria-label="Override hours" title="Hours the override lasts" value={ov.hours} onChange={(e) => setOv({ ...ov, hours: e.target.value })} className="w-20" />
              <Btn accent="var(--oxblood)" disabled={!subject.trim() || ov.reason.trim().length < 10} onClick={() => void override()}>GRANT</Btn>
            </div>
          </div>
        </>
      )}
      <div className="mt-3"><Receipt msg={msg} accent={accent} /><Err msg={err} /></div>
    </section>
  );
}

/* ================================================================== */
/* Main page                                                           */
/* ================================================================== */

export default function Learn() {
  const [tier, setTier] = usePersona();
  const accent = TIER_COLOR[tier];
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const [locale, setLocale] = useState<LocaleCode>(() => storedLocale() ?? (tier === "farmer" && user ? "vi" : matchLocale(typeof navigator === "undefined" ? "en" : navigator.language)));
  const edu = useEducation(locale, !!user);
  const r = edu.readiness;
  const [openTrack, setOpenTrack] = useState<string | null>(RECOMMENDED[tier] ?? "A");
  const [certTick, setCertTick] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const channelSlug = params.get("channel");
  const [channel, setChannel] = useState<Channel | null | "missing">(null);
  useEffect(() => {
    if (!channelSlug) return setChannel(null);
    void loadChannel(channelSlug).then((c) => setChannel(c ?? "missing"));
  }, [channelSlug]);
  const channelCourses = channel && channel !== "missing" ? channel.course_ids.map((id) => edu.catalog.find((c) => c.id === id)).filter((c): c is ViewCourse => !!c) : null;
  const tracks = channelCourses?.length ? channelCourses : edu.catalog;

  const moduleCode = params.get("module");
  const openModule = (() => {
    if (!moduleCode) return null;
    for (const c of edu.catalog) for (const m of c.modules) if (m.code === moduleCode) return { course: c, module: m };
    return null;
  })();

  const goTo = (code: string) => {
    const next = new URLSearchParams(params);
    next.set("module", code);
    setParams(next);
    setOpenTrack(code[0]);
  };
  const closeModule = () => {
    const next = new URLSearchParams(params);
    next.delete("module");
    setParams(next);
  };
  const chooseLocale = (code: LocaleCode) => {
    setLocale(code);
    storeLocale(code);
  };

  const onCredential = (c: GradeResult["credential"], score = "100.00") => {
    if (!c?.event) return;
    setBanner(`${c.credentialType} ${c.event.toUpperCase()} — WRITTEN TO YOUR TRANSCRIPT`);
    const course = edu.catalog.find((x) => x.credentialType === c.credentialType);
    if (c.event === "issued" && course) {
      // signed in: the database already issued it with the credential; the tick reloads the list
      void issueCertificate({ courseId: course.id, courseTitle: `Track ${course.track} · ${course.title}`, scorePct: Math.round(Number(score)) }).then(() => setCertTick((n) => n + 1));
    }
  };

  const firstLoginFarmer = tier === "farmer" && params.get("first") === "1";
  const recommended = RECOMMENDED[tier];

  return (
    <AppSurface folio="09" section="THE SCHOOL" pillar="learn" tier={tier} onTier={setTier}>
      {firstLoginFarmer && (
        <p className="mb-6 border border-[var(--c-farmer)] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--c-farmer)" }}>
          LEARN FREE — START WITH TRACK D. HỌC MIỄN PHÍ — BẮT ĐẦU VỚI LỘ TRÌNH D.
        </p>
      )}

      <header>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="kicker" style={{ color: accent }}>LEARN — THE SCHOOL</p>
          <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            {t(locale, "ui.language")}
            <Sel value={locale} onChange={(e) => chooseLocale(e.target.value as LocaleCode)} aria-label={t(locale, "ui.language")} className="w-auto">
              {LOCALES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}{l.scope === "track-f-only" ? " — Track F" : ""}
                </option>
              ))}
            </Sel>
          </label>
        </div>
        <hr className="rule mt-4" />
        <h1 className="statement mt-8 text-[40px] leading-tight text-ink">{tier === "farmer" ? "Grow more. Learn free." : "Certified, in writing."}</h1>
        {banner && (
          <p className="mt-4 inline-block border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ borderColor: "var(--status-verified)", color: "var(--status-verified)" }}>
            {banner}
            <button type="button" onClick={() => setBanner(null)} className="ml-3 text-slate hover:text-ink" aria-label="Dismiss">×</button>
          </p>
        )}
        {channel === "missing" && (
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: "var(--status-review)" }}>
            CHANNEL “{channelSlug}” NOT FOUND OR NOT PUBLISHED — SHOWING THE FULL SCHOOL.
          </p>
        )}
        {channel && channel !== "missing" && (
          <section className="mt-6 border p-4 md:p-5" style={{ borderColor: accent }}>
            <p className="kicker" style={{ color: accent }}>CHANNEL — {channel.name.toUpperCase()}</p>
            {channel.announcement_md && <SafeMarkdown source={channel.announcement_md} className="mt-2 text-base leading-relaxed text-ink" />}
            <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
              {tracks.length} TRACKS CURATED BY THIS CO-OP · SAVE THEM FOR OFFLINE BELOW ·{" "}
              <Link to="/app/learn" className="underline">FULL SCHOOL →</Link>
            </p>
          </section>
        )}
        <ReadinessPanel r={r} locale={locale} edu={edu} signedIn={!!user} accent={accent} onGoTo={goTo} />
      </header>

      <OmniExpertStudio accent={accent} />

      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          <p className="caption">{t(locale, "ui.tracks").toUpperCase()}</p>
          {tracks.map((c) => (
            <TrackBlock
              key={c.id}
              course={c}
              r={r}
              locale={locale}
              open={openTrack === c.track}
              recommended={c.track === recommended}
              onToggle={() => setOpenTrack((v) => (v === c.track ? null : c.track))}
              onOpenModule={(m) => goTo(m.code)}
            />
          ))}
        </div>
        <aside className="border border-[var(--hairline)] bg-burlap-card p-4 md:p-5 lg:sticky lg:top-16 lg:self-start">
          <p className="kicker">WHERE CREDENTIALS ARE CHECKED</p>
          <ul className="mt-3 space-y-3">
            {GATED_ACTIONS.map((g) => (
              <li key={g.action} className="border-b border-[var(--hairline)] pb-3 last:border-b-0">
                <p className="text-sm text-ink">{locale === "en" ? g.label : t(locale, g.labelKey)}</p>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                  {g.requiresCredential} · {g.moneyAdjacent ? "BLOCKS WHEN LAPSED" : "WARNS"}
                </p>
                {SURFACE_LINK[g.action] ? (
                  <SurfaceLink action={g.action} surface={g.surface} accent={accent} />
                ) : (
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">GATE DEFINED · SURFACE NOT BUILT YET</p>
                )}
              </li>
            ))}
          </ul>
        </aside>
      </div>

      {user && edu.mode === "live" && <AssessorDesk catalog={edu.catalog} r={r} accent={accent} />}
      {user && edu.mode === "live" && r.qcManager && <LessonAuthoring catalog={edu.catalog} accent={accent} />}

      <div className="mt-12 grid gap-6 lg:grid-cols-2">
        <OfflinePacks tracks={tracks} accent={accent} />
        <Certificates key={certTick} accent={accent} />
      </div>
      {user && edu.mode === "live" && (
        <div className="mt-6">
          <Cohorts tracks={edu.catalog} accent={accent} />
        </div>
      )}

      <footer className="mt-16 border-y border-[var(--hairline)] bg-burlap-band px-4 py-5 text-center">
        <p className="mx-auto max-w-3xl font-mono text-[10px] font-medium uppercase leading-relaxed tracking-[0.14em] text-slate">
          EVERY BLOCK EXPLAINS ITSELF AND STATES ITS REMEDY IN THE SAME BREATH. · VIETNAMESE-FIRST, AUDIO-PRIMARY, OFFLINE-FIRST. · FREE — FOREVER — FOR PRODUCERS.
        </p>
      </footer>

      <Drawer open={openModule !== null} onClose={closeModule} kicker={openModule ? `${openModule.module.code} — ${openModule.module.title.toUpperCase()}` : "MODULE"} accent={openModule?.course.track === "D" ? "var(--c-farmer)" : accent}>
        {openModule && (
          <div className="space-y-6">
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
              TRACK {openModule.course.track} · {openModule.course.title} · SOURCE {openModule.module.sourceRef}
            </p>
            {openModule.module.lessons.map((l) => (
              <LessonView
                key={`${l.id}-${l.locale}`}
                lesson={l}
                locale={locale}
                edu={edu}
                signedIn={!!user}
                done={r.completedLessons.includes(l.id)}
                accent={openModule.course.track === "D" ? "var(--c-farmer)" : accent}
                onCredential={(c) => onCredential(c)}
              />
            ))}
            {openModule.module.code === "D2" && <WorkedReceipt />}
            {openModule.module.assessments.map((a) => (
              <AssessmentPanel
                key={`${a.id}-${locale}`}
                assessment={a}
                locale={locale}
                edu={edu}
                signedIn={!!user}
                passed={r.passedAssessments.includes(a.id)}
                accent={openModule.course.track === "D" ? "var(--c-farmer)" : accent}
                onCredential={onCredential}
              />
            ))}
            {openModule.module.code === "D8" && <AttestationPanel locale={locale} edu={edu} r={r} accent="var(--c-farmer)" onCredential={(c) => onCredential(c)} />}
          </div>
        )}
      </Drawer>
    </AppSurface>
  );
}
