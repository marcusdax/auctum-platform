/**
 * Marketing Studio: posters, counter signs and lot cards with the member's logo, colors and a scannable link.
 * Free for farmers, roasters and shops. Everything renders on the device (canvas + the local qrcode package), so no
 * business link or customer data leaves the browser until the member chooses Share to Feed.
 */
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Cap, Btn, In, Lbl, Sel } from "@/components/oss/kit";
import { loadBrand, pullBrand, pushBrand, type Brand } from "@/lib/brandKit";
import { renderPoster, downloadBlob } from "@/lib/poster";
import { INLINE_LOGO_PRESET, IMAGE_ACCEPT, blobToDataUrl, resizeImage } from "@/lib/imageResize";
import { uploadImage, imageUrl } from "@/lib/social/api";
import { BRAND_LINE } from "@/lib/brand";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { MarketingAiPanel, type PosterBackground } from "@/components/oss/MarketingAi";
import { aspectFor } from "@/lib/marketingAi";

const TEMPLATES = [
  { id: "shop-poster", label: "Shop counter poster", size: { w: 1240, h: 1754 } },
  { id: "farm-sign", label: "Farm gate sign", size: { w: 1754, h: 1240 } },
  // lot cards carry Foundry provenance: real photos and real data only, no generated imagery
  { id: "roast-card", label: "Roaster lot card", size: { w: 1050, h: 1500 }, realData: true },
  { id: "feed-card", label: "Feed or story card", size: { w: 1080, h: 1920 } },
  { id: "market-listing", label: "Online market listing", size: { w: 1200, h: 1200 } },
] as const;

export function MarketingStudio() {
  const { profileId, user } = useAuth();
  const [brand, setBrand] = useState<Brand>(loadBrand);
  const [link, setLink] = useState("https://auctum.coffee");
  const [template, setTemplate] = useState<string>(TEMPLATES[0].id);
  const [qrUrl, setQrUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [background, setBackground] = useState<PosterBackground>(null);
  const tpl = TEMPLATES.find((t) => t.id === template) ?? TEMPLATES[0];
  const realData = "realData" in tpl && tpl.realData === true;
  const bg = realData && background?.ai ? null : background;
  const { logo, primary, accent, business } = brand;
  const set = (patch: Partial<Brand>) => setBrand((b) => ({ ...b, ...patch }));

  useEffect(() => {
    if (!profileId) return;
    let live = true;
    void pullBrand(profileId).then((b) => { if (live) setBrand(b); });
    return () => { live = false; };
  }, [profileId]);

  const onLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = "";
    void resizeImage(f, INLINE_LOGO_PRESET).then(blobToDataUrl).then((logo) => set({ logo })).catch((err: Error) => setMsg(err.message));
  };

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(link || "https://auctum.coffee", { errorCorrectionLevel: "Q", margin: 2, color: { dark: primary || "#1a4d2e", light: "#ffffff" } })
      .then((url) => { if (!cancelled) setQrUrl(url); })
      .catch(() => { if (!cancelled) setQrUrl(""); });
    return () => { cancelled = true; };
  }, [link, primary]);

  const fileName = `${(business || "poster").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${tpl.id}.png`;

  const exportPoster = async () => {
    setBusy(true);
    setMsg(null);
    try {
      void pushBrand(brand);
      downloadBlob(await renderPoster({ brand, link, templateLabel: tpl.label, size: tpl.size, background: bg }), fileName);
      setMsg("Poster downloaded.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const shareToFeed = async () => {
    if (!user || !profileId) {
      setMsg("Sign in to share to the Feed.");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const blob = await renderPoster({ brand, link, templateLabel: tpl.label, size: tpl.size, background: bg });
      const path = await uploadImage(new File([blob], fileName, { type: "image/png" }), user.id);
      const { error } = await supabase.from("feed_posts").insert({
        author_id: profileId, post_type: "update", persona_scope: "consumer",
        title: business || tpl.label, content: `${tpl.label}. Scan or open ${link}`, media_url: imageUrl(path),
      });
      if (error) throw new Error("The poster was not shared. Check your connection and try again.");
      setMsg("Shared to the Feed.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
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
        Posters, counter signs and lot cards with your logo, your colors and a scannable link. Generated on your device. Free for farmers, roasters and shops. Add a photo background, or generate one with AI on eligible plans.
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="border border-[var(--hairline)] p-3">
          <Cap>BRAND KIT</Cap>
          <div className="mt-3 space-y-3">
            <Lbl label="BUSINESS NAME">
              <In value={business} onChange={(e) => set({ business: e.target.value })} placeholder="Your farm, roastery or shop" />
            </Lbl>
            <div className="flex gap-3">
              <Lbl label="PRIMARY">
                <input type="color" value={primary} onChange={(e) => set({ primary: e.target.value })} className="h-9 w-full" />
              </Lbl>
              <Lbl label="ACCENT">
                <input type="color" value={accent} onChange={(e) => set({ accent: e.target.value })} className="h-9 w-full" />
              </Lbl>
            </div>
            <Lbl label="LOGO">
              <input type="file" accept={IMAGE_ACCEPT} onChange={onLogo} className="text-xs" />
            </Lbl>
            {logo && <img src={logo} alt="Your logo" className="mt-2 h-16 w-16 border object-contain" />}
          </div>
        </div>

        <div className="border border-[var(--hairline)] p-3">
          <Cap>LINK &amp; TEMPLATE</Cap>
          <div className="mt-3 space-y-3">
            <Lbl label="LINK FOR THE QR CODE">
              <In value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://auctum.coffee/p/your-page" />
            </Lbl>
            <Lbl label="TEMPLATE">
              <Sel value={template} onChange={(e) => setTemplate(e.target.value)}>
                {TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </Sel>
            </Lbl>
            <div className="flex items-center gap-3">
              {qrUrl && <img src={qrUrl} alt="QR code for your link" className="h-24 w-24 border" />}
              <div className="text-xs text-slate">The QR code opens your link. Your logo and colors frame it on the poster.</div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <MarketingAiPanel aspect={aspectFor(tpl.size)} realData={realData} value={bg} onChange={setBackground} />
      </div>

      <div className="relative mt-4 overflow-hidden border border-[var(--hairline)] p-4" style={{ background: bg ? `linear-gradient(rgba(20,17,15,0.45), rgba(20,17,15,0.45)), center / cover no-repeat url("${bg.src}")` : primary }}>
        {bg?.ai && <span className="absolute right-2 top-2 font-mono text-[9px] uppercase tracking-[0.14em] text-white/85">AI-GENERATED</span>}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {logo && <img src={logo} alt="" className="h-12 w-12 bg-white object-contain p-1" />}
            <p className="mt-2 truncate font-mono text-lg font-semibold text-white">{business || "Your business name"}</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/80">{BRAND_LINE}</p>
          </div>
          {qrUrl && <img src={qrUrl} alt="" className="h-28 w-28 shrink-0 bg-white p-1" />}
        </div>
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-white/70">{tpl.label}</p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Btn accent="var(--c-shop)" onClick={() => void exportPoster()} disabled={busy}>DOWNLOAD POSTER</Btn>
        <Btn accent="var(--c-shop)" onClick={() => void shareToFeed()} disabled={busy}>SHARE TO FEED</Btn>
        {msg && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</span>}
      </div>

      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        MARKETING STUDIO · BRAND KIT · QR WITH LOGO · TEMPLATES · FREE · FARMERS, ROASTERS, SHOPS
      </p>
    </div>
  );
}
