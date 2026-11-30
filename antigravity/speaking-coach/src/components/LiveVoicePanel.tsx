"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Captions,
  CaptionsOff,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { EnergyMode, Scenario } from "@/lib/types";

interface LiveVoicePanelProps {
  scenario: Scenario;
  energyMode: EnergyMode;
  onTranscriptUpdate: (role: "user" | "assistant", text: string) => void;
  onMissionCompleted: (missionId: string) => void;
}

interface LiveCaptionLine {
  id: string;
  role: "user" | "assistant";
  text: string;
}

interface SilentTip {
  naturalPhraseEn: string;
  noteTr: string;
}

const VOICE_OPTIONS = [
  { id: "Aoede", label: "Aoede (Sıcak · Kadın)" },
  { id: "Puck", label: "Puck (Samimi · Erkek)" },
  { id: "Kore", label: "Kore (Net · Kadın)" },
  { id: "Charon", label: "Charon (Sakin · Erkek)" },
];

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
  onMissionCompleted,
}: LiveVoicePanelProps) {
  const [status, setStatus] = useState<"idle" | "connecting" | "connected" | "error">("idle");
  const [voiceName, setVoiceName] = useState<string>("Aoede");
  const [muted, setMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [captions, setCaptions] = useState<LiveCaptionLine[]>([]);
  const [silentTip, setSilentTip] = useState<SilentTip | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [aiSpeaking, setAiSpeaking] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletRef = useRef<AudioWorkletNode | null>(null);
  const fallbackProcRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const nextPlayTimeRef = useRef<number>(0);
  const mutedRef = useRef<boolean>(false);
  const setupDoneRef = useRef<boolean>(false);
  const retriedFallbackRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = muted;
    if (muted) setMicLevel(0);
  }, [muted]);

  useEffect(() => {
    return () => {
      disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopQueuedPlayback() {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current = [];
    if (audioCtxRef.current) {
      nextPlayTimeRef.current = audioCtxRef.current.currentTime;
    }
    setAiSpeaking(false);
  }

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

    activeSourcesRef.current.push(src);
    setAiSpeaking(true);

    src.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
      if (activeSourcesRef.current.length === 0) {
        setAiSpeaking(false);
      }
    };
  }

  function pushCaption(role: "user" | "assistant", text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    onTranscriptUpdate(role, trimmed);
    setCaptions((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        const next = [...prev];
        next[next.length - 1] = {
          ...last,
          text: `${last.text} ${trimmed}`.trim(),
        };
        return next.slice(-6);
      }
      return [...prev, { id: `${role}_${Date.now()}`, role, text: trimmed }].slice(-6);
    });
  }

  function sendPcmChunk(floatChunk: Float32Array, sampleRate: number, ws: WebSocket) {
    if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
    const downsampled = downsampleBuffer(floatChunk, sampleRate, 16000);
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
  }

  async function startMicStreaming(
    audioCtx: AudioContext,
    stream: MediaStream,
    ws: WebSocket
  ) {
    const source = audioCtx.createMediaStreamSource(stream);

    if (audioCtx.audioWorklet) {
      try {
        await audioCtx.audioWorklet.addModule("/pcm-processor.js");
        const workletNode = new AudioWorkletNode(audioCtx, "pcm-capture-processor");
        workletRef.current = workletNode;

        workletNode.port.onmessage = (event) => {
          const { pcm, rms } = event.data as { pcm: Float32Array; rms: number };
          if (!mutedRef.current) {
            setMicLevel(Math.min(1, rms * 6.5));
            sendPcmChunk(pcm, audioCtx.sampleRate, ws);
          }
        };

        source.connect(workletNode);
        workletNode.connect(audioCtx.destination);
        return;
      } catch {
        // Fallback to ScriptProcessorNode below
      }
    }

    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    fallbackProcRef.current = processor;

    processor.onaudioprocess = (e) => {
      if (mutedRef.current) return;
      const input = e.inputBuffer.getChannelData(0);
      let sum = 0;
      for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
      setMicLevel(Math.min(1, Math.sqrt(sum / input.length) * 6.5));
      sendPcmChunk(input, audioCtx.sampleRate, ws);
    };

    source.connect(processor);
    processor.connect(audioCtx.destination);
  }

  async function openLiveSocket(
    cfg: {
      apiKey: string;
      model: string;
      fallbackModel: string;
      systemInstruction: string;
      tools: unknown[];
    },
    useFallback: boolean
  ) {
    setupDoneRef.current = false;
    const chosenModel = useFallback ? cfg.fallbackModel : cfg.model;

    const stream =
      streamRef.current ||
      (await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      }));
    streamRef.current = stream;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const audioCtx = audioCtxRef.current || new AudioCtx();
    audioCtxRef.current = audioCtx;
    if (audioCtx.state === "suspended") {
      await audioCtx.resume();
    }
    nextPlayTimeRef.current = audioCtx.currentTime;

    const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      const setupPayload = {
        setup: {
          model: chosenModel,
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
          },
          systemInstruction: {
            parts: [{ text: cfg.systemInstruction }],
          },
          tools: cfg.tools,
          outputAudioTranscription: {},
          inputAudioTranscription: {},
        },
      };
      ws.send(JSON.stringify(setupPayload));
    };

    ws.onmessage = async (event) => {
      try {
        const raw =
          event.data instanceof Blob ? await event.data.text() : String(event.data);
        const msg = JSON.parse(raw);

        if (msg.setupComplete) {
          setupDoneRef.current = true;
          setStatus("connected");
          await startMicStreaming(audioCtx, stream, ws);

          ws.send(
            JSON.stringify({
              clientContent: {
                turns: [
                  {
                    role: "user",
                    parts: [
                      {
                        text: "Start the roleplay now with your short opening greeting.",
                      },
                    ],
                  },
                ],
                turnComplete: true,
              },
            })
          );
          return;
        }

        // Barge-in: user started speaking while AI was talking -> immediately clear playback queue
        if (msg.serverContent?.interrupted) {
          stopQueuedPlayback();
        }

        // Live Tool Calls (auto-check missions + silent coaching tips)
        if (msg.toolCall?.functionCalls?.length) {
          const functionResponses = msg.toolCall.functionCalls.map(
            (call: { id: string; name: string; args?: Record<string, string> }) => {
              if (call.name === "mark_mission_completed" && call.args?.missionId) {
                onMissionCompleted(call.args.missionId);
              } else if (call.name === "send_gentle_tip" && call.args?.naturalPhraseEn) {
                setSilentTip({
                  naturalPhraseEn: call.args.naturalPhraseEn,
                  noteTr: call.args.noteTr || "",
                });
              }
              return {
                id: call.id,
                name: call.name,
                response: { result: "ok" },
              };
            }
          );

          ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
        }

        const parts = msg.serverContent?.modelTurn?.parts || [];
        for (const part of parts) {
          if (
            part.inlineData?.data &&
            part.inlineData?.mimeType?.startsWith("audio/pcm")
          ) {
            playPcm24k(part.inlineData.data);
          }
        }

        if (msg.serverContent?.outputTranscription?.text) {
          pushCaption("assistant", msg.serverContent.outputTranscription.text);
        }

        if (msg.serverContent?.inputTranscription?.text) {
          pushCaption("user", msg.serverContent.inputTranscription.text);
        }
      } catch {
        // ignore non-JSON frames
      }
    };

    ws.onerror = () => {
      if (!setupDoneRef.current && !retriedFallbackRef.current) {
        retriedFallbackRef.current = true;
        ws.close();
        openLiveSocket(cfg, true).catch(() => {
          setStatus("error");
          setErrorMsg(
            "Canlı ses bağlantısı kurulamadı. Push-to-Talk modunda kesintisiz devam edebilirsin."
          );
        });
        return;
      }
      setStatus("error");
      setErrorMsg(
        "Canlı ses bağlantısı hatası. API anahtarının Gemini Live API'yi desteklediğinden emin ol."
      );
    };

    ws.onclose = (ev) => {
      if (!setupDoneRef.current && !retriedFallbackRef.current && ev.code !== 1000) {
        retriedFallbackRef.current = true;
        openLiveSocket(cfg, true).catch(() => {
          setStatus("error");
          setErrorMsg(`Canlı bağlantı kapandı (Kod ${ev.code}).`);
        });
        return;
      }
      if (ev.code !== 1000) {
        setStatus("error");
        setErrorMsg(
          `Canlı görüşme sona erdi (Kod ${ev.code}). İstersen tekrar bağlanabilir veya Push-to-Talk'a geçebilirsin.`
        );
      } else {
        setStatus("idle");
      }
      cleanupMedia();
    };
  }

  async function connect() {
    setStatus("connecting");
    setErrorMsg(null);
    setCaptions([]);
    setSilentTip(null);
    retriedFallbackRef.current = false;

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

      await openLiveSocket(cfg, false);
    } catch (err) {
      setStatus("error");
      setErrorMsg(
        err instanceof Error ? err.message : "Mikrofon izni veya bağlantı hatası."
      );
      cleanupMedia();
    }
  }

  function askRepeatSlowly() {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    stopQueuedPlayback();
    ws.send(
      JSON.stringify({
        clientContent: {
          turns: [
            {
              role: "user",
              parts: [
                {
                  text: "Sorry, could you repeat your last sentence a little more slowly, please?",
                },
              ],
            },
          ],
          turnComplete: true,
        },
      })
    );
  }

  function cleanupMedia() {
    stopQueuedPlayback();
    if (workletRef.current) {
      workletRef.current.disconnect();
      workletRef.current = null;
    }
    if (fallbackProcRef.current) {
      fallbackProcRef.current.disconnect();
      fallbackProcRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(0);
    setAiSpeaking(false);
  }

  function disconnect() {
    if (wsRef.current) {
      wsRef.current.close(1000);
      wsRef.current = null;
    }
    cleanupMedia();
    setStatus("idle");
  }

  const bars = [0.45, 0.85, 1.0, 0.78, 0.5];

  return (
    <div className="live-stage">
      {/* Live Visualizer Orb */}
      <div
        className={`live-orb ${
          status === "connected" ? (aiSpeaking ? "ai-speaking" : "connected") : ""
        }`}
      >
        <div className="voice-bars" aria-hidden="true">
          {bars.map((mult, idx) => {
            const activeScale =
              status !== "connected"
                ? 0.28
                : aiSpeaking
                ? 0.45 + ((idx % 2 === 0 ? 0.55 : 0.35))
                : Math.max(0.22, micLevel * mult * 1.4);
            return (
              <span
                key={idx}
                className="voice-bar"
                style={{
                  transform: `scaleY(${Math.min(1.25, activeScale)})`,
                }}
              />
            );
          })}
        </div>
      </div>

      <div>
        <h3 style={{ fontSize: "1.18rem", fontWeight: 700, marginBottom: 4 }}>
          {status === "idle" && "Canlı Sesli Roleplay (Gemini Live API)"}
          {status === "connecting" && "Gemini Live'a bağlanılıyor..."}
          {status === "connected" &&
            (aiSpeaking
              ? "Partnerin konuşuyor... (Sözünü kesebilirsin)"
              : muted
              ? "Mikrofon kapalı"
              : "Seni dinliyor — Doğrudan konuş")}
          {status === "error" && "Bağlantı Kurulamadı"}
        </h3>
        <p style={{ fontSize: "0.88rem", color: "var(--ink-secondary)", maxWidth: 460 }}>
          {status === "connected"
            ? "Görevleri tamamladıkça sol paneldeki liste otomatik tiklenir."
            : "Gerçek telefon görüşmesi gibi düşük gecikmeli İngilizce konuşma. Kulaklık kullanman yankıyı önler."}
        </p>
      </div>

      {/* Voice selector before connecting */}
      {status !== "connected" && (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label htmlFor="live-voice-select" style={{ fontSize: "0.82rem", color: "var(--ink-muted)" }}>
            Partner Sesi:
          </label>
          <select
            id="live-voice-select"
            className="field-input"
            style={{ width: "auto", padding: "6px 12px", fontSize: "0.84rem" }}
            value={voiceName}
            onChange={(e) => setVoiceName(e.target.value)}
            disabled={status === "connecting"}
          >
            {VOICE_OPTIONS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Silent Live Coaching Tip */}
      {silentTip && status === "connected" && (
        <div className="live-tip-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: "0.75rem", fontWeight: 700, color: "var(--sage)" }}>
              <Sparkles size={13} /> SESSİZ KOÇ İPUCU (B1)
            </span>
            <button
              onClick={() => setSilentTip(null)}
              style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}
            >
              Gizle
            </button>
          </div>
          <div style={{ fontWeight: 700, fontSize: "0.94rem", marginTop: 4 }}>
            {silentTip.naturalPhraseEn}
          </div>
          {silentTip.noteTr && (
            <div style={{ fontSize: "0.82rem", color: "var(--ink-secondary)", marginTop: 2 }}>
              {silentTip.noteTr}
            </div>
          )}
        </div>
      )}

      {/* Live Dual Captions */}
      {status === "connected" && showCaptions && captions.length > 0 && (
        <div className="live-captions-box">
          {captions.map((line) => (
            <div key={line.id} className={`live-caption-line ${line.role}`}>
              <strong>{line.role === "user" ? "Sen:" : "Partner:"}</strong> {line.text}
            </div>
          ))}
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
            fontSize: "0.84rem",
            maxWidth: 500,
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Action Controls */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 4 }}>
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
              {muted ? <MicOff size={16} /> : <Mic size={16} />}
              {muted ? "Mikrofon Kapalı" : "Mikrofon Açık"}
            </button>

            <button
              className="btn-secondary"
              onClick={askRepeatSlowly}
              title="Partnerin son cümlesini daha yavaş tekrar eder"
            >
              <RotateCcw size={16} />
              Yavaşça Tekrar Et
            </button>

            <button
              className="btn-secondary"
              onClick={() => setShowCaptions((s) => !s)}
            >
              {showCaptions ? <Captions size={16} /> : <CaptionsOff size={16} />}
              {showCaptions ? "Altyazı Açık" : "Altyazı Gizli"}
            </button>

            <button
              className="btn-primary"
              style={{ background: "#dc2626" }}
              onClick={disconnect}
            >
              <PhoneOff size={16} />
              Görüşmeyi Bitir
            </button>
          </>
        )}
      </div>
    </div>
  );
}
