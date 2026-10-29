/** BrandBadge: the member's business name and logo with the AUCTUM.COFFEE line, as used on Customer Feed tabs. Data: @/lib/brandKit. */
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { loadBrand, pullBrand, type Brand } from "@/lib/brandKit";
import { BRAND_LINE } from "@/lib/brand";

export function BrandBadge() {
  const { profileId } = useAuth();
  const [brand, setBrand] = useState<Brand>(loadBrand());

  useEffect(() => {
    const onStorage = () => setBrand(loadBrand());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (profileId) void pullBrand(profileId).then(setBrand);
  }, [profileId]);

  if (!brand.business && !brand.logo) return null;

  return (
    <div className="mt-2 flex items-center gap-2 border border-[var(--hairline)] bg-[var(--parchment)] p-2">
      {brand.logo && <img src={brand.logo} alt="" className="h-8 w-8 object-contain" />}
      <div>
        <p className="font-mono text-xs font-semibold">{brand.business || "Your business name"}</p>
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{BRAND_LINE}</p>
      </div>
    </div>
  );
}
