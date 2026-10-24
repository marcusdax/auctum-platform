/**
 * Education string catalog (Localization Addendum v1.1 §9–§10).
 *
 * The learner-facing string surface: track and module titles, credential
 * labels, credential states, assessment kinds, the block-state template
 * (D12) and the Learn page chrome. Codes are never translated (§9.2) —
 * only display labels keyed by them.
 *
 * Provenance per string:
 *   source    — English canonical (spec §3)
 *   supplied  — taken from the addendum where its title matches spec §3
 *   machine   — new in this build; `translation_status: machine`, needs review
 * Every mismatch between the addendum and spec §3 is listed in
 * docs/education-localization.md. Swiss Italian and Romansh are out of
 * scope (decided 2026-10-21); de-CH is derived from de by the ß → ss rule.
 */

export type LocaleCode =
  | 'en' | 'vi' | 'de' | 'de-CH' | 'fr' | 'fr-CH' | 'es-419' | 'es-ES'
  | 'pt-BR' | 'pt-PT' | 'zh-Hans' | 'zh-Hant' | 'sv';

export interface LocaleSpec {
  code: LocaleCode;
  label: string;
  /** Resolution order after the locale itself. */
  fallback: LocaleCode[];
  variantOf?: LocaleCode;
  /** `ss` = Swiss orthography (ß → ss). */
  orthography?: 'ss';
  /** Restricts which keys the locale supplies (others fall back). */
  scope?: 'track-f-only' | 'track-c-eu-compliance';
  authoritative?: 'all' | 'track-d';
  /** BCP-47 tag used for speech and number formatting. */
  speech: string;
}

export const LOCALES: readonly LocaleSpec[] = [
  { code: 'en', label: 'English', fallback: [], authoritative: 'all', speech: 'en-US' },
  { code: 'vi', label: 'Tiếng Việt', fallback: ['en'], authoritative: 'track-d', speech: 'vi-VN' },
  { code: 'de', label: 'Deutsch', fallback: ['en'], speech: 'de-DE' },
  { code: 'de-CH', label: 'Deutsch (Schweiz)', fallback: ['de', 'en'], variantOf: 'de', orthography: 'ss', speech: 'de-CH' },
  { code: 'fr', label: 'Français', fallback: ['en'], speech: 'fr-FR' },
  { code: 'fr-CH', label: 'Français (Suisse)', fallback: ['fr', 'en'], variantOf: 'fr', speech: 'fr-CH' },
  { code: 'es-419', label: 'Español (Latinoamérica)', fallback: ['en'], speech: 'es-419' },
  { code: 'es-ES', label: 'Español (España)', fallback: ['es-419', 'en'], variantOf: 'es-419', speech: 'es-ES' },
  { code: 'pt-BR', label: 'Português (Brasil)', fallback: ['en'], speech: 'pt-BR' },
  { code: 'pt-PT', label: 'Português (Portugal)', fallback: ['pt-BR', 'en'], variantOf: 'pt-BR', scope: 'track-c-eu-compliance', speech: 'pt-PT' },
  { code: 'zh-Hans', label: '简体中文', fallback: ['en'], speech: 'zh-CN' },
  { code: 'zh-Hant', label: '繁體中文', fallback: ['zh-Hans', 'en'], variantOf: 'zh-Hans', scope: 'track-f-only', speech: 'zh-TW' },
  { code: 'sv', label: 'Svenska', fallback: ['en'], speech: 'sv-SE' },
];

export function localeSpec(code: string): LocaleSpec | undefined {
  return LOCALES.find((l) => l.code === code);
}

/** Best supported locale for a browser language tag (e.g. "vi-VN" → vi, "de-CH" → de-CH). */
export function matchLocale(tag: string | undefined | null): LocaleCode {
  if (!tag) return 'en';
  const t = tag.toLowerCase();
  const exact = LOCALES.find((l) => l.code.toLowerCase() === t);
  if (exact) return exact.code;
  if (t.startsWith('zh')) return t.includes('hant') || t.endsWith('tw') || t.endsWith('hk') ? 'zh-Hant' : 'zh-Hans';
  if (t.startsWith('es')) return t === 'es-es' ? 'es-ES' : 'es-419';
  if (t.startsWith('pt')) return t === 'pt-pt' ? 'pt-PT' : 'pt-BR';
  if (t === 'de-ch' || t === 'gsw') return 'de-CH';
  if (t === 'fr-ch') return 'fr-CH';
  const base = LOCALES.find((l) => l.code === t.slice(0, 2));
  return base ? base.code : 'en';
}

// ---------------------------------------------------------------------------
// English canonical (spec §3). Module titles carry no code; the UI prints it.
// ---------------------------------------------------------------------------

export const EN: Record<string, string> = {
  'track.A': 'Cupper Certification',
  'track.B': 'Retained Sample Custody',
  'track.C': 'Exception Handling & Disposition',
  'track.D': 'Producer & Collector',
  'track.E': 'Document Intake & Operator Calibration',
  'track.F': 'Buyer Literacy',
  'track.G': 'Fermentation Processing',

  'module.A1': 'Why cupping is not an art',
  'module.A2': 'Sensory acuity',
  'module.A3': 'The lexicon',
  'module.A4': 'Consistency',
  'module.A5': 'The scorecard',
  'module.A6': 'Tolerance bands and red flags',
  'module.A7': 'Cupping inside an exception',
  'module.A8': 'Room, water, roast',
  'module.B1': 'Why the sample is evidence',
  'module.B2': 'The pull',
  'module.B3': 'Seal and label',
  'module.B4': 'Dual verification',
  'module.B5': 'Cabinet discipline',
  'module.B6': 'Access and custody log',
  'module.B7': 'Retention and destruction',
  'module.B8': 'When it goes wrong',
  'module.C1': 'The five-phase lifecycle',
  'module.C2': 'Tier classification',
  'module.C3': 'The four dispositions',
  'module.C4': 'The re-pricing model',
  'module.C5': 'Fault attribution',
  'module.C6': 'Claims and escalation',
  'module.C7': 'The producer-side asymmetry',
  'module.C8': 'Counter-evidence and the appeal',
  'module.D1': 'You are paid twice',
  'module.D2': 'Reading your True Price Receipt',
  'module.D3': 'What a cup score is',
  'module.D4': 'The five tiers',
  'module.D5': 'Moisture and drying',
  'module.D6': 'Disclosing a protocol deviation',
  'module.D7': 'Your rights',
  'module.D8': 'Collector obligations',
  'module.E1': 'The queue discipline',
  'module.E2': 'Accept-all-green, then the rest',
  'module.E3': 'Critical fields are read off the image, every time',
  'module.E4': 'Matching',
  'module.E5': 'Rejection without penalty',
  'module.E6': 'Issuer class',
  'module.E7': 'Exceptions',
  'module.F1': 'Reading a verification record',
  'module.F2': 'Samples and custody',
  'module.F3': 'Documentation',
  'module.G1': 'Reading a Field Manual process',
  'module.G2': 'Readings: pH, Brix, temperature, time',
  'module.G3': 'Endpoints',
  'module.G4': 'QC SOP check forms',
  'module.G5': 'Ledger QC verification',

  'cred.CUPPER_TIER_1': 'Cupper Tier 1',
  'cred.CUPPER_TIER_2': 'Cupper Tier 2',
  'cred.CUPPER_PANEL': 'Cupper Panel',
  'cred.SAMPLE_CUSTODY': 'Sample Custody',
  'cred.EXCEPTION_ADJUDICATOR': 'Exception Adjudicator',
  'cred.DOC_OPERATOR': 'Document Operator',
  'cred.COLLECTOR_PASSTHROUGH_ATTESTED': 'Collector Pass-through Attestation',
  'cred.PRODUCER_ONBOARDED': 'Producer Onboarded',

  'state.active': 'active',
  'state.expiring': 'expiring',
  'state.stale': 'stale',
  'state.probation': 'probation',
  'state.lapsed': 'lapsed',
  'state.not_held': 'not held',

  'kind.knowledge_check': 'knowledge check',
  'kind.scenario': 'scenario',
  'kind.practical': 'practical',
  'kind.calibration': 'calibration',

  'block.template': 'You are blocked from {action}. Missing: {credential}. Reason: {reason}. Shortest path: {path} ({estimated time}).',
  'warn.template': 'Warning for {action}: {credential} is {reason}. Shortest path: {path} ({estimated time}).',
  'reason.missing': 'not yet earned',
  'reason.lapsed': 'lapsed — renewal is due',
  'reason.probation': 'on probation after calibration drift',
  'reason.stale': 'earned against superseded content',
  'reason.expiring': 'about to expire',
  'path.module': '{code} · {title}',
  'unit.minutes': '{n} min',

  'action.cupping_check': 'recording a cup score on a standard quality check',
  'action.tier1_exception': 'cupping for a Tier 1 exception',
  'action.sample_pull': 'signing a retained-sample pull',
  'action.cabinet_access': 'entering a cabinet access log entry',
  'action.destruction_witness': 'witnessing a sample destruction',
  'action.tier2_disposition': 'signing a Tier 2 disposition',
  'action.accept_ocr': 'accepting OCR results in document intake',
  'action.collector_status': 'holding collector partner status',

  'ui.readiness': 'Readiness',
  'ui.readiness_lead': 'What you hold, what expires, what you are blocked from — and the shortest way through.',
  'ui.credentials': 'Credentials',
  'ui.blocked': 'Blocked or warned',
  'ui.none_blocked': 'Nothing is blocked. Every authority you hold is current.',
  'ui.tracks': 'Tracks',
  'ui.lessons': '{n} lessons',
  'ui.enroll': 'Enroll',
  'ui.enrolled': 'Enrolled',
  'ui.complete_lesson': 'Mark lesson complete',
  'ui.completed': 'Completed',
  'ui.queued': 'Saved on this device — syncs when you are online',
  'ui.start_assessment': 'Start assessment',
  'ui.submit': 'Submit for grading',
  'ui.passed': 'Passed',
  'ui.not_yet': 'Not yet',
  'ui.retry': 'Re-sit',
  'ui.graded_on_server': 'Graded on the server — the answer key never reaches this device.',
  'ui.sign_in_to_sit': 'Sign in to sit assessments and earn credentials.',
  'ui.pending_migration': 'Assessments open once the education database update is applied.',
  'ui.practical_note': 'Practical — assessed in person by a credentialed assessor; the platform records the result.',
  'ui.calibration_note': 'Calibration — a recurring measure against the reference set, not a one-time exam.',
  'ui.attestation': 'Sign the pass-through attestation',
  'ui.attest_name': 'Full legal name',
  'ui.attest_confirm': 'I affirm the pass-through terms above.',
  'ui.sign': 'Sign',
  'ui.signed': 'Signed',
  'ui.language': 'Language',
  'ui.fallback_note': 'Not yet translated — shown in {locale}.',
  'ui.machine_note': 'Machine translation — awaiting review.',
  'ui.legal_note': 'Contractual text: the English agreement governs.',
  'ui.doctrine': 'PRODUCER_ONBOARDED is advisory and never gates payment. No credential may gate a floor payment. Education does not feed the Trust score.',
  'ui.expires': 'expires {date}',
  'ui.no_expiry': 'does not expire',
  'ui.advisory': 'advisory — never gates',
  'ui.listen': 'Listen',
  'ui.stop': 'Stop',
  'ui.go_to': 'Go to {module}',
  'ui.optional': 'Optional',
  'ui.demo_readiness': 'Sample readiness — sign in to see your own.',
  'ui.offline': 'Offline — lessons are served from this device',
};

