-- Track G — Fermentation Processing (Fermentation Lab + ledger QC verification), curriculum delta.
--
-- 20261022000000_education.sql is regenerated in place by scripts/gen-education-migration.ts (fresh
-- databases get Track G from it); an already-migrated database never re-runs that timestamp, so this
-- dated copy carries only the new rows. Idempotent: every insert keeps the generator's on-conflict clause.
begin;

alter table public.edu_courses drop constraint if exists edu_courses_track_check;
alter table public.edu_courses add constraint edu_courses_track_check check (track in ('A', 'B', 'C', 'D', 'E', 'F', 'G'));

insert into public.edu_i18n (locale, key, value, translation_status, variant_of) values
  ('en', 'track.G', 'Fermentation Processing', 'source', null),
  ('en', 'module.G1', 'Reading a Field Manual process', 'source', null),
  ('en', 'module.G2', 'Readings: pH, Brix, temperature, time', 'source', null),
  ('en', 'module.G3', 'Endpoints', 'source', null),
  ('en', 'module.G4', 'QC SOP check forms', 'source', null),
  ('en', 'module.G5', 'Ledger QC verification', 'source', null)
on conflict (locale, key) do update set value = excluded.value, translation_status = excluded.translation_status, variant_of = excluded.variant_of;

insert into public.edu_courses (id, slug, track, title_key, title_en, audience, credential_type, is_gating, optional, renewal_term_days, content_version) values
  ('ed000000-0000-4000-8000-000000000007', 'track-g-fermentation-processing', 'G', 'track.G', 'Fermentation Processing', 'producer_collector', null, false, true, null, 1)
on conflict (id) do update set slug = excluded.slug, title_key = excluded.title_key, title_en = excluded.title_en, audience = excluded.audience,
  credential_type = excluded.credential_type, is_gating = excluded.is_gating, optional = excluded.optional, renewal_term_days = excluded.renewal_term_days;

insert into public.edu_modules (id, course_id, ordinal, code, title_key, title_en, source_ref) values
  ('ed100000-0000-4000-8000-00000000002b', 'ed000000-0000-4000-8000-000000000007', 1, 'G1', 'module.G1', 'Reading a Field Manual process', 'flavor-foundry-menu§field-manual'),
  ('ed100000-0000-4000-8000-00000000002c', 'ed000000-0000-4000-8000-000000000007', 2, 'G2', 'module.G2', 'Readings: pH, Brix, temperature, time', 'flavor-foundry-menu§field-manual'),
  ('ed100000-0000-4000-8000-00000000002d', 'ed000000-0000-4000-8000-000000000007', 3, 'G3', 'module.G3', 'Endpoints', 'flavor-foundry-menu§field-manual'),
  ('ed100000-0000-4000-8000-00000000002e', 'ed000000-0000-4000-8000-000000000007', 4, 'G4', 'module.G4', 'QC SOP check forms', 'fermentation-lab§qc'),
  ('ed100000-0000-4000-8000-00000000002f', 'ed000000-0000-4000-8000-000000000007', 5, 'G5', 'module.G5', 'Ledger QC verification', 'fermentation-lab§ledger')
on conflict (id) do update set ordinal = excluded.ordinal, code = excluded.code, title_key = excluded.title_key, title_en = excluded.title_en, source_ref = excluded.source_ref;

insert into public.edu_lessons (id, module_id, ordinal, title_key, est_minutes, content_version, source_ref, media_manifest_json) values
  ('ed200000-0000-4000-8000-00000000002d', 'ed100000-0000-4000-8000-00000000002b', 1, 'lesson.G1.1', 8, 1, 'flavor-foundry-menu§field-manual', '[]'::jsonb),
  ('ed200000-0000-4000-8000-00000000002e', 'ed100000-0000-4000-8000-00000000002c', 1, 'lesson.G2.1', 8, 1, 'flavor-foundry-menu§field-manual', '[]'::jsonb),
  ('ed200000-0000-4000-8000-00000000002f', 'ed100000-0000-4000-8000-00000000002d', 1, 'lesson.G3.1', 8, 1, 'flavor-foundry-menu§field-manual', '[]'::jsonb),
  ('ed200000-0000-4000-8000-000000000030', 'ed100000-0000-4000-8000-00000000002e', 1, 'lesson.G4.1', 6, 1, 'fermentation-lab§qc', '[]'::jsonb),
  ('ed200000-0000-4000-8000-000000000031', 'ed100000-0000-4000-8000-00000000002f', 1, 'lesson.G5.1', 8, 1, 'fermentation-lab§ledger', '[]'::jsonb)
