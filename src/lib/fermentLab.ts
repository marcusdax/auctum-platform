/** Fermentation Lab / custom-lot data access (RPCs in 20261126000000_custom_lot_pipeline.sql). */
import { supabase } from "@/lib/supabase";
import type { CustomLot, CustomLotStage, LabStage, QcCheck } from "@/lib/customLot";

export const FERMENT_BUCKET = "ferment-photos";
export const photoUrl = (path: string) => supabase.storage.from(FERMENT_BUCKET).getPublicUrl(path).data.publicUrl;

const errText = (e: { message?: string } | null) => (e?.message ?? "write failed").toUpperCase();

/** Downscale to ≤2000px JPEG so phone photos fit the 3 MB bucket limit. */
async function shrink(file: Blob): Promise<Blob> {
  if (file.size < 1_500_000 && /image\/(jpeg|webp)/.test(file.type)) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.85, 0.7, 0.55]) {
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (out && out.size < 3_000_000) return out;
  }
  throw new Error("PHOTO TOO LARGE");
}

export async function uploadFermentPhoto(file: Blob, userId: string): Promise<string> {
  const blob = await shrink(file);
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(FERMENT_BUCKET).upload(path, blob, { contentType: blob.type || "image/jpeg", upsert: false });
  if (error) throw new Error(errText(error));
  return path;
}

export interface EntryInput {
  recipe: number;
  step: number;
  stage: LabStage;
  ph: number | null;
  brix: number | null;
  temp: number | null;
  minutes: number | null;
  photo: string | null;
  note: string;
  lot: string | null;
  post: boolean;
}

export async function logEntry(e: EntryInput): Promise<{ entryId: string; postId: string | null }> {
  const { data, error } = await supabase.rpc("log_fermentation_entry", {
    p_recipe: e.recipe, p_step: e.step, p_stage: e.stage, p_ph: e.ph, p_brix: e.brix, p_temp: e.temp, p_minutes: e.minutes,
    p_photo: e.photo, p_note: e.note, p_lot: e.lot, p_post: e.post,
  });
  if (error) throw new Error(errText(error));
  return data as { entryId: string; postId: string | null };
}

export interface QcInput {
  recipe: number;
  stage: LabStage;
  check: string;
  target: string;
  measured: string;
  passed: boolean;
  signer: string;
  photo: string;
  entry: string | null;
  lot: string | null;
}

export async function recordQc(q: QcInput): Promise<{ checkId: string; passed: boolean }> {
  const { data, error } = await supabase.rpc("record_qc_check", {
    p_recipe: q.recipe, p_stage: q.stage, p_check: q.check, p_target: q.target, p_measured: q.measured, p_passed: q.passed,
    p_signer: q.signer, p_photo: q.photo, p_entry: q.entry, p_lot: q.lot,
  });
  if (error) throw new Error(errText(error));
  return data as { checkId: string; passed: boolean };
}

export async function advanceLot(lot: string, stage: CustomLotStage, note: string, roastVersion: string | null) {
  const { error } = await supabase.rpc("advance_custom_lot", { p_lot: lot, p_stage: stage, p_note: note || null, p_roast_version: roastVersion });
  if (error) throw new Error(errText(error));
}

export interface OfferInput {
  title: string;
  recipe: number;
  harvest: string;
  ready: string;
  kg: number;
  minCommit: number;
  price: number;
  source: "composition" | "coop_pool";
  composition: string | null;
}

export async function createOffer(o: OfferInput): Promise<{ customLotId: string; listingId: string }> {
  const { data, error } = await supabase.rpc("create_custom_lot_offer", {
    p_title: o.title, p_recipe: o.recipe, p_harvest: o.harvest, p_ready: o.ready, p_kg: o.kg, p_min_commit: o.minCommit,
    p_price: o.price, p_source: o.source, p_composition: o.composition,
  });
  if (error) throw new Error(errText(error));
  return data as { customLotId: string; listingId: string };
}

export interface PipelineData {
  lots: CustomLot[];
  events: { id: string; custom_lot_id: string; stage: string; note: string | null; created_at: string }[];
  checks: QcCheck[];
  commits: { listing_id: string; buyer_id: string | null; quantity_kg: number }[];
  myProfile: string | null;
  live: boolean;
}

/** Everything the pipeline views need; `live` is false when the tables are not reachable yet. */
export async function loadPipeline(userId: string | null): Promise<PipelineData> {
  const [l, e, q, c, a] = await Promise.all([
    supabase.from("custom_lots").select("*").neq("source", "roaster_request").order("created_at", { ascending: false }),
    supabase.from("custom_lot_events").select("*").order("created_at"),
    supabase.from("fermentation_qc_checks").select("*").order("created_at"),
    supabase.from("group_buy_commits").select("listing_id, buyer_id, quantity_kg"),
    userId ? supabase.from("accounts").select("profile_id").eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  return {
    lots: (l.data ?? []) as CustomLot[],
    events: (e.data ?? []) as PipelineData["events"],
    checks: (q.data ?? []) as QcCheck[],
    commits: (c.data ?? []) as PipelineData["commits"],
    myProfile: ((a.data as { profile_id?: string } | null)?.profile_id ?? null) as string | null,
    live: !l.error,
  };
}
