/**
 * The one Profile type: the public.profiles row as the database returns it.
 * Screens that need part of it use Pick<ProfileRow, ...> rather than redeclaring columns.
 */
import type { PersonaTier } from "@/lib/fallback-data";

export interface ProfileRow {
  id: string;
  user_id: string | null;
  display_name: string;
  persona_tier: PersonaTier;
  tier_rank: number | null;
  business_name: string | null;
  bio: string | null;
  location: string | null;
  country: string | null;
  avatar_url: string | null;
  logo_url: string | null;
  website: string | null;
  instagram: string | null;
  facebook: string | null;
  tiktok: string | null;
  whatsapp: string | null;
  phone_public: string | null;
  reputation_score: number | null;
  is_distiller: boolean | null;
  geo_lat: number | null;
  geo_lng: number | null;
  geo_source: string | null;
  geo_set_at: string | null;
  map_visibility: string;
  /** seeded sample / demo-login profile — only admins receive these from the DB */
  is_demo: boolean;
  metadata: Record<string, unknown>;
  appearance: unknown;
  created_at: string | null;
}

/** The editable slice Settings loads and saves. */
export type EditableProfile = Pick<ProfileRow,
  "id" | "display_name" | "business_name" | "bio" | "location" | "country" | "avatar_url" | "logo_url"
  | "website" | "instagram" | "facebook" | "tiktok" | "whatsapp"> & { appearance?: unknown };

/** The display card the feed, directory and fallback data use (handle and region are derived). */
export type ProfileCard = Pick<ProfileRow, "id" | "display_name" | "persona_tier"> & {
  handle: string;
  tier_rank: number;
  region: string;
  bio: string;
  is_demo?: boolean;
};
