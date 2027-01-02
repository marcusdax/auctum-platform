-- Desk Saved Records: the shared desk outbox gets a place to save to.
-- Migration: 20270107000000_desk_saved_records
-- Rollback:  supabase/migrations/rollbacks/20270107000000_desk_saved_records.rollback.sql
--
-- Every desk queues records on the device first. Until now they were sent to a server that the live site
-- doesn't run, so nothing was ever saved. Each member now saves to their own account.
--
--  * A record is private to the member who saved it. Nobody else reads it, admins included.
--  * Saving the same record twice keeps one copy. The same id with different content is refused.
--  * The server hashes the bytes it stored, so the device can check that nothing changed on the way.
--  * There is no edit and no single-record delete. Closing the account removes the member's records.
begin;

create table if not exists public.desk_saved_records (
  owner_id           uuid not null references auth.users (id) on delete cascade,
  client_id          text not null check (client_id ~ '^[A-Za-z0-9_-]{8,80}$'),
  kind               text not null check (kind in (
                       'harvest_log','farm_plot','custody_event','cupping_note','fermentation_run',
                       'collector_receipt','plot_check','green_grade','desk_audit')),
  lot_code           text not null check (length(lot_code) between 1 and 80),
  summary            text not null check (length(summary) between 1 and 480),
  body               text not null check (octet_length(body) between 2 and 16384),
  body_sha256        text not null check (body_sha256 ~ '^[a-f0-9]{64}$'),
  client_created_at  timestamptz not null,
  saved_at           timestamptz not null default now(),
  primary key (owner_id, client_id)
);
create index if not exists desk_saved_records_recent_idx on public.desk_saved_records (owner_id, saved_at desc);

alter table public.desk_saved_records enable row level security;
revoke all on public.desk_saved_records from anon, authenticated;
grant select on public.desk_saved_records to authenticated;
drop policy if exists desk_saved_records_read_own on public.desk_saved_records;
create policy desk_saved_records_read_own on public.desk_saved_records for select to authenticated
  using (owner_id = (select auth.uid()));

create or replace function public.save_desk_records(p_records jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_rec   jsonb;
  v_hash  text;
  v_old   text;
  v_out   jsonb := '[]'::jsonb;
begin
  if v_owner is null then
    raise exception 'SIGN_IN_REQUIRED' using errcode = '42501', hint = 'Sign in, then save again.';
  end if;
  if p_records is null or jsonb_typeof(p_records) <> 'array' or jsonb_array_length(p_records) not between 1 and 50 then
    raise exception 'RECORDS_BATCH_SIZE' using errcode = '22023', hint = 'Send between 1 and 50 records at a time.';
  end if;

  -- One save at a time per member, so the limit below can't be passed by sending two batches together.
  perform pg_advisory_xact_lock(hashtextextended('desk_saved_records:' || v_owner::text, 0));
  if (select count(*) from public.desk_saved_records r where r.owner_id = v_owner) + jsonb_array_length(p_records) > 20000 then
    raise exception 'RECORDS_LIMIT' using errcode = '54000', hint = 'This account holds 20,000 desk records. Write to the registry to raise the limit.';
  end if;

  for v_rec in select value from jsonb_array_elements(p_records) loop
    if octet_length(coalesce(v_rec->>'body', '')) not between 2 and 16384 then
      v_out := v_out || jsonb_build_object('id', v_rec->>'id', 'status', 'refused', 'code', 'RECORD_SIZE',
        'reason', 'This record is empty or larger than 16 KB.');
      continue;
    end if;
    v_hash := encode(sha256(convert_to(v_rec->>'body', 'UTF8')), 'hex');
    begin
      insert into public.desk_saved_records (owner_id, client_id, kind, lot_code, summary, body, body_sha256, client_created_at)
      values (v_owner, v_rec->>'id', v_rec->>'kind', v_rec->>'lotCode', v_rec->>'summary', v_rec->>'body', v_hash,
              (v_rec->>'createdAt')::timestamptz)
      on conflict (owner_id, client_id) do nothing;
    exception when check_violation or not_null_violation or invalid_datetime_format or datetime_field_overflow then
      v_out := v_out || jsonb_build_object('id', v_rec->>'id', 'status', 'refused', 'code', 'RECORD_INVALID',
        'reason', 'This record is missing a field or holds a value that is not allowed.');
      continue;
    end;
    select r.body_sha256 into v_old from public.desk_saved_records r
     where r.owner_id = v_owner and r.client_id = v_rec->>'id';
    if v_old = v_hash then
      v_out := v_out || jsonb_build_object('id', v_rec->>'id', 'status', 'saved', 'sha256', v_hash);
    else
      v_out := v_out || jsonb_build_object('id', v_rec->>'id', 'status', 'refused', 'code', 'RECORD_CHANGED',
        'reason', 'A record with this id is already saved with different content.');
    end if;
  end loop;
  return v_out;
end;
$$;

revoke all on function public.save_desk_records(jsonb) from public, anon;
grant execute on function public.save_desk_records(jsonb) to authenticated;

commit;
notify pgrst, 'reload schema';
