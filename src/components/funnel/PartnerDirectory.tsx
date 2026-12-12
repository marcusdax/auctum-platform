/**
 * Partner Directory (Sales Funnel Phase 3, Referral stage): third-party programs each persona would use anyway,
 * with who-earns stated on every row, plus the cupper/creator partner application (reuses the ?via= partner program).
 */
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { DEFAULT_AFFILIATE_SETTINGS, creatorStatusLabel, directoryLink, programsFor } from "@/lib/affiliate";
import type { AffiliateProgram, AffiliateSettings, Persona } from "@/lib/affiliate";
import { partnerLink } from "@/lib/partner";

const btn = "border px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] disabled:opacity-40";

export default function PartnerDirectory({ persona, accent }: { persona: Persona; accent: string }) {
  const { session } = useAuth();
  const [programs, setPrograms] = useState<AffiliateProgram[] | null>(null);
  const [settings, setSettings] = useState<AffiliateSettings>(DEFAULT_AFFILIATE_SETTINGS);
  const [mine, setMine] = useState<{ application: { status: string } | null; creator_code: string | null } | null>(null);
  const [pitch, setPitch] = useState("");
  const [audience, setAudience] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const loadMine = useCallback(async () => {
    if (!session) return;
    const { data } = await supabase.rpc("affiliate_mine");
    if (data) setMine(data);
  }, [session]);

  useEffect(() => {
    let off = false;
    void Promise.all([
      supabase.from("affiliate_programs").select("*").order("sort"),
      supabase.from("affiliate_settings").select("*").maybeSingle(),
    ]).then(([p, s]) => {
      if (off) return;
      setPrograms(p.error ? [] : (p.data as AffiliateProgram[]));
      if (!s.error && s.data) setSettings(s.data as AffiliateSettings);
    });
    void loadMine();
    return () => {
      off = true;
    };
  }, [loadMine]);

  const apply = async () => {
    const { error } = await supabase.rpc("affiliate_apply", { p_pitch: pitch, p_audience_url: audience || null });
    setMsg(error ? error.message : "Application sent.");
    if (!error) void loadMine();
  };

  const list = programs ? programsFor(programs, persona) : [];
  return (
    <div className="border border-[var(--hairline)] p-5">
      <p className="text-sm text-slate">Tools you would use anyway. Apply to their programs to earn from your own audience. Each row says who earns.</p>
      {programs === null ? (
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">LOADING…</p>
      ) : list.length === 0 ? (
        <p className="mt-3 text-sm text-slate">The directory isn't on this project yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
          {list.map((p) => {
            const l = directoryLink(p, settings);
            return (
              <li key={p.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
                <span className="font-display text-lg text-ink">{p.name}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">{p.category}</span>
                <a href={l.href} target="_blank" rel="noopener noreferrer nofollow sponsored" className="ml-auto font-mono text-[11px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>
                  APPLY →
                </a>
                <span className="w-full text-xs text-slate">{p.blurb} {l.whoEarns}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-sm text-slate">
        Already in a program? <Link to="/app/settings?section=affiliate" className="underline">Add your affiliate links</Link> to your public profile. They show a disclosure, and AUCTUM never changes them.
      </p>

      {persona === "consumer" && (
        <div className="mt-6 border-t border-[var(--hairline)] pt-4">
          <p className="caption">CREATOR PARTNER · CUPPERS &amp; EDUCATORS</p>
          <p className="mt-2 text-sm text-slate">{creatorStatusLabel(mine?.application ?? null, mine?.creator_code ?? null, settings.creator_partners_enabled)}</p>
          {mine?.creator_code && (
            <p className="mt-2 break-all font-mono text-xs text-ink">{partnerLink(window.location.origin, mine.creator_code, "/pricing")}</p>
          )}
          {session && settings.creator_partners_enabled && !mine?.creator_code && mine?.application?.status !== "pending" && (
            <div className="mt-3 grid gap-2">
              <textarea className="border border-[var(--hairline)] bg-transparent p-2 text-sm" placeholder="Who you teach or write for, and how you'd share AUCTUM" value={pitch} onChange={(e) => setPitch(e.target.value)} aria-label="Pitch" />
              <input className="border border-[var(--hairline)] bg-transparent p-2 text-sm" placeholder="https://your-newsletter-or-channel" value={audience} onChange={(e) => setAudience(e.target.value)} aria-label="Audience link" />
              <button type="button" className={btn} style={{ borderColor: accent, color: accent }} disabled={pitch.trim().length < 10} onClick={() => void apply()}>APPLY AS A CREATOR PARTNER</button>
            </div>
          )}
          {msg && <p className="mt-2 text-sm text-slate">{msg}</p>}
        </div>
      )}
    </div>
  );
}