on conflict (id) do update set ordinal = excluded.ordinal, title_key = excluded.title_key, est_minutes = excluded.est_minutes,
  source_ref = excluded.source_ref, media_manifest_json = excluded.media_manifest_json;

insert into public.edu_lesson_content (lesson_id, locale, content_version, title, body_md, translated_from_version, source_locale, locale_variant_of,
  translation_status, fallback_locale, legal_review_required, native_review_required) values
  ('ed200000-0000-4000-8000-00000000002d', 'en', 1, 'How a Field Manual recipe card is built', 'Every process in the Fermentation Lab is one of the Field Manual recipe cards from the Flavor Foundry Menu, Edition II. Each card has the same parts, and learning to read them in order is the first skill of controlled fermentation.

- **Ingredients and equipment** — what must be on hand before the first cherry is picked. If something on the list is missing, the process is not the one on the card.
- **Steps** — numbered, in the order you work them. The Lab walks you through them one at a time and tags each step as harvest, fermentation or drying and milling, read from the step''s own words.
- **Targets** — a table of parameters and target ranges. This table is the reference every QC check is measured against. The Lab copies the target straight from the card into the check form, so you never retype it.
- **Critical note** — the one failure the card most wants you to avoid. Read it before you start, not after something goes wrong.

The card is the plan. Your readings are the evidence that you followed it. Keep the two separate: never adjust a target to match what you measured; record what you measured and let the check pass or fail.

_Example (for illustration only): the Classic Washed card''s critical note tells you what to suspect when pH has not dropped as expected — and to check temperature before simply waiting longer._', null, 'en', null, 'source', null, false, false),
  ('ed200000-0000-4000-8000-00000000002e', 'en', 1, 'Taking a reading the ledger can trust', 'A reading is only useful if someone else could have taken the same one. The Fermentation Lab records four readings at each step — pH, Brix, temperature and elapsed time — plus a photo and a short note.

Good practice for every reading:

- **Read the instrument, then type.** Enter the number exactly as the instrument shows it. Do not round toward the target.
- **Record the time with the reading.** Elapsed time from the start of the step tells a buyer more than the clock time alone.
- **Photograph what you measured.** The step photo shows the tank, the cherry or the parchment as it was. You can use the camera button or the live camera.
- **Write what you saw, smelled and felt.** The Field Manual uses touch and smell as endpoints too — for example, parchment that feels gritty rather than slimy in the Classic Washed card.
- **One entry per reading.** If you check again later, log a new entry. Entries are never edited; a correction is a new reading.

Each entry is written to the transparency log as its own leaf and, unless you untick the box, posted to the Feed as an update so your buyers can follow the lot as it ferments.', null, 'en', null, 'source', null, false, false),
  ('ed200000-0000-4000-8000-00000000002f', 'en', 1, 'Endpoints and what ends a lot early', 'Fermentation is the stage where the most value is made and the most is lost. The Field Manual describes an endpoint for each process — a combination of readings, time and sensory signs — and tells you what happens when you miss it.

How to work toward an endpoint:

- **Know the endpoint before you start.** It is in the steps and the target table of the card you chose.
- **Check on the card''s schedule.** The cards say how often to take a reading; follow that, and log every check.
- **Act when the endpoint is hit.** Several cards are explicit that waiting past the endpoint is what spoils the lot. The Classic Washed card names over-fermenting past the window as the most common cause of vinegar or onion off-notes.
- **When readings stall, investigate.** Do not simply wait longer. The cards point to temperature first.

The Fermentation Lab does not decide your endpoint for you. It shows the step text, the critical note and the targets side by side with your readings, so the decision is yours and the evidence for it is on the record.', null, 'en', null, 'source', null, false, false),
  ('ed200000-0000-4000-8000-000000000030', 'en', 1, 'Filling in a QC SOP check', 'Every stage of a custom lot carries QC SOP checks. A check is a short signed form, and each field has a job:

- **Check** — which parameter you are checking, chosen from the recipe card''s target table, or another check you name.
- **Target** — copied from the card. You cannot edit it.
- **Measured** — what you actually read, as read.
- **Pass or fail** — your judgement against the target. A fail is not a mistake on your part; it is an honest record.
- **Signer** — the full name of the person who took the measurement and stands behind it.
- **Photo** — required. A check without a photo cannot be submitted.

A failed check is never deleted or overwritten. If you correct the cause and measure again, you sign a new check. The record keeps both, so anyone reading it can see what went wrong and how it was put right.', null, 'en', null, 'source', null, false, false),
  ('ed200000-0000-4000-8000-000000000031', 'en', 1, 'How QC checks verify on the ledger', 'QC checks are not paperwork that sits in a folder. Each signed check is appended to the transparency log as its own leaf — the check, the target, the measured value, pass or fail, the signer and the photo — and the log is append-only: nobody, including the platform, can edit or remove a leaf once it is written.

What the ledger does with your checks:

- **It gates the pipeline.** A custom lot moves one stage at a time: ordered or committed, harvest, fermentation, drying and milling, shipped, received by the roaster, and finally linked to a roast version. The lot cannot leave fermentation for drying until at least one fermentation check is on file and every check for the lot passes.
- **It shows the result to every party.** Roasters and shops who committed to the lot see the QC state on the pipeline strip — pass or fail — with the number of checks on file.
- **It can be recomputed.** The Trust tab recomputes the log''s proof in the browser, so a buyer does not have to take the record on trust.

Read a lot''s QC record the way a buyer will: count the checks, read any fail and the check that followed it, and confirm the signer and the photo are there for each one.', null, 'en', null, 'source', null, false, false)
on conflict (lesson_id, locale, content_version) do update set title = excluded.title, body_md = excluded.body_md,
  translation_status = excluded.translation_status, legal_review_required = excluded.legal_review_required, native_review_required = excluded.native_review_required;

insert into public.edu_assessments (id, module_id, kind, title, policy_ref, content_version, recurring) values
  ('ed300000-0000-4000-8000-000000000028', 'ed100000-0000-4000-8000-00000000002b', 'knowledge_check', 'G1 comprehension check', 'knowledgeCheckPass', 1, false),
  ('ed300000-0000-4000-8000-000000000029', 'ed100000-0000-4000-8000-00000000002c', 'knowledge_check', 'G2 comprehension check', 'knowledgeCheckPass', 1, false),
  ('ed300000-0000-4000-8000-00000000002a', 'ed100000-0000-4000-8000-00000000002d', 'knowledge_check', 'G3 comprehension check', 'knowledgeCheckPass', 1, false),
  ('ed300000-0000-4000-8000-00000000002b', 'ed100000-0000-4000-8000-00000000002e', 'knowledge_check', 'G4 comprehension check', 'knowledgeCheckPass', 1, false),
  ('ed300000-0000-4000-8000-00000000002c', 'ed100000-0000-4000-8000-00000000002f', 'knowledge_check', 'G5 comprehension check', 'knowledgeCheckPass', 1, false)
on conflict (id) do update set kind = excluded.kind, title = excluded.title, policy_ref = excluded.policy_ref, recurring = excluded.recurring;

insert into public.edu_assessment_items (id, assessment_id, ordinal, prompt, item_type, options) values
  ('ed400000-0000-4000-8000-00000000004c', 'ed300000-0000-4000-8000-000000000028', 1, 'Every QC check in the Fermentation Lab is measured against…', 'single_choice', '[{"id":"a","text":"Whatever the farmer expects that day"},{"id":"b","text":"The target table on the recipe card"},{"id":"c","text":"The previous harvest"},{"id":"d","text":"The buyer''s request"}]'::jsonb),
  ('ed400000-0000-4000-8000-00000000004d', 'ed300000-0000-4000-8000-000000000028', 2, 'Your reading lands outside the card''s target. You…', 'single_choice', '[{"id":"a","text":"Change the target to match"},{"id":"b","text":"Record what you measured and let the check fail"},{"id":"c","text":"Skip the reading"},{"id":"d","text":"Round it toward the target"}]'::jsonb),
  ('ed400000-0000-4000-8000-00000000004e', 'ed300000-0000-4000-8000-000000000029', 1, 'You re-check pH an hour after your last entry. You…', 'single_choice', '[{"id":"a","text":"Edit the earlier entry"},{"id":"b","text":"Log a new entry"},{"id":"c","text":"Average the two in your head"},{"id":"d","text":"Wait for the next day"}]'::jsonb),
  ('ed400000-0000-4000-8000-00000000004f', 'ed300000-0000-4000-8000-000000000029', 2, 'Which belongs with every Fermentation Lab reading?', 'single_choice', '[{"id":"a","text":"Nothing else — the number is enough"},{"id":"b","text":"Elapsed time, a photo and a short note"},{"id":"c","text":"The buyer''s name"},{"id":"d","text":"The price per kilo"}]'::jsonb),
  ('ed400000-0000-4000-8000-000000000050', 'ed300000-0000-4000-8000-00000000002a', 1, 'Per the Classic Washed card, the most common cause of vinegar or onion off-notes is…', 'single_choice', '[{"id":"a","text":"Over-fermenting past the endpoint window"},{"id":"b","text":"Washing too soon"},{"id":"c","text":"Picking ripe cherry"},{"id":"d","text":"Drying in the shade"}]'::jsonb),
  ('ed400000-0000-4000-8000-000000000051', 'ed300000-0000-4000-8000-00000000002a', 2, 'Readings have stalled short of the endpoint. The cards point you first to…', 'single_choice', '[{"id":"a","text":"Waiting longer without checking"},{"id":"b","text":"Checking temperature"},{"id":"c","text":"Adding sugar"},{"id":"d","text":"Ending the ferment now"}]'::jsonb),
  ('ed400000-0000-4000-8000-000000000052', 'ed300000-0000-4000-8000-00000000002b', 1, 'A QC check cannot be submitted without…', 'single_choice', '[{"id":"a","text":"A buyer''s approval"},{"id":"b","text":"A photo"},{"id":"c","text":"A passing result"},{"id":"d","text":"A Feed post"}]'::jsonb),
  ('ed400000-0000-4000-8000-000000000053', 'ed300000-0000-4000-8000-00000000002b', 2, 'A check failed and you fixed the cause. You…', 'single_choice', '[{"id":"a","text":"Delete the failed check"},{"id":"b","text":"Sign a new check; both stay on the record"},{"id":"c","text":"Edit the failed check to pass"},{"id":"d","text":"Ask the platform to remove it"}]'::jsonb),
  ('ed400000-0000-4000-8000-000000000054', 'ed300000-0000-4000-8000-00000000002c', 1, 'A custom lot can move from fermentation to drying when…', 'single_choice', '[{"id":"a","text":"The farmer decides, whatever the checks say"},{"id":"b","text":"At least one fermentation check is on file and every check passes"},{"id":"c","text":"A roaster commits"},{"id":"d","text":"The harvest date passes"}]'::jsonb),
  ('ed400000-0000-4000-8000-000000000055', 'ed300000-0000-4000-8000-00000000002c', 2, 'Once a QC check is on the transparency log…', 'single_choice', '[{"id":"a","text":"The platform can edit it"},{"id":"b","text":"It can never be edited or removed"},{"id":"c","text":"It expires after the sale"},{"id":"d","text":"Only the signer can delete it"}]'::jsonb)
on conflict (id) do update set ordinal = excluded.ordinal, prompt = excluded.prompt, item_type = excluded.item_type, options = excluded.options;

insert into public.edu_assessment_keys (item_id, key_json, tolerance) values
  ('ed400000-0000-4000-8000-00000000004c', '{"correct":"b"}'::jsonb, null),
  ('ed400000-0000-4000-8000-00000000004d', '{"correct":"b"}'::jsonb, null),
  ('ed400000-0000-4000-8000-00000000004e', '{"correct":"b"}'::jsonb, null),
  ('ed400000-0000-4000-8000-00000000004f', '{"correct":"b"}'::jsonb, null),
  ('ed400000-0000-4000-8000-000000000050', '{"correct":"a"}'::jsonb, null),
  ('ed400000-0000-4000-8000-000000000051', '{"correct":"b"}'::jsonb, null),
  ('ed400000-0000-4000-8000-000000000052', '{"correct":"b"}'::jsonb, null),
  ('ed400000-0000-4000-8000-000000000053', '{"correct":"b"}'::jsonb, null),
  ('ed400000-0000-4000-8000-000000000054', '{"correct":"b"}'::jsonb, null),
  ('ed400000-0000-4000-8000-000000000055', '{"correct":"b"}'::jsonb, null)
on conflict (item_id) do update set key_json = excluded.key_json, tolerance = excluded.tolerance;

notify pgrst, 'reload schema';
commit;