// ---------------------------------------------------------------------------
// Supplied by the addendum (§10) where its title matches spec §3.
// ---------------------------------------------------------------------------

type Table = Record<string, string>;

const SUPPLIED: Partial<Record<LocaleCode, Table>> = {
  de: {
    'track.A': 'Cupper-Zertifizierung', 'track.B': 'Verwahrung von Rückstellmustern', 'track.C': 'Ausnahmebehandlung & Disposition',
    'track.D': 'Produzent & Sammler', 'track.E': 'Dokumentenerfassung & Bedienerkalibrierung', 'track.F': 'Käuferkompetenz',
    'module.A2': 'Sensorische Schärfe', 'module.A5': 'Die Scorecard', 'module.A6': 'Toleranzbänder & rote Flaggen', 'module.A7': 'Cupping innerhalb einer Ausnahme',
    'module.B3': 'Siegel & Etikett', 'module.B4': 'Doppelte Verifizierung', 'module.B5': 'Schrankdisziplin', 'module.B6': 'Zugangs- & Verwahrungsprotokoll',
    'module.B7': 'Aufbewahrung & Vernichtung', 'module.B8': 'Wenn es schiefgeht',
    'module.C1': 'Der fünfphasige Lebenszyklus', 'module.C2': 'Stufenklassifizierung', 'module.C3': 'Die vier Dispositionen', 'module.C4': 'Das Neupreis-Modell',
    'module.C5': 'Fehlerzurechnung', 'module.C6': 'Ansprüche & Eskalation', 'module.C7': 'Die produzentenseitige Asymmetrie', 'module.C8': 'Gegenevidenz & der Einspruch',
    'module.D1': 'Sie werden zweimal bezahlt', 'module.D3': 'Was ein Tassen-Score ist', 'module.D4': 'Die fünf Stufen', 'module.D5': 'Feuchtigkeit & Trocknung',
    'module.D6': 'Offenlegung von Protokollabweichungen', 'module.D7': 'Ihre Rechte', 'module.D8': 'Pflichten des Sammlers',
    'cred.CUPPER_TIER_1': 'Cupper Tier 1', 'cred.CUPPER_TIER_2': 'Cupper Tier 2', 'cred.CUPPER_PANEL': 'Cupper-Panel', 'cred.SAMPLE_CUSTODY': 'Musterverwahrung',
    'cred.EXCEPTION_ADJUDICATOR': 'Ausnahme-Entscheider', 'cred.DOC_OPERATOR': 'Dokumentenoperator', 'cred.COLLECTOR_PASSTHROUGH_ATTESTED': 'Sammler-Durchleitungsbestätigung', 'cred.PRODUCER_ONBOARDED': 'Produzent eingeführt',
    'state.active': 'aktiv', 'state.expiring': 'auslaufend', 'state.stale': 'veraltet', 'state.lapsed': 'abgelaufen',
    'kind.knowledge_check': 'Wissensprüfung', 'kind.scenario': 'Szenario', 'kind.practical': 'praktisch', 'kind.calibration': 'Kalibrierung',
    'block.template': 'Sie sind für {action} gesperrt. Fehlt: {credential}. Grund: {reason}. Kürzester Weg: {path} ({estimated time}).',
  },
  fr: {
    'track.A': 'Certification de dégustateur', 'track.B': 'Conservation des échantillons de référence', 'track.C': 'Traitement des exceptions et disposition',
    'track.D': 'Producteur et collecteur', 'track.E': 'Réception des documents et calibration des opérateurs', 'track.F': "Compétences de l'acheteur",
    'module.A2': 'Acuité sensorielle', 'module.A5': 'La fiche de score', 'module.A6': "Bandes de tolérance et signaux d'alerte", 'module.A7': "Dégustation dans le cadre d'une exception",
    'module.B3': 'Scellé et étiquette', 'module.B4': 'Double vérification', 'module.B5': 'Discipline du cabinet', 'module.B6': "Registre d'accès et de garde",
    'module.B7': 'Conservation et destruction', 'module.B8': 'Quand ça tourne mal',
    'module.C1': 'Le cycle de vie en cinq phases', 'module.C2': 'Classification par niveau', 'module.C3': 'Les quatre dispositions', 'module.C4': 'Le modèle de réévaluation des prix',
    'module.C5': 'Attribution de la faute', 'module.C6': 'Réclamations et escalade', 'module.C7': "L'asymétrie côté producteur", 'module.C8': "Contre-preuve et l'appel",
    'module.D1': 'Vous êtes payé deux fois', 'module.D3': "Ce qu'est un score de tasse", 'module.D4': 'Les cinq niveaux', 'module.D5': 'Humidité et séchage',
    'module.D6': 'Divulgation des écarts au protocole', 'module.D7': 'Vos droits', 'module.D8': 'Obligations du collecteur',
    'cred.CUPPER_TIER_1': 'Dégustateur Tier 1', 'cred.CUPPER_TIER_2': 'Dégustateur Tier 2', 'cred.CUPPER_PANEL': 'Panel de dégustateurs', 'cred.SAMPLE_CUSTODY': "Garde d'échantillons",
    'cred.EXCEPTION_ADJUDICATOR': 'Arbitre des exceptions', 'cred.DOC_OPERATOR': 'Opérateur documentaire', 'cred.COLLECTOR_PASSTHROUGH_ATTESTED': 'Attestation de transparence du collecteur', 'cred.PRODUCER_ONBOARDED': 'Producteur intégré',
    'state.active': 'actif', 'state.expiring': 'expirant', 'state.stale': 'obsolète', 'state.lapsed': 'expiré',
    'kind.knowledge_check': 'contrôle des connaissances', 'kind.scenario': 'scénario', 'kind.practical': 'pratique', 'kind.calibration': 'calibration',
    'block.template': 'Vous êtes bloqué pour {action}. Manquant : {credential}. Raison : {reason}. Chemin le plus court : {path} ({estimated time}).',
  },
  'es-419': {
    'track.A': 'Certificación de catador', 'track.B': 'Custodia de muestras de retención', 'track.C': 'Gestión de excepciones y disposición',
    'track.D': 'Productor y colector', 'track.E': 'Recepción de documentos y calibración de operadores', 'track.F': 'Alfabetización del comprador',
    'module.A2': 'Agudeza sensorial', 'module.A5': 'La tarjeta de puntuación', 'module.A6': 'Bandas de tolerancia y señales de alerta', 'module.A7': 'Catación dentro de una excepción',
    'module.B3': 'Sello y etiqueta', 'module.B4': 'Verificación dual', 'module.B5': 'Disciplina del gabinete', 'module.B6': 'Registro de acceso y custodia',
    'module.B7': 'Retención y destrucción', 'module.B8': 'Cuando algo sale mal',
    'module.C1': 'El ciclo de vida de cinco fases', 'module.C2': 'Clasificación por nivel', 'module.C3': 'Las cuatro disposiciones', 'module.C4': 'El modelo de reajuste de precios',
    'module.C5': 'Atribución de la culpa', 'module.C6': 'Reclamaciones y escalamiento', 'module.C7': 'La asimetría del lado productor', 'module.C8': 'Contraevidencia y la apelación',
    'module.D1': 'Se le paga dos veces', 'module.D3': 'Qué es una puntuación de taza', 'module.D4': 'Los cinco niveles', 'module.D5': 'Humedad y secado',
    'module.D6': 'Divulgación de desviaciones del protocolo', 'module.D7': 'Sus derechos', 'module.D8': 'Obligaciones del colector',
    'cred.CUPPER_TIER_1': 'Catador Tier 1', 'cred.CUPPER_TIER_2': 'Catador Tier 2', 'cred.CUPPER_PANEL': 'Panel de catadores', 'cred.SAMPLE_CUSTODY': 'Custodia de muestras',
    'cred.EXCEPTION_ADJUDICATOR': 'Árbitro de excepciones', 'cred.DOC_OPERATOR': 'Operador documental', 'cred.COLLECTOR_PASSTHROUGH_ATTESTED': 'Atestación de transparencia del colector', 'cred.PRODUCER_ONBOARDED': 'Productor incorporado',
    'state.active': 'activo', 'state.expiring': 'por vencer', 'state.stale': 'obsoleto', 'state.lapsed': 'vencido',
    'kind.knowledge_check': 'verificación de conocimientos', 'kind.scenario': 'escenario', 'kind.practical': 'práctica', 'kind.calibration': 'calibración',
    'block.template': 'Está bloqueado para {action}. Falta: {credential}. Motivo: {reason}. Ruta más corta: {path} ({estimated time}).',
  },
  'pt-BR': {
    'track.A': 'Certificação de provador', 'track.B': 'Custódia de amostras retidas', 'track.C': 'Tratamento de exceções e disposição',
    'track.D': 'Produtor e coletor', 'track.E': 'Recepção de documentos e calibração de operadores', 'track.F': 'Letramento do comprador',
    'module.A2': 'Acuidade sensorial', 'module.A5': 'O cartão de pontuação', 'module.A6': 'Faixas de tolerância e sinais de alerta', 'module.A7': 'Prova de xícara dentro de uma exceção',
    'module.B3': 'Selo e etiqueta', 'module.B4': 'Verificação dupla', 'module.B5': 'Disciplina do armário', 'module.B6': 'Registro de acesso e custódia',
    'module.B7': 'Retenção e destruição', 'module.B8': 'Quando dá errado',
    'module.C1': 'O ciclo de vida em cinco fases', 'module.C2': 'Classificação por nível', 'module.C3': 'As quatro disposições', 'module.C4': 'O modelo de reajuste de preços',
    'module.C5': 'Atribuição de culpa', 'module.C6': 'Reclamações e escalonamento', 'module.C7': 'A assimetria do lado do produtor', 'module.C8': 'Contraevidência e o recurso',
    'module.D1': 'Você é pago duas vezes', 'module.D3': 'O que é uma pontuação de xícara', 'module.D4': 'Os cinco níveis', 'module.D5': 'Umidade e secagem',
    'module.D6': 'Divulgação de desvios de protocolo', 'module.D7': 'Seus direitos', 'module.D8': 'Obrigações do coletor',
    'cred.CUPPER_TIER_1': 'Provador Tier 1', 'cred.CUPPER_TIER_2': 'Provador Tier 2', 'cred.CUPPER_PANEL': 'Painel de provadores', 'cred.SAMPLE_CUSTODY': 'Custódia de amostras',
    'cred.EXCEPTION_ADJUDICATOR': 'Árbitro de exceções', 'cred.DOC_OPERATOR': 'Operador documental', 'cred.COLLECTOR_PASSTHROUGH_ATTESTED': 'Atestação de transparência do coletor', 'cred.PRODUCER_ONBOARDED': 'Produtor integrado',
    'state.active': 'ativo', 'state.expiring': 'expirando', 'state.stale': 'obsoleto', 'state.lapsed': 'vencido',
    'kind.knowledge_check': 'verificação de conhecimento', 'kind.scenario': 'cenário', 'kind.practical': 'prático', 'kind.calibration': 'calibração',
    'block.template': 'Você está bloqueado para {action}. Faltando: {credential}. Motivo: {reason}. Caminho mais curto: {path} ({estimated time}).',
  },
  'zh-Hans': {
    'track.A': '杯测师认证', 'track.B': '留存样品保管', 'track.C': '异常处理与处置', 'track.D': '生产者与收集商', 'track.E': '单据接收与操作员校准', 'track.F': '买家素养',
    'module.A2': '感官敏锐度', 'module.A5': '评分卡', 'module.A6': '容差区间与红旗信号', 'module.A7': '异常情形下的杯测',
    'module.B3': '封条与标签', 'module.B4': '双重验证', 'module.B5': '样品柜管理规范', 'module.B6': '访问与保管日志', 'module.B7': '留存与销毁', 'module.B8': '出问题时怎么办',
    'module.C1': '五阶段生命周期', 'module.C2': '层级分类', 'module.C3': '四种处置方式', 'module.C4': '重新定价模型', 'module.C5': '责任归属', 'module.C6': '索赔与升级',
    'module.C7': '生产端的非对称性', 'module.C8': '反证与申诉',
    'module.D1': '您获得两次付款', 'module.D3': '什么是杯测分数', 'module.D4': '五个层级', 'module.D5': '水分与干燥', 'module.D6': '披露规程偏差', 'module.D7': '您的权利', 'module.D8': '收集商义务',
    'cred.CUPPER_TIER_1': '杯测师一级', 'cred.CUPPER_TIER_2': '杯测师二级', 'cred.CUPPER_PANEL': '杯测小组', 'cred.SAMPLE_CUSTODY': '样品保管',
    'cred.EXCEPTION_ADJUDICATOR': '异常裁定员', 'cred.DOC_OPERATOR': '单据操作员', 'cred.COLLECTOR_PASSTHROUGH_ATTESTED': '收集商直通认证', 'cred.PRODUCER_ONBOARDED': '生产者已入门',
    'state.active': '有效', 'state.expiring': '即将到期', 'state.stale': '已过时', 'state.lapsed': '已失效',
    'kind.knowledge_check': '知识检查', 'kind.scenario': '情景', 'kind.practical': '实操', 'kind.calibration': '校准',
    'block.template': '您已被禁止{action}。缺少：{credential}。原因：{reason}。最短路径：{path}（{estimated time}）。',
  },
  sv: {
    'track.A': 'Kopparcertifiering', 'track.B': 'Förvaring av referensprover', 'track.C': 'Hantering av undantag och disposition',
    'track.D': 'Producent och uppsamlare', 'track.E': 'Dokumentmottagning och operatörskalibrering', 'track.F': 'Köparkompetens',
    'module.A2': 'Sensorisk skärpa', 'module.A5': 'Resultatkortet', 'module.A6': 'Toleransband och varningsflaggor', 'module.A7': 'Koppning inom ett undantag',
    'module.B3': 'Försegling och etikett', 'module.B4': 'Dubbel verifiering', 'module.B5': 'Skåpsdisciplin', 'module.B6': 'Åtkomst- och förvaringslogg',
    'module.B7': 'Bevarande och förstöring', 'module.B8': 'När det går fel',
    'module.C1': 'Livscykeln i fem faser', 'module.C2': 'Nivåklassificering', 'module.C3': 'De fyra dispositionerna', 'module.C4': 'Omprissättningsmodellen',
    'module.C5': 'Felattribuering', 'module.C6': 'Anspråk och eskalering', 'module.C7': 'Asymmetrin på producentsidan', 'module.C8': 'Motbevisning och överklagandet',
    'module.D1': 'Du får betalt två gånger', 'module.D3': 'Vad ett koppoäng är', 'module.D4': 'De fem nivåerna', 'module.D5': 'Fukt och torkning',
    'module.D6': 'Avslöjande av protokollavvikelse', 'module.D7': 'Dina rättigheter', 'module.D8': 'Uppsamlarens skyldigheter',
    'cred.CUPPER_TIER_1': 'Koppare nivå 1', 'cred.CUPPER_TIER_2': 'Koppare nivå 2', 'cred.CUPPER_PANEL': 'Kopparpanel', 'cred.SAMPLE_CUSTODY': 'Provförvaring',
    'cred.EXCEPTION_ADJUDICATOR': 'Undantagsdomare', 'cred.DOC_OPERATOR': 'Dokumentoperatör', 'cred.COLLECTOR_PASSTHROUGH_ATTESTED': 'Uppsamlarens transparensintyg', 'cred.PRODUCER_ONBOARDED': 'Producent introducerad',
    'state.active': 'aktiv', 'state.expiring': 'utgående', 'state.stale': 'inaktuell', 'state.lapsed': 'utgången',
    'kind.knowledge_check': 'kunskapskontroll', 'kind.scenario': 'scenario', 'kind.practical': 'praktisk', 'kind.calibration': 'kalibrering',
    'block.template': 'Du är blockerad för {action}. Saknas: {credential}. Orsak: {reason}. Kortaste väg: {path} ({estimated time}).',
  },
};

