import { useCallback, useRef, useState } from "react";

export interface ParsedFloorVoiceDraft {
  transcript: string;
  lotCode: string | null;
  bayCode: string | null;
  bagsCount: number | null;
  moisturePct: number | null;
  waterActivity: number | null;
}

/**
 * Pure parser turning short spoken warehouse notes into editable candidate fields.
 * Advisory only: floor staff always confirm every value before saving or sealing.
 */
export function parseFloorVoiceTranscript(raw: string): ParsedFloorVoiceDraft {
  const transcript = raw.trim();
  const lotMatch = /\blot\s+([a-z0-9-]{2,24})\b/i.exec(transcript);
  const bayMatch = /\bbay\s+([a-z0-9-]{1,12})\b/i.exec(transcript);
  const bagsMatch = /\b(\d{1,4})\s+bags?\b/i.exec(transcript);
  const moistureMatch = /\bmoisture\s+(\d{1,2}(?:\.\d{1,2})?)\b/i.exec(transcript);
  const awMatch = /\b(?:water\s+activity|aw)\s+(0?\.\d{2,3})\b/i.exec(transcript);

  return {
    transcript,
    lotCode: lotMatch ? lotMatch[1].toUpperCase() : null,
    bayCode: bayMatch ? bayMatch[1].toUpperCase() : null,
    bagsCount: bagsMatch ? Number(bagsMatch[1]) : null,
    moisturePct: moistureMatch ? Number(moistureMatch[1]) : null,
    waterActivity: awMatch ? Number(awMatch[1]) : null,
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export function useFloorVoiceNote(onDraft: (draft: ParsedFloorVoiceDraft) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  const SpeechCtor =
    typeof window !== "undefined"
      ? ((window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike })
          .SpeechRecognition ??
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition)
      : undefined;

  const supported = Boolean(SpeechCtor);

  const stop = useCallback(() => {
    recRef.current?.stop();
    recRef.current = null;
    setListening(false);
  }, []);

  const start = useCallback(() => {
    if (!SpeechCtor) {
      setError("Voice input is not available in this browser. Type or scan instead.");
      return;
    }
    setError(null);
    const rec = new SpeechCtor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const text = ev.results?.[0]?.[0]?.transcript ?? "";
      if (text) onDraft(parseFloorVoiceTranscript(text));
    };
    rec.onerror = (ev) => {
      setError(`Voice capture stopped (${ev.error}). Type or scan instead.`);
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  }, [SpeechCtor, onDraft]);

  return { supported, listening, error, start, stop };
}
