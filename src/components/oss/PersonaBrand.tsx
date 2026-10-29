/**
 * Persona-aware branding and profile personalization.
 * Farmers/roasters/shops use business brand kit.
 * Cuppers, Cupper Pro, and Patrons get personal profile customization.
 */
import { useEffect, useState } from "react";
import { Cap, Btn, In, Lbl } from "@/components/oss/kit";
import { loadBrand, saveBrand, type Brand } from "@/components/oss/BrandKit";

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

export function PersonaProfileEditor() {
  const [profile, setProfile] = useState<PersonaProfile>(loadProfile());
  const [msg, setMsg] = useState<string | null>(null);

  const onAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setProfile({ ...profile, avatar: reader.result as string });
    reader.readAsDataURL(f);
  };

  const save = () => {
    saveProfile(profile);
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
  const [profile, setProfile] = useState<PersonaProfile>(loadProfile());

  useEffect(() => {
    const onStorage = () => setProfile(loadProfile());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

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
