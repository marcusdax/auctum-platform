/**
 * Cupper & Cupper Pro branding accents.
 * Personal coffee identity — cup icon, flavor notes, and profile flair.
 */
import { useEffect, useState } from "react";
import { loadProfile, pullProfile, type PersonaProfile } from "@/components/oss/PersonaBrand";
import { useAuth } from "@/lib/auth";

export function CupperBrandHeader() {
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

  return (
    <div className="mb-3 flex items-center gap-3 border border-[var(--hairline)] bg-[var(--parchment)] p-3">
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={profile.accent || "#c4a35a"} strokeWidth="1.5">
        <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
        <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
        <line x1="6" y1="1" x2="6" y2="4" />
        <line x1="10" y1="1" x2="10" y2="4" />
        <line x1="14" y1="1" x2="14" y2="4" />
      </svg>
      <div>
        <p className="font-mono text-sm font-semibold">{profile.displayName || "Cupper"}</p>
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          {profile.favoriteOrigin ? `Favorite origin · ${profile.favoriteOrigin}` : "Tasting on auctum.coffee"}
        </p>
        {profile.cuppingNotes && (
          <p className="mt-1 text-xs text-slate">{profile.cuppingNotes}</p>
        )}
      </div>
    </div>
  );
}

export function CupperProBadge() {
  return (
    <div className="mt-2 inline-flex items-center gap-1 border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em]">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
        <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
      </svg>
      CUPPER PRO
    </div>
  );
}
