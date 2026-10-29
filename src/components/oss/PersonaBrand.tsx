/**
 * Persona-aware branding and profile personalization.
 * Farmers/roasters/shops use business brand kit.
 * Cuppers, Cupper Pro, and Patrons get personal profile customization.
 *
 * Cached in localStorage for instant, offline-safe reads, and synced to the
 * signed-in member's own profiles.metadata (update_profile_metadata, added in
 * 20261226000000_profile_metadata.sql) so it follows them across devices.
 */
import { useEffect, useState } from "react";
import { Cap, Btn, In, Lbl } from "@/components/oss/kit";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

export type PersonaProfile = {
  displayName: string;
  bio: string;
  avatar: string | null;
  accent: string;
  favoriteOrigin: string;
  cuppingNotes: string;
};

const PROFILE_KEY = "auctum-persona-profile";

export function loadProfile(): PersonaProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { displayName: "", bio: "", avatar: null, accent: "#c4a35a", favoriteOrigin: "", cuppingNotes: "" };
}

export function saveProfile(p: PersonaProfile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
}

/** Pull the signed-in member's persona profile from the server and cache it locally. Signed out or offline: the local cache stands. */
export async function pullProfile(profileId: string): Promise<PersonaProfile> {
  try {
    const { data } = await supabase.from("profiles").select("metadata").eq("id", profileId).maybeSingle();
    const server = (data as any)?.metadata?.persona_profile as PersonaProfile | undefined;
    if (server) {
      saveProfile(server);
      return server;
    }
  } catch {}
  return loadProfile();
}

/** Save locally and push to the server (the RPC scopes to the caller's own profile) so other devices and sign-ins pick it up. */
export async function pushProfile(p: PersonaProfile): Promise<void> {
  saveProfile(p);
  try {
    await supabase.rpc("update_profile_metadata", { p_key: "persona_profile", p_value: p });
  } catch {
    /* offline — the local save still stands, pullProfile retries next time */
  }
}

export function PersonaProfileEditor() {
  const { profileId } = useAuth();
  const [profile, setProfile] = useState<PersonaProfile>(loadProfile());
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (profileId) void pullProfile(profileId).then(setProfile);
  }, [profileId]);

  const onAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setProfile({ ...profile, avatar: reader.result as string });
    reader.readAsDataURL(f);
  };

  const save = () => {
    void pushProfile(profile);
    setMsg("Profile saved");
  };

  return (
    <div>
      <Cap>YOUR PROFILE</Cap>
      <p className="mt-1 text-sm text-slate">
        Customize how you appear on the feed, in spaces, and when you share cups. For cuppers, Cupper Pro, and patrons.
      </p>

      <div className="mt-4 space-y-3">
        <Lbl label="DISPLAY NAME">
          <In value={profile.displayName} onChange={(e) => setProfile({ ...profile, displayName: e.target.value })} placeholder="How others see you" />
        </Lbl>
        <Lbl label="BIO">
          <In value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} placeholder="A short note about your coffee journey" />
        </Lbl>
        <Lbl label="FAVORITE ORIGIN">
          <In value={profile.favoriteOrigin} onChange={(e) => setProfile({ ...profile, favoriteOrigin: e.target.value })} placeholder="Ethiopia, Colombia, ..." />
        </Lbl>
        <Lbl label="CUPPING NOTES">
          <In value={profile.cuppingNotes} onChange={(e) => setProfile({ ...profile, cuppingNotes: e.target.value })} placeholder="What you look for in a cup" />
        </Lbl>
        <Lbl label="AVATAR">
          <input type="file" accept="image/*" onChange={onAvatar} className="text-xs" />
        </Lbl>
        {profile.avatar && <img src={profile.avatar} alt="avatar" className="h-16 w-16 rounded-full object-cover" />}
        <Lbl label="ACCENT COLOR">
          <input type="color" value={profile.accent} onChange={(e) => setProfile({ ...profile, accent: e.target.value })} className="h-9 w-24" />
        </Lbl>
      </div>

      <div className="mt-4">
        <Btn accent="var(--c-shop)" onClick={save}>SAVE PROFILE</Btn>
        {msg && <span className="ml-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</span>}
      </div>

      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        PERSONAL PROFILE · CUPPER · CUPPER PRO · PATRON · FEED & SPACES
      </p>
    </div>
  );
}

export function PersonaBadge() {
  const { profileId } = useAuth();
  const [profile, setProfile] = useState<PersonaProfile>(loadProfile());

  useEffect(() => {
    const onStorage = () => setProfile(loadProfile());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (profileId) void pullProfile(profileId).then(setProfile);
  }, [profileId]);

  if (!profile.displayName && !profile.avatar) return null;

  return (
    <div className="mt-2 flex items-center gap-2 border border-[var(--hairline)] bg-[var(--parchment)] p-2">
      {profile.avatar && <img src={profile.avatar} alt="" className="h-8 w-8 rounded-full object-cover" />}
      <div>
        <p className="font-mono text-xs font-semibold">{profile.displayName || "Cupper"}</p>
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
          {profile.favoriteOrigin ? `Favorite: ${profile.favoriteOrigin}` : "On auctum.coffee"}
        </p>
      </div>
    </div>
  );
}
