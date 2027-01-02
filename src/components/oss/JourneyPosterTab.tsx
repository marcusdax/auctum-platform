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
import { buildJourneyPosterSvg, resolveLotShippingJourney } from "../../../packages/domain/src/index.ts";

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
  const [busy, setBusy] = useState<"svg" | "png" | "webm" | "mp4" | null>(null);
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

  /**
   * Compute a length-weighted sampler along the route waypoints, so the
   * animated vessel in the loop moves at visually constant speed over the
   * full journey regardless of leg lengths.
   */
  const routeSampler = useMemo(() => {
    // Project waypoints into the poster's own map viewport coordinates, so
    // the animation lines up with the static poster underneath.
    const W = 800;
    const mapBox = { x: 48, y: 260, w: W - 96, h: 340 };
    const pts = journey.waypoints.map((wp) => ({
      x: mapBox.x + ((wp.lng + 180) / 360) * mapBox.w,
      y: mapBox.y + (1 - (wp.lat + 90) / 180) * mapBox.h,
    }));
    const lengths: number[] = [0];
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i]!.x - pts[i - 1]!.x;
      const dy = pts[i]!.y - pts[i - 1]!.y;
      lengths.push(lengths[i - 1]! + Math.hypot(dx, dy));
    }
    const total = lengths[lengths.length - 1] ?? 1;
    return (t: number): { x: number; y: number } => {
      if (pts.length === 0) return { x: 0, y: 0 };
      if (pts.length === 1) return pts[0]!;
      const target = total * Math.max(0, Math.min(1, t));
      for (let i = 1; i < pts.length; i++) {
        if (target <= lengths[i]!) {
          const seg = lengths[i]! - lengths[i - 1]!;
          const u = seg === 0 ? 0 : (target - lengths[i - 1]!) / seg;
          return {
            x: pts[i - 1]!.x + (pts[i]!.x - pts[i - 1]!.x) * u,
            y: pts[i - 1]!.y + (pts[i]!.y - pts[i - 1]!.y) * u,
          };
        }
      }
      return pts[pts.length - 1]!;
    };
  }, [journey]);

  const recordWebm = async () => {
    if (typeof window === "undefined" || !("MediaRecorder" in window)) {
      setStatus(
        "Journey Loop failed — this browser has no MediaRecorder; open the SVG or PNG instead, or retry in Chrome, Edge, or Firefox"
      );
      return;
    }
    setBusy("webm");
    setStatus(null);
    try {
      // Paint the static poster into an image the canvas can drawImage().
      const svgString = buildJourneyPosterSvg(journey, {
        meta: {
          originLabel: meta.originLabel,
          species: meta.species,
          process: meta.process,
          altitude: meta.altitude,
          harvestWindow: meta.harvestWindow,
          cupScore: meta.cupScore,
          qrDataUrl: meta.qrDataUrl,
        },
      });
      const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
      const svgUrl = URL.createObjectURL(svgBlob);
      const bg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("svg-load-failed"));
        img.src = svgUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = POSTER_W;
      canvas.height = POSTER_H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas-2d-unavailable");

      // Pick the first MIME the browser accepts for MediaRecorder on canvas.
      const candidates = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm",
      ];
      const mimeType =
        candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? "video/webm";

      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      const finished = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      const DURATION_MS = 6000;
      const startTime = performance.now();
      const paint = (now: number) => {
        const elapsed = now - startTime;
        const t = (elapsed / DURATION_MS) % 1;
        ctx.drawImage(bg, 0, 0, POSTER_W, POSTER_H);
        // Animated vessel glyph + halo
        const pos = routeSampler(t);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 18, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(140, 47, 34, 0.35)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#8c2f22";
        ctx.fill();
        ctx.strokeStyle = "#F1F2EA";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        if (elapsed < DURATION_MS) {
          requestAnimationFrame(paint);
        } else {
          recorder.stop();
        }
      };
      recorder.start();
      requestAnimationFrame(paint);

      const blob = await finished;
      URL.revokeObjectURL(svgUrl);
      downloadBlob(blob, `auctum-journey-${journey.lotCode}.webm`);
      setStatus(
        `Downloaded auctum-journey-${journey.lotCode}.webm (6 s loop, ${POSTER_W}×${POSTER_H})`
      );
    } catch (err) {
      setStatus(
        // AGENTS.md actionable blocked state: code / reason / remedy.
        `Journey Loop failed — ${String((err as Error).message)} — try the SVG or PNG, or retry in Chrome/Edge/Firefox`
      );
      // eslint-disable-next-line no-console
      console.error("journey-poster-webm-export", err);
    } finally {
      setBusy(null);
    }
  };

  /**
   * MP4 via WebCodecs + mp4-muxer. No SharedArrayBuffer, no COOP/COEP —
   * the browser encodes H.264 natively (hardware-accelerated on most
   * devices) and we write the MP4 container on the client. Chrome 94+,
   * Safari 16.4+, Firefox 130+. Falls back with an actionable message on
   * older browsers; the WebM path always stays available.
   */
  const recordMp4 = async () => {
    if (
      typeof window === "undefined" ||
      typeof (globalThis as { VideoEncoder?: unknown }).VideoEncoder === "undefined"
    ) {
      setStatus(
        "MP4 export failed — WebCodecs not available in this browser; the WebM download works everywhere modern"
      );
      return;
    }
    setBusy("mp4");
    setStatus(null);
    try {
      // Lazy-load mp4-muxer so its ~40 KB stays out of the first paint.
      const [{ Muxer, ArrayBufferTarget }] = await Promise.all([import("mp4-muxer")]);

      // Paint the poster into an HTMLImageElement the canvas can reuse.
      const svgString = buildJourneyPosterSvg(journey, {
        meta: {
          originLabel: meta.originLabel,
          species: meta.species,
          process: meta.process,
          altitude: meta.altitude,
          harvestWindow: meta.harvestWindow,
          cupScore: meta.cupScore,
          qrDataUrl: meta.qrDataUrl,
        },
      });
      const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
      const svgUrl = URL.createObjectURL(svgBlob);
      const bg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("svg-load-failed"));
        img.src = svgUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = POSTER_W;
      canvas.height = POSTER_H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas-2d-unavailable");

      const DURATION_MS = 6000;
      const FPS = 30;
      const frameCount = Math.round((DURATION_MS / 1000) * FPS);

      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: "avc",
          width: POSTER_W,
          height: POSTER_H,
          frameRate: FPS,
        },
        fastStart: "in-memory",
      });

      const VideoEncoder = (globalThis as unknown as {
        VideoEncoder: new (init: {
          output: (chunk: EncodedVideoChunk, meta?: unknown) => void;
          error: (e: Error) => void;
        }) => {
          configure: (cfg: unknown) => void;
          encode: (frame: VideoFrame, opts?: { keyFrame?: boolean }) => void;
          flush: () => Promise<void>;
          close: () => void;
        };
      }).VideoEncoder;

      const VideoFrameCtor = (globalThis as unknown as {
        VideoFrame: new (
          image: CanvasImageSource,
          init: { timestamp: number; duration: number }
        ) => VideoFrame;
      }).VideoFrame;

      // eslint-disable-next-line prefer-const
      let encoder: InstanceType<typeof VideoEncoder>;
      encoder = new VideoEncoder({
        output: (chunk, chunkMeta) => {
          muxer.addVideoChunk(chunk, chunkMeta as Parameters<typeof muxer.addVideoChunk>[1]);
        },
        error: (err) => {
          // eslint-disable-next-line no-console
          console.error("journey-poster-mp4-encoder", err);
        },
      });
      encoder.configure({
        codec: "avc1.42E01F", // H.264 Baseline @ Level 3.1 — the widest compatibility
        width: POSTER_W,
        height: POSTER_H,
        framerate: FPS,
        bitrate: 4_000_000,
        avc: { format: "avc" },
      });

      for (let i = 0; i < frameCount; i++) {
        const t = i / frameCount;
        ctx.drawImage(bg, 0, 0, POSTER_W, POSTER_H);
        const pos = routeSampler(t);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 18, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(140, 47, 34, 0.35)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#8c2f22";
        ctx.fill();
        ctx.strokeStyle = "#F1F2EA";
        ctx.lineWidth = 1.8;
        ctx.stroke();

        const timestamp = Math.round((i / FPS) * 1_000_000); // microseconds
        const duration = Math.round(1_000_000 / FPS);
        const frame = new VideoFrameCtor(canvas, { timestamp, duration });
        encoder.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
        frame.close();
      }

      await encoder.flush();
      encoder.close();
      muxer.finalize();
      URL.revokeObjectURL(svgUrl);

      const blob = new Blob([target.buffer], { type: "video/mp4" });
      downloadBlob(blob, `auctum-journey-${journey.lotCode}.mp4`);
      setStatus(
        `Downloaded auctum-journey-${journey.lotCode}.mp4 (6 s loop, ${POSTER_W}×${POSTER_H}, H.264)`
      );
    } catch (err) {
      setStatus(
        `MP4 export failed — ${String((err as Error).message)} — the WebM download works in every modern browser`
      );
      // eslint-disable-next-line no-console
      console.error("journey-poster-mp4-export", err);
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
          <Btn onClick={() => void recordWebm()} disabled={busy !== null} data-testid="journey-poster-record-webm">
            <span className="inline-flex items-center gap-1.5">
              <Film size={13} /> {busy === "webm" ? "Recording 6 s…" : "Record Journey Loop (WebM)"}
            </span>
          </Btn>
          <Btn onClick={() => void recordMp4()} disabled={busy !== null} data-testid="journey-poster-record-mp4">
            <span className="inline-flex items-center gap-1.5">
              <Film size={13} /> {busy === "mp4" ? "Encoding 6 s…" : "Record Journey Loop (MP4)"}
            </span>
          </Btn>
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
