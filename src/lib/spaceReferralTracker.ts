/**
 * Zero-PII Space Referral Attribution Tracker.
 * Captures ?ref=<code> arrivals in SpacesHub and writes append-only events to
 * public.space_referral_events (with localStorage mirror for instant UI rollups).
 */
import { supabase } from "@/lib/supabase";
import {
  isValidTrackingCode,
  type SpaceReferralEvent,
  type SpaceReferralEventType,
} from "@/lib/influencerEngine";

const STORAGE_KEY = "auctum_space_referral_events_v1";
const REFERRAL_EVENT = "auctum:space-referral-event";

export function loadLocalReferralEvents(): SpaceReferralEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SpaceReferralEvent[]) : [];
  } catch {
    return [];
  }
}

function saveLocalReferralEvents(events: SpaceReferralEvent[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(-250)));
    window.dispatchEvent(new CustomEvent(REFERRAL_EVENT));
  } catch {
    /* ignore storage quota errors */
  }
}

export function subscribeReferralEvents(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(REFERRAL_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(REFERRAL_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/**
 * Records one zero-PII referral attribution event locally and best-effort to Supabase.
 * Deduplicates identical (trackingCode, spaceSlug, eventType) within the same browser session.
 */
export async function recordSpaceReferral(input: {
  trackingCode: string;
  spaceSlug: string;
  lotCode?: string | null;
  eventType?: SpaceReferralEventType;
  allowDuplicate?: boolean;
}): Promise<SpaceReferralEvent | null> {
  const code = input.trackingCode.trim();
  if (!isValidTrackingCode(code)) return null;

  const eventType: SpaceReferralEventType = input.eventType ?? "space_visit";
  const dedupeKey = `auctum_ref_seen:${code}:${input.spaceSlug}:${eventType}`;
  if (!input.allowDuplicate && typeof window !== "undefined") {
    try {
      if (window.sessionStorage.getItem(dedupeKey)) return null;
      window.sessionStorage.setItem(dedupeKey, "1");
    } catch {
      /* ignore sessionStorage errors */
    }
  }

  const evt: SpaceReferralEvent = {
    id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    tracking_code: code,
    space_slug: input.spaceSlug.trim() || "auctum-network",
    lot_code: input.lotCode?.trim() || null,
    event_type: eventType,
    occurred_at: new Date().toISOString(),
  };

  saveLocalReferralEvents([...loadLocalReferralEvents(), evt]);

  // Best-effort append-only insert to Supabase (never blocks UI if offline/anon)
  try {
    await supabase.from("space_referral_events").insert({
      tracking_code: evt.tracking_code,
      space_slug: evt.space_slug,
      lot_code: evt.lot_code,
      event_type: evt.event_type,
    });
  } catch {
    /* local mirror already captured the event */
  }

  return evt;
}
