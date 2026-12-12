import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import { Modality, type LiveServerMessage, type Session } from "@google/genai";
import { GEMINI_MODELS, getGeminiClient } from "./gemini.ts";
import { formatCorpusContext } from "./scienceCorpus.ts";

type LiveMode = "voice" | "translate" | "transcribe";

interface ClientControlMessage {
  type: "start" | "audio" | "text" | "end_turn" | "stop";
  data?: string;
  text?: string;
  voiceName?: string;
  targetLanguageCode?: string;
  languageCodes?: string[];
  persona?: string;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getModeFromUrl(urlStr: string | undefined): LiveMode | null {
  if (!urlStr) return null;
  const pathname = urlStr.split("?")[0];
  if (pathname === "/ws/live-voice") return "voice";
  if (pathname === "/ws/live-translate") return "translate";
  if (pathname === "/ws/live-transcribe") return "transcribe";
  return null;
}

export function attachLiveWebSockets(server: import("node:http").Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const mode = getModeFromUrl(req.url);
    if (!mode) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      handleLiveConnection(ws, mode);
    });
  });
}

function handleLiveConnection(ws: WebSocket, mode: LiveMode) {
  let liveSession: Session | null = null;
  let closed = false;

  const cleanup = () => {
    closed = true;
    if (liveSession) {
      try {
        liveSession.close();
      } catch {
        // ignore close errors
      }
      liveSession = null;
    }
  };

  ws.on("close", cleanup);
  ws.on("error", cleanup);

  ws.on("message", async (raw) => {
    let msg: ClientControlMessage;
    try {
      msg = JSON.parse(raw.toString()) as ClientControlMessage;
    } catch {
      sendJson(ws, { type: "error", message: "Invalid JSON frame." });
      return;
    }

    if (msg.type === "stop") {
      cleanup();
      sendJson(ws, { type: "stopped" });
      return;
    }

    if (msg.type === "start") {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore
        }
        liveSession = null;
      }

      try {
        const ai = getGeminiClient();

        const callbacks = {
          onopen: () => {
            sendJson(ws, { type: "ready", mode });
          },
          onmessage: (serverMsg: LiveServerMessage) => {
            if (closed) return;
            const sc = serverMsg.serverContent;
            if (!sc) return;

            if (sc.interrupted) {
              sendJson(ws, { type: "interrupted" });
            }
            if (sc.inputTranscription?.text) {
              sendJson(ws, {
                type: "input_transcript",
                text: sc.inputTranscription.text,
              });
            }
            if (sc.outputTranscription?.text) {
              sendJson(ws, {
                type: "output_transcript",
                text: sc.outputTranscription.text,
              });
            }
            if (sc.modelTurn?.parts) {
              for (const part of sc.modelTurn.parts) {
                if (part.inlineData?.data && part.inlineData.mimeType?.startsWith("audio/")) {
                  sendJson(ws, {
                    type: "audio",
                    data: part.inlineData.data,
                    mimeType: part.inlineData.mimeType,
                  });
                } else if (part.text) {
                  sendJson(ws, { type: "text", text: part.text });
                }
              }
            }
            if (sc.turnComplete) {
              sendJson(ws, { type: "turn_complete" });
            }
          },
          onerror: (err: { message?: string }) => {
            sendJson(ws, {
              type: "error",
              message: err?.message || "Gemini Live stream error.",
            });
          },
          onclose: () => {
            sendJson(ws, { type: "closed" });
            liveSession = null;
          },
        };

        if (mode === "voice") {
          const voiceName = msg.voiceName || "Aoede";
          const persona = msg.persona || "coffee agronomy, roasting, and direct-trade operations";
          liveSession = await ai.live.connect({
            model: GEMINI_MODELS.LIVE_VOICE,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction:
                `You are the AUCTUM.COFFEE Live Voice Copartner specializing in ${persona}. ` +
                `Respect the non-negotiable $3.00/lb USD farmer True Price Floor. Speak concisely, clearly, and practically like a seasoned agronomist and head roaster. ` +
                `Scientific references available:\n${formatCorpusContext(4)}`,
            },
            callbacks,
          });
        } else if (mode === "translate") {
          // STRICT: gemini-3.5-live-translate-preview does NOT accept systemInstruction or tools.
          const targetLanguageCode = msg.targetLanguageCode || "es";
          liveSession = await ai.live.connect({
            model: GEMINI_MODELS.LIVE_TRANSLATE,
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              translationConfig: {
                targetLanguageCode,
                echoTargetLanguage: false,
              },
            },
            callbacks,
          });
        } else {
          // Live audio transcription (mic -> text)
          const languageCodes =
            Array.isArray(msg.languageCodes) && msg.languageCodes.length > 0
              ? msg.languageCodes
              : [];
          liveSession = await ai.live.connect({
            model: GEMINI_MODELS.LIVE_TRANSCRIBE,
            config: {
              responseModalities: [Modality.TEXT],
              inputAudioTranscription: { languageCodes },
            },
            callbacks,
          });
        }
      } catch (error) {
        sendJson(ws, {
          type: "error",
          message: error instanceof Error ? error.message : "Failed to connect Gemini Live session.",
        });
      }
      return;
    }

    if (!liveSession) {
      sendJson(ws, { type: "error", message: "Live session not started yet." });
      return;
    }

    if (msg.type === "audio" && msg.data) {
      try {
        liveSession.sendRealtimeInput({
          audio: {
            data: msg.data,
            mimeType: "audio/pcm;rate=16000",
          },
        });
      } catch (error) {
        sendJson(ws, {
          type: "error",
          message: error instanceof Error ? error.message : "Failed sending audio chunk.",
        });
      }
      return;
    }

    if (msg.type === "text" && msg.text && mode === "voice") {
      try {
        liveSession.sendClientContent({
          turns: [{ role: "user", parts: [{ text: msg.text }] }],
          turnComplete: true,
        });
      } catch (error) {
        sendJson(ws, {
          type: "error",
          message: error instanceof Error ? error.message : "Failed sending text turn.",
        });
      }
      return;
    }

    if (msg.type === "end_turn") {
      try {
        liveSession.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        // ignore if unsupported in current turn
      }
    }
  });
}
