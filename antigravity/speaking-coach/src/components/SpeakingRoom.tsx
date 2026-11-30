"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  HelpCircle,
  Mic,
  Radio,
  Send,
  Square,
  Volume2,
  Flag,
  Languages,
} from "lucide-react";
import {
  ChatMessage,
  EnergyMode,
  ENERGY_MODES,
  Scenario,
  SessionRecapData,
  VoiceMode,
} from "@/lib/types";
import { LiveVoicePanel } from "./LiveVoicePanel";

interface SpeakingRoomProps {
  scenario: Scenario;
  energyMode: EnergyMode;
  initialVoiceMode: VoiceMode;
  speechRate: number;
  onExit: () => void;
  onFinished: (recap: SessionRecapData) => void;
}

export function SpeakingRoom({
  scenario,
  energyMode,
  initialVoiceMode,
  speechRate,
  onExit,
  onFinished,
}: SpeakingRoomProps) {
  const modeCfg = ENERGY_MODES[energyMode];
  const [voiceMode, setVoiceMode] = useState<VoiceMode>(initialVoiceMode);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "opening",
      role: "assistant",
      text: scenario.openingLineEn,
      translationTr: scenario.openingLineTr,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [completedMissions, setCompletedMissions] = useState<string[]>([]);
  const [showTrIds, setShowTrIds] = useState<Record<string, boolean>>({});
  const [textInput, setTextInput] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [hints, setHints] = useState<
    Array<{ phraseEn: string; meaningTr: string; tipTr: string }>
  >([]);
  const [loadingHint, setLoadingHint] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, hints]);

  useEffect(() => {
    if (voiceMode === "ptt") {
      speakEnglish(scenario.openingLineEn);
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function speakEnglish(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = speechRate || 0.95;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.startsWith("en-US") && v.name.includes("Samantha")) ||
      voices.find((v) => v.lang.startsWith("en-US")) ||
      voices.find((v) => v.lang.startsWith("en"));
    if (preferred) utter.voice = preferred;
    window.speechSynthesis.speak(utter);
  }

  async function submitTurn(payload: {
    userText?: string;
    audioBase64?: string;
    audioMimeType?: string;
  }) {
    setIsSending(true);
    setErrorMsg(null);
    setHints([]);

    try {
      const res = await fetch("/api/chat/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario,
          energyMode,
          history: messages,
          completedMissionIds: completedMissions,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Yanıt alınamadı.");
      }

      const now = new Date().toISOString();
      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        role: "user",
        text: data.userTranscript || payload.userText || "(Sesli yanıt)",
        correction: data.correction,
        timestamp: now,
      };

      const aiMsg: ChatMessage = {
        id: `a_${Date.now() + 1}`,
        role: "assistant",
        text: data.assistantReplyEn,
        translationTr: data.assistantReplyTr,
        timestamp: now,
      };

      setMessages((prev) => [...prev, userMsg, aiMsg]);

      if (Array.isArray(data.newlyCompletedMissionIds) && data.newlyCompletedMissionIds.length > 0) {
        setCompletedMissions((prev) =>
          Array.from(new Set([...prev, ...data.newlyCompletedMissionIds]))
        );
      }

      speakEnglish(data.assistantReplyEn);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setIsSending(false);
    }
  }

  async function toggleRecording() {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    setErrorMsg(null);
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";

      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 400) return;

        const reader = new FileReader();
        reader.onloadend = () => {
          const result = String(reader.result || "");
          const base64 = result.split(",")[1];
          if (base64) {
            submitTurn({
              audioBase64: base64,
              audioMimeType: mimeType.split(";")[0],
            });
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setErrorMsg("Mikrofon izni alınamadı. Tarayıcı ayarlarından mikrofona izin ver.");
    }
  }

  function handleSendText(e: React.FormEvent) {
    e.preventDefault();
    if (!textInput.trim() || isSending) return;
    const val = textInput.trim();
    setTextInput("");
    submitTurn({ userText: val });
  }

  async function handleRequestHint() {
    setLoadingHint(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/chat/hint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario,
          history: messages,
          completedMissionIds: completedMissions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "İpucu alınamadı.");
      setHints(data.hints || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "İpucu hatası.");
    } finally {
      setLoadingHint(false);
    }
  }

  function handleLiveTranscript(role: "user" | "assistant", text: string) {
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && last.id.startsWith("live_")) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: (last.text + " " + text).trim(),
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `live_${role}_${Date.now()}`,
          role,
          text,
          timestamp: new Date().toISOString(),
        },
      ];
    });
  }

  async function handleFinishSession() {
    setIsFinishing(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/session/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario,
          energyMode,
          durationMinutes: Math.max(1, Math.round(elapsedSec / 60)),
          messages,
          completedMissionIds: completedMissions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Oturum kaydedilemedi.");
      onFinished(data as SessionRecapData);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Kaydetme hatası.");
      setIsFinishing(false);
    }
  }

  const userTurnsCount = messages.filter((m) => m.role === "user").length;
  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className="room-layout">
      {/* Sidebar: Mission Checklist & Target Chunks */}
      <aside className="room-sidebar">
        <button
          className="btn-secondary"
          style={{ alignSelf: "flex-start", padding: "7px 14px", fontSize: "0.82rem" }}
          onClick={onExit}
        >
          <ArrowLeft size={15} /> Geri Dön
        </button>

        <div>
          <span className={`level-tag ${scenario.level === "B1" ? "b1" : ""}`}>
            {scenario.level} · {modeCfg.labelTr}
          </span>
          <h2 style={{ fontSize: "1.12rem", fontWeight: 700, marginTop: 8, lineHeight: 1.3 }}>
            {scenario.titleTr}
          </h2>
          <p style={{ fontSize: "0.84rem", color: "var(--ink-secondary)", marginTop: 6 }}>
            {scenario.settingTr}
          </p>
        </div>

        <div>
          <div className="section-label" style={{ marginBottom: 10 }}>
            Görev Listesi ({completedMissions.length}/{scenario.missions.length})
          </div>
          <div className="mission-list">
            {scenario.missions.map((m) => {
              const done = completedMissions.includes(m.id);
              return (
                <div key={m.id} className={`mission-item ${done ? "done" : ""}`}>
                  {done ? (
                    <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                  ) : (
                    <Circle size={17} style={{ flexShrink: 0, marginTop: 2, opacity: 0.45 }} />
                  )}
                  <span>{m.textTr}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <div className="section-label" style={{ marginBottom: 8 }}>
            Kullanmayı Dene (Kalıplar)
          </div>
          <div className="chunk-pills">
            {scenario.targetChunks.map((ch, idx) => (
              <span key={idx} className="chunk-pill">
                {ch}
              </span>
            ))}
          </div>
        </div>

        <div className="stat-row">
          <span>Süre: {mins}:{secs}</span>
          <span>Tur: {userTurnsCount}/{modeCfg.targetTurns}</span>
        </div>

        <button
          className="btn-sage"
          onClick={handleFinishSession}
          disabled={isFinishing}
          style={{ width: "100%" }}
        >
          <Flag size={16} />
          {isFinishing ? "Hafızaya Kaydediliyor..." : "Oturumu Bitir & Kaydet"}
        </button>
      </aside>

      {/* Main Speaking Area */}
      <section className="room-main">
        <div className="room-header">
          <div>
            <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{scenario.aiRole}</div>
            <div style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>
              Rolün: {scenario.userRole}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div className="voice-toggle-inline">
              <button
                className={`voice-toggle-btn ${voiceMode === "ptt" ? "active" : ""}`}
                onClick={() => setVoiceMode("ptt")}
              >
                <Mic size={13} style={{ display: "inline", marginRight: 5 }} />
                Push-to-Talk + Düzeltme
              </button>
              <button
                className={`voice-toggle-btn ${voiceMode === "live" ? "active" : ""}`}
                onClick={() => setVoiceMode("live")}
              >
                <Radio size={13} style={{ display: "inline", marginRight: 5 }} />
                Canlı Ses (Live)
              </button>
            </div>

            <button
              className="icon-btn"
              onClick={handleRequestHint}
              disabled={loadingHint}
              title="Tıkandığında söyleyebileceğin 2 cümle önerir"
            >
              <HelpCircle size={15} />
              {loadingHint ? "Düşünüyor..." : "Takıldım · İpucu"}
            </button>
          </div>
        </div>

        {hints.length > 0 && (
          <div className="hint-drawer" style={{ marginTop: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: "0.84rem", color: "#92400e" }}>
                Şimdi şunlardan birini söyleyebilirsin:
              </strong>
              <button
                style={{ fontSize: "0.78rem", color: "#92400e", textDecoration: "underline" }}
                onClick={() => setHints([])}
              >
                Kapat
              </button>
            </div>
            {hints.map((h, i) => (
              <div key={i} className="hint-option">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong style={{ fontSize: "0.92rem" }}>{h.phraseEn}</strong>
                  <button
                    onClick={() => speakEnglish(h.phraseEn)}
                    style={{ color: "var(--accent)", fontSize: "0.8rem" }}
                    title="Telaffuzu dinle"
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
                <div style={{ fontSize: "0.8rem", color: "var(--ink-secondary)", marginTop: 2 }}>
                  {h.meaningTr}
                </div>
              </div>
            ))}
          </div>
        )}

        {voiceMode === "live" ? (
          <LiveVoicePanel
            scenario={scenario}
            energyMode={energyMode}
            onTranscriptUpdate={handleLiveTranscript}
            onMissionCompleted={(missionId) =>
              setCompletedMissions((prev) =>
                prev.includes(missionId) ? prev : [...prev, missionId]
              )
            }
          />
        ) : (
          <>
            <div className="chat-scroll">
              {messages.map((msg) => (
                <div key={msg.id} className={`msg-row ${msg.role}`}>
                  <div className="msg-bubble">{msg.text}</div>

                  {msg.role === "assistant" && (
                    <div className="msg-actions">
                      <button
                        onClick={() => speakEnglish(msg.text)}
                        style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                      >
                        <Volume2 size={14} /> Tekrar Dinle
                      </button>
                      {msg.translationTr && (
                        <button
                          onClick={() =>
                            setShowTrIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                          }
                          style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                        >
                          <Languages size={14} />{" "}
                          {showTrIds[msg.id] ? "Türkçeyi Gizle" : "Türkçesi"}
                        </button>
                      )}
                    </div>
                  )}

                  {msg.role === "assistant" && msg.translationTr && showTrIds[msg.id] && (
                    <div className="msg-tr">{msg.translationTr}</div>
                  )}

                  {msg.role === "user" && msg.correction && (
                    <div
                      className={`correction-card ${
                        msg.correction.hasMistake ? "" : "praise"
                      }`}
                    >
                      {msg.correction.hasMistake ? (
                        <>
                          <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--accent)" }}>
                            MİKRO DÜZELTME {msg.correction.patternTag ? `· ${msg.correction.patternTag}` : ""}
                          </div>
                          <div className="correction-natural">
                            {msg.correction.naturalVersion}
                          </div>
                          <div style={{ color: "var(--ink-secondary)" }}>
                            {msg.correction.explanationTr}
                          </div>
                        </>
                      ) : (
                        <div>✓ {msg.correction.explanationTr || "Doğal ve akıcı bir cümle!"}</div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {isSending && (
                <div className="msg-row assistant">
                  <div className="msg-bubble" style={{ opacity: 0.7 }}>
                    Dinliyor ve yanıt hazırlıyor...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {errorMsg && (
              <div
                style={{
                  margin: "0 22px 10px",
                  padding: "10px 14px",
                  borderRadius: "var(--radius-sm)",
                  background: "#fef2f2",
                  color: "#991b1b",
                  fontSize: "0.84rem",
                }}
              >
                {errorMsg}
              </div>
            )}

            <div className="controls-dock">
              <div className="ptt-row">
                <button
                  type="button"
                  className={`mic-btn ${isRecording ? "recording" : ""}`}
                  onClick={toggleRecording}
                  disabled={isSending}
                >
                  {isRecording ? (
                    <>
                      <Square size={17} /> Kaydı Bitir & Gönder
                    </>
                  ) : (
                    <>
                      <Mic size={18} /> Konuşmaya Başla
                    </>
                  )}
                </button>

                <form onSubmit={handleSendText} className="text-fallback">
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Veya İngilizce yazarak cevap ver..."
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    disabled={isSending || isRecording}
                  />
                  <button
                    type="submit"
                    className="icon-btn"
                    disabled={!textInput.trim() || isSending}
                    aria-label="Gönder"
                  >
                    <Send size={16} />
                  </button>
                </form>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
