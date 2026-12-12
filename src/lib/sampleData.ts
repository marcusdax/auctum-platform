import { supabase } from "@/lib/supabase";

/** Saved, removable sample sets (Phase 3 follow-up). Rows are the member's own, flagged is_sample. */
export type SampleSet = "roast" | "farm" | "crm" | "lab";
export const SAMPLE_SETS: Record<SampleSet, { label: string; rows: string }> = {
  roast: { label: "roast profile", rows: "1 sample recipe with 2 versions" },
  farm: { label: "farm records", rows: "3 sample farm records" },
  crm: { label: "CRM", rows: "3 sample contacts" },
  lab: { label: "capacity calendar", rows: "2 sample tanks with 6 weekly slots" },
};
export const hasSample = (rows: readonly { is_sample?: boolean | null }[]) => rows.some((r) => r.is_sample === true);
export async function loadSample(set: SampleSet): Promise<string | null> {
  const { error } = await supabase.rpc("load_sample_data", { p_tool: set });
  return error ? error.message : null;
}
export async function removeSample(set: SampleSet): Promise<string | null> {
  const { error } = await supabase.rpc("remove_sample_data", { p_tool: set });
  return error ? error.message : null;
}
