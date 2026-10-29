/**
 * Marketing Studio — unified tool for all personas.
 * Brand Kit + QR with logo + poster templates that promote both AUCTUM and the user's business.
 * Pattern combination of Doory / ReviewQR-Pro / qrcode-gen / DesignHub.
 * Client-side, offline-friendly: the QR is generated locally (qrcode package,
 * already used by the shop QR Generator tool) rather than through a third-party
 * QR API, so no business link or customer data ever leaves the browser.
 */
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Cap, Btn, In, Lbl, Sel } from "@/components/oss/kit";
import { loadBrand, pullBrand, pushBrand } from "@/components/oss/BrandKit";
import { useAuth } from "@/lib/auth";

const TEMPLATES = [
  { id: "shop-poster", label: "Shop Counter Poster", persona: "shop" },
  { id: "farm-sign", label: "Farm Gate Sign", persona: "farmer" },
  { id: "roast-card", label: "Roaster Lot Card", persona: "roaster" },
  { id: "feed-card", label: "Feed / Story Card", persona: "all" },
  { id: "market-listing", label: "Online Market Listing", persona: "all" },
];

export function MarketingStudio() {
  const { profileId } = useAuth();
  const initial = loadBrand();
  const [logo, setLogo] = useState<string | null>(initial.logo);
  const [primary, setPrimary] = useState(initial.primary);
  const [accent, setAccent] = useState(initial.accent);
  const [business, setBusiness] = useState(initial.business);
  const [link, setLink] = useState("https://auctum.coffee");
  const [template, setTemplate] = useState(TEMPLATES[0].id);
  const [qrUrl, setQrUrl] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!profileId) return;
    void pullBrand(profileId).then((b) => {
      setLogo(b.logo);
      setPrimary(b.primary);
      setAccent(b.accent);
      setBusiness(b.business);
    });
  }, [profileId]);

  const onLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setLogo(reader.result as string);
    reader.readAsDataURL(f);
  };

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(link || "https://auctum.coffee", { errorCorrectionLevel: "Q", margin: 2, color: { dark: primary || "#1a4d2e", light: "#ffffff" } })
      .then((url) => { if (!cancelled) setQrUrl(url); })
      .catch(() => { if (!cancelled) setQrUrl(""); });
    return () => { cancelled = true; };
  }, [link, primary]);

  const persist = () => void pushBrand({ logo, primary, accent, business });

  const exportPoster = () => {
    persist();
    setMsg("Poster ready — download from preview or share to feed");
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-[var(--c-shop)]">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 9h18M9 21V9" />
        </svg>
        <Cap>MARKETING STUDIO</Cap>
      </div>
      <p className="mt-1 text-sm text-slate">
        Build posters, signs, and cards with your logo, colors, and QR codes. Promotes both your business and auctum.coffee. Free for all personas.
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Brand Kit */}
        <div className="border border-[var(--hairline)] p-3">
          <Cap>BRAND KIT</Cap>
          <div className="mt-3 space-y-3">
            <Lbl label="BUSINESS NAME">
              <In value={business} onChange={(e) => setBusiness(e.target.value)} placeholder="Your farm, roastery, or shop" />
            </Lbl>
            <div className="flex gap-3">
              <Lbl label="PRIMARY">
                <input type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} className="h-9 w-full" />
              </Lbl>
              <Lbl label="ACCENT">
                <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-9 w-full" />
              </Lbl>
            </div>
            <Lbl label="LOGO">
              <input type="file" accept="image/*" onChange={onLogo} className="text-xs" />
            </Lbl>
            {logo && <img src={logo} alt="logo" className="mt-2 h-16 w-16 object-contain border" />}
          </div>
        </div>

        {/* QR + Template */}
        <div className="border border-[var(--hairline)] p-3">
          <Cap>QR & TEMPLATE</Cap>
          <div className="mt-3 space-y-3">
            <Lbl label="LINK FOR QR">
              <In value={link} onChange={(e) => setLink(e.target.value)} />
            </Lbl>
            <Lbl label="TEMPLATE">
              <Sel value={template} onChange={(e) => setTemplate(e.target.value)}>
                {TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </Sel>
            </Lbl>
            <div className="flex items-center gap-3">
              <img src={qrUrl} alt="QR" className="h-24 w-24 border" />
              <div className="text-xs text-slate">
                QR includes your link. Logo can be overlaid in the poster.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Preview */}
      <div className="mt-4 border border-[var(--hairline)] p-4" style={{ background: primary }}>
        <div className="flex items-start justify-between">
          <div>
            {logo && <img src={logo} alt="" className="h-12 w-12 object-contain bg-white p-1" />}
            <p className="mt-2 font-mono text-lg font-semibold text-white">{business || "Your Business"}</p>
            <p className="text-sm text-white/80">Powered by auctum.coffee</p>
          </div>
          <img src={qrUrl} alt="QR" className="h-28 w-28 bg-white p-1" />
        </div>
        <p className="mt-3 text-xs text-white/70">{TEMPLATES.find((t) => t.id === template)?.label}</p>
      </div>

      <div className="mt-4 flex gap-2">
        <Btn accent="var(--c-shop)" onClick={exportPoster}>EXPORT POSTER</Btn>
        <Btn accent="var(--c-shop)" onClick={() => setMsg("Shared to feed (demo)")}>SHARE TO FEED</Btn>
        {msg && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</span>}
      </div>

      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        MARKETING STUDIO · BRAND KIT · QR WITH LOGO · TEMPLATES · ALL PERSONAS · FREE
      </p>
    </div>
  );
}
