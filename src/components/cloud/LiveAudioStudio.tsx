import { deskFetch } from "@/lib/deskServer";
import { useEffect, useRef, useState } from "react";
import { Languages, Mic, MicOff, Radio, Upload, Volume2 } from "lucide-react";
import { GaplessPcmPlayer, PcmMicRecorder } from "@/lib/audioPcm";

type AudioSubTab = "voice" | "translate" | "transcribe";

const VOICES = ["Aoede", "Puck", "Charon", "Kore", "Fenrir"] as const;

const TARGET_LANGUAGES = [
  { code: "es", label: "Spanish (Colombia / Central America)" },
  { code: "pt", label: "Portuguese (Brazil)" },
  { code: "vi", label: "Vietnamese (Da Lat / Central Highlands)" },
  { code: "de", label: "German (Hamburg / DACH)" },
  { code: "fr", label: "French (Switzerland / EU)" },
  { code: "it", label: "Italian (Trieste / Espresso)" },
  { code: "zh", label: "Mandarin Chinese" },
  { code: "en", label: "English" },
] as const;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read audio file."));
    reader.readAsDataURL(file);
  });
}

export default function LiveAudioStudio() {
  const [subTab, setSubTab] = useState<AudioSubTab>("voice");
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Voice settings
  const [voiceName, setVoiceName] = useState<string>("Aoede");
  const [persona, setPersona] = useState("agronomy, fermentation & direct-trade sourcing");
  const [textTurn, setTextTurn] = useState("");

  // Translate settings
  const [targetLang, setTargetLang] = useState("es");

  // Live transcripts
  const [transcriptLines, setTranscriptLines] = useState<{ role: "you" | "model"; text: string }[]>([]);

  // Batch audio file transcription state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [includeTimestamps, setIncludeTimestamps] = useState(true);
  const [summarizeAudio, setSummarizeAudio] = useState(true);
  const [transcribing, setTranscribing] = useState(false);
  const [batchTranscript, setBatchTranscript] = useState<string | null>(null);
  const [batchSummary, setBatchSummary] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<PcmMicRecorder | null>(null);
  const playerRef = useRef<GaplessPcmPlayer | null>(null);

  const stopSession = () => {
    try {
      micRef.current?.stop();
      micRef.current = null;
      playerRef.current?.close();
      playerRef.current = null;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "stop" }));
      }
      wsRef.current?.close();
      wsRef.current = null;
    } catch {
      // ignore cleanup errors
    }
    setConnected(false);
    setConnecting(false);
  };

  useEffect(() => {
    return () => stopSession();
  }, []);

  const switchSubTab = (next: AudioSubTab) => {
    stopSession();
    setError(null);
    setSubTab(next);
  };

  const startLiveSession = async () => {
    stopSession();
    setError(null);
    setConnecting(true);
    setTranscriptLines([]);

    const endpoint =
      subTab === "voice"
        ? "/ws/live-voice"
        : subTab === "translate"
          ? "/ws/live-translate"
          : "/ws/live-transcribe";

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}${endpoint}`);
    wsRef.current = ws;

    if (subTab === "voice" || subTab === "translate") {
      playerRef.current = new GaplessPcmPlayer();
    }

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: "start",
          voiceName,
          persona,
          targetLanguageCode: targetLang,
          languageCodes: [],
        })
      );
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type: string;
          data?: string;
          text?: string;
          message?: string;
        };

        if (msg.type === "ready") {
          setConnecting(false);
          setConnected(true);
          try {
            const mic = new PcmMicRecorder();
            micRef.current = mic;
            await mic.start((base64) => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: "audio", data: base64 }));
              }
            });
          } catch (micErr) {
            setError(
              micErr instanceof Error
                ? `Microphone error: ${micErr.message}`
                : "Microphone permission was denied."
            );
            stopSession();
          }
        } else if (msg.type === "audio" && msg.data) {
          playerRef.current?.enqueueBase64(msg.data);
        } else if (msg.type === "interrupted") {
          playerRef.current?.interrupt();
        } else if (msg.type === "input_transcript" && msg.text) {
          setTranscriptLines((prev) => {
            const last = prev[prev.length - 1];
            if (last?.role === "you") {
              return [...prev.slice(0, -1), { role: "you", text: `${last.text}${msg.text}` }];
            }
            return [...prev, { role: "you", text: msg.text! }];
          });
        } else if ((msg.type === "output_transcript" || msg.type === "text") && msg.text) {
          setTranscriptLines((prev) => {
            const last = prev[prev.length - 1];
            if (last?.role === "model") {
              return [...prev.slice(0, -1), { role: "model", text: `${last.text}${msg.text}` }];
            }
            return [...prev, { role: "model", text: msg.text! }];
          });
        } else if (msg.type === "error") {
          setError(msg.message || "Live session error.");
          setConnecting(false);
        } else if (msg.type === "closed") {
          setConnected(false);
          setConnecting(false);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => {
      setError("WebSocket connection to Gemini Live server failed.");
      stopSession();
    };
  };

  const sendVoiceTextTurn = () => {
    if (!textTurn.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: "text", text: textTurn.trim() }));
    setTranscriptLines((prev) => [...prev, { role: "you", text: textTurn.trim() }]);
    setTextTurn("");
  };

  const handleBatchTranscribe = async () => {
    if (!audioFile) return;
    setTranscribing(true);
    setError(null);
    setBatchTranscript(null);
    setBatchSummary(null);
    try {
      const base64Data = await fileToBase64(audioFile);
      const res = await deskFetch("/api/ai/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: audioFile.name,
          mimeType: audioFile.type || "audio/mpeg",
          base64Data,
          includeTimestamps,
          summarize: summarizeAudio,
        }),
      });
      const json = (await res.json()) as {
        transcript?: string;
        summary?: string | null;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Transcription failed.");
      setBatchTranscript(json.transcript ?? "");
      setBatchSummary(json.summary ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audio transcription failed.");
    } finally {
      setTranscribing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Mode selector */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--hairline)] pb-3">
        <button
          type="button"
          onClick={() => switchSubTab("voice")}
          className={`inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${
            subTab === "voice"
              ? "border-[var(--oxblood)] bg-[var(--oxblood)] text-[var(--parchment)]"
              : "border-[var(--hairline)] text-ink hover:border-[var(--ink)]"
          }`}
        >
          <Volume2 size={12} /> LIVE VOICE COPARTNER (3.8-LIVE)
        </button>
        <button
          type="button"
          onClick={() => switchSubTab("translate")}
          className={`inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${
            subTab === "translate"
              ? "border-[var(--oxblood)] bg-[var(--oxblood)] text-[var(--parchment)]"
              : "border-[var(--hairline)] text-ink hover:border-[var(--ink)]"
          }`}
        >
          <Languages size={12} /> LIVE DIRECT-TRADE TRANSLATE (3.5-LIVE-TRANSLATE)
        </button>
        <button
          type="button"
          onClick={() => switchSubTab("transcribe")}
          className={`inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${
            subTab === "transcribe"
              ? "border-[var(--oxblood)] bg-[var(--oxblood)] text-[var(--parchment)]"
              : "border-[var(--hairline)] text-ink hover:border-[var(--ink)]"
          }`}
        >
          <Radio size={12} /> TRANSCRIBE AUDIO (LIVE + FILE)
        </button>
      </div>

      {/* Live WebSocket Studio */}
      <div className="border border-[var(--hairline)] bg-burlap-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
              {subTab === "voice"
                ? "BIDIRECTIONAL AUDIO · GEMINI-3.8-LIVE"
                : subTab === "translate"
                  ? "REAL-TIME SPEECH-TO-SPEECH · GEMINI-3.5-LIVE-TRANSLATE-PREVIEW"
                  : "LIVE MICROPHONE DICTATION · GEMINI-3.5-TRANSCRIBE-LIVE"}
            </p>
            <p className="mt-1 text-xs text-slate">
              {subTab === "voice"
                ? "Speak directly with your AUCTUM Copartner hands-free at the cupping table, wet mill, or roaster. Streams 16 kHz PCM audio and plays gapless 24 kHz voice replies with barge-in."
                : subTab === "translate"
                  ? "Speak in your language and receive real-time spoken translation for farmer-to-roaster direct-trade negotiations across origin corridors."
                  : "Dictate cupping notes, roast logs, or farm inspections straight into text in real time — or upload a recorded clip below."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!connected ? (
              <button
                type="button"
                disabled={connecting}
                onClick={() => void startLiveSession()}
                className="inline-flex items-center gap-2 border border-[var(--oxblood)] bg-[var(--oxblood)] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)] hover:opacity-90 disabled:opacity-50"
              >
                <Mic size={13} />
                {connecting ? "CONNECTING…" : "START LIVE MIC"}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopSession}
                className="inline-flex items-center gap-2 border border-[var(--ink)] bg-fabric-ink px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)]"
              >
                <MicOff size={13} /> STOP SESSION
              </button>
            )}
          </div>
        </div>

        {/* Mode-specific controls */}
        {subTab === "voice" && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">VOICE PRESET</span>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                disabled={connected}
                className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-3 py-1.5 text-xs text-ink"
              >
                {VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SPECIALTY FOCUS</span>
              <input
                value={persona}
                onChange={(e) => setPersona(e.target.value)}
                disabled={connected}
                className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-3 py-1.5 text-xs text-ink"
              />
            </label>
          </div>
        )}

        {subTab === "translate" && (
          <div className="mt-4 max-w-md">
            <label className="block">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                TARGET OUTPUT LANGUAGE (SPOKEN + TRANSCRIPT)
              </span>
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                disabled={connected}
                className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-3 py-1.5 text-xs text-ink"
              >
                {TARGET_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {connected && subTab === "voice" && (
          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={textTurn}
              onChange={(e) => setTextTurn(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendVoiceTextTurn()}
              placeholder="Or type a message into the active voice session…"
              className="flex-1 border border-[var(--hairline)] bg-burlap-input px-3 py-1.5 text-xs text-ink focus:border-[var(--ink)] focus:outline-none"
            />
            <button
              type="button"
              onClick={sendVoiceTextTurn}
              className="border border-[var(--ink)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink"
            >
              SEND TEXT
            </button>
          </div>
        )}

        {error && <p className="mt-3 font-mono text-[11px] text-oxblood">{error}</p>}

        {/* Live Transcript Box */}
        <div className="mt-4 min-h-[150px] max-h-64 overflow-y-auto border border-[var(--hairline)] bg-fabric-deep p-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
            {connected ? "● LIVE STREAM ACTIVE — SPEAK INTO YOUR MICROPHONE" : "LIVE TRANSCRIPT FEED"}
          </p>
          {transcriptLines.length === 0 ? (
            <p className="mt-2 text-xs text-slate">
              Press &ldquo;Start Live Mic&rdquo; to open a real-time Gemini Live WebSocket session.
            </p>
          ) : (
            <div className="mt-2 space-y-2">
              {transcriptLines.map((line, i) => (
                <div key={i} className="text-xs leading-relaxed">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">
                    {line.role === "you" ? "SPEAKER" : subTab === "translate" ? "TRANSLATION" : "COPARTNER"}:{" "}
                  </span>
                  <span className="text-ink">{line.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pre-Recorded Audio Upload Transcriber (gemini-3.5-transcribe) */}
      {subTab === "transcribe" && (
        <div className="border border-[var(--hairline)] bg-burlap-card p-5">
          <div className="flex items-center gap-2">
            <Upload size={14} className="text-oxblood" />
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
              PRE-RECORDED AUDIO FILE TRANSCRIPTION (GEMINI-3.5-TRANSCRIBE)
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate">
            Upload a cupping session recording, farm voice memo, or supplier call (.mp3, .wav, .m4a, .webm, .ogg).
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-4">
            <input
              type="file"
              accept="audio/*"
              onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)}
              className="text-xs"
            />
            <label className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink">
              <input
                type="checkbox"
                checked={includeTimestamps}
                onChange={(e) => setIncludeTimestamps(e.target.checked)}
              />
              TIMESTAMPS &amp; SPEAKERS
            </label>
            <label className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink">
              <input
                type="checkbox"
                checked={summarizeAudio}
                onChange={(e) => setSummarizeAudio(e.target.checked)}
              />
              3-BULLET LEDGER SUMMARY
            </label>
            <button
              type="button"
              disabled={!audioFile || transcribing}
              onClick={() => void handleBatchTranscribe()}
              className="border border-[var(--oxblood)] px-4 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood hover:bg-[var(--oxblood)] hover:text-[var(--parchment)] disabled:opacity-45"
            >
              {transcribing ? "TRANSCRIBING…" : "TRANSCRIBE AUDIO →"}
            </button>
          </div>

          {batchSummary && (
            <div className="mt-4 border border-[#1F5B3C]/40 bg-[#1F5B3C]/5 p-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#1F5B3C]">
                LEDGER SUMMARY
              </p>
              <div className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink">{batchSummary}</div>
            </div>
          )}

          {batchTranscript && (
            <div className="mt-3 max-h-64 overflow-y-auto border border-[var(--hairline)] bg-fabric-deep p-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
                FULL TRANSCRIPT ({audioFile?.name})
              </p>
              <div className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-ink">{batchTranscript}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
