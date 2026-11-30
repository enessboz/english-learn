"use client";

import React from "react";
import { Award, CheckCircle2, Flame, ArrowRight, Sparkles } from "lucide-react";
import { SessionRecapData } from "@/lib/types";

interface SessionRecapProps {
  recap: SessionRecapData;
  onBackHome: () => void;
  onOpenMemory: () => void;
}

export function SessionRecap({
  recap,
  onBackHome,
  onOpenMemory,
}: SessionRecapProps) {
  return (
    <div className="recap-card">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div className="eyebrow" style={{ color: "var(--sage)" }}>
            OTURUM TAMAMLANDI & HAFIZAYA KAYDEDİLDİ
          </div>
          <h1 className="hero-heading" style={{ fontSize: "1.75rem", marginBottom: 4 }}>
            Harika iş çıkardın!
          </h1>
          <p style={{ color: "var(--ink-secondary)", fontSize: "0.92rem" }}>
            {recap.scenarioTitleTr}
          </p>
        </div>
        <div className="streak-chip done" style={{ padding: "10px 16px", fontSize: "0.95rem" }}>
          <Flame size={18} />
          {recap.updatedStreak.currentStreak} Günlük Seri
        </div>
      </div>

      <div className="recap-stats">
        <div className="stat-box">
          <div className="stat-val">{recap.turnsCount}</div>
          <div className="stat-label">Konuşma Turu</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">
            {recap.missionsCompleted}/{recap.missionsTotal}
          </div>
          <div className="stat-label">Tamamlanan Görev</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{recap.durationMinutes} dk</div>
          <div className="stat-label">Aktif Pratik</div>
        </div>
      </div>

      <div className="brief-note" style={{ fontSize: "0.95rem", color: "var(--ink)" }}>
        <strong>Koçun Bugünkü Özeti (Yarın Hatırlanacak):</strong>
        <p style={{ marginTop: 6 }}>{recap.summaryTr}</p>
      </div>

      {recap.strengthsTr.length > 0 && (
        <div>
          <div className="section-label" style={{ marginBottom: 10 }}>
            <Award size={15} color="var(--sage)" /> Bugün İyi Yaptıkların
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {recap.strengthsTr.map((item, idx) => (
              <div
                key={idx}
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "flex-start",
                  fontSize: "0.92rem",
                }}
              >
                <CheckCircle2 size={17} color="var(--sage)" style={{ flexShrink: 0, marginTop: 3 }} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div
        style={{
          background: "var(--accent-soft)",
          padding: "14px 16px",
          borderRadius: "var(--radius-md)",
        }}
      >
        <div className="section-label" style={{ color: "var(--accent)", marginBottom: 4 }}>
          <Sparkles size={14} /> Yarının Tek Odağı
        </div>
        <div style={{ fontSize: "0.93rem", fontWeight: 500 }}>{recap.nextFocusTr}</div>
      </div>

      {recap.newChunks.length > 0 && (
        <div>
          <div className="section-label" style={{ marginBottom: 10 }}>
            Hafızana Eklenen B1 Konuşma Kalıpları
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {recap.newChunks.map((ch, idx) => (
              <div key={idx} className="list-item">
                <div style={{ fontWeight: 700, color: "var(--ink)" }}>{ch.phrase}</div>
                <div style={{ fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                  {ch.meaningTr} — <em>&ldquo;{ch.exampleEn}&rdquo;</em>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12, paddingTop: 6 }}>
        <button className="btn-secondary" onClick={onOpenMemory}>
          Hafıza & Gelişimi İncele
        </button>
        <button className="btn-primary" onClick={onBackHome}>
          Ana Ekrana Dön <ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
}
