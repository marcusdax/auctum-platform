-- Brand and spelling content migration (the AUCTUM brand rule; American English in lesson content).
--
--   * The brand is a proper name written AUCTUM in prose: 'Auctum' becomes 'AUCTUM' in lesson, quiz and catalog text.
--   * English lesson content uses American spelling (flavour -> flavor, judgement -> judgment, ...). English rows only;
--     translated rows are never touched here.
--   * NOT touched: transparency_log (hash-chained; the ledger is never rewritten) and every hashed field (the certificate
--     issuer string stays exactly as hashed; only its displayed label changed in the app).
--   * Idempotent: running it again changes nothing. No schema change, no grant change, no funding change.

begin;

create or replace function pg_temp.brand_us(s text) returns text language plpgsql immutable as $f$
begin
  if s is null then return null; end if;
  s := regexp_replace(s, '\yAuctum\y', 'AUCTUM', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])flavour', '\1flavor', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Flavour', '\1Flavor', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])FLAVOUR', '\1FLAVOR', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])judgement', '\1judgment', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Judgement', '\1Judgment', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])JUDGEMENT', '\1JUDGMENT', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])labelled', '\1labeled', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Labelled', '\1Labeled', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])LABELLED', '\1LABELED', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])mould', '\1mold', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Mould', '\1Mold', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])MOULD', '\1MOLD', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])colour', '\1color', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Colour', '\1Color', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])COLOUR', '\1COLOR', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])favour', '\1favor', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Favour', '\1Favor', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])FAVOUR', '\1FAVOR', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])odour', '\1odor', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Odour', '\1Odor', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])ODOUR', '\1ODOR', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])theatre', '\1theater', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Theatre', '\1Theater', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])THEATRE', '\1THEATER', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])practise', '\1practice', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Practise', '\1Practice', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])PRACTISE', '\1PRACTICE', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])recognise', '\1recognize', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Recognise', '\1Recognize', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])RECOGNISE', '\1RECOGNIZE', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])standardised', '\1standardized', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Standardised', '\1Standardized', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])STANDARDISED', '\1STANDARDIZED', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])licence', '\1license', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Licence', '\1License', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])LICENCE', '\1LICENSE', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])optimisation', '\1optimization', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Optimisation', '\1Optimization', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])OPTIMISATION', '\1OPTIMIZATION', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])defence', '\1defense', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Defence', '\1Defense', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])DEFENCE', '\1DEFENSE', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])artefact', '\1artifact', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Artefact', '\1Artifact', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])ARTEFACT', '\1ARTIFACT', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])labour', '\1labor', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Labour', '\1Labor', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])LABOUR', '\1LABOR', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])behaviour', '\1behavior', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])Behaviour', '\1Behavior', 'g');
  s := regexp_replace(s, '(^|[^A-Za-z])BEHAVIOUR', '\1BEHAVIOR', 'g');
  return s;
end $f$;

update public.edu_lesson_content set title = pg_temp.brand_us(title), body_md = pg_temp.brand_us(body_md)
 where locale like 'en%' and (title is distinct from pg_temp.brand_us(title) or body_md is distinct from pg_temp.brand_us(body_md));
update public.edu_item_content set prompt = pg_temp.brand_us(prompt), options = pg_temp.brand_us(options::text)::jsonb
 where locale like 'en%' and (prompt is distinct from pg_temp.brand_us(prompt) or options::text is distinct from pg_temp.brand_us(options::text));
update public.edu_assessment_items set prompt = pg_temp.brand_us(prompt), options = pg_temp.brand_us(options::text)::jsonb
 where prompt is distinct from pg_temp.brand_us(prompt) or options::text is distinct from pg_temp.brand_us(options::text);
update public.edu_i18n set value = pg_temp.brand_us(value)
 where locale like 'en%' and value is distinct from pg_temp.brand_us(value);
update public.edu_modules set title_en = pg_temp.brand_us(title_en) where title_en is distinct from pg_temp.brand_us(title_en);
update public.edu_courses set title_en = pg_temp.brand_us(title_en) where title_en is distinct from pg_temp.brand_us(title_en);
update public.integrations set integration_idea = pg_temp.brand_us(integration_idea) where integration_idea is distinct from pg_temp.brand_us(integration_idea);
update public.price_benchmarks set origin = pg_temp.brand_us(origin) where origin is distinct from pg_temp.brand_us(origin);

commit;
