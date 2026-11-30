export type EnergyMode = "rescue" | "standard" | "deep";

export type VoiceMode = "ptt" | "live";

export type ScenarioCategory = "daily" | "travel" | "business" | "custom";

export interface EnergyModeConfig {
  id: EnergyMode;
  labelTr: string;
  durationMin: number;
  targetTurns: number;
  taglineTr: string;
  descriptionTr: string;
}

export const ENERGY_MODES: Record<EnergyMode, EnergyModeConfig> = {
  rescue: {
    id: "rescue",
    labelTr: "5 dk · Seri Kurtarma",
    durationMin: 5,
    targetTurns: 4,
    taglineTr: "Düşük enerji günü",
    descriptionTr: "Sadece 4 kısa tur konuş, serini koru ve günü kazan.",
  },
  standard: {
    id: "standard",
    labelTr: "10 dk · Standart",
    durationMin: 10,
    targetTurns: 8,
    taglineTr: "Günlük ideal ritim",
    descriptionTr: "Tam bir RP senaryosu + 3 görevi tamamla + özet al.",
  },
  deep: {
    id: "deep",
    labelTr: "20 dk · Derin RP",
    durationMin: 20,
    targetTurns: 14,
    taglineTr: "Hızlı seviye atlama",
    descriptionTr: "Beklenmedik gelişmeli uzun RP + daha doğal B1 tekrarları.",
  },
};

export interface MissionItem {
  id: string;
  textTr: string;
  textEn: string;
}

export interface Scenario {
  id: string;
  category: ScenarioCategory;
  level: "A2" | "A2+" | "B1";
  titleTr: string;
  titleEn: string;
  settingTr: string;
  aiRole: string;
  userRole: string;
  openingLineEn: string;
  openingLineTr: string;
  missions: MissionItem[];
  targetChunks: string[];
  twistForDeepMode?: string;
}

export interface LearnerProfile {
  name: string;
  nativeLanguage: string;
  currentLevel: string;
  targetLevel: string;
  efSetSpeakingScore: number;
  speechRate: number; // 0.85 | 1.0 | 1.1
  interests: string[];
  workContext: string;
  dailyGoalMinutes: number;
}

export interface StreakState {
  currentStreak: number;
  longestStreak: number;
  lastSessionDate: string | null; // YYYY-MM-DD
  freezesAvailable: number;
  freezeUsedDates: string[];
  totalSessions: number;
  totalMinutesSpoken: number;
  completedDates: string[]; // YYYY-MM-DD
}

export interface MemoryEntry {
  id: string;
  date: string; // YYYY-MM-DD
  scenarioTitle: string;
  energyMode: EnergyMode;
  durationMinutes: number;
  summaryTr: string;
  strengthsTr: string[];
  nextFocusTr: string;
  missionsCompleted: number;
  missionsTotal: number;
}

export interface MistakeItem {
  id: string;
  pattern: string;
  wrongExample: string;
  naturalExample: string;
  explanationTr: string;
  count: number;
  lastSeen: string; // YYYY-MM-DD
  resolved: boolean;
}

export interface SpeakingChunk {
  id: string;
  phrase: string;
  meaningTr: string;
  exampleEn: string;
  level: "A2" | "B1";
  timesUsed: number;
  intervalDays: number;
  nextReviewDate: string; // YYYY-MM-DD
}

export interface MicroCorrection {
  hasMistake: boolean;
  userSaid: string;
  naturalVersion: string;
  explanationTr: string;
  patternTag?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  translationTr?: string;
  correction?: MicroCorrection | null;
  timestamp: string;
}

export interface SessionRecapData {
  sessionId: string;
  scenarioTitleTr: string;
  energyMode: EnergyMode;
  durationMinutes: number;
  turnsCount: number;
  missionsCompleted: number;
  missionsTotal: number;
  summaryTr: string;
  strengthsTr: string[];
  nextFocusTr: string;
  newChunks: Array<{ phrase: string; meaningTr: string; exampleEn: string }>;
  newMistakes: Array<{
    pattern: string;
    wrongExample: string;
    naturalExample: string;
    explanationTr: string;
  }>;
  updatedStreak: StreakState;
}

export interface AppStatePayload {
  hasApiKey: boolean;
  profile: LearnerProfile;
  streak: StreakState;
  memoryLog: MemoryEntry[];
  mistakes: MistakeItem[];
  chunks: SpeakingChunk[];
  dueChunks: SpeakingChunk[];
  todayCompleted: boolean;
  recommendedScenarioId: string;
}
