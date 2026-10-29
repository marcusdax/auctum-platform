/**
 * Shared Brand Kit — logo, colors, and business name usable by any tool.
 * Stored in localStorage so Marketing Studio and other tools stay in sync.
 */
import { useEffect, useState } from "react";

export type Brand = {
  logo: string | null;
  primary: string;
  accent: string;
  business: string;
};

const KEY = "auctum-brand";

export function loadBrand(): Brand {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { logo: null, primary: "#1a4d2e", accent: "#c4a35a", business: "" };
}

export function saveBrand(b: Brand) {
  localStorage.setItem(KEY, JSON.stringify(b));
}

export function BrandBadge() {
  const [brand, setBrand] = useState<Brand>(loadBrand());

  useEffect(() => {
    const onStorage = () => setBrand(loadBrand());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  if (!brand.business && !brand.logo) return null;

  return (
    <div className="mt-2 flex items-center gap-2 border border-[var(--hairline)] bg-[var(--parchment)] p-2">
      {brand.logo && <img src={brand.logo} alt="" className="h-8 w-8 object-contain" />}
      <div>
        <p className="font-mono text-xs font-semibold">{brand.business || "Your Business"}</p>
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">Powered by auctum.coffee</p>
      </div>
    </div>
  );
}