// ---------------------------------------------------------------------------
// Machine translations — new in this build, translation_status: machine.
// ---------------------------------------------------------------------------

const MACHINE: Partial<Record<LocaleCode, Table>> = {
  vi: {
    'track.A': 'Chứng nhận chuyên viên thử nếm', 'track.B': 'Lưu giữ mẫu đối chứng', 'track.C': 'Xử lý ngoại lệ và quyết định',
    'track.D': 'Nông dân và người thu gom', 'track.E': 'Tiếp nhận chứng từ và hiệu chuẩn nhân viên', 'track.F': 'Kiến thức cho người mua',
    'module.A1': 'Vì sao thử nếm không phải là nghệ thuật', 'module.A2': 'Độ nhạy cảm quan', 'module.A3': 'Bộ từ vựng', 'module.A4': 'Tính nhất quán',
    'module.A5': 'Phiếu chấm điểm', 'module.A6': 'Dải dung sai và dấu hiệu cảnh báo', 'module.A7': 'Thử nếm trong một ngoại lệ', 'module.A8': 'Phòng, nước, rang',
    'module.B1': 'Vì sao mẫu là bằng chứng', 'module.B2': 'Lấy mẫu', 'module.B3': 'Niêm phong và nhãn', 'module.B4': 'Xác minh kép',
    'module.B5': 'Kỷ luật tủ mẫu', 'module.B6': 'Sổ truy cập và lưu giữ', 'module.B7': 'Lưu giữ và tiêu hủy', 'module.B8': 'Khi có sự cố',
    'module.C1': 'Vòng đời năm giai đoạn', 'module.C2': 'Phân loại cấp độ', 'module.C3': 'Bốn cách xử lý', 'module.C4': 'Mô hình định giá lại',
    'module.C5': 'Xác định lỗi', 'module.C6': 'Khiếu nại và chuyển cấp', 'module.C7': 'Sự bất cân xứng phía nông dân', 'module.C8': 'Phản chứng và kháng nghị',
    'module.D1': 'Bạn được trả hai lần', 'module.D2': 'Đọc biên nhận Giá Thật của bạn', 'module.D3': 'Điểm cup là gì', 'module.D4': 'Năm bậc',
    'module.D5': 'Độ ẩm và phơi sấy', 'module.D6': 'Khai báo sai lệch quy trình', 'module.D7': 'Quyền của bạn', 'module.D8': 'Nghĩa vụ của người thu gom',
    'module.E1': 'Kỷ luật hàng đợi', 'module.E2': 'Chấp nhận toàn bộ mục xanh, rồi phần còn lại', 'module.E3': 'Trường quan trọng luôn được đọc từ ảnh',
    'module.E4': 'Đối chiếu', 'module.E5': 'Từ chối không bị phạt', 'module.E6': 'Loại bên phát hành', 'module.E7': 'Ngoại lệ',
    'module.F1': 'Đọc hồ sơ xác minh', 'module.F2': 'Mẫu và lưu giữ', 'module.F3': 'Hồ sơ chứng từ',
    'cred.CUPPER_TIER_1': 'Chuyên viên thử nếm bậc 1', 'cred.CUPPER_TIER_2': 'Chuyên viên thử nếm bậc 2', 'cred.CUPPER_PANEL': 'Hội đồng thử nếm',
    'cred.SAMPLE_CUSTODY': 'Lưu giữ mẫu', 'cred.EXCEPTION_ADJUDICATOR': 'Người phán quyết ngoại lệ', 'cred.DOC_OPERATOR': 'Nhân viên chứng từ',
    'cred.COLLECTOR_PASSTHROUGH_ATTESTED': 'Cam kết chuyển tiếp của người thu gom', 'cred.PRODUCER_ONBOARDED': 'Nông dân đã nhập môn',
    'state.active': 'còn hiệu lực', 'state.expiring': 'sắp hết hạn', 'state.stale': 'lỗi thời', 'state.probation': 'đang thử thách', 'state.lapsed': 'đã hết hiệu lực', 'state.not_held': 'chưa có',
    'kind.knowledge_check': 'kiểm tra kiến thức', 'kind.scenario': 'tình huống', 'kind.practical': 'thực hành', 'kind.calibration': 'hiệu chuẩn',
    'block.template': 'Bạn bị chặn khi {action}. Thiếu: {credential}. Lý do: {reason}. Cách nhanh nhất: {path} ({estimated time}).',
    'warn.template': 'Cảnh báo khi {action}: {credential} {reason}. Cách nhanh nhất: {path} ({estimated time}).',
    'reason.missing': 'chưa đạt', 'reason.lapsed': 'đã hết hiệu lực — cần gia hạn', 'reason.probation': 'đang thử thách do lệch hiệu chuẩn',
    'reason.stale': 'được cấp theo nội dung đã thay thế', 'reason.expiring': 'sắp hết hạn',
    'path.module': '{code} · {title}', 'unit.minutes': '{n} phút',
    'action.cupping_check': 'ghi điểm cup cho kiểm tra chất lượng tiêu chuẩn', 'action.tier1_exception': 'thử nếm cho ngoại lệ bậc 1',
    'action.sample_pull': 'ký lấy mẫu đối chứng', 'action.cabinet_access': 'ghi sổ mở tủ mẫu', 'action.destruction_witness': 'chứng kiến tiêu hủy mẫu',
    'action.tier2_disposition': 'ký quyết định ngoại lệ bậc 2', 'action.accept_ocr': 'chấp nhận kết quả OCR khi tiếp nhận chứng từ', 'action.collector_status': 'giữ tư cách đối tác thu gom',
    'ui.readiness': 'Mức sẵn sàng', 'ui.readiness_lead': 'Bạn đang có gì, gì sắp hết hạn, gì đang bị chặn — và cách nhanh nhất để vượt qua.',
    'ui.credentials': 'Chứng chỉ', 'ui.blocked': 'Bị chặn hoặc cảnh báo', 'ui.none_blocked': 'Không có gì bị chặn. Mọi quyền hạn của bạn đều còn hiệu lực.',
    'ui.tracks': 'Lộ trình', 'ui.lessons': '{n} bài học', 'ui.enroll': 'Đăng ký', 'ui.enrolled': 'Đã đăng ký',
    'ui.complete_lesson': 'Đánh dấu đã học xong', 'ui.completed': 'Đã hoàn thành', 'ui.queued': 'Đã lưu trên máy — sẽ đồng bộ khi có mạng',
    'ui.start_assessment': 'Bắt đầu bài kiểm tra', 'ui.submit': 'Nộp để chấm', 'ui.passed': 'Đạt', 'ui.not_yet': 'Chưa đạt', 'ui.retry': 'Làm lại',
    'ui.graded_on_server': 'Chấm trên máy chủ — đáp án không bao giờ được gửi tới máy này.',
    'ui.sign_in_to_sit': 'Đăng nhập để làm bài kiểm tra và nhận chứng chỉ.',
    'ui.pending_migration': 'Bài kiểm tra sẽ mở khi bản cập nhật cơ sở dữ liệu giáo dục được áp dụng.',
    'ui.practical_note': 'Thực hành — được đánh giá trực tiếp bởi người có chứng chỉ; nền tảng ghi lại kết quả.',
    'ui.calibration_note': 'Hiệu chuẩn — phép đo định kỳ so với bộ tham chiếu, không phải kỳ thi một lần.',
    'ui.attestation': 'Ký cam kết chuyển tiếp', 'ui.attest_name': 'Họ tên đầy đủ', 'ui.attest_confirm': 'Tôi xác nhận các điều khoản chuyển tiếp ở trên.',
    'ui.sign': 'Ký', 'ui.signed': 'Đã ký', 'ui.language': 'Ngôn ngữ', 'ui.fallback_note': 'Chưa được dịch — hiển thị bằng {locale}.',
    'ui.machine_note': 'Bản dịch máy — đang chờ duyệt.', 'ui.legal_note': 'Văn bản hợp đồng: bản tiếng Anh có giá trị pháp lý.',
    'ui.doctrine': 'PRODUCER_ONBOARDED chỉ mang tính tham khảo và không bao giờ chặn thanh toán. Không chứng chỉ nào được chặn khoản giá sàn. Giáo dục không ảnh hưởng điểm Tin cậy.',
    'ui.expires': 'hết hạn {date}', 'ui.no_expiry': 'không hết hạn', 'ui.advisory': 'tham khảo — không bao giờ chặn',
    'ui.listen': 'Nghe', 'ui.stop': 'Dừng', 'ui.go_to': 'Đến {module}', 'ui.optional': 'Tùy chọn',
    'ui.demo_readiness': 'Mức sẵn sàng mẫu — đăng nhập để xem của bạn.', 'ui.offline': 'Ngoại tuyến — bài học được lấy từ máy này',
  },
  de: {
    'module.A1': 'Warum Cupping keine Kunst ist', 'module.A3': 'Das Lexikon', 'module.A4': 'Konsistenz', 'module.A8': 'Raum, Wasser, Röstung',
    'module.B1': 'Warum das Muster ein Beweismittel ist', 'module.B2': 'Die Entnahme', 'module.D2': 'Ihre True-Price-Quittung lesen',
    'module.E1': 'Die Warteschlangen-Disziplin', 'module.E2': 'Alles Grüne annehmen, dann der Rest', 'module.E3': 'Kritische Felder werden immer vom Bild abgelesen',
    'module.E4': 'Zuordnung', 'module.E5': 'Ablehnung ohne Nachteil', 'module.E6': 'Ausstellerklasse', 'module.E7': 'Ausnahmen',
    'module.F1': 'Einen Verifizierungsnachweis lesen', 'module.F2': 'Muster und Verwahrung', 'module.F3': 'Dokumentation',
    'state.probation': 'auf Bewährung', 'state.not_held': 'nicht vorhanden',
    'warn.template': 'Warnung für {action}: {credential} ist {reason}. Kürzester Weg: {path} ({estimated time}).',
    'reason.missing': 'noch nicht erworben', 'reason.lapsed': 'abgelaufen — Erneuerung fällig', 'reason.probation': 'auf Bewährung nach Kalibrierungsdrift',
    'reason.stale': 'auf überholte Inhalte erworben', 'reason.expiring': 'läuft bald ab', 'path.module': '{code} · {title}', 'unit.minutes': '{n} Min.',
    'action.cupping_check': 'das Erfassen eines Cup-Scores bei einer Standard-Qualitätsprüfung', 'action.tier1_exception': 'das Cupping für eine Tier-1-Ausnahme',
    'action.sample_pull': 'das Unterzeichnen einer Rückstellmuster-Entnahme', 'action.cabinet_access': 'einen Eintrag im Schrankzugangsprotokoll',
    'action.destruction_witness': 'das Bezeugen einer Mustervernichtung', 'action.tier2_disposition': 'das Unterzeichnen einer Tier-2-Disposition',
    'action.accept_ocr': 'das Annehmen von OCR-Ergebnissen bei der Dokumentenerfassung', 'action.collector_status': 'den Sammler-Partnerstatus',
    'ui.readiness': 'Bereitschaft', 'ui.readiness_lead': 'Was Sie besitzen, was abläuft, wofür Sie gesperrt sind — und der kürzeste Weg hindurch.',
    'ui.credentials': 'Nachweise', 'ui.blocked': 'Gesperrt oder gewarnt', 'ui.none_blocked': 'Nichts ist gesperrt. Alle Ihre Befugnisse sind aktuell.',
    'ui.tracks': 'Lernpfade', 'ui.lessons': '{n} Lektionen', 'ui.enroll': 'Einschreiben', 'ui.enrolled': 'Eingeschrieben',
    'ui.complete_lesson': 'Lektion als abgeschlossen markieren', 'ui.completed': 'Abgeschlossen', 'ui.queued': 'Auf diesem Gerät gespeichert — wird online synchronisiert',
    'ui.start_assessment': 'Prüfung starten', 'ui.submit': 'Zur Bewertung einreichen', 'ui.passed': 'Bestanden', 'ui.not_yet': 'Noch nicht', 'ui.retry': 'Wiederholen',
    'ui.graded_on_server': 'Bewertung auf dem Server — der Lösungsschlüssel erreicht dieses Gerät nie.',
    'ui.sign_in_to_sit': 'Melden Sie sich an, um Prüfungen abzulegen und Nachweise zu erwerben.',
    'ui.pending_migration': 'Prüfungen öffnen, sobald das Datenbank-Update für Bildung eingespielt ist.',
    'ui.practical_note': 'Praxisprüfung — vor Ort von einer qualifizierten Prüferin oder einem Prüfer bewertet; die Plattform hält das Ergebnis fest.',
    'ui.calibration_note': 'Kalibrierung — eine wiederkehrende Messung gegen das Referenzset, keine einmalige Prüfung.',
    'ui.attestation': 'Durchleitungsbestätigung unterzeichnen', 'ui.attest_name': 'Vollständiger Name', 'ui.attest_confirm': 'Ich bestätige die obigen Durchleitungsbedingungen.',
    'ui.sign': 'Unterzeichnen', 'ui.signed': 'Unterzeichnet', 'ui.language': 'Sprache', 'ui.fallback_note': 'Noch nicht übersetzt — angezeigt auf {locale}.',
    'ui.machine_note': 'Maschinelle Übersetzung — Prüfung ausstehend.', 'ui.legal_note': 'Vertragstext: Es gilt die englische Vereinbarung.',
    'ui.doctrine': 'PRODUCER_ONBOARDED ist rein informativ und sperrt nie eine Zahlung. Kein Nachweis darf eine Floor-Zahlung sperren. Bildung fließt nicht in den Trust-Score ein.',
    'ui.expires': 'läuft ab am {date}', 'ui.no_expiry': 'läuft nicht ab', 'ui.advisory': 'informativ — sperrt nie',
    'ui.listen': 'Anhören', 'ui.stop': 'Stopp', 'ui.go_to': 'Weiter zu {module}', 'ui.optional': 'Optional',
    'ui.demo_readiness': 'Beispielhafte Bereitschaft — melden Sie sich an, um Ihre eigene zu sehen.', 'ui.offline': 'Offline — Lektionen kommen von diesem Gerät',
  },
  fr: {
    'module.A1': "Pourquoi la dégustation n'est pas un art", 'module.A3': 'Le lexique', 'module.A4': 'Cohérence', 'module.A8': 'Salle, eau, torréfaction',
    'module.B1': "Pourquoi l'échantillon est une preuve", 'module.B2': 'Le prélèvement', 'module.D2': 'Lire votre reçu True Price',
    'module.E1': "La discipline de la file d'attente", 'module.E2': 'Tout accepter en vert, puis le reste', 'module.E3': "Les champs critiques se lisent toujours sur l'image",
    'module.E4': 'Rapprochement', 'module.E5': 'Rejet sans pénalité', 'module.E6': "Catégorie d'émetteur", 'module.E7': 'Exceptions',
    'module.F1': 'Lire un dossier de vérification', 'module.F2': 'Échantillons et garde', 'module.F3': 'Documentation',
    'state.probation': 'en probation', 'state.not_held': 'non détenu',
    'warn.template': 'Avertissement pour {action} : {credential} est {reason}. Chemin le plus court : {path} ({estimated time}).',
    'reason.missing': 'pas encore obtenu', 'reason.lapsed': 'expiré — renouvellement dû', 'reason.probation': 'en probation après une dérive de calibration',
    'reason.stale': 'obtenu sur un contenu remplacé', 'reason.expiring': 'sur le point d’expirer', 'path.module': '{code} · {title}', 'unit.minutes': '{n} min',
    'action.cupping_check': "l'enregistrement d'un score de tasse lors d'un contrôle qualité standard", 'action.tier1_exception': "la dégustation pour une exception de niveau 1",
    'action.sample_pull': "la signature d'un prélèvement d'échantillon de référence", 'action.cabinet_access': "une entrée au registre d'accès du cabinet",
    'action.destruction_witness': "le témoignage d'une destruction d'échantillon", 'action.tier2_disposition': "la signature d'une disposition de niveau 2",
    'action.accept_ocr': "l'acceptation des résultats OCR à la réception des documents", 'action.collector_status': 'le statut de partenaire collecteur',
    'ui.readiness': 'Préparation', 'ui.readiness_lead': 'Ce que vous détenez, ce qui expire, ce qui vous est bloqué — et le chemin le plus court.',
    'ui.credentials': 'Accréditations', 'ui.blocked': 'Bloqué ou averti', 'ui.none_blocked': "Rien n'est bloqué. Toutes vos autorisations sont à jour.",
    'ui.tracks': 'Parcours', 'ui.lessons': '{n} leçons', 'ui.enroll': "S'inscrire", 'ui.enrolled': 'Inscrit',
    'ui.complete_lesson': 'Marquer la leçon comme terminée', 'ui.completed': 'Terminé', 'ui.queued': 'Enregistré sur cet appareil — synchronisé une fois en ligne',
    'ui.start_assessment': "Commencer l'évaluation", 'ui.submit': 'Soumettre pour notation', 'ui.passed': 'Réussi', 'ui.not_yet': 'Pas encore', 'ui.retry': 'Repasser',
    'ui.graded_on_server': "Noté sur le serveur — le corrigé n'atteint jamais cet appareil.",
    'ui.sign_in_to_sit': 'Connectez-vous pour passer les évaluations et obtenir des accréditations.',
    'ui.pending_migration': "Les évaluations ouvriront dès que la mise à jour de la base de données de formation sera appliquée.",
    'ui.practical_note': 'Pratique — évaluée en personne par un évaluateur accrédité ; la plateforme enregistre le résultat.',
    'ui.calibration_note': 'Calibration — une mesure récurrente par rapport au jeu de référence, pas un examen ponctuel.',
    'ui.attestation': "Signer l'attestation de transparence", 'ui.attest_name': 'Nom complet', 'ui.attest_confirm': "J'affirme les conditions de transparence ci-dessus.",
    'ui.sign': 'Signer', 'ui.signed': 'Signé', 'ui.language': 'Langue', 'ui.fallback_note': 'Pas encore traduit — affiché en {locale}.',
    'ui.machine_note': 'Traduction automatique — en attente de relecture.', 'ui.legal_note': "Texte contractuel : l'accord en anglais fait foi.",
    'ui.doctrine': "PRODUCER_ONBOARDED est indicatif et ne bloque jamais un paiement. Aucune accréditation ne peut bloquer un paiement plancher. La formation n'alimente pas le score de confiance.",
    'ui.expires': 'expire le {date}', 'ui.no_expiry': "n'expire pas", 'ui.advisory': 'indicatif — ne bloque jamais',
    'ui.listen': 'Écouter', 'ui.stop': 'Arrêter', 'ui.go_to': 'Aller à {module}', 'ui.optional': 'Facultatif',
    'ui.demo_readiness': 'Préparation exemple — connectez-vous pour voir la vôtre.', 'ui.offline': 'Hors ligne — leçons servies depuis cet appareil',
  },
  'es-419': {
    'module.A1': 'Por qué la catación no es un arte', 'module.A3': 'El léxico', 'module.A4': 'Consistencia', 'module.A8': 'Sala, agua, tueste',
    'module.B1': 'Por qué la muestra es evidencia', 'module.B2': 'La extracción', 'module.D2': 'Cómo leer su recibo de Precio Justo',
    'module.E1': 'La disciplina de la cola', 'module.E2': 'Aceptar todo lo verde, luego el resto', 'module.E3': 'Los campos críticos siempre se leen de la imagen',
    'module.E4': 'Vinculación', 'module.E5': 'Rechazo sin penalización', 'module.E6': 'Clase de emisor', 'module.E7': 'Excepciones',
    'module.F1': 'Cómo leer un registro de verificación', 'module.F2': 'Muestras y custodia', 'module.F3': 'Documentación',
    'state.probation': 'en período de prueba', 'state.not_held': 'no obtenido',
    'warn.template': 'Advertencia para {action}: {credential} está {reason}. Ruta más corta: {path} ({estimated time}).',
    'reason.missing': 'aún no obtenida', 'reason.lapsed': 'vencida — corresponde renovar', 'reason.probation': 'en período de prueba por deriva de calibración',
    'reason.stale': 'obtenida con contenido reemplazado', 'reason.expiring': 'a punto de vencer', 'path.module': '{code} · {title}', 'unit.minutes': '{n} min',
    'action.cupping_check': 'registrar una puntuación de taza en un control de calidad estándar', 'action.tier1_exception': 'catar para una excepción de nivel 1',
    'action.sample_pull': 'firmar la extracción de una muestra de retención', 'action.cabinet_access': 'registrar un acceso al gabinete',
    'action.destruction_witness': 'atestiguar la destrucción de una muestra', 'action.tier2_disposition': 'firmar una disposición de nivel 2',
    'action.accept_ocr': 'aceptar resultados de OCR en la recepción de documentos', 'action.collector_status': 'mantener el estatus de socio colector',
    'ui.readiness': 'Preparación', 'ui.readiness_lead': 'Lo que tiene, lo que vence, lo que tiene bloqueado — y el camino más corto.',
    'ui.credentials': 'Credenciales', 'ui.blocked': 'Bloqueado o con advertencia', 'ui.none_blocked': 'Nada está bloqueado. Todas sus autorizaciones están vigentes.',
    'ui.tracks': 'Rutas', 'ui.lessons': '{n} lecciones', 'ui.enroll': 'Inscribirse', 'ui.enrolled': 'Inscrito',
    'ui.complete_lesson': 'Marcar la lección como completada', 'ui.completed': 'Completada', 'ui.queued': 'Guardado en este dispositivo — se sincroniza al tener conexión',
    'ui.start_assessment': 'Iniciar evaluación', 'ui.submit': 'Enviar para calificar', 'ui.passed': 'Aprobado', 'ui.not_yet': 'Todavía no', 'ui.retry': 'Volver a intentar',
    'ui.graded_on_server': 'Se califica en el servidor — la clave de respuestas nunca llega a este dispositivo.',
    'ui.sign_in_to_sit': 'Inicie sesión para rendir evaluaciones y obtener credenciales.',
    'ui.pending_migration': 'Las evaluaciones se abrirán cuando se aplique la actualización de la base de datos de formación.',
    'ui.practical_note': 'Práctica — evaluada en persona por un evaluador acreditado; la plataforma registra el resultado.',
    'ui.calibration_note': 'Calibración — una medición recurrente frente al conjunto de referencia, no un examen único.',
    'ui.attestation': 'Firmar la atestación de transparencia', 'ui.attest_name': 'Nombre completo', 'ui.attest_confirm': 'Afirmo las condiciones de transparencia anteriores.',
    'ui.sign': 'Firmar', 'ui.signed': 'Firmado', 'ui.language': 'Idioma', 'ui.fallback_note': 'Aún sin traducir — se muestra en {locale}.',
    'ui.machine_note': 'Traducción automática — pendiente de revisión.', 'ui.legal_note': 'Texto contractual: rige el acuerdo en inglés.',
    'ui.doctrine': 'PRODUCER_ONBOARDED es orientativo y nunca bloquea un pago. Ninguna credencial puede bloquear un pago mínimo. La formación no alimenta la puntuación de confianza.',
    'ui.expires': 'vence el {date}', 'ui.no_expiry': 'no vence', 'ui.advisory': 'orientativo — nunca bloquea',
    'ui.listen': 'Escuchar', 'ui.stop': 'Detener', 'ui.go_to': 'Ir a {module}', 'ui.optional': 'Opcional',
    'ui.demo_readiness': 'Preparación de ejemplo — inicie sesión para ver la suya.', 'ui.offline': 'Sin conexión — lecciones servidas desde este dispositivo',
  },
  'es-ES': {
    'ui.complete_lesson': 'Marcar la lección como completada', 'ui.sign_in_to_sit': 'Inicia sesión para hacer evaluaciones y obtener credenciales.',
    'ui.demo_readiness': 'Preparación de ejemplo — inicia sesión para ver la tuya.',
  },
  'pt-BR': {
    'module.A1': 'Por que a prova de xícara não é uma arte', 'module.A3': 'O léxico', 'module.A4': 'Consistência', 'module.A8': 'Sala, água, torra',
    'module.B1': 'Por que a amostra é evidência', 'module.B2': 'A retirada', 'module.D2': 'Como ler seu recibo de Preço Justo',
    'module.E1': 'A disciplina da fila', 'module.E2': 'Aceitar tudo o que está verde, depois o resto', 'module.E3': 'Campos críticos são sempre lidos na imagem',
    'module.E4': 'Vinculação', 'module.E5': 'Rejeição sem penalidade', 'module.E6': 'Classe do emissor', 'module.E7': 'Exceções',
    'module.F1': 'Como ler um registro de verificação', 'module.F2': 'Amostras e custódia', 'module.F3': 'Documentação',
    'state.probation': 'em período probatório', 'state.not_held': 'não obtido',
    'warn.template': 'Aviso para {action}: {credential} está {reason}. Caminho mais curto: {path} ({estimated time}).',
    'reason.missing': 'ainda não obtida', 'reason.lapsed': 'vencida — renovação pendente', 'reason.probation': 'em período probatório por desvio de calibração',
    'reason.stale': 'obtida com conteúdo substituído', 'reason.expiring': 'prestes a vencer', 'path.module': '{code} · {title}', 'unit.minutes': '{n} min',
    'action.cupping_check': 'registrar uma pontuação de xícara em um controle de qualidade padrão', 'action.tier1_exception': 'provar para uma exceção de nível 1',
    'action.sample_pull': 'assinar a retirada de uma amostra retida', 'action.cabinet_access': 'registrar um acesso ao armário',
    'action.destruction_witness': 'testemunhar a destruição de uma amostra', 'action.tier2_disposition': 'assinar uma disposição de nível 2',
    'action.accept_ocr': 'aceitar resultados de OCR na recepção de documentos', 'action.collector_status': 'manter o status de parceiro coletor',
    'ui.readiness': 'Prontidão', 'ui.readiness_lead': 'O que você tem, o que vence, o que está bloqueado — e o caminho mais curto.',
    'ui.credentials': 'Credenciais', 'ui.blocked': 'Bloqueado ou com aviso', 'ui.none_blocked': 'Nada está bloqueado. Todas as suas autorizações estão em dia.',
    'ui.tracks': 'Trilhas', 'ui.lessons': '{n} lições', 'ui.enroll': 'Inscrever-se', 'ui.enrolled': 'Inscrito',
    'ui.complete_lesson': 'Marcar lição como concluída', 'ui.completed': 'Concluída', 'ui.queued': 'Salvo neste dispositivo — sincroniza quando houver conexão',
    'ui.start_assessment': 'Iniciar avaliação', 'ui.submit': 'Enviar para correção', 'ui.passed': 'Aprovado', 'ui.not_yet': 'Ainda não', 'ui.retry': 'Refazer',
    'ui.graded_on_server': 'Corrigido no servidor — o gabarito nunca chega a este dispositivo.',
    'ui.sign_in_to_sit': 'Entre para fazer avaliações e obter credenciais.',
    'ui.pending_migration': 'As avaliações abrem quando a atualização do banco de dados de formação for aplicada.',
    'ui.practical_note': 'Prática — avaliada presencialmente por um avaliador credenciado; a plataforma registra o resultado.',
    'ui.calibration_note': 'Calibração — uma medição recorrente contra o conjunto de referência, não um exame único.',
    'ui.attestation': 'Assinar a atestação de transparência', 'ui.attest_name': 'Nome completo', 'ui.attest_confirm': 'Afirmo as condições de transparência acima.',
    'ui.sign': 'Assinar', 'ui.signed': 'Assinado', 'ui.language': 'Idioma', 'ui.fallback_note': 'Ainda não traduzido — exibido em {locale}.',
    'ui.machine_note': 'Tradução automática — aguardando revisão.', 'ui.legal_note': 'Texto contratual: prevalece o acordo em inglês.',
    'ui.doctrine': 'PRODUCER_ONBOARDED é indicativo e nunca bloqueia pagamento. Nenhuma credencial pode bloquear um pagamento mínimo. A formação não alimenta a pontuação de confiança.',
    'ui.expires': 'vence em {date}', 'ui.no_expiry': 'não vence', 'ui.advisory': 'indicativo — nunca bloqueia',
    'ui.listen': 'Ouvir', 'ui.stop': 'Parar', 'ui.go_to': 'Ir para {module}', 'ui.optional': 'Opcional',
    'ui.demo_readiness': 'Prontidão de exemplo — entre para ver a sua.', 'ui.offline': 'Offline — lições servidas a partir deste dispositivo',
  },
  'pt-PT': {
    'block.template': 'Está bloqueado para {action}. Em falta: {credential}. Motivo: {reason}. Caminho mais curto: {path} ({estimated time}).',
    'action.cabinet_access': 'registar um acesso ao armário', 'module.B6': 'Registo de acesso e custódia', 'module.C6': 'Reclamações e escalamento',
    'ui.queued': 'Guardado neste dispositivo — sincroniza quando houver ligação', 'ui.sign_in_to_sit': 'Inicie sessão para realizar avaliações e obter credenciais.',
    'ui.offline': 'Sem ligação — lições servidas a partir deste dispositivo', 'ui.demo_readiness': 'Prontidão de exemplo — inicie sessão para ver a sua.',
  },
  'zh-Hans': {
    'module.A1': '为什么杯测不是艺术', 'module.A3': '感官词汇', 'module.A4': '一致性', 'module.A8': '环境、水质与烘焙',
    'module.B1': '为什么样品是证据', 'module.B2': '取样', 'module.D2': '读懂您的真实价格收据',
    'module.E1': '队列纪律', 'module.E2': '先批量接受全绿项，再处理其余', 'module.E3': '关键字段每次都要从图像读取',
    'module.E4': '匹配', 'module.E5': '拒绝不受处罚', 'module.E6': '出具方类别', 'module.E7': '异常',
    'module.F1': '解读验证记录', 'module.F2': '样品与保管', 'module.F3': '单据文件',
    'state.probation': '观察期', 'state.not_held': '未持有',
    'warn.template': '{action}警告：{credential}{reason}。最短路径：{path}（{estimated time}）。',
    'reason.missing': '尚未取得', 'reason.lapsed': '已失效——需要续期', 'reason.probation': '因校准漂移处于观察期', 'reason.stale': '基于已被替换的内容取得', 'reason.expiring': '即将到期',
    'path.module': '{code} · {title}', 'unit.minutes': '{n} 分钟',
    'action.cupping_check': '在标准质量检查中记录杯测分数', 'action.tier1_exception': '为一级异常进行杯测', 'action.sample_pull': '签署留存样品取样',
    'action.cabinet_access': '填写样品柜访问日志', 'action.destruction_witness': '见证样品销毁', 'action.tier2_disposition': '签署二级处置',
    'action.accept_ocr': '在单据接收中接受 OCR 结果', 'action.collector_status': '保持收集商合作伙伴资格',
    'ui.readiness': '就绪状态', 'ui.readiness_lead': '您持有什么、什么将到期、什么被禁止——以及最短的解决路径。',
    'ui.credentials': '资质', 'ui.blocked': '被禁止或警告', 'ui.none_blocked': '没有被禁止的操作。您的所有权限均有效。',
    'ui.tracks': '课程轨道', 'ui.lessons': '{n} 节课', 'ui.enroll': '报名', 'ui.enrolled': '已报名',
    'ui.complete_lesson': '标记本课已完成', 'ui.completed': '已完成', 'ui.queued': '已保存在本设备——联网后同步',
    'ui.start_assessment': '开始评估', 'ui.submit': '提交评分', 'ui.passed': '通过', 'ui.not_yet': '尚未通过', 'ui.retry': '重考',
    'ui.graded_on_server': '在服务器上评分——答案永远不会发送到本设备。', 'ui.sign_in_to_sit': '登录后即可参加评估并获得资质。',
    'ui.pending_migration': '教育数据库更新应用后即可参加评估。', 'ui.practical_note': '实操——由持证评估员现场评估；平台记录结果。',
    'ui.calibration_note': '校准——对照参考集的定期测量，而非一次性考试。',
    'ui.attestation': '签署直通认证', 'ui.attest_name': '法定全名', 'ui.attest_confirm': '我确认上述直通条款。',
    'ui.sign': '签署', 'ui.signed': '已签署', 'ui.language': '语言', 'ui.fallback_note': '尚未翻译——以{locale}显示。',
    'ui.machine_note': '机器翻译——等待审核。', 'ui.legal_note': '合同文本：以英文协议为准。',
    'ui.doctrine': 'PRODUCER_ONBOARDED 仅供参考，绝不阻止付款。任何资质都不得阻止底价付款。教育不计入信任评分。',
    'ui.expires': '{date} 到期', 'ui.no_expiry': '不会到期', 'ui.advisory': '仅供参考——从不阻止',
    'ui.listen': '收听', 'ui.stop': '停止', 'ui.go_to': '前往 {module}', 'ui.optional': '可选',
    'ui.demo_readiness': '示例就绪状态——登录查看您自己的。', 'ui.offline': '离线——课程来自本设备',
  },
  'zh-Hant': {
    'track.F': '買家素養', 'module.F1': '解讀驗證紀錄', 'module.F2': '樣品與保管', 'module.F3': '單據文件',
  },
  sv: {
    'module.A1': 'Varför koppning inte är en konst', 'module.A3': 'Lexikonet', 'module.A4': 'Konsistens', 'module.A8': 'Rum, vatten, rostning',
    'module.B1': 'Varför provet är bevis', 'module.B2': 'Uttaget', 'module.D2': 'Läsa ditt True Price-kvitto',
    'module.E1': 'Kodisciplinen', 'module.E2': 'Acceptera allt grönt, sedan resten', 'module.E3': 'Kritiska fält läses alltid av från bilden',
    'module.E4': 'Matchning', 'module.E5': 'Avvisning utan påföljd', 'module.E6': 'Utfärdarklass', 'module.E7': 'Undantag',
    'module.F1': 'Läsa ett verifieringsunderlag', 'module.F2': 'Prover och förvaring', 'module.F3': 'Dokumentation',
    'state.probation': 'prövotid', 'state.not_held': 'inte innehavd',
    'warn.template': 'Varning för {action}: {credential} är {reason}. Kortaste väg: {path} ({estimated time}).',
    'reason.missing': 'ännu inte förvärvad', 'reason.lapsed': 'utgången — förnyelse krävs', 'reason.probation': 'på prövotid efter kalibreringsdrift',
    'reason.stale': 'förvärvad mot ersatt innehåll', 'reason.expiring': 'på väg att gå ut', 'path.module': '{code} · {title}', 'unit.minutes': '{n} min',
    'action.cupping_check': 'att registrera ett koppoäng vid en standardkvalitetskontroll', 'action.tier1_exception': 'att koppa för ett nivå 1-undantag',
    'action.sample_pull': 'att signera ett uttag av referensprov', 'action.cabinet_access': 'att föra in en post i skåpets åtkomstlogg',
    'action.destruction_witness': 'att bevittna förstöring av ett prov', 'action.tier2_disposition': 'att signera en nivå 2-disposition',
    'action.accept_ocr': 'att godkänna OCR-resultat vid dokumentmottagning', 'action.collector_status': 'att inneha status som uppsamlarpartner',
    'ui.readiness': 'Beredskap', 'ui.readiness_lead': 'Vad du har, vad som går ut, vad du är blockerad från — och kortaste vägen förbi.',
    'ui.credentials': 'Behörigheter', 'ui.blocked': 'Blockerat eller varnat', 'ui.none_blocked': 'Inget är blockerat. Alla dina behörigheter är aktuella.',
    'ui.tracks': 'Spår', 'ui.lessons': '{n} lektioner', 'ui.enroll': 'Anmäl dig', 'ui.enrolled': 'Anmäld',
    'ui.complete_lesson': 'Markera lektionen som klar', 'ui.completed': 'Klar', 'ui.queued': 'Sparad på enheten — synkas när du är online',
    'ui.start_assessment': 'Starta bedömning', 'ui.submit': 'Skicka för rättning', 'ui.passed': 'Godkänd', 'ui.not_yet': 'Inte än', 'ui.retry': 'Gör om',
    'ui.graded_on_server': 'Rättas på servern — facit når aldrig den här enheten.', 'ui.sign_in_to_sit': 'Logga in för att göra bedömningar och få behörigheter.',
    'ui.pending_migration': 'Bedömningar öppnar när utbildningsdatabasens uppdatering har installerats.',
    'ui.practical_note': 'Praktiskt prov — bedöms på plats av en behörig bedömare; plattformen registrerar resultatet.',
    'ui.calibration_note': 'Kalibrering — en återkommande mätning mot referensuppsättningen, inte ett engångsprov.',
    'ui.attestation': 'Signera transparensintyget', 'ui.attest_name': 'Fullständigt namn', 'ui.attest_confirm': 'Jag bekräftar villkoren ovan.',
    'ui.sign': 'Signera', 'ui.signed': 'Signerad', 'ui.language': 'Språk', 'ui.fallback_note': 'Inte översatt än — visas på {locale}.',
    'ui.machine_note': 'Maskinöversättning — väntar på granskning.', 'ui.legal_note': 'Avtalstext: det engelska avtalet gäller.',
    'ui.doctrine': 'PRODUCER_ONBOARDED är vägledande och blockerar aldrig betalning. Ingen behörighet får blockera en golvbetalning. Utbildning påverkar inte förtroendepoängen.',
    'ui.expires': 'går ut {date}', 'ui.no_expiry': 'går inte ut', 'ui.advisory': 'vägledande — blockerar aldrig',
    'ui.listen': 'Lyssna', 'ui.stop': 'Stoppa', 'ui.go_to': 'Gå till {module}', 'ui.optional': 'Valfri',
    'ui.demo_readiness': 'Exempel på beredskap — logga in för att se din egen.', 'ui.offline': 'Offline — lektioner hämtas från enheten',
  },
};

