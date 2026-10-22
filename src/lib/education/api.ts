/**
 * Education client (spec §8). Every call goes to the security-definer RPCs
 * in supabase/migrations/20261022000000_education.sql; grading happens
 * there and the answer key never reaches the browser.
 *
 * Degrades in two honest steps:
 *   live     — the education RPCs answer (local stack, or a project with the migration)
 *   bundled  — they do not (migration pending / offline): the generated catalog
 *              is shown, readiness is a local preview, and assessments say why
 *              they are closed instead of pretending to grade.
 * Lesson completion queues on the device with a client-generated key and
 * syncs when the connection returns (spec §10: a triple sync is one event).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { outboxFlush, outboxRead, outboxWrite, useOnline } from '@/lib/offline';
import { CATALOG, type CatalogCourse } from './catalog.generated.ts';
import { CREDENTIAL_SPECS, GATED_ACTIONS, renderPolicyTokens } from './policy.ts';
import { localeSpec, resolve, t, type LocaleCode } from './i18n.ts';

export type EduMode = 'live' | 'bundled';

export interface ViewLesson {
  id: string;
  title: string;
  bodyMd: string;
  estMinutes: number;
  sourceRef: string;
  locale: string;
  localeResolvedFrom: string | null;
  translationStatus: string;
  legalReviewRequired: boolean;
  /** Lesson media manifest (audio/images on Supabase Storage; "tts" = device voice). */
  media?: { kind: string; url?: string; bytes: number; locale?: string }[];
}
export interface ViewAssessment { id: string; kind: 'knowledge_check' | 'scenario' | 'practical' | 'calibration'; title: string; policyRef: string | null; itemCount: number; recurring: boolean }
export interface ViewModule { id: string; code: string; title: string; sourceRef: string; lessons: ViewLesson[]; assessments: ViewAssessment[] }
export interface ViewCourse { id: string; slug: string; track: CatalogCourse['track']; title: string; credentialType: string | null; isGating: boolean; optional: boolean; modules: ViewModule[] }

export interface ReadinessCredential { type: string; label: string; state: string; stateLabel: string; issuedAt: string | null; expiresAt: string | null; isGating: boolean; issuance: string; driftBreaches: number }
export interface ReadinessAction { action: string; allowed: boolean; mode: 'ok' | 'warn' | 'block' | 'override' | 'signed_out'; moneyAdjacent?: boolean; credential?: string; state?: string; sentence?: string; remedy?: { module: string; minutes: number }; surface?: string | null }
export interface Readiness {
  preview: boolean;
  learnerId: string | null;
  locale: string;
  localeResolvedFrom: string | null;
  qcManager: boolean;
  credentials: ReadinessCredential[];
  actions: ReadinessAction[];
  completedLessons: string[];
  passedAssessments: string[];
  enrolledCourses: string[];
  attestations: { type: string; signedAt: string }[];
}

export interface AttemptItem { id: string; itemType: 'single_choice' | 'numeric'; prompt: string; options: { id: string; text: string }[] | null; locale: string }
export interface Attempt { attemptId: string; attemptNo: number; kind: string; title: string; passMark: string | null; items: AttemptItem[] }
export interface GradeResult { attemptId: string; score: string; passed: boolean; passMark?: string; items: { itemId: string; correct: boolean }[]; duplicate: boolean; credential?: { credentialType: string; event: string | null } | null }

const errorText = (e: { message?: string } | null) => e?.message?.replace(/^.*?:\s*/, '') ?? 'unreachable';

/* ---------------------------------------------------------------- catalog */

/** The bundled catalog resolved for a locale — the same rules the server applies. */
export function bundledCatalog(locale: LocaleCode): ViewCourse[] {
  const tryVi = locale === 'vi';
  return CATALOG.map((c) => ({
    id: c.id, slug: c.slug, track: c.track, credentialType: c.credentialType, isGating: c.isGating, optional: c.optional,
    title: t(locale, c.titleKey),
    modules: c.modules.map((m) => ({
      id: m.id, code: m.code, sourceRef: m.sourceRef, title: resolve(locale, m.titleKey).value,
      assessments: m.assessments,
      lessons: m.lessons.map((l) => {
        const vi = tryVi && l.vi;
        return {
          id: l.id, estMinutes: l.estMinutes, sourceRef: l.sourceRef, legalReviewRequired: l.legalReviewRequired,
          title: renderPolicyTokens(vi ? l.vi!.title : l.title),
          bodyMd: renderPolicyTokens(vi ? l.vi!.bodyMd : l.bodyMd),
          locale: vi ? 'vi' : 'en',
          localeResolvedFrom: vi || locale === 'en' ? null : 'en',
          translationStatus: vi ? 'machine' : 'source',
        };
      }),
    })),
  }));
}

