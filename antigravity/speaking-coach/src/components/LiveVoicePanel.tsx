"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneCall, PhoneOff, Radio } from "lucide-react";
import { EnergyMode, Scenario } from "@/lib/types";

interface LiveVoicePanelProps {
  scenario: Scenario;
  energyMode: EnergyMode;
  onTranscriptUpdate: (role: "user" | "assistant", text: string) => void;
}

function floatTo16BitPCM(input: Float32Array): Int16Array {
  const output = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    output[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return output;
}

function downsampleBuffer(
  buffer: Float32Array,
  sampleRate: number,
  outSampleRate: number
): Float32Array {
  if (outSampleRate === sampleRate) return buffer;
  const ratio = sampleRate / outSampleRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToInt16(base64: string): Int16Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export function LiveVoicePanel({
  scenario,
  energyMode,
  onTranscriptUpdate,
}: LiveVoicePanelProps) {
  const [status, setStatus] = useState<"idle" | "connecting" | "connected" | "error">("idle");
  const [muted, setMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveCaptions, setLiveCaptions] = useState<string>("");

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const mutedRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    return () => {
      disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function playPcm24k(base64Audio: string) {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const pcm16 = base64ToInt16(base64Audio);
    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / 32768;
    }

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + audioBuffer.duration;
  }

  async function connect() {
    setStatus("connecting");
    setErrorMsg(null);
    setLiveCaptions("");

    try {
      const cfgRes = await fetch("/api/live/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario, energyMode }),
      });
      const cfg = await cfgRes.json();
      if (!cfgRes.ok) {
        throw new Error(cfg.error || "Canlı ses yapılandırması alınamadı.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      nextPlayTimeRef.current = audioCtx.currentTime;

      const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        const setupPayload = {
          setup: {
            model: cfg.model,
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: "Aoede",
                  },
                },
              },
            },
            systemInstruction: {
              parts: [{ text: cfg.systemInstruction }],
            },
            outputAudioTranscription: {},
            inputAudioTranscription: {},
          },
        };
        ws.send(JSON.stringify(setupPayload));
      };

      ws.onmessage = async (event) => {
        try {
          const raw = event.data instanceof Blob ? await event.data.text() : String(event.data);
          const msg = JSON.parse(raw);

          if (msg.setupComplete) {
            setStatus("connected");
            startMicStreaming(audioCtx, stream, ws);
            // Trigger opening line
            ws.send(
              JSON.stringify({
                clientContent: {
                  turns: [
                    {
                      role: "user",
                      parts: [{ text: "Start the roleplay now with your short opening greeting." }],
                    },
                  ],
                  turnComplete: true,
                },
              })
            );
            return;
          }

          const parts = msg.serverContent?.modelTurn?.parts || [];
          for (const part of parts) {
            if (part.inlineData?.data && part.inlineData?.mimeType?.startsWith("audio/pcm")) {
              playPcm24k(part.inlineData.data);
            }
          }

          if (msg.serverContent?.outputTranscription?.text) {
            const txt = msg.serverContent.outputTranscription.text;
            setLiveCaptions((prev) => (prev + " " + txt).trim().slice(-240));
            onTranscriptUpdate("assistant", txt);
          }

          if (msg.serverContent?.inputTranscription?.text) {
            onTranscriptUpdate("user", msg.serverContent.inputTranscription.text);
          }
        } catch {
          // ignore non-JSON frames
        }
      };

      ws.onerror = () => {
        setStatus("error");
        setErrorMsg(
          "Canlı ses bağlantısı kurulamadı. API anahtarının Gemini Live API'yi desteklediğinden emin ol veya Push-to-Talk moduna geç."
        );
      };

      ws.onclose = (ev) => {
        if (ev.code !== 1000 && status !== "idle") {
          setStatus("error");
          setErrorMsg(
            `Canlı bağlantı kapandı (Kod ${ev.code}). Push-to-Talk modunda kesintisiz devam edebilirsin.`
          );
        } else {
          setStatus("idle");
        }
        cleanupMedia();
      };
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Mikrofon veya bağlantı hatası.");
      cleanupMedia();
    }
  }

  function startMicStreaming(audioCtx: AudioContext, stream: MediaStream, ws: WebSocket) {
    const source = audioCtx.createMediaStreamSource(stream);
    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;

    processor.onaudioprocess = (e) => {
      if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
      const input = e.inputBuffer.getChannelData(0);
      const downsampled = downsampleBuffer(input, audioCtx.sampleRate, 16000);
      const pcm16 = floatTo16BitPCM(downsampled);
      const base64 = arrayBufferToBase64(pcm16.buffer as ArrayBuffer);

      ws.send(
        JSON.stringify({
          realtimeInput: {
            mediaChunks: [
              {
                mimeType: "audio/pcm;rate=16000",
                data: base64,
              },
            ],
          },
        })
      );
    };

    source.connect(processor);
    processor.connect(audioCtx.destination);
  }

  function cleanupMedia() {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }

  function disconnect() {
    if (wsRef.current) {
      wsRef.current.close(1000);
      wsRef.current = null;
    }
    cleanupMedia();
    setStatus("idle");
  }

  return (
    <div className="live-stage">
      <div className={`live-orb ${status === "connected" ? "connected" : ""}`}>
        <Radio size={44} />
      </div>

      <div>
        <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 6 }}>
          {status === "idle" && "Canlı Sesli Roleplay (Gemini Live API)"}
          {status === "connecting" && "Gemini Live'a bağlanılıyor..."}
          {status === "connected" && "Canlı Görüşme Aktif — Doğrudan Konuşabilirsin"}
          {status === "error" && "Bağlantı Kurulamadı"}
        </h3>
        <p style={{ fontSize: "0.9rem", color: "var(--ink-secondary)", maxWidth: 460 }}>
          {status === "connected"
            ? "Telefon görüşmesi gibi doğal konuş. Partnerin seni anında dinleyip cevap verecek."
            : "Gerçek zamanlı çift yönlü ses deneyimi. Kulaklık kullanman yankıyı önler."}
        </p>
      </div>

      {liveCaptions && status === "connected" && (
        <div
          style={{
            background: "var(--bg-subtle)",
            padding: "12px 16px",
            borderRadius: "var(--radius-md)",
            maxWidth: 520,
            fontSize: "0.9rem",
            color: "var(--ink)",
          }}
        >
          {liveCaptions}
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            background: "#fef2f2",
            color: "#991b1b",
            border: "1px solid #fecaca",
            padding: "10px 14px",
            borderRadius: "var(--radius-sm)",
            fontSize: "0.85rem",
            maxWidth: 500,
          }}
        >
          {errorMsg}
        </div>
      )}

      <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
        {status !== "connected" ? (
          <button
            className="btn-primary"
            onClick={connect}
            disabled={status === "connecting"}
          >
            <PhoneCall size={18} />
            {status === "connecting" ? "Bağlanıyor..." : "Canlı Görüşmeyi Başlat"}
          </button>
        ) : (
          <>
            <button
              className="btn-secondary"
              onClick={() => setMuted((m) => !m)}
            >
              {muted ? <MicOff size={18} /> : <Mic size={18} />}
              {muted ? "Mikrofon Kapalı" : "Mikrofon Açık"}
            </button>
            <button
              className="btn-primary"
              style={{ background: "#dc2626" }}
              onClick={disconnect}
            >
              <PhoneOff size={18} />
              Görüşmeyi Bitir
            </button>
          </>
        )}
      </div>
    </div>
  );
}
