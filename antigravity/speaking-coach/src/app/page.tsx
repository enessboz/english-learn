"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Brain, Flame, KeyRound, Mic, Settings } from "lucide-react";
import {
  AppStatePayload,
  EnergyMode,
  Scenario,
  SessionRecapData,
  VoiceMode,
} from "@/lib/types";
import { Dashboard } from "@/components/Dashboard";
import { SpeakingRoom } from "@/components/SpeakingRoom";
import { SessionRecap } from "@/components/SessionRecap";
import { MemoryView } from "@/components/MemoryView";
import { SetupModal } from "@/components/SetupModal";

type ActiveView = "dashboard" | "room" | "recap" | "memory";

export default function HomePage() {
  const [state, setState] = useState<AppStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ActiveView>("dashboard");
  const [showSetup, setShowSetup] = useState(false);

  const [activeScenario, setActiveScenario] = useState<Scenario | null>(null);
  const [activeEnergy, setActiveEnergy] = useState<EnergyMode>("standard");
  const [activeVoice, setActiveVoice] = useState<VoiceMode>("ptt");
  const [lastRecap, setLastRecap] = useState<SessionRecapData | null>(null);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as AppStatePayload;
        setState(data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  function handleStartSession(
    scenario: Scenario,
    energyMode: EnergyMode,
    voiceMode: VoiceMode
  ) {
    setActiveScenario(scenario);
    setActiveEnergy(energyMode);
    setActiveVoice(voiceMode);
    setView("room");
  }

  async function handleSessionFinished(recap: SessionRecapData) {
    setLastRecap(recap);
    await loadState();
    setView("recap");
  }

  async function handleToggleMistake(id: string) {
    const res = await fetch("/api/mistakes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      await loadState();
    }
  }

  if (loading || !state) {
    return (
      <main className="app-shell">
        <div style={{ padding: "80px 0", textAlign: "center", color: "var(--ink-muted)" }}>
          Speaking Coach hazırlanıyor...
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Mic size={20} />
          </div>
          <div>
            <div className="brand-title">Speaking Coach</div>
            <div className="brand-sub">
              {state.profile.currentLevel} → {state.profile.targetLevel} · Gemini AI
            </div>
          </div>
        </div>

        {view !== "room" && (
          <nav className="nav-tabs" aria-label="Ana menü">
            <button
              className={`nav-tab ${view === "dashboard" || view === "recap" ? "active" : ""}`}
              onClick={() => setView("dashboard")}
            >
              <Mic size={15} /> Bugünün Pratiği
            </button>
            <button
              className={`nav-tab ${view === "memory" ? "active" : ""}`}
              onClick={() => setView("memory")}
            >
              <Brain size={15} /> Hafıza & Gelişim
            </button>
          </nav>
        )}

        <div className="topbar-right">
          <div
            className={`streak-chip ${state.todayCompleted ? "done" : ""}`}
            title="Günlük konuşma serin"
          >
            <Flame size={15} />
            {state.streak.currentStreak} gün
          </div>

          <button
            className={`icon-btn ${!state.hasApiKey ? "warn" : ""}`}
            onClick={() => setShowSetup(true)}
          >
            {state.hasApiKey ? <Settings size={15} /> : <KeyRound size={15} />}
            {state.hasApiKey ? "Ayarlar" : "Gemini Bağla"}
          </button>
        </div>
      </header>

      {!state.hasApiKey && view !== "room" && (
        <div className="setup-banner">
          <div className="setup-banner-text">
            <strong>Son 1 adım:</strong> Uygulamanın Gemini ile konuşması için Google AI
            Studio&apos;dan ücretsiz alacağın API anahtarını bağlaman yeterli.
          </div>
          <button className="btn-primary" style={{ padding: "9px 16px", fontSize: "0.85rem" }} onClick={() => setShowSetup(true)}>
            Anahtarı Bağla
          </button>
        </div>
      )}

      {view === "dashboard" && (
        <Dashboard
          state={state}
          onStartSession={handleStartSession}
          onOpenSetup={() => setShowSetup(true)}
        />
      )}

      {view === "room" && activeScenario && (
        <SpeakingRoom
          scenario={activeScenario}
          energyMode={activeEnergy}
          initialVoiceMode={activeVoice}
          speechRate={state.profile.speechRate}
          onExit={() => setView("dashboard")}
          onFinished={handleSessionFinished}
        />
      )}

      {view === "recap" && lastRecap && (
        <SessionRecap
          recap={lastRecap}
          onBackHome={() => setView("dashboard")}
          onOpenMemory={() => setView("memory")}
        />
      )}

      {view === "memory" && (
        <MemoryView state={state} onToggleMistake={handleToggleMistake} />
      )}

      {showSetup && (
        <SetupModal
          hasApiKey={state.hasApiKey}
          profile={state.profile}
          onClose={() => setShowSetup(false)}
          onSaved={loadState}
        />
      )}
    </main>
  );
}
