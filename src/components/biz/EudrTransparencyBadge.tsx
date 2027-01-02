/**
 * Phase 2 — Shop: Branded consumer-facing QR / NFC transparency badge linking to /scan/:lot.
 * Consumer-facing badge text avoids technical compliance jargon.
 */
import { useEffect, useState } from "react";
import type { FC } from "react";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabase";
import { FALLBACK_LOTS } from "@/lib/fallback-data";

interface LotOption {
  id: string;
  code: string;
  name: string;
  origin: string;
  process: string;
}

export const EudrTransparencyBadgeTool: FC = () => {
  const [lots, setLots] = useState<LotOption[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [shopLine, setShopLine] = useState("Verified farm-to-cup origin record");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    supabase
      .from("lots")
      .select("id,name,origin,process")
      .order("created_at", { ascending: false })
      .limit(60)
      .then(({ data }) => {
        if (data && data.length > 0) {
          setLots(
            (data as Array<{ id: string; name: string; origin: string | null; process: string | null }>).map((l) => ({
              id: l.id,
              code: l.id,
              name: l.name,
              origin: l.origin ?? "Origin on file",
              process: l.process ?? "Documented process",
            })),
          );
        } else {
          setLots(
            FALLBACK_LOTS.map((l) => ({
              id: l.id,
              code: l.lot_code,
              name: `SAMPLE ${l.lot_code} · ${l.name}`,
              origin: l.region,
              process: l.process,
            })),
          );
        }
      });
  }, []);

  const lot = lots.find((l) => l.id === selectedId) ?? null;
  const scanUrl = lot ? `${window.location.origin}/scan/${encodeURIComponent(lot.code)}` : null;

  useEffect(() => {
    if (!scanUrl) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(scanUrl, {
      width: 240,
      margin: 2,
      color: { dark: "#17231D", light: "#F1F2EA" },
    })
      .then((u) => {
        if (!cancelled) setQrDataUrl(u);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [scanUrl]);

  const handleDownload = () => {
    if (!qrDataUrl || !lot) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `auctum-transparency-badge-${lot.code}.png`;
    a.click();
  };

  const handleCopy = () => {
    if (!scanUrl) return;
    navigator.clipboard.writeText(scanUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="space-y-5 p-4 font-mono text-xs text-ink">
      <div className="border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-shop)]">
          CONSUMER TRANSPARENCY BADGE (QR / NFC)
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-[9px] uppercase tracking-[0.14em] text-slate">SELECT LOT FOR BAG / MENU</label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
          >
            <option value="">— choose a lot —</option>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[9px] uppercase tracking-[0.14em] text-slate">BADGE SUBTITLE (PLAIN LANGUAGE)</label>
          <input
            type="text"
            value={shopLine}
            onChange={(e) => setShopLine(e.target.value)}
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
          />
        </div>
      </div>

      {lot && scanUrl && (
        <div className="space-y-4 border border-[var(--hairline)] p-4">
          <div className="flex flex-wrap items-center gap-5">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`Transparency QR for ${lot.name}`}
                className="h-36 w-36 border border-[var(--hairline)] p-1"
              />
            )}
            <div className="flex-1 space-y-1.5">
              <div className="text-[9px] uppercase tracking-[0.16em] text-[var(--c-shop)]">
                AUCTUM.COFFEE · VERIFIED JOURNEY
              </div>
              <div className="text-sm font-medium">{lot.name}</div>
              <div className="text-[10px] text-slate">
                {lot.origin} · {lot.process}
              </div>
              <div className="text-[10px] text-ink">{shopLine}</div>
              <div className="pt-2 text-[9px] text-slate">
                NFC NDEF URI: <span className="break-all text-ink">{scanUrl}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 border-t border-[var(--hairline)] pt-3">
            <button
              type="button"
              onClick={handleDownload}
              className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em]"
              style={{ borderColor: "var(--c-shop)", color: "var(--c-shop)" }}
            >
              DOWNLOAD QR PNG ↓
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="border border-[var(--hairline)] px-3 py-1 text-[9px] uppercase tracking-[0.12em] text-slate"
            >
              {copied ? "NFC / LINK COPIED ✓" : "COPY SCAN LINK →"}
            </button>
            <a
              href={scanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="border border-[var(--hairline)] px-3 py-1 text-[9px] uppercase tracking-[0.12em] text-slate"
            >
              PREVIEW /SCAN PAGE →
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
