/**
 * Member map data: who is where, and what each pin can prove.
 * Pins come from the map_pins() RPC (members choose hidden / area ≈ 5 km / exact); visitors on a
 * stack without it get the bundled demo pins. A focus names what a link points at:
 *   profile:<id> · lot:<id or code> · q:<place text>
 */
import { slugify, supabase } from "@/lib/supabase";
import type { PersonaTier } from "@/lib/fallback-data";

export interface MapPin {
  id: string;
  name: string;
  displayName: string;
  persona: PersonaTier;
  lat: number;
  lng: number;
  precision: "area" | "exact";
  place: string;
  source: "gps" | "map" | "seed" | "plots";
  verified: boolean;
  mappedPlots: number;
  lots: { id: string; name: string; origin: string | null }[];
  products: number;
  reputation: number | null;
  /** seeded sample profile — map_pins() returns these to admins only */
  demo?: boolean;
}

export type MapFocus = { kind: "profile" | "lot" | "q"; value: string };

export const PERSONA_PIN: Record<PersonaTier, { color: string; label: string }> = {
  farmer: { color: "#315c26", label: "Farmers" },
  roaster: { color: "#1a6666", label: "Roasters" },
  shop: { color: "#1a3a6b", label: "Shops & bars" },
  consumer: { color: "#5b3a8b", label: "Coffee drinkers" },
  patron: { color: "#7a5c14", label: "Patrons" },
};

export const pinHandle = (p: MapPin) => slugify(p.displayName || p.name);

// bundled demo pins (the hosted demo profiles), so the map works for visitors and offline
export const DEMO_PINS: MapPin[] = [
  ["demo-vuong", "Vương Family Farm", "Hiếu Vương", "farmer", 12.0, 108.4, "Lạc Dương, Lâm Đồng, Vietnam", true, [["lot-002", "Java Arabica 24-031"]]],
  ["demo-toi", "Future Farm", "Tôi Nguyễn", "farmer", 12.65, 108.05, "Đắk Lắk, Vietnam", true, [["lot-001", "Fine Robusta 24-017"]]],
  ["demo-hana", "96B Project", "Hana Choi", "farmer", 12.7, 108.05, "Đắk Lắk, Vietnam", true, [["lot-003", "Robusta 25-096B"]]],
  ["demo-herrera", "Finca Herrera", "Miguel Herrera", "farmer", 2.55, -75.55, "Huila, Colombia", false, []],
  ["demo-meridian", "Meridian Roast Works", "Meridian Roast Works", "roaster", 45.5, -122.7, "Portland, OR, United States", false, []],
  ["demo-kilo", "Kilo Coffee Roasters", "Kilo Coffee Roasters", "roaster", -37.8, 144.95, "Melbourne, Australia", false, []],
  ["demo-ledger", "The Ledger Café", "The Ledger Café", "shop", 40.7, -73.95, "Brooklyn, NY, United States", false, []],
  ["demo-baidau", "Bãi Đậu Coffee Bar", "Bãi Đậu Coffee Bar", "shop", 10.8, 106.7, "Ho Chi Minh City, Vietnam", false, []],
  ["demo-amara", "Amara Okafor", "Amara Okafor", "consumer", 51.5, -0.15, "London, United Kingdom", false, []],
].map(([id, name, displayName, persona, lat, lng, place, verified, lots]) => ({
  id: id as string, name: name as string, displayName: displayName as string, persona: persona as PersonaTier, lat: lat as number, lng: lng as number,
  precision: "area" as const, place: place as string, source: "seed" as const, verified: verified as boolean, mappedPlots: verified ? 1 : 0,
  lots: (lots as [string, string][]).map(([lid, lname]) => ({ id: lid, name: lname, origin: place as string })), products: 0, reputation: null,
}));

let cache: { at: number; pins: MapPin[]; live: boolean } | null = null;

export async function fetchPins(): Promise<{ pins: MapPin[]; live: boolean }> {
  if (cache && Date.now() - cache.at < 60_000) return cache;
  try {
    const { data, error } = await supabase.rpc("map_pins");
    // an empty live map is the truth (demo pins are hidden from members); bundled pins only when the RPC is unreachable
    if (!error && Array.isArray(data)) {
      cache = { at: Date.now(), pins: data as MapPin[], live: true };
      return cache;
    }
  } catch {
    /* unreachable: show an empty map rather than demo pins */
  }
  // Phase 2: public previews show real data only — never the bundled demo pins
  cache = { at: Date.now(), pins: [], live: false };
  return cache;
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

/** The pins a focus points at (a lot's farmer, a profile, or every pin in a named place). */
export function resolveFocus(pins: MapPin[], focus: MapFocus | null): MapPin[] {
  if (!focus) return [];
  if (focus.kind === "profile") return pins.filter((p) => p.id === focus.value || pinHandle(p) === slugify(focus.value));
  if (focus.kind === "lot") {
    const v = fold(focus.value);
    const hit = pins.filter((p) => p.lots.some((l) => l.id === focus.value || fold(l.name).includes(v.replace(/^lot[- ]?/, ""))));
    if (hit.length) return hit;
  }
  // a place: every word of the place must appear in the pin's place (accent-insensitive)
  const words = fold(focus.value).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !["vietnam", "province", "the"].includes(w));
  if (!words.length) return [];
  const exact = pins.filter((p) => words.every((w) => fold(p.place).includes(w)));
  return exact.length ? exact : pins.filter((p) => words.some((w) => fold(p.place).includes(w)));
}

export const focusParam = (f: MapFocus) => `${f.kind}:${f.value}`;
export function parseFocus(s: string | null): MapFocus | null {
  if (!s) return null;
  const i = s.indexOf(":");
  const kind = s.slice(0, i) as MapFocus["kind"];
  return ["profile", "lot", "q"].includes(kind) && i > 0 ? { kind, value: s.slice(i + 1) } : null;
}

export const PROVENANCE: Record<MapPin["source"], string> = {
  plots: "From the farmer's mapped plots",
  gps: "Set from the member's phone GPS",
  map: "Placed on the map by the member",
  seed: "Town-level location",
};