// ---------------------------------------------------------------------------
// Resolution.
// ---------------------------------------------------------------------------

export type TranslationStatus = 'source' | 'supplied' | 'machine';

export interface CatalogEntry {
  locale: LocaleCode;
  key: string;
  value: string;
  status: TranslationStatus;
  variantOf?: LocaleCode;
}

const swiss = (s: string) => s.replace(/ß/g, 'ss');

/** Strings a locale supplies itself (no fallback). de-CH is derived from de. */
export function ownEntries(code: LocaleCode): CatalogEntry[] {
  if (code === 'en') return Object.entries(EN).map(([key, value]) => ({ locale: code, key, value, status: 'source' }));
  const spec = localeSpec(code)!;
  if (spec.orthography === 'ss' && spec.variantOf) {
    return ownEntries(spec.variantOf).map((e) => ({ ...e, locale: code, value: swiss(e.value), variantOf: spec.variantOf }));
  }
  const out = new Map<string, CatalogEntry>();
  for (const [key, value] of Object.entries(SUPPLIED[code] ?? {})) out.set(key, { locale: code, key, value, status: 'supplied' });
  for (const [key, value] of Object.entries(MACHINE[code] ?? {})) {
    if (!out.has(key)) out.set(key, { locale: code, key, value, status: 'machine', variantOf: spec.variantOf });
  }
  return [...out.values()];
}

