/** Persona profile editor and badge for cuppers, Cupper Pro and Patrons. Data: @/lib/personaProfile. */
import { useEffect, useState } from "react";
import { Cap, Btn, In, Lbl } from "@/components/oss/kit";
import { useAuth } from "@/lib/auth";
import { loadProfile, pullProfile, pushProfile, type PersonaProfile } from "@/lib/personaProfile";
import { INLINE_AVATAR_PRESET, IMAGE_ACCEPT, blobToDataUrl, resizeImage } from "@/lib/imageResize";
import { BRAND_MARK } from "@/lib/brand";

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
    e.target.value = "";
    setMsg(null);
    // resize to a small square WebP so the data URL fits device storage and the profile sync
    void resizeImage(f, INLINE_AVATAR_PRESET).then(blobToDataUrl)
      .then((avatar) => setProfile((p) => ({ ...p, avatar })))
      .catch((err: Error) => setMsg(err.message));
  };

  const save = () => {
    void pushProfile(profile).then((ok) => setMsg(ok ? "Profile saved." : "Saved on this device. It syncs when you are back online."));
    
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
          <input type="file" accept={IMAGE_ACCEPT} onChange={onAvatar} className="text-xs" />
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
          {profile.favoriteOrigin ? `Favorite: ${profile.favoriteOrigin}` : BRAND_MARK}
        </p>
      </div>
    </div>
  );
}