/* ---------------------------------------------------------------- readiness preview */

/** Offline / pre-migration preview: holds nothing, sentences from the bundled catalog. */
export function previewReadiness(locale: LocaleCode, catalog: ViewCourse[]): Readiness {
  const modules = catalog.flatMap((c) => c.modules);
  return {
    preview: true, learnerId: null, locale, localeResolvedFrom: null, qcManager: false,
    credentials: CREDENTIAL_SPECS.map((s) => ({
      type: s.credentialType, label: t(locale, `cred.${s.credentialType}`), state: 'not_held', stateLabel: t(locale, 'state.not_held'),
      issuedAt: null, expiresAt: null, isGating: s.isGating, issuance: s.issuance, driftBreaches: 0,
    })),
    actions: GATED_ACTIONS.map((g) => {
      const course = catalog.find((c) => c.credentialType === g.requiresCredential || (g.requiresCredential === 'COLLECTOR_PASSTHROUGH_ATTESTED' && c.track === 'D'));
      const first = g.requiresCredential === 'COLLECTOR_PASSTHROUGH_ATTESTED' ? modules.find((m) => m.code === g.remedyModule) : course?.modules[0];
      const minutes = g.requiresCredential === 'COLLECTOR_PASSTHROUGH_ATTESTED'
        ? (first?.lessons.reduce((n, l) => n + l.estMinutes, 0) ?? 0)
        : (course?.modules.flatMap((m) => m.lessons).reduce((n, l) => n + l.estMinutes, 0) ?? 0);
      const mode = g.moneyAdjacent ? 'block' : 'warn';
      const path = t(locale, 'path.module', { code: first?.code ?? g.remedyModule, title: first?.title ?? '' });
      const sentence = t(locale, mode === 'block' ? 'block.template' : 'warn.template', {
        action: t(locale, g.labelKey), credential: t(locale, `cred.${g.requiresCredential}`), reason: t(locale, 'reason.missing'),
        path, 'estimated time': t(locale, 'unit.minutes', { n: Math.max(minutes, 1) }),
      });
      return { action: g.action, allowed: mode !== 'block', mode, moneyAdjacent: g.moneyAdjacent, credential: g.requiresCredential, state: 'not_held', sentence, remedy: { module: first?.code ?? g.remedyModule, minutes }, surface: g.surface };
    }),
    completedLessons: [], passedAssessments: [], enrolledCourses: [], attestations: [],
  };
}

/* ---------------------------------------------------------------- offline outbox */

interface QueuedCompletion { lessonId: string; seconds: number; key: string; queuedAt: string }
const OUTBOX = 'edu-lessons';

export function queuedCompletions(): QueuedCompletion[] {
  return outboxRead<QueuedCompletion>(OUTBOX);
}

function enqueue(item: QueuedCompletion) {
  const items = queuedCompletions();
  if (!items.some((i) => i.lessonId === item.lessonId)) outboxWrite(OUTBOX, [...items, item]);
}

async function sendCompletion(item: QueuedCompletion): Promise<boolean> {
  const { error } = await supabase.rpc('edu_complete_lesson', { p_lesson: item.lessonId, p_seconds: item.seconds, p_key: item.key });
  return !error;
}

/* ---------------------------------------------------------------- locale preference */

const LOCALE_KEY = 'auctum:edu-locale';
export function storedLocale(): LocaleCode | null {
  try {
    const v = localStorage.getItem(LOCALE_KEY);
    return v && localeSpec(v) ? (v as LocaleCode) : null;
  } catch {
    return null;
  }
}
export function storeLocale(code: LocaleCode) {
  try {
    localStorage.setItem(LOCALE_KEY, code);
  } catch {
    /* storage blocked — the choice lasts for this visit */
  }
}

/* ---------------------------------------------------------------- hook */