/** Every catalog row, for the migration seed (edu_i18n). */
export function allEntries(): CatalogEntry[] {
  return LOCALES.flatMap((l) => ownEntries(l.code));
}

const cache = new Map<LocaleCode, Map<string, CatalogEntry>>();
function tableFor(code: LocaleCode): Map<string, CatalogEntry> {
  let t = cache.get(code);
  if (!t) {
    t = new Map(ownEntries(code).map((e) => [e.key, e]));
    cache.set(code, t);
  }
  return t;
}

export interface Resolved {
  value: string;
  /** Locale that actually supplied the string. */
  from: LocaleCode;
  status: TranslationStatus;
}

/** Resolve a key through the locale's fallback chain; English is the floor. */
export function resolve(code: LocaleCode, key: string): Resolved {
  const spec = localeSpec(code) ?? LOCALES[0];
  for (const c of [spec.code, ...spec.fallback, 'en' as LocaleCode]) {
    const hit = tableFor(c).get(key);
    if (hit) return { value: hit.value, from: c, status: hit.status };
  }
  return { value: key, from: 'en', status: 'source' };
}

/** Resolve and fill `{name}` placeholders. */
export function t(code: LocaleCode, key: string, vars: Record<string, string | number> = {}): string {
  return resolve(code, key).value.replace(/\{([a-z ]+)\}/gi, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

/** Track/module codes whose content cites a contractual clause (addendum §9.3). */
export function legalReviewRequired(sourceRef: string): boolean {
  return /revenue-share|supplier-agreement|eudr|csddd|csrd/i.test(sourceRef);
}
