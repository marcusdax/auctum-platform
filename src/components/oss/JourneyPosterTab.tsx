/**
 * Marketing Studio Pro — Journey Poster module.
 *
 * Lot picker → live SVG preview → SVG / PNG download → share link.
 * Zero-PII: the poster renderer never shows an individual farmer's name,
 * and this tab surfaces only the public lot metadata + the public share
 * URL. The Journey Loop WebM/MP4 button is shown as a follow-up, disabled
 * with a plain-language remedy, per AGENTS.md actionable-blocked-states.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { Download, ExternalLink, Film, Link as LinkIcon } from "lucide-react";
import { Cap, Btn } from "@/components/oss/kit";
import { FALLBACK_LOTS } from "@/lib/fallback-data";
import JourneyPoster, { type JourneyPosterMeta } from "@/components/marketing/JourneyPoster";
import { resolveLotShippingJourney } from "../../../packages/domain/src/index.ts";

const POSTER_W = 800;
const POSTER_H = 1000;

/**
 * Serialize the given SVG element to a standalone file-ready string.
 */
function serializeSvg(el: SVGSVGElement): string {
  const clone = el.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  return new XMLSerializer().serializeToString(clone);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Release after the browser has had a tick to start the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function svgToPngBlob(svgString: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = POSTER_W * scale;
      canvas.height = POSTER_H * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("no-canvas-2d-context"));
        return;
      }
      ctx.fillStyle = "#F1F2EA";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("canvas-toBlob-failed"));
        },
        "image/png",
        0.95
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("svg-image-load-failed"));
    };
    img.src = url;
  });
}

