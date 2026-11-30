"use client";

import React from "react";
import { BookOpen, CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { AppStatePayload } from "@/lib/types";

interface MemoryViewProps {
  state: AppStatePayload;
  onToggleMistake: (id: string) => void;
}

export function MemoryView({ state, onToggleMistake }: MemoryViewProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <h1 className="hero-heading" style={{ fontSize: "1.8rem", marginBottom: 4 }}>
          Hafıza & Gelişim Günlüğü
        </h1>
        <p style={{ color: "var(--ink-secondary)", fontSize: "0.92rem" }}>
          Gemini koçun her yeni oturumda buradaki özetleri, tekrarlayan hatalarını ve kalıplarını
          hatırlayarak dersi kişiselleştirir.
        </p>
      </div>

      <div className="recap-stats">
        <div className="stat-box">
          <div className="stat-val">{state.streak.totalSessions}</div>
          <div className="stat-label">Toplam Oturum</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{state.streak.totalMinutesSpoken} dk</div>
          <div className="stat-label">Toplam Konuşma</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{state.chunks.length}</div>
          <div className="stat-label">Aktif Konuşma Kalıbı</div>
        </div>
      </div>

      <div className="memory-grid">
        {/* Session History */}
        <div className="panel-card">
          <div className="section-label">
            <Clock size={14} color="var(--accent)" /> Gün Gün Oturum Hafızası
          </div>

          {state.memoryLog.length === 0 ? (
            <p style={{ fontSize: "0.9rem", color: "var(--ink-muted)" }}>
              Henüz tamamlanmış bir oturum yok. İlk 5 dakikalık konuşmanı bitirdiğinde buraya
              otomatik olarak eklenecek.
            </p>
          ) : (
            state.memoryLog.map((entry) => (
              <div key={entry.id} className="list-item">
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", color: "var(--ink-muted)" }}>
                  <span>{entry.date}</span>
                  <span>
                    {entry.durationMinutes} dk · Görev {entry.missionsCompleted}/{entry.missionsTotal}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                  {entry.scenarioTitle}
                </div>
                <div style={{ fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                  {entry.summaryTr}
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--accent)", fontWeight: 600 }}>
                  Sonraki odak: {entry.nextFocusTr}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Mistakes & Chunks */}
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div className="panel-card">
            <div className="section-label">
              <AlertCircle size={14} color="var(--accent)" /> Tekrarlayan Hatalar
            </div>

            {state.mistakes.length === 0 ? (
              <p style={{ fontSize: "0.88rem", color: "var(--ink-muted)" }}>
                Konuşma oturumlarında yakalanan önemli hata kalıpları burada birikir.
              </p>
            ) : (
              state.mistakes.map((m) => (
                <div
                  key={m.id}
                  className="list-item"
                  style={{ opacity: m.resolved ? 0.55 : 1 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ fontSize: "0.88rem" }}>
                      {m.pattern} ({m.count}x)
                    </strong>
                    <button
                      onClick={() => onToggleMistake(m.id)}
                      style={{
                        fontSize: "0.76rem",
                        color: m.resolved ? "var(--sage)" : "var(--ink-muted)",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <CheckCircle2 size={14} />
                      {m.resolved ? "Çözüldü" : "Çözüldü işaretle"}
                    </button>
                  </div>
                  <div style={{ fontSize: "0.83rem", textDecoration: "line-through", color: "var(--ink-muted)" }}>
                    {m.wrongExample}
                  </div>
                  <div style={{ fontSize: "0.88rem", fontWeight: 600, color: "var(--sage)" }}>
                    {m.naturalExample}
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--ink-secondary)" }}>
                    {m.explanationTr}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="panel-card">
            <div className="section-label">
              <BookOpen size={14} color="var(--sage)" /> Konuşma Kalıpları (SRS)
            </div>
            {state.chunks.map((ch) => (
              <div key={ch.id} className="list-item">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: "0.92rem" }}>{ch.phrase}</strong>
                  <span className="level-tag">{ch.level}</span>
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--ink-secondary)" }}>
                  {ch.meaningTr}
                </div>
                <div style={{ fontSize: "0.8rem", color: "var(--ink-muted)", fontStyle: "italic" }}>
                  &ldquo;{ch.exampleEn}&rdquo;
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
