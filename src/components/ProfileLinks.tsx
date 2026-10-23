/**
 * Website, social links, public phone and logo on a member's public page (set in Settings).
 * Only fields the member filled in are shown; the phone only when they chose to make it public.
 */
import { useEffect, useState } from "react";
import { supabase, isRowId } from "@/lib/supabase";

interface Links { logo_url: string | null; avatar_url: string | null; website: string | null; instagram: string | null; facebook: string | null; tiktok: string | null; whatsapp: string | null; phone_public: string | null }

const handle = (v: string) => v.replace(/^@/, "").replace(/^https?:\/\/(www\.)?[^/]+\//, "").replace(/\/$/, "");

export default function ProfileLinks({ profileId }: { profileId: string | null | undefined }) {
  const [l, setL] = useState<Links | null>(null);
  useEffect(() => {
    if (!isRowId(profileId)) return;
    void supabase.from("profiles").select("logo_url,avatar_url,website,instagram,facebook,tiktok,whatsapp,phone_public").eq("id", profileId).maybeSingle().then(({ data }) => setL((data as Links | null) ?? null));
  }, [profileId]);
  if (!l) return null;
  const items: [string, string][] = [];
  if (l.website && /^https?:\/\//i.test(l.website)) items.push([l.website.replace(/^https?:\/\//i, "").replace(/\/$/, ""), l.website]);
  if (l.instagram) items.push([`Instagram @${handle(l.instagram)}`, `https://instagram.com/${encodeURIComponent(handle(l.instagram))}`]);
  if (l.facebook) items.push(["Facebook", /^https?:\/\//i.test(l.facebook) ? l.facebook : `https://facebook.com/${encodeURIComponent(handle(l.facebook))}`]);
  if (l.tiktok) items.push([`TikTok @${handle(l.tiktok)}`, `https://www.tiktok.com/@${encodeURIComponent(handle(l.tiktok))}`]);
  if (l.whatsapp) items.push([`WhatsApp ${l.whatsapp}`, `https://wa.me/${l.whatsapp.replace(/\D/g, "")}`]);
  if (l.phone_public) items.push([l.phone_public, `tel:${l.phone_public.replace(/[^\d+]/g, "")}`]);
  if (!items.length && !l.logo_url && !l.avatar_url) return null;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
      {(l.logo_url || l.avatar_url) && <img src={l.logo_url ?? l.avatar_url ?? ""} alt="" className="h-12 w-12 border border-[var(--hairline)] object-cover" />}
      {items.map(([label, href]) => (
        <a key={href} href={href} target={href.startsWith("tel:") ? undefined : "_blank"} rel="noopener noreferrer nofollow" className="font-mono text-[11px] uppercase tracking-[0.12em] underline underline-offset-2 text-ink">
          {label}
        </a>
      ))}
    </div>
  );
}