export default function JourneyPosterTab() {
  // Demo seed lots — each resolves through the deterministic journey resolver.
  const lots = FALLBACK_LOTS;
  const [lotCode, setLotCode] = useState(lots[0]?.lot_code ?? "24-017");
  const [qr, setQr] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState<"svg" | "png" | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const hiddenHostRef = useRef<HTMLDivElement>(null);
  const getExportSvg = (): SVGSVGElement | null =>
    hiddenHostRef.current?.querySelector("svg") ?? null;

  const lot = useMemo(() => lots.find((l) => l.lot_code === lotCode) ?? lots[0], [lots, lotCode]);
  const journey = useMemo(() => resolveLotShippingJourney(lotCode), [lotCode]);
  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return `/share/lot/${lotCode}`;
    return `${window.location.origin}/share/lot/${lotCode}`;
  }, [lotCode]);

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(shareUrl, {
      errorCorrectionLevel: "M",
      margin: 1,
      color: { dark: "#1B1C1F", light: "#F1F2EA" },
      width: 180,
    })
      .then((dataUrl) => {
        if (!cancelled) setQr(dataUrl);
      })
      .catch(() => {
        /* fall back to the poster's placeholder rect */
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  const meta: JourneyPosterMeta = {
    // Zero-PII: we do NOT read the lot record's producer column (it can
    // carry farmer personal names in fallback data). The public originLabel
    // is the region.
    originLabel: lot?.region,
    species: lot?.species,
    process: lot?.process,
    altitude: lot?.altitude,
    harvestWindow: lot?.harvest_window,
    cupScore: lot?.cup_score,
    qrDataUrl: qr,
  };

  const downloadSvg = () => {
    const svg = getExportSvg();
    if (!svg) return;
    setBusy("svg");
    setStatus(null);
    try {
      const xml = serializeSvg(svg);
      const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
      downloadBlob(blob, `auctum-journey-${journey.lotCode}.svg`);
      setStatus(`Downloaded auctum-journey-${journey.lotCode}.svg`);
    } catch (err) {
      setStatus(`SVG export failed — ${String((err as Error).message)}`);
    } finally {
      setBusy(null);
    }
  };

  const downloadPng = async () => {
    const svg = getExportSvg();
    if (!svg) return;
    setBusy("png");
    setStatus(null);
    try {
      const xml = serializeSvg(svg);
      const blob = await svgToPngBlob(xml);
      downloadBlob(blob, `auctum-journey-${journey.lotCode}.png`);
      setStatus(`Downloaded auctum-journey-${journey.lotCode}.png (1600×2000 @ 2×)`);
    } catch (err) {
      setStatus(
        // AGENTS.md actionable blocked state: code / reason / remedy, plain.
        `PNG export failed — open the SVG and convert it in a print shop, or retry in a Chromium-based browser`
      );
      // eslint-disable-next-line no-console
      console.error("journey-poster-png-export", err);
    } finally {
      setBusy(null);
    }
  };

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setStatus(`Share link copied — ${shareUrl}`);
    } catch {
      setStatus(`Clipboard refused — copy this URL manually: ${shareUrl}`);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <Cap>JOURNEY POSTER</Cap>
        <p className="mt-1 text-sm text-slate">
          Print-ready SVG / PNG of a lot's shipping journey, zero-PII. Producer names, phone numbers,
          wallet addresses, and raw farm GPS never appear on the poster — only the lot code, region,
          species, harvest window, cup score, container, vessel, and destination vault, plus a QR code
          back to the public /share/lot/:code provenance page.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3 border border-[var(--hairline)] p-3">
        <label className="flex flex-col gap-1">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">LOT</span>
          <select
            value={lotCode}
            onChange={(e) => setLotCode(e.target.value)}
            className="border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1.5 font-mono text-[11px] text-ink"
            aria-label="Choose a lot to render"
          >
            {lots.map((l) => (
              <option key={l.lot_code} value={l.lot_code}>
                {l.lot_code} — {l.region}
              </option>
            ))}
          </select>
        </label>
        <div className="ml-auto flex flex-wrap gap-2">
          <Btn onClick={downloadSvg} disabled={busy !== null} data-testid="journey-poster-download-svg">
            <span className="inline-flex items-center gap-1.5">
              <Download size={13} /> {busy === "svg" ? "Exporting…" : "Download SVG"}
            </span>
          </Btn>
          <Btn onClick={downloadPng} disabled={busy !== null} data-testid="journey-poster-download-png">
            <span className="inline-flex items-center gap-1.5">
              <Download size={13} /> {busy === "png" ? "Rendering…" : "Download PNG (2×)"}
            </span>
          </Btn>
          <Btn onClick={() => void copyShareLink()} data-testid="journey-poster-copy-share">
            <span className="inline-flex items-center gap-1.5">
              <LinkIcon size={13} /> Copy share link
            </span>
          </Btn>
          <a
            href={`/share/lot/${journey.lotCode}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 border border-[var(--hairline)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-[var(--ink)]"
          >
            Open share page <ExternalLink size={12} />
          </a>
          <button
            type="button"
            disabled
            title="Journey Loop WebM/MP4 — queued for Phase 3B (needs ffmpeg or Playwright record)"
            className="inline-flex cursor-not-allowed items-center gap-1.5 border border-dashed border-[var(--hairline)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate"
          >
            <Film size={13} /> Journey Loop (coming soon)
          </button>
        </div>
      </div>

      {status && (
        <p
          className="border-l-2 border-[var(--c-steward)] bg-[rgba(26,102,102,0.06)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink"
          role="status"
        >
          {status}
        </p>
      )}

      <div className="border border-[var(--hairline)] bg-[#F7F5EE] p-4">
        <div className="mx-auto max-w-[640px]">
          <JourneyPoster journey={journey} meta={meta} />
        </div>
      </div>

      {/*
       * Off-screen high-fidelity poster. Kept at native 800×1000 so the
       * serializeToString() + drawImage() round-trip preserves the exact
       * layout independent of the responsive preview above.
       */}
      <div
        ref={hiddenHostRef}
        style={{ position: "absolute", left: "-99999px", top: 0, pointerEvents: "none" }}
        aria-hidden="true"
      >
        <JourneyPoster journey={journey} meta={meta} display="print" />
      </div>
    </div>
  );
}
