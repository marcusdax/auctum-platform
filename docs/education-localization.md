# Education — curriculum and localization notes

This records how **Curriculum Architecture v1** and the **Localization Addendum v1.1** were applied in the platform, the decisions taken on 2026-10-21, and every place the two documents disagree. Source of truth in code: `src/lib/education/` (curriculum, policy, i18n, Vietnamese Track D). The migration and the browser catalog are generated from it: `npm run gen:education`.

## Decisions applied

| Question | Decision |
|---|---|
| Canonical structure | **Spec §3.** Module codes and titles are the curriculum's; addendum translations are used only where the addendum title means the same thing. |
| Swiss locales | **Neither** `it-CH` nor `rm-CH`. The locale set is `en, vi, de, de-CH, fr, fr-CH, es-419, es-ES, pt-BR, pt-PT, zh-Hans, zh-Hant, sv`. |
| Moisture band (§12.3) | **10.5–12.5 %, Revenue Share Exhibit A.** One value in `policy.ts` (`moistureMinPct`, `moistureMaxPct`); the ODK harvest form, Intake QC and lesson D5 all read it. The previous 9–12.5 % (ODK) and 9–12 % (Intake QC) are gone. |
| Lapse: block or warn (§12.1) | Block on money-adjacent authorities (cupping sign-off, Tier 1 exception cupping, Tier 2 disposition); warn on the rest. The override (QC manager, reason ≥ 10 characters, ≤ 72 h, logged on the credential) shipped in the same release. |
| Education and Trust (§12.4) | Education never feeds Trust. No trust computation reads an `edu_*` table. Certificates are transparency-log records, not inputs to a score. |
| Build or buy (§12.5) | Build, deliberately small. |
| Sequencing (§12.6) | Track E first: its gate (`documents.acceptOcr` → `DOC_OPERATOR`) and monthly calibration were tested end to end before cupping. |

## Translation status

Every string carries its provenance (`edu_i18n.translation_status`):

- `source` is English, from spec §3.
- `supplied` is taken from addendum §10 where the title matches spec §3.
- `machine` was written for this build and needs human review. This covers all Vietnamese strings, every module title the addendum does not match, the `probation` state, the reasons, the warn template, the action phrases and the Learn page labels.

Lesson bodies exist in English for every lesson, and in Vietnamese for Track D: 8 lessons plus every Track D quiz item, `machine`, `native_review_required`, `legal_review_required`. Other locales fall back to English and say so. The lesson shows "Not yet translated — shown in English", and the API returns `localeResolvedFrom`.

`de-CH` is generated from `de` by the ß → ss rule. `fr-CH`, `es-ES` and `pt-PT` inherit their parent and override only a few strings. `zh-Hant` supplies Track F only and falls back to `zh-Hans`.

## Discrepancies between the addendum and spec §3

