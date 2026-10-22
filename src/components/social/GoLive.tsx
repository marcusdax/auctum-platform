/**
 * Going live. Two ways in:
 *   • from this browser or phone camera over WebRTC (WHIP) — sub-second latency, no app needed,
 *     but Cloudflare does not record WebRTC broadcasts, so there is no replay;
 *   • from OBS, Larix or any RTMPS encoder — recorded, and the replay posts automatically.
 * The broadcast keys come from the `media` function and are shown only to the host.
 */
import { useEffect, useRef, useState } from "react";
import { Camera, Mic, MicOff, RefreshCw, Radio, Square } from "lucide-react";
import { liveCredentials, liveEnd, liveStatus } from "@/lib/social/api";
import { Btn, Cap, Err } from "@/components/oss/kit";
import { Pill } from "@/components/social/ui";

async function whipPublish(url: string, stream: MediaStream) {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }], bundlePolicy: "max-bundle" });
  for (const track of stream.getTracks()) pc.addTransceiver(track, { direction: "sendonly" });
  await pc.setLocalDescription(await pc.createOffer());
  await new Promise<void>((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    const t = setTimeout(resolve, 2500);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") { clearTimeout(t); resolve(); }
    });
  });
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/sdp" }, body: pc.localDescription!.sdp });
  if (!res.ok) throw new Error(`Cloudflare refused the broadcast (${res.status})`);
  await pc.setRemoteDescription({ type: "answer", sdp: await res.text() });
  const location = res.headers.get("Location");
  const resource = location ? new URL(location, url).toString() : null;
  return {
    pc,
    stop: async () => {
      pc.close();
      if (resource) await fetch(resource, { method: "DELETE" }).catch(() => undefined);
    },
  };
}

export default function GoLive({ liveId, accent, onChange }: { liveId: string; accent: string; onChange?: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [muted, setMuted] = useState(false);
  const [session, setSession] = useState<{ stop: () => Promise<void> } | null>(null);
  const [creds, setCreds] = useState<{ whipUrl: string | null; rtmps: { url: string; streamKey: string } | null } | null>(null);
  const [showKeys, setShowKeys] = useState(false);
  const [status, setStatus] = useState<string>("idle");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    liveCredentials(liveId).then(setCreds).catch((e) => setErr(e.message));
  }, [liveId]);

  // the database learns about the broadcast state from Cloudflare when anyone asks
  useEffect(() => {
    const tick = () => liveStatus(liveId).then((s) => { setStatus(s.status); }).catch(() => undefined);
    void tick();
    const t = setInterval(tick, 10_000);
    return () => clearInterval(t);
  }, [liveId]);

  const openCamera = async (mode = facing) => {
    setErr(null);
    stream?.getTracks().forEach((t) => t.stop());
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
      setStream(s);
      if (video.current) video.current.srcObject = s;
      return s;
    } catch {
      setErr("allow camera and microphone access to go live from this device");
      return null;
    }
  };
  useEffect(() => () => { stream?.getTracks().forEach((t) => t.stop()); }, [stream]);

  const start = async () => {
    if (!creds?.whipUrl) return setErr("this broadcast has no browser input");
    setBusy(true);
    try {
      const s = stream ?? (await openCamera());
      if (!s) return;
      setSession(await whipPublish(creds.whipUrl, s));
      setTimeout(() => liveStatus(liveId).then((x) => { setStatus(x.status); onChange?.(); }).catch(() => undefined), 3000);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const flip = async () => {
    const next = facing === "user" ? "environment" : "user";
    setFacing(next);
    const s = await openCamera(next);
    if (s && session && creds?.whipUrl) {
      await session.stop();
      setSession(await whipPublish(creds.whipUrl, s));
    }
  };
  const toggleMute = () => {
    stream?.getAudioTracks().forEach((t) => (t.enabled = muted));
    setMuted(!muted);
  };
  const end = async () => {
    setBusy(true);
    await session?.stop();
    setSession(null);
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
    await liveEnd(liveId).catch((e) => setErr(e.message));
    setStatus("ended");
    setBusy(false);
    onChange?.();
  };

  if (status === "ended") return <Cap className="mt-3">BROADCAST ENDED — THE REPLAY APPEARS HERE WHEN CLOUDFLARE FINISHES IT (RTMPS BROADCASTS ONLY).</Cap>;

  return (
    <div className="mt-3 border border-[var(--hairline)] p-3">
      <div className="flex items-center justify-between">
        <Cap>HOST CONTROLS</Cap>
        {status === "live" ? <Pill color="#c0392b" pulse>LIVE</Pill> : <Pill>READY</Pill>}
      </div>
      <div className="relative mt-2 overflow-hidden rounded-[2px] bg-black" style={{ aspectRatio: "16 / 9" }}>
        <video ref={video} autoPlay playsInline muted className="h-full w-full object-cover" style={{ transform: facing === "user" ? "scaleX(-1)" : undefined }} />
        {!stream && (
          <button type="button" onClick={() => void openCamera()} className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
            <Camera size={28} /><span className="font-mono text-[10px] uppercase tracking-[0.14em]">OPEN CAMERA</span>
          </button>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {!session ? (
          <button type="button" disabled={busy} onClick={() => void start()} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-white disabled:opacity-50" style={{ background: "#c0392b" }}>
            <Radio size={14} /> {busy ? "CONNECTING…" : "GO LIVE"}
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => void end()} className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ borderColor: "#c0392b", color: "#c0392b" }}>
            <Square size={12} /> END BROADCAST
          </button>
        )}
        {stream && <Btn onClick={() => void flip()}><span className="inline-flex items-center gap-1"><RefreshCw size={12} /> FLIP</span></Btn>}
        {stream && <Btn onClick={toggleMute}><span className="inline-flex items-center gap-1">{muted ? <MicOff size={12} /> : <Mic size={12} />} {muted ? "UNMUTE" : "MUTE"}</span></Btn>}
        {!session && status !== "live" && <Btn onClick={() => void end()} accent="var(--slate)">CANCEL</Btn>}
      </div>
      <button type="button" onClick={() => setShowKeys((v) => !v)} className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate underline">
        {showKeys ? "HIDE ENCODER SETTINGS" : "USE OBS OR LARIX INSTEAD (RECORDED, WITH REPLAY)"}
      </button>
      {showKeys && creds?.rtmps && (
        <div className="mt-2 space-y-1 break-all font-mono text-[11px] text-ink">
          <p><span className="text-slate">RTMPS SERVER </span>{creds.rtmps.url}</p>
          <p><span className="text-slate">STREAM KEY </span>{creds.rtmps.streamKey}</p>
          <Btn onClick={() => void navigator.clipboard?.writeText(creds.rtmps!.streamKey)} accent={accent}>COPY KEY</Btn>
          <p className="text-[10px] text-slate">The key is a password for this broadcast: anyone with it can stream here. Never show it on screen.</p>
        </div>
      )}
      <Err msg={err} />
    </div>
  );
}
