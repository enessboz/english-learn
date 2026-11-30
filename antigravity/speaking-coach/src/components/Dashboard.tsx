"use client";

import React, { useState } from "react";
import {
  Brain,
  Flame,
  Mic,
  Play,
  Plus,
  Radio,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  AppStatePayload,
  EnergyMode,
  ENERGY_MODES,
  Scenario,
  ScenarioCategory,
  VoiceMode,
} from "@/lib/types";
import { SCENARIOS } from "@/lib/scenarios";

interface DashboardProps {
  state: AppStatePayload;
  onStartSession: (
    scenario: Scenario,
    energyMode: EnergyMode,
    voiceMode: VoiceMode
  ) => void;
  onOpenSetup: () => void;
}

const CATEGORY_LABELS: Record<"all" | ScenarioCategory, string> = {
  all: "Tümü",
  daily: "Günlük Hayat",
  business: "İş İngilizcesi",
  travel: "Seyahat",
  custom: "Özel",
};

export function Dashboard({
  state,
  onStartSession,
  onOpenSetup,
}: DashboardProps) {
  const [energyMode, setEnergyMode] = useState<EnergyMode>("standard");
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("ptt");
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    state.recommendedScenarioId
  );
  const [categoryFilter, setCategoryFilter] = useState<"all" | ScenarioCategory>("all");

  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

  const selectedScenario =
    SCENARIOS.find((s) => s.id === selectedScenarioId) || SCENARIOS[0];

  const filteredScenarios =
    categoryFilter === "all"
      ? SCENARIOS
      : SCENARIOS.filter((s) => s.category === categoryFilter);

  const lastMemory = state.memoryLog[0];
  const topMistake = state.mistakes.find((m) => !m.resolved);

  function handleLaunch(scenario: Scenario) {
    if (!state.hasApiKey) {
      onOpenSetup();
      return;
    }
    onStartSession(scenario, energyMode, voiceMode);
  }

  async function handleCreateCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!state.hasApiKey) {
      setShowCustomModal(false);
      onOpenSetup();
      return;
    }
    setCreatingCustom(true);
    setCustomError(null);
    try {
      const res = await fetch("/api/scenarios/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptTr: customPrompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Senaryo oluşturulamadı.");
      setShowCustomModal(false);
      setCustomPrompt("");
      onStartSession(data.scenario as Scenario, energyMode, voiceMode);
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setCreatingCustom(false);
    }
  }

  return (
    <div>
      {/* Hero: Zero-Friction Daily Mission + Coach Memory */}
      <div className="hero-grid">
        <div className="hero-card">
          <div className="eyebrow">
            {state.todayCompleted ? "BUGÜNÜN GÖREVİ TAMAMLANDI · EKSTRA PRATİK" : "BUGÜNÜN KONUŞMA GÖREVİ"}
          </div>
          <h1 className="hero-heading">{selectedScenario.titleTr}</h1>
          <p className="hero-desc">{selectedScenario.settingTr}</p>

          <div className="energy-selector">
            {(Object.keys(ENERGY_MODES) as EnergyMode[]).map((key) => {
              const cfg = ENERGY_MODES[key];
              const isSelected = energyMode === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={`energy-option ${isSelected ? "selected" : ""}`}
                  onClick={() => setEnergyMode(key)}
                >
                  <div className="energy-title">{cfg.labelTr}</div>
                  <div className="energy-sub">{cfg.descriptionTr}</div>
                </button>
              );
            })}
          </div>

          <div className="hero-actions">
            <button
              className="btn-primary"
              onClick={() => handleLaunch(selectedScenario)}
            >
              <Play size={17} fill="currentColor" />
              Konuşmaya Başla
            </button>

            <div className="voice-toggle-inline">
              <button
                type="button"
                className={`voice-toggle-btn ${voiceMode === "ptt" ? "active" : ""}`}
                onClick={() => setVoiceMode("ptt")}
              >
                <Mic size={13} style={{ display: "inline", marginRight: 4 }} />
                Push-to-Talk
              </button>
              <button
                type="button"
                className={`voice-toggle-btn ${voiceMode === "live" ? "active" : ""}`}
                onClick={() => setVoiceMode("live")}
              >
                <Radio size={13} style={{ display: "inline", marginRight: 4 }} />
                Canlı Ses (Live)
              </button>
            </div>
          </div>
        </div>

        {/* Coach Memory Brief */}
        <aside className="memory-brief">
          <div className="brief-block">
            <div className="section-label">
              <Brain size={14} color="var(--accent)" /> Koçun Hafızası
            </div>
            {lastMemory ? (
              <div className="brief-note">
                <strong>Son oturum ({lastMemory.date}):</strong> {lastMemory.summaryTr}
                <div style={{ marginTop: 6, color: "var(--accent)", fontWeight: 600 }}>
                  Bugünkü odak: {lastMemory.nextFocusTr}
                </div>
              </div>
            ) : (
              <div className="brief-note">
                İlk konuşma oturumuna hazırsın! Seviyen{" "}
                <strong>{state.profile.currentLevel}</strong> (EF SET Speaking{" "}
                {state.profile.efSetSpeakingScore}). Bugünden itibaren her oturumu hatırlayıp
                seni adım adım <strong>{state.profile.targetLevel}</strong> seviyesine taşıyacağım.
              </div>
            )}
          </div>

          <div className="brief-block">
            <div className="section-label">Bugün Kullanmayı Dene</div>
            <div className="chunk-pills">
              {state.dueChunks.map((ch) => (
                <span key={ch.id} className="chunk-pill" title={ch.meaningTr}>
                  {ch.phrase}
                </span>
              ))}
            </div>
          </div>

          {topMistake && (
            <div className="brief-block">
              <div className="section-label">Dikkat Edilecek 1 Nokta</div>
              <div style={{ fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                <strong>{topMistake.pattern}:</strong>{" "}
                <span style={{ color: "var(--sage)", fontWeight: 600 }}>
                  {topMistake.naturalExample}
                </span>
              </div>
            </div>
          )}

          <div className="stat-row">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Flame size={15} color="var(--accent)" />
              En iyi seri: {state.streak.longestStreak} gün
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <ShieldCheck size={15} color="var(--sage)" />
              Koruma hakkı: {state.streak.freezesAvailable}
            </span>
          </div>
        </aside>
      </div>

      {/* Roleplay Scenario Library */}
      <div className="section-header">
        <div>
          <h2 className="section-title">Roleplay (RP) Senaryoları</h2>
          <p style={{ fontSize: "0.88rem", color: "var(--ink-secondary)" }}>
            Bir senaryo seç veya kendi gerçek hayat durumunu oluştur.
          </p>
        </div>

        <div className="filter-row">
          {(["all", "daily", "business", "travel"] as const).map((cat) => (
            <button
              key={cat}
              className={`filter-chip ${categoryFilter === cat ? "active" : ""}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
          <button
            className="btn-secondary"
            style={{ padding: "7px 14px", fontSize: "0.84rem" }}
            onClick={() => setShowCustomModal(true)}
          >
            <Plus size={15} /> Özel RP Oluştur
          </button>
        </div>
      </div>

      <div className="scenario-grid">
        {filteredScenarios.map((sc) => {
          const isSelected = sc.id === selectedScenario.id;
          return (
            <button
              key={sc.id}
              type="button"
              className={`scenario-card ${isSelected ? "selected" : ""}`}
              onClick={() => setSelectedScenarioId(sc.id)}
            >
              <div className="scenario-meta">
                <span className={`level-tag ${sc.level === "B1" ? "b1" : ""}`}>
                  {sc.level}
                </span>
                <span style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
                  {CATEGORY_LABELS[sc.category]}
                </span>
              </div>
              <div className="scenario-title">{sc.titleTr}</div>
              <div className="scenario-desc">{sc.settingTr}</div>
              <div style={{ fontSize: "0.78rem", color: "var(--accent)", fontWeight: 600 }}>
                {isSelected ? "✓ Seçili — Yukarıdan Başlat" : "Seç"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom Scenario Modal */}
      {showCustomModal && (
        <div className="modal-backdrop" onClick={() => setShowCustomModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Sparkles size={19} color="var(--accent)" />
                <h3 style={{ fontSize: "1.1rem", fontWeight: 700 }}>
                  Özel Roleplay Senaryosu Oluştur
                </h3>
              </div>
              <button className="icon-btn" onClick={() => setShowCustomModal(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateCustom} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label className="field-label" htmlFor="custom-rp-prompt">
                  Hangi durumu İngilizce prova etmek istiyorsun?
                </label>
                <textarea
                  id="custom-rp-prompt"
                  className="field-input"
                  rows={3}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Örn: Yarın yabancı bir müşteriyle ürün gecikmesini konuşacağım, profesyonel ve sakin şekilde anlatmak istiyorum..."
                  required
                />
              </div>

              {customError && (
                <div style={{ fontSize: "0.84rem", color: "#b91c1c" }}>{customError}</div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowCustomModal(false)}
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={creatingCustom || customPrompt.trim().length < 5}
                >
                  {creatingCustom ? "Hazırlanıyor..." : "Senaryoyu Kur & Başla"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
