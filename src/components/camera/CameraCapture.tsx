/**
 * In-app camera: live preview from the rear camera (getUserMedia), QR decoding with BarcodeDetector where the
 * browser has it, falling back to jsQR (lazy-loaded, only fetched when needed), and an optional photo snap.
 * The stream is stopped on close, after a decode, and on unmount. Load this component lazily.
 */
import { useEffect, useRef, useState } from "react";
import { CAMERA_MESSAGE, cameraProblem, type CameraProblem } from "@/lib/qr";

type Detector = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = (new (o: { formats: string[] }) => Detector) & { getSupportedFormats?: () => Promise<string[]> };
const mono = "font-mono text-[11px] uppercase tracking-[0.12em]";

const PREFERRED_FORMATS = ["qr_code", "code_128", "ean_13", "ean_8", "data_matrix"];

async function makeDecoder(): Promise<(v: HTMLVideoElement, c: HTMLCanvasElement) => Promise<string | null>> {
  const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (Ctor) {
    const supported = (await Ctor.getSupportedFormats?.().catch(() => [] as string[])) ?? [];
    const usable = Ctor.getSupportedFormats
      ? PREFERRED_FORMATS.filter((f) => supported.includes(f))
      : ["qr_code"];
    if (usable.length > 0) {
      const det = new Ctor({ formats: usable });
      return async (v) => (await det.detect(v).catch(() => []))[0]?.rawValue ?? null;
    }
  }
  const jsQR = (await import("jsqr")).default;
  return async (v, c) => {
    const w = Math.min(v.videoWidth, 640), h = Math.round((v.videoHeight / Math.max(v.videoWidth, 1)) * w);
    if (!w || !h) return null;
    c.width = w; c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(v, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    return jsQR(img.data, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

export default function CameraCapture({ onCode, onPhoto, onClose, title = "SCAN QR" }: {
  onCode?: (raw: string) => void; onPhoto?: (b: Blob) => void; onClose: () => void; title?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [problem, setProblem] = useState<CameraProblem | null>(null);
  const [ready, setReady] = useState(false);
  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  const scan = !!onCode;

  useEffect(() => {
    let dead = false;
    const env = { secure: window.isSecureContext, hasMedia: !!navigator.mediaDevices?.getUserMedia };
    if (!env.secure || !env.hasMedia) { setProblem(cameraProblem(null, env)); return; }
    void (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (dead) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play();
        setReady(true);
        if (!scan) return;
        const decode = await makeDecoder();
        let last = 0;
        const tick = async (t: number) => {
          if (dead || !stream.current) return;
          if (t - last > 200) {
            last = t;
            const raw = await decode(v, canvas.current!);
            if (raw && !dead) { stop(); onCode!(raw); return; }
          }
          requestAnimationFrame((n) => void tick(n));
        };
        requestAnimationFrame((n) => void tick(n));
      } catch (e) {
        if (!dead) setProblem(cameraProblem(e as { name?: string }, env));
      }
    })();
    return () => { dead = true; stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const snap = () => {
    const v = video.current, c = canvas.current;
    if (!v || !c || !onPhoto) return;
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) { stop(); onPhoto(b); } }, "image/jpeg", 0.85);
  };
  const close = () => { stop(); onClose(); };

  return (
    <div className="bg-fabric-parchment mt-2 border border-[var(--hairline)] p-3" role="dialog" aria-label={title}>
      <p className={`${mono} text-slate`}>{title}{scan && ready ? " · POINT AT THE QR CODE" : ""}</p>
      {problem ? (
        <p role="alert" className="mt-2 text-sm text-oxblood">{CAMERA_MESSAGE[problem]}</p>
      ) : (
        <video ref={video} className="mt-2 w-full max-w-sm bg-black" muted playsInline autoPlay />
      )}
      <canvas ref={canvas} hidden />
      <div className="mt-2 flex gap-2">
        {onPhoto && !problem && <button type="button" className={`border border-ink px-3 py-1 ${mono} text-ink disabled:opacity-40`} disabled={!ready} onClick={snap}>TAKE PHOTO</button>}
        <button type="button" className={`border border-[var(--hairline)] px-3 py-1 ${mono} text-slate`} onClick={close}>CLOSE</button>
      </div>
    </div>
  );
}
