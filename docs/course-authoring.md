# Course Authoring — QC Manager Guide

For QC managers who keep the Learn curriculum accurate. You do not need repository access or any tooling: everything in this guide happens in the app, on the Learn page (`/app/learn`), in the **COURSE AUTHORING — QC MANAGERS** panel. The panel only appears when you are signed in as a named QC manager and the app is connected to the live database.

To become a QC manager, the platform owner names you in SQL (see `docs/ops-manual.md` §2c, step 3). There is no self-serve promotion.

| § | Topic |
|---|---|
| 1 | [What you can edit today](#1-what-you-can-edit-today) |
| 2 | [The versioning contract](#2-the-versioning-contract) |
| 3 | [Writing rules — the content audit](#3-writing-rules--the-content-audit) |
| 4 | [Lesson media](#4-lesson-media) |
| 5 | [What you cannot edit](#5-what-you-cannot-edit) |
| 6 | [Propose → approve for structure and assessments](#6-propose--approve-for-structure-and-assessments) |
| 7 | [Localization reality](#7-localization-reality) |

---

## 1. What you can edit today

For any lesson, in any locale:

- **The lesson title.**
- **The study body** — the markdown text the learner reads.
- **Lesson media** — audio or image attachments (see §4).

That is the whole surface. Pick the lesson and the locale from the two dropdowns, edit, and press **SAVE NEW VERSION**. The database enforces a title of at least 3 characters and a body of at least 20 characters; the button stays disabled below that.

The server checks your QC-manager role on every save. If your session is not recognised as staff, the save is refused — that is the system working, not a bug.

---

## 2. The versioning contract

Every save is a **new content version**, never an overwrite. Learners and auditors can always see which version a credential was earned against.

Two levels of version exist:

- **Lesson version** — bumps on every save. The locale you edited becomes the current source text; other locales are carried forward, and if you edited English, every non-English version is marked **outdated** until someone re-translates it.
- **Course version** — bumps only when you tick **MATERIAL CHANGE** before saving. This is the one with consequences.

### What a material change does

A credential says: *this person demonstrated knowledge of this course, as of this course version.* When the course version moves, every credential earned against the older version turns **stale** at the next nightly scan (02:00 UTC), and a `credential.stale` event is written to each holder's record. A stale credential still authorises work, but it warns — and for money-adjacent actions a warning is the last step before a lapse blocks. Holders re-certify by re-sitting the course's assessments against the new content.

That is why the checkbox exists: it is your declaration that the *substance* changed — a policy, a procedure, a number — rather than a typo or a clarification.

### Before you make a material edit

1. **Warn the holders first.** There is no automatic notification beyond the stale event, so announce it yourself: through your cohort, the co-op channel, or your normal operations channel. Say which course, what changes, and when the edit lands.
2. **Choose the timing.** The staleness takes effect at the nightly scan, not at the moment you save. Editing early in the day gives holders the maximum warning before the scan runs.
3. **Tick MATERIAL CHANGE honestly.** Fixing spelling with the box ticked needlessly re-certifies everyone; changing a rule without it leaves holders certified on content that no longer exists. Both are audit findings.

---

## 3. Writing rules — the content audit

Lesson text is audited by the same rules the seed curriculum passes. The database and the generator refuse text that breaks them, and the e2e suite proves the refusals. Write to these rules and your saves will go through:

- **Never type a threshold, number-with-unit, or money amount.** No percentages, hour counts, point bands, prices, or instrument readings in prose. Where the text needs one, use a policy token: `{{policy.moistureBandLow}}`–style placeholders. Tokens are rendered from the policy table at read time, so when policy changes, every lesson updates itself. If the token you need does not exist, that is a policy change — propose it (§6), do not type the number.
- **No HTML, ever.** The database refuses bodies containing `<script>`, `<iframe>`, `<object>`, `<embed>`, `<style>`, `<img>` or `<svg>`. Raw HTML in markdown renders as literal text anyway. The supported markup is deliberately small: paragraphs, `- ` and `1. ` lists, `**bold**`, `*emphasis*`, and `` `code` ``.
- **Keep bodies substantive and unique.** The seed standard is more than 200 characters per lesson body and no two lessons sharing a body. Near-duplicate or stub bodies are treated as audit failures when the curriculum is regenerated.
- **Track D stays light.** Track D serves producers on field phones and mobile data: the whole Track D text payload stays under 64 KB. Write short.
- **Contract citations get legal review.** Text that cites the revenue-share agreement, supplier agreement, or EUDR/CSDDD/CSRD clauses is automatically flagged for legal review on the next regeneration. Expect it; do not soften contract language without the founder.

---

## 4. Lesson media

Each lesson can carry audio and images, listed in its media manifest and rendered in the lesson view (and cached by offline packs).

- **Where files live:** the public `lesson-media` storage bucket. Only QC managers can write to it; anyone can read, because lesson media is public content.
- **Formats:** audio MP3/OGG/WebM, images JPEG/PNG/WebP. **No video** — a deliberate weight decision.
- **Size:** at most 2 MB per file (bucket limit).
- **Track D budget:** at most 1.5 MB of media per lesson, cumulative. The server refuses attachments that would exceed it and tells you the current total. Prefer short audio over images on Track D.
- **Locale:** attach media tagged with the locale it is in — a Vietnamese voice-over belongs on the `vi` entry. The attach control uses the locale you have selected in the panel.

To attach: choose the lesson and locale, pick the file under **LESSON MEDIA**, and the panel uploads it and registers it on the lesson. Attached media is listed there with kind, locale and size.

Attaching media does **not** create a new content version and does not stale credentials. Do not use media to smuggle in a policy number the text audit would refuse — media content is subject to the same policy discipline in review.

---

## 5. What you cannot edit

Deliberately out of your hands, because the integrity of the credential depends on it:

- **Assessment questions and answer keys.** Items and keys are seed-only; keys never leave the database and no client role can read them. There is no RPC and no UI to change them.
- **Pass thresholds and policy values.** They live in the policy table and are resolved at grade time.
- **Course structure.** Creating, reordering or retiring courses, modules and lessons; estimated minutes; course status. Structure comes from the seed curriculum.
- **Translation review statuses.** The `machine` / `outdated` → `human_reviewed` / `native_reviewed` / `legal_reviewed` transitions exist in the schema but have no workflow yet.

All of these change only through the founder: the edit is made in the curriculum or policy source, then `npm run gen:education` regenerates the migration and `npm test` (including the content audit) must pass before deploy. This is a feature, not a gap — it is what makes an answer key unforgeable from a browser.

---

## 6. Propose → approve for structure and assessments

When you need a change you cannot make yourself:

1. **Write the proposal** in your normal ops channel to the founder: the module code (e.g. `C4`), the current text or question, the proposed replacement, why, and whether it is material (§2). For new thresholds, propose the policy key name and value.
2. **Founder review.** The founder edits the source, regenerates (`npm run gen:education`), and the test suite runs the content audit, the Vietnamese shape check, and the policy invariants. A proposal that cannot pass the audit comes back to you with the finding.
3. **Deploy and verify.** After the deploy, open the lesson in the app and confirm the text (and the rendered policy tokens) reads as proposed. If the change bumped a course version, confirm holders were warned before the nightly scan runs.

For lesson text and media you are the approver — §6 is only for what §5 lists.

---

## 7. Localization reality

- **English is canonical.** Every other locale falls back to English, and every fallback chain ends in English.
- **Vietnamese exists for Track D only** — lessons and every quiz item, machine-translated and flagged for native and legal review. English governs where the two disagree on contract language.
- **Every other locale** (German, French, Spanish, Portuguese, Chinese, Swedish and variants) has track and module *titles* localized, but lesson bodies fall back to English. Learners see a visible **"Not yet translated — shown in English"** note; nothing is silently served in the wrong language.
- **Edit English first.** A non-English save is refused unless an English row exists at the current version — the panel tells you "EDIT ENGLISH FIRST, THEN TRANSLATE". Saving English marks the other locales outdated, which is the signal that re-translation is owed.
- If a learner-facing body is genuinely needed in another locale, that is a §6 proposal — new locales need new content tables, not a workaround.
