import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sql = readFileSync("supabase/migrations/20270108000000_warehouse_reading_retention.sql", "utf8");
const back = readFileSync("supabase/migrations/rollbacks/20270108000000_warehouse_reading_retention.rollback.sql", "utf8");
const body = (name: string) => {
  const i = sql.indexOf(`function public.${name}(`);
  return sql.slice(i, sql.indexOf("$$;", sql.indexOf("$$", i) + 2));
};

test("the retention job is off until an admin turns it on", () => {
  assert.match(sql, /enabled\s+boolean not null default false/);
  assert.match(body("warehouse_retention_tick"), /begin\s+if not \(select s\.enabled[\s\S]*?RETENTION_OFF/);
  assert.match(body("set_warehouse_retention"), /is_platform_admin/);
});

test("the preview and the job use the same rule", () => {
  for (const f of ["warehouse_retention_preview", "warehouse_retention_tick"]) assert.match(body(f), /public\.warehouse_hours_due\(/);
  const rule = body("warehouse_hours_due");
  assert.match(rule, /interval '2 years'/);
  assert.match(rule, /interval '30 days'/);
  assert.match(rule, /warehouse_time_is_held/);
});

test("an hour is summarized before its readings go, and every removal is logged", () => {
  const job = body("warehouse_retention_tick");
  assert.ok(job.indexOf("insert into public.warehouse_climate_hours") < job.indexOf("delete from public.warehouse_bay_readings"));
  assert.equal((job.match(/delete from public\./g) ?? []).length, (job.match(/insert into public\.warehouse_retention_log/g) ?? []).length);
  assert.equal((job.match(/warehouse_time_is_held/g) ?? []).length, 2); // hours and records; readings use the shared rule
});

test("only the job can remove rows, and one side can't end a hold", () => {
  const guard = body("warehouse_retention_guard");
  assert.match(guard, /auctum\.retention_job/);
  assert.match(guard, /relowner/);
  assert.match(guard, /raise exception 'APPEND_ONLY/);
  assert.match(body("release_warehouse_reading_hold"), /is_platform_admin/);
  for (const f of ["warehouse_retention_tick(integer)", "warehouse_hours_due(integer)"]) assert.ok(sql.includes(`revoke all on function public.${f} from public, anon, authenticated`));
});

test("rollback stops the job and makes readings append-only again", () => {
  assert.match(back, /cron\.unschedule/);
  assert.match(back, /execute function public\.warehouse_ledger_append_only\(\)/);
});