export function useEducation(locale: LocaleCode, signedIn: boolean) {
  const online = useOnline();
  const [mode, setMode] = useState<EduMode>('bundled');
  const [liveCatalog, setLiveCatalog] = useState<ViewCourse[] | null>(null);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [queued, setQueued] = useState<number>(() => queuedCompletions().length);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cat = await supabase.rpc('edu_catalog', { p_locale: locale });
      if (cancelled) return;
      if (cat.error || !cat.data?.courses?.length) {
        setMode('bundled');
        setLiveCatalog(null);
        setReadiness(null);
        return;
      }
      setMode('live');
      setLiveCatalog(cat.data.courses as ViewCourse[]);
      const rd = await supabase.rpc('edu_readiness', { p_locale: locale });
      if (!cancelled) setReadiness(rd.error ? null : (rd.data as Readiness));
    })();
    return () => {
      cancelled = true;
    };
  }, [locale, signedIn, tick]);

  // flush queued completions and offline answers whenever we are online, signed in and the API is live
  useEffect(() => {
    if (!online || !signedIn || mode !== 'live') return;
    if (queuedCompletions().length) {
      void outboxFlush<QueuedCompletion>(OUTBOX, sendCompletion).then((r) => {
        setQueued(r.left);
        if (r.sent) refresh();
      });
    }
    if (queuedAnswers()) void flushOfflineAnswers().then((n) => n && refresh());
  }, [online, signedIn, mode, refresh]);

  const catalog = useMemo(() => liveCatalog ?? bundledCatalog(locale), [liveCatalog, locale]);
  const shownReadiness = useMemo(() => readiness ?? previewReadiness(locale, catalog), [readiness, locale, catalog]);

  /** Mark a lesson complete: live → RPC; otherwise queued on this device. */
  const completeLesson = useCallback(
    async (lessonId: string, seconds: number): Promise<{ state: 'done' | 'queued' | 'needs_sign_in'; note?: string; credential?: GradeResult['credential'] }> => {
      if (!signedIn) return { state: 'needs_sign_in' };
      const item: QueuedCompletion = { lessonId, seconds, key: crypto.randomUUID(), queuedAt: new Date().toISOString() };
      if (online && mode === 'live') {
        const { data, error } = await supabase.rpc('edu_complete_lesson', { p_lesson: lessonId, p_seconds: seconds, p_key: item.key });
        if (!error) {
          refresh();
          return { state: 'done', credential: (data as { credential?: GradeResult['credential'] })?.credential ?? null };
        }
      }
      enqueue(item);
      setQueued(queuedCompletions().length);
      return { state: 'queued' };
    },
    [signedIn, online, mode, refresh]
  );

  const startAttempt = useCallback(async (assessmentId: string): Promise<{ attempt?: Attempt; error?: string }> => {
    const { data, error } = await supabase.rpc('edu_start_attempt', { p_assessment: assessmentId, p_locale: locale });
    return error ? { error: errorText(error) } : { attempt: data as Attempt };
  }, [locale]);

  const submitAttempt = useCallback(async (attemptId: string, responses: Record<string, string>): Promise<{ result?: GradeResult; error?: string }> => {
    const { data, error } = await supabase.rpc('edu_submit_attempt', { p_attempt: attemptId, p_responses: responses, p_key: crypto.randomUUID() });
    if (!error) refresh();
    return error ? { error: errorText(error) } : { result: data as GradeResult };
  }, [refresh]);

  const signAttestation = useCallback(async (name: string): Promise<{ error?: string; credential?: GradeResult['credential'] }> => {
    const { data, error } = await supabase.rpc('edu_sign_attestation', { p_type: 'collector_passthrough', p_signed_name: name, p_content_version: 1 });
    if (!error) refresh();
    return error ? { error: errorText(error) } : { credential: (data as { credential?: GradeResult['credential'] }).credential };
  }, [refresh]);

  return { mode, online, catalog, readiness: shownReadiness, queued, refresh, completeLesson, startAttempt, submitAttempt, signAttestation };
}

/* ---------------------------------------------------------------- offline assessments */

// An attempt is started online (items arrive without the key); answers made offline queue
// here and are graded by the server when the device reconnects.
const ATTEMPTS = "auctum:edu-attempts";
const ANSWERS = "edu-answers";
interface QueuedAnswers { attemptId: string; assessmentId: string; responses: Record<string, string>; key: string; at: string }

export function savedAttempts(): Record<string, Attempt> {
  try {
    return JSON.parse(localStorage.getItem(ATTEMPTS) ?? "{}") as Record<string, Attempt>;
  } catch {
    return {};
  }
}
function writeAttempts(v: Record<string, Attempt>) {
  try {
    localStorage.setItem(ATTEMPTS, JSON.stringify(v));
  } catch {
    /* storage blocked */
  }
}