| Code | Spec §3 (canonical) | Addendum §10 | Treatment |
|---|---|---|---|
| A1 | Why cupping is not an art | Governance & the Scorecard | Different title → machine translations |
| A3 | The lexicon | The WCR Lexicon | Addendum adds "WCR" → machine |
| A4 | Consistency | Consistency & Drift | Addendum adds "Drift" → machine |
| A8 | Room, water, roast | Room, Water, Roast Constants | Addendum adds "Constants" → machine |
| B1 | Why the sample is evidence | Evidence Doctrine | Different → machine |
| B2 | The pull | The Pull & the Seal | Addendum merges B3's seal → machine |
| D2 | Reading your True Price Receipt | What a Cup Score Is | **Addendum rows D2–D5 are shifted.** Its D2 is spec D3, its D3 is spec D5, and its D5 repeats moisture. Addendum rows were matched by meaning, not by code. Spec D2 → machine. |
| D3 | What a cup score is | (addendum D2 row) | Supplied from the addendum's D2 row |
| D5 | Moisture and drying | (addendum D3 row; D5 "field arithmetic" duplicate) | Supplied from the addendum's D3 row |
| E1–E7 | Queue discipline · Accept-all-green · Critical fields · Matching · Rejection without penalty · Issuer class · Exceptions | Intake Desk · Naming & Filing · Photo Standards · Timestamp Doctrine · (no E5) · Calibration Set · Monthly Calibration Exam | The addendum translates a different draft of Track E. It also flags E5 as a source gap, but spec §3 has E5 ("Rejection without penalty"). No renumbering; all E titles → machine. |
| F1 | Reading a verification record | Reading an Autopsy | Different → machine. The addendum's ZH "autopsy" note (解读失败分析) is moot because "autopsy" is not in the F1 title. It still appears on the consumer scan page ("Auctum Autopsy"), where the brand-term question remains open for the founder. |
| F2 | Samples and custody | The Five Badges | Different → machine |
| F3 | Documentation | Floor, Share & the 80/20 Rule | Different → machine |
| States | active · expiring · stale · lapsed | same four | Spec §5.3 adds a probationary state for drift. It is shipped as `probation`, machine-translated in every locale. |

## Content corrections made while porting

- **D3** said 84.0 and 85.0 "sit in different tiers". Both are in the 80–85 band (35 %). The lesson and its question now use the real edge: 86.0 shares 50 %, one tenth below shares 35 %. The text uses tokens.
- **D4** now lists the five tiers from policy, and its question uses `{{policy.shareTier2Min}}` in place of a typed "80 / 79".
- **F1–F3** were one-line stubs. They are now real buyer-literacy pieces (badges, unrounded scores and tiers, retained samples, sample kits, EUDR bundle), with every number a token.
- **Answer position:** 57 of 71 single-choice keys were option B. The server now shuffles option order per attempt, stable within the attempt, and the page letters options by position.
- The Learn page's old generic five-question quiz, shared by every lesson except D2, has been removed. Each module now has its own assessment from the curriculum.

## Thresholds

No number appears in lesson content. Lessons cite `{{policy.<key>}}` tokens, which are rendered from `edu_policy` on the server and from `policy.ts` in the bundled fallback. `npm test` fails on any hardcoded threshold, and the migration generator refuses to write while the audit has findings. Assessment prompts may contain worked-problem inputs (for example "Original $3.18/lb"); spelled-out thresholds and "16 of 20" pass bars are still flagged there.

## Open items

- Native review of every `machine` string, legal review of Track D (vi) against the English Revenue Share agreement, and of the EUDR copy (F3) in each locale.
- Human audio for A/B/C/E (addendum §9.4). Device TTS is used everywhere today, which is the primary modality for Track D.
- Assessor headcount (§12.2): Track A practicals need a current `CUPPER_TIER_1` holder. If there is only one Q-Grader, Track A cannot certify anyone else.
- Surfaces not yet built for these gates: sample pull, cabinet log, destruction witness, Tier 2 disposition, OCR acceptance and collector partner status. The Learn page lists each as "gate defined · surface not built yet".

## Data model notes

- **Aroma vs fragrance (recorded 2026-10-24, cupping-surfaces track).** The legacy `cupping_scores` scorecard captures `fragrance` and `aroma` as **separate** columns, while the social cupping-group form (`cupping_group_scores`, submitted through `cupping_submit`) scores `fragrance` only — no `aroma` field. When a table closes, `cupping_group_close` writes one panel row into `cupping_scores` with `aroma := fragrance` (a copy, not a measurement), so the two fields are silently conflated in the public record. Neither schema was changed in that track; a future track should reconcile — e.g. capture aroma separately on the group form, or drop the unused `aroma` column from the base card — and backfill or flag the copied rows. Note also the two authorities differ by design and stay separate: Intake QC (`quality_inspections.cup_score`, CUPPER_TIER_2-gated) is the money-adjacent path; social cupping scores are public and never feed the QC verdict.
