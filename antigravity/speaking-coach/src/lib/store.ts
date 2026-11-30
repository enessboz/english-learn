import fs from "fs";
import path from "path";
import {
  LearnerProfile,
  MemoryEntry,
  MistakeItem,
  SpeakingChunk,
  StreakState,
  ChatMessage,
} from "./types";
import { SCENARIOS } from "./scenarios";

const DATA_DIR = path.join(process.cwd(), "data");
const SESSIONS_DIR = path.join(DATA_DIR, "sessions");

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(SESSIONS_DIR)) fs.mkdirSync(SESSIONS_DIR, { recursive: true });
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T12:00:00");
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function diffDays(fromISO: string, toISO: string): number {
  const a = new Date(fromISO + "T12:00:00").getTime();
  const b = new Date(toISO + "T12:00:00").getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function readJson<T>(filename: string, fallback: T): T {
  ensureDirs();
  const fullPath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    fs.writeFileSync(fullPath, JSON.stringify(fallback, null, 2), "utf-8");
    return fallback;
  }
  try {
    return JSON.parse(fs.readFileSync(fullPath, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(filename: string, data: T): void {
  ensureDirs();
  const fullPath = path.join(DATA_DIR, filename);
  fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), "utf-8");
}

const DEFAULT_PROFILE: LearnerProfile = {
  name: "Enes",
  nativeLanguage: "Turkish",
  currentLevel: "A2 (B1 eşiğinde)",
  targetLevel: "B1+",
  efSetSpeakingScore: 40,
  speechRate: 0.95,
  interests: ["Teknoloji", "İş hayatı", "Seyahat", "Günlük sohbet"],
  workContext: "İş toplantıları, günlük ekip güncellemeleri ve yabancı müşterilerle iletişim",
  dailyGoalMinutes: 10,
};

const DEFAULT_STREAK: StreakState = {
  currentStreak: 0,
  longestStreak: 0,
  lastSessionDate: null,
  freezesAvailable: 1,
  freezeUsedDates: [],
  totalSessions: 0,
  totalMinutesSpoken: 0,
  completedDates: [],
};

function createDefaultChunks(): SpeakingChunk[] {
  const today = todayISO();
  return [
    {
      id: "c1",
      phrase: "Could I have...",
      meaningTr: "... alabilir miyim? (kibarca sipariş/istek)",
      exampleEn: "Could I have a medium latte, please?",
      level: "A2",
      timesUsed: 0,
      intervalDays: 1,
      nextReviewDate: today,
    },
    {
      id: "c2",
      phrase: "To be honest...",
      meaningTr: "Dürüst olmak gerekirse...",
      exampleEn: "To be honest, I'd prefer to meet in the afternoon.",
      level: "B1",
      timesUsed: 0,
      intervalDays: 1,
      nextReviewDate: today,
    },
    {
      id: "c3",
      phrase: "Would it be possible to...",
      meaningTr: "... mümkün mü acaba?",
      exampleEn: "Would it be possible to change my room?",
      level: "B1",
      timesUsed: 0,
      intervalDays: 1,
      nextReviewDate: today,
    },
    {
      id: "c4",
      phrase: "Something urgent came up",
      meaningTr: "Acil bir şey çıktı",
      exampleEn: "Sorry, something urgent came up. Can we talk at 4?",
      level: "B1",
      timesUsed: 0,
      intervalDays: 1,
      nextReviewDate: today,
    },
    {
      id: "c5",
      phrase: "I'm looking forward to...",
      meaningTr: "... için sabırsızlanıyorum / dört gözle bekliyorum",
      exampleEn: "I'm looking forward to the weekend.",
      level: "B1",
      timesUsed: 0,
      intervalDays: 3,
      nextReviewDate: addDaysISO(today, 1),
    },
    {
      id: "c6",
      phrase: "Actually, I asked for...",
      meaningTr: "Aslında ben ... istemiştim",
      exampleEn: "Actually, I asked for hot coffee, not iced.",
      level: "A2",
      timesUsed: 0,
      intervalDays: 3,
      nextReviewDate: addDaysISO(today, 2),
    },
  ];
}

export function getProfile(): LearnerProfile {
  return readJson<LearnerProfile>("profile.json", DEFAULT_PROFILE);
}

export function saveProfile(profile: Partial<LearnerProfile>): LearnerProfile {
  const current = getProfile();
  const next = { ...current, ...profile };
  writeJson("profile.json", next);
  return next;
}

export function getStreak(): StreakState {
  return readJson<StreakState>("streak.json", DEFAULT_STREAK);
}

export function recordCompletedSessionStreak(durationMinutes: number): StreakState {
  const streak = getStreak();
  const today = todayISO();

  streak.totalSessions += 1;
  streak.totalMinutesSpoken += Math.max(1, Math.round(durationMinutes));

  if (!streak.completedDates.includes(today)) {
    streak.completedDates.push(today);
  }

  if (streak.lastSessionDate === today) {
    // Already counted today
  } else if (!streak.lastSessionDate) {
    streak.currentStreak = 1;
  } else {
    const gap = diffDays(streak.lastSessionDate, today);
    if (gap === 1) {
      streak.currentStreak += 1;
    } else if (gap === 2 && streak.freezesAvailable > 0) {
      // Gentle Streak Freeze automatically protects a 1-day miss!
      streak.freezesAvailable -= 1;
      streak.freezeUsedDates.push(addDaysISO(today, -1));
      streak.currentStreak += 1;
    } else {
      streak.currentStreak = 1;
    }
  }

  streak.lastSessionDate = today;
  if (streak.currentStreak > streak.longestStreak) {
    streak.longestStreak = streak.currentStreak;
  }

  // Replenish a weekly freeze every 5 sessions (max 2)
  if (streak.totalSessions % 5 === 0 && streak.freezesAvailable < 2) {
    streak.freezesAvailable += 1;
  }

  writeJson("streak.json", streak);
  return streak;
}

export function getMemoryLog(): MemoryEntry[] {
  return readJson<MemoryEntry[]>("memory_log.json", []);
}

export function appendMemoryEntry(entry: MemoryEntry): MemoryEntry[] {
  const log = getMemoryLog();
  const next = [entry, ...log].slice(0, 60);
  writeJson("memory_log.json", next);
  return next;
}

export function getMistakes(): MistakeItem[] {
  return readJson<MistakeItem[]>("mistakes.json", []);
}

export function upsertMistakes(
  incoming: Array<{
    pattern: string;
    wrongExample: string;
    naturalExample: string;
    explanationTr: string;
  }>
): MistakeItem[] {
  const list = getMistakes();
  const today = todayISO();

  for (const item of incoming) {
    if (!item.pattern || !item.naturalExample) continue;
    const norm = item.pattern.trim().toLowerCase();
    const existing = list.find((m) => m.pattern.trim().toLowerCase() === norm);
    if (existing) {
      existing.count += 1;
      existing.lastSeen = today;
      existing.wrongExample = item.wrongExample || existing.wrongExample;
      existing.naturalExample = item.naturalExample || existing.naturalExample;
      existing.explanationTr = item.explanationTr || existing.explanationTr;
      existing.resolved = false;
    } else {
      list.unshift({
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        pattern: item.pattern.trim(),
        wrongExample: item.wrongExample,
        naturalExample: item.naturalExample,
        explanationTr: item.explanationTr,
        count: 1,
        lastSeen: today,
        resolved: false,
      });
    }
  }

  writeJson("mistakes.json", list);
  return list;
}

export function toggleMistakeResolved(id: string): MistakeItem[] {
  const list = getMistakes();
  const target = list.find((m) => m.id === id);
  if (target) {
    target.resolved = !target.resolved;
    writeJson("mistakes.json", list);
  }
  return list;
}

export function getChunks(): SpeakingChunk[] {
  return readJson<SpeakingChunk[]>("chunks.json", createDefaultChunks());
}

export function getDueChunks(limit = 3): SpeakingChunk[] {
  const today = todayISO();
  const chunks = getChunks();
  return chunks
    .filter((c) => c.nextReviewDate <= today)
    .sort((a, b) => a.timesUsed - b.timesUsed)
    .slice(0, limit);
}

export function addOrUpdateChunks(
  incoming: Array<{ phrase: string; meaningTr: string; exampleEn: string }>,
  usedPhrases: string[] = []
): SpeakingChunk[] {
  const chunks = getChunks();
  const today = todayISO();
  const intervals = [1, 3, 7, 14, 30, 60];

  // Advance SRS for chunks used in this session
  for (const used of usedPhrases) {
    const norm = used.toLowerCase().trim();
    const found = chunks.find(
      (c) => norm.includes(c.phrase.toLowerCase().replace(/\.\.\./g, "").trim())
    );
    if (found) {
      found.timesUsed += 1;
      const nextIdx = Math.min(intervals.length - 1, found.timesUsed);
      found.intervalDays = intervals[nextIdx];
      found.nextReviewDate = addDaysISO(today, found.intervalDays);
    }
  }

  for (const item of incoming) {
    if (!item.phrase) continue;
    const norm = item.phrase.toLowerCase().trim();
    const exists = chunks.some((c) => c.phrase.toLowerCase().trim() === norm);
    if (!exists) {
      chunks.unshift({
        id: `ch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        phrase: item.phrase.trim(),
        meaningTr: item.meaningTr,
        exampleEn: item.exampleEn,
        level: "B1",
        timesUsed: 0,
        intervalDays: 1,
        nextReviewDate: addDaysISO(today, 1),
      });
    }
  }

  writeJson("chunks.json", chunks);
  return chunks;
}

export function saveFullSession(sessionId: string, payload: {
  scenarioId: string;
  scenarioTitleTr: string;
  energyMode: string;
  durationMinutes: number;
  messages: ChatMessage[];
  completedMissions: string[];
  summaryTr: string;
}): void {
  ensureDirs();
  const filePath = path.join(SESSIONS_DIR, `${sessionId}.json`);
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), "utf-8");
}

export function pickRecommendedScenarioId(): string {
  const log = getMemoryLog();
  const recentTitles = new Set(log.slice(0, 4).map((m) => m.scenarioTitle));
  const fresh = SCENARIOS.find((s) => !recentTitles.has(s.titleTr));
  return fresh ? fresh.id : SCENARIOS[0].id;
}