export async function saveAttemptForOffline(assessmentId: string, locale: LocaleCode): Promise<{ attempt?: Attempt; error?: string }> {
  const { data, error } = await supabase.rpc('edu_start_attempt', { p_assessment: assessmentId, p_locale: locale });
  if (error) return { error: errorText(error) };
  writeAttempts({ ...savedAttempts(), [assessmentId]: data as Attempt });
  return { attempt: data as Attempt };
}

export function queueOfflineAnswers(assessmentId: string, attempt: Attempt, responses: Record<string, string>) {
  outboxWrite(ANSWERS, [...outboxRead<QueuedAnswers>(ANSWERS), { attemptId: attempt.attemptId, assessmentId, responses, key: crypto.randomUUID(), at: new Date().toISOString() }]);
  const a = savedAttempts();
  delete a[assessmentId];
  writeAttempts(a);
}

/** Drop a saved attempt once it has been graded online. */
export function forgetAttempt(assessmentId: string) {
  const a = savedAttempts();
  if (!(assessmentId in a)) return;
  delete a[assessmentId];
  writeAttempts(a);
}

export const queuedAnswers = () => outboxRead<QueuedAnswers>(ANSWERS).length;

/** Grade queued offline answers now (the server is idempotent on the attempt). */
export async function flushOfflineAnswers(): Promise<number> {
  const r = await outboxFlush<QueuedAnswers>(ANSWERS, async (q) => {
    const { error } = await supabase.rpc('edu_submit_attempt', { p_attempt: q.attemptId, p_responses: q.responses, p_key: q.key });
    return !error;
  });
  return r.sent;
}

/* ---------------------------------------------------------------- co-op channels */

export interface Channel { id: string; slug: string; name: string; announcement_md: string; locale: string; course_ids: string[]; published: boolean; account_id: string }

export async function myChannels(): Promise<Channel[]> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return [];
  const { data } = await supabase.from('edu_channels').select('*').eq('account_id', u.user.id).order('updated_at', { ascending: false });
  return (data as Channel[] | null) ?? [];
}

export async function saveChannel(c: { slug: string; name: string; announcement: string; locale: string; courseIds: string[]; published: boolean }): Promise<{ channel?: Channel; error?: string }> {
  const { data, error } = await supabase.rpc('edu_save_channel', { p_slug: c.slug, p_name: c.name, p_announcement: c.announcement, p_locale: c.locale, p_courses: c.courseIds, p_published: c.published });
  return error ? { error: errorText(error) } : { channel: data as Channel };
}

export async function loadChannel(slug: string): Promise<Channel | null> {
  const { data } = await supabase.from('edu_channels').select('*').eq('slug', slug.toLowerCase()).maybeSingle();
  return (data as Channel | null) ?? null;
}

/* ---------------------------------------------------------------- assessor + QC desk */

export async function recordPractical(assessmentId: string, subject: string, measured: Record<string, unknown>, pass: boolean) {
  const { data, error } = await supabase.rpc('edu_record_practical', { p_assessment: assessmentId, p_subject: subject, p_measured: measured, p_pass: pass, p_key: crypto.randomUUID() });
  return error ? { error: errorText(error) } : { result: data as { passed: boolean; score: string | null; credential?: GradeResult['credential'] } };
}

export async function recordCalibration(kind: 'cupping' | 'documents', subject: string, points: Array<Record<string, unknown>>) {
  const { data, error } = await supabase.rpc('edu_record_calibration', { p_kind: kind, p_subject: subject, p_points: points, p_key: crypto.randomUUID() });
  return error ? { error: errorText(error) } : { result: data as Record<string, unknown> };
}

export async function grantOverride(subject: string, action: string, reason: string, hours: number) {
  const { data, error } = await supabase.rpc('edu_override', { p_subject: subject, p_action: action, p_reason: reason, p_hours: hours });
  return error ? { error: errorText(error) } : { result: data as { overrideId: string } };
}

/** Point-of-work gate check (Intake QC and friends). Null when the API is unavailable. */
export async function checkGate(action: string, locale: LocaleCode): Promise<ReadinessAction | null> {
  const { data, error } = await supabase.rpc('edu_can', { p_action: action, p_locale: locale });
  return error ? null : (data as ReadinessAction);
}
