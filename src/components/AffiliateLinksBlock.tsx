/**
 * Disclosed affiliate links on a member's public page (/p/:handle), from affiliate_links_public().
 * Links open exactly as the member saved them; each shows its disclosure. Clicks are counted, nothing is rewritten.
 */
import { useEffect, useState } from "react";
import { supabase, isRowId } from "@/lib/supabase";
import { outboundHref } from "@/lib/affiliate";

interface PublicLink { id: string; label: string; url: string; disclosure: string; program: string | null }

export default function AffiliateLinksBlock({ profileId }: { profileId: string | null | undefined }) {
  const [links, setLinks] = useState<PublicLink[]>([]);
  useEffect(() => {
    if (!isRowId(profileId)) return;
    void supabase.rpc("affiliate_links_public", { p_profile: profileId }).then(({ data, error }) => !error && setLinks((data as PublicLink[]) ?? []));
  }, [profileId]);
  if (!links.length) return null;
  return (
    <div className="mt-5 border-t border-[var(--hairline)] pt-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">AFFILIATE LINKS · DISCLOSED</p>
      <ul className="mt-2 space-y-2">
        {links.map((l) => (
          <li key={l.id}>
            <a href={outboundHref(l.url)} target="_blank" rel="noopener noreferrer nofollow sponsored"
              onClick={() => void supabase.rpc("affiliate_link_click", { p_id: l.id })}
              className="font-mono text-[11px] uppercase tracking-[0.12em] underline underline-offset-2 text-ink">
              {l.label}{l.program ? ` · ${l.program}` : ""}
            </a>
            <p className="text-xs text-slate">{l.disclosure}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
