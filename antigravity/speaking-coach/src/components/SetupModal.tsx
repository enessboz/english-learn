"use client";

import React, { useState } from "react";
import { KeyRound, X, ExternalLink, CheckCircle2 } from "lucide-react";
import { LearnerProfile } from "@/lib/types";

interface SetupModalProps {
  hasApiKey: boolean;
  profile: LearnerProfile;
  onClose: () => void;
  onSaved: () => void;
}

export function SetupModal({
  hasApiKey,
  profile,
  onClose,
  onSaved,
}: SetupModalProps) {
  const [apiKey, setApiKey] = useState("");
  const [speechRate, setSpeechRate] = useState(profile.speechRate || 0.95);
  const [workContext, setWorkContext] = useState(profile.workContext || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: apiKey.trim() || undefined,
          profile: {
            speechRate,
            workContext: workContext.trim(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Kaydedilemedi.");
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <KeyRound size={20} color="var(--accent)" />
            <h2 style={{ fontSize: "1.15rem", fontWeight: 700 }}>
              Gemini Bağlantısı & Koç Ayarları
            </h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <label className="field-label" htmlFor="gemini-api-key">
              Google AI Studio — Gemini API Anahtarı{" "}
              {hasApiKey && (
                <span style={{ color: "var(--sage)", fontWeight: 600, marginLeft: 6 }}>
                  <CheckCircle2 size={13} style={{ display: "inline", verticalAlign: "-2px" }} />{" "}
                  Bağlı
                </span>
              )}
            </label>
            <input
              id="gemini-api-key"
              type="password"
              className="field-input"
              placeholder={
                hasApiKey
                  ? "Değiştirmek istemiyorsan boş bırakabilirsin"
                  : "AIzaSy... anahtarını buraya yapıştır"
              }
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <p style={{ fontSize: "0.78rem", color: "var(--ink-muted)", marginTop: 6 }}>
              Anahtar sadece bilgisayarındaki <code>.env.local</code> dosyasına kaydedilir, GitHub&apos;a
              gönderilmez.{" "}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                style={{ color: "var(--accent)", fontWeight: 600, textDecoration: "underline" }}
              >
                Google AI Studio&apos;dan ücretsiz al <ExternalLink size={11} style={{ display: "inline" }} />
              </a>
            </p>
          </div>

          <div>
            <label className="field-label" htmlFor="speech-rate">
              AI Konuşma Hızı (Push-to-Talk Modu)
            </label>
            <select
              id="speech-rate"
              className="field-input"
              value={speechRate}
              onChange={(e) => setSpeechRate(Number(e.target.value))}
            >
              <option value={0.82}>0.82x — Yavaş ve Çok Net (A2)</option>
              <option value={0.95}>0.95x — Dengeli Doğal Tempo (A2 → B1)</option>
              <option value={1.05}>1.05x — Gerçek Hayat Hızı (B1)</option>
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="work-context">
              İş / Günlük Konuşma Bağlamın (Koç buna göre örnekler verir)
            </label>
            <textarea
              id="work-context"
              className="field-input"
              rows={2}
              value={workContext}
              onChange={(e) => setWorkContext(e.target.value)}
              placeholder="Örn: Yazılım/ürün ekibinde çalışıyorum, yabancı müşterilerle toplantı yapıyorum..."
            />
          </div>

          {error && (
            <div style={{ fontSize: "0.84rem", color: "#b91c1c" }}>{error}</div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>
              Vazgeç
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Kaydediliyor..." : "Kaydet"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
