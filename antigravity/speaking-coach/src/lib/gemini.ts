import { GoogleGenAI, Type } from "@google/genai";
import { getGeminiApiKey } from "./env";
import {
  getDueChunks,
  getMemoryLog,
  getMistakes,
  getProfile,
} from "./store";
import {
  ChatMessage,
  EnergyMode,
  ENERGY_MODES,
  MicroCorrection,
  Scenario,
} from "./types";

const TEXT_MODEL = "gemini-2.5-flash";

export function getGenAIClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  return new GoogleGenAI({ apiKey });
}

export function buildMemoryContext(): string {
  const profile = getProfile();
  const recentMemory = getMemoryLog().slice(0, 3);
  const activeMistakes = getMistakes()
    .filter((m) => !m.resolved)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
  const dueChunks = getDueChunks(3);

  const memoryBlock =
    recentMemory.length > 0
      ? recentMemory
          .map(
            (m) =>
              `- [${m.date}] ${m.scenarioTitle}: ${m.summaryTr} (Sonraki odak: ${m.nextFocusTr})`
          )
          .join("\n")
      : "- Bu ilk oturum. Öğrenciyi rahat hissettir, özgüvenini artır.";

  const mistakesBlock =
    activeMistakes.length > 0
      ? activeMistakes
          .map(
            (m) =>
              `- ${m.pattern} (${m.count}x): "${m.wrongExample}" -> "${m.naturalExample}"`
          )
          .join("\n")
      : "- Henüz kayıtlı tekrarlayan hata yok.";

  const chunksBlock =
    dueChunks.length > 0
      ? dueChunks.map((c) => `- "${c.phrase}" (${c.meaningTr})`).join("\n")
      : "- Doğal A2->B1 kalıpları teşvik et.";

  return `LEARNER PROFILE:
- Name: ${profile.name}
- Native language: ${profile.nativeLanguage}
- Level: ${profile.currentLevel} (EF SET Speaking: ${profile.efSetSpeakingScore}/100, target: ${profile.targetLevel})
- Work context: ${profile.workContext}

RECENT SESSION MEMORY (remember these across days):
${memoryBlock}

RECURRING MISTAKES TO WATCH GENTLY:
${mistakesBlock}

TARGET CHUNKS DUE FOR REVIEW:
${chunksBlock}`;
}

export function buildLiveSystemInstruction(
  scenario: Scenario,
  energyMode: EnergyMode
): string {
  const modeCfg = ENERGY_MODES[energyMode];
  const memoryCtx = buildMemoryContext();
  const deepTwist =
    energyMode === "deep" && scenario.twistForDeepMode
      ? `\nDEEP MODE TWIST (introduce naturally around turn 4-5): ${scenario.twistForDeepMode}`
      : "";

  return `You are an encouraging, natural English speaking partner and hidden coach inside a live voice roleplay.

${memoryCtx}

ROLEPLAY SCENARIO:
- Title: ${scenario.titleEn}
- Your role: ${scenario.aiRole}
- User's role: ${scenario.userRole}
- Setting: ${scenario.settingTr}
- Session mode: ${modeCfg.labelTr} (~${modeCfg.targetTurns} turns)
- User's 3 missions to accomplish:
  1. ${scenario.missions[0]?.textEn ?? ""}
  2. ${scenario.missions[1]?.textEn ?? ""}
  3. ${scenario.missions[2]?.textEn ?? ""}
- Helpful target chunks for the user: ${scenario.targetChunks.join(", ")}${deepTwist}

SPEAKING RULES (CRITICAL):
1. Stay in character as ${scenario.aiRole}. Speak ONLY in clear, natural English at an A2+ / B1 pace.
2. Keep EVERY response short: 1 to 3 concise sentences, ending with a natural question or prompt so the user speaks 70% of the time.
3. Never lecture grammar aloud mid-conversation. Keep the voice conversation flowing naturally.
4. SILENT TOOLS YOU CAN CALL WHILE STAYING IN CHARACTER:
   - Whenever the user accomplishes one of their 3 missions ("m1", "m2", or "m3"), call the tool "mark_mission_completed" with that missionId immediately.
   - If the user makes a clear recurring grammar/word-choice mistake, do NOT interrupt their confidence aloud; instead silently call "send_gentle_tip" with the natural B1 phrasing and a 1-line Turkish tip so it appears softly on their screen.
5. If the user asks in Turkish or seems stuck, briefly help with a simple English phrase and smoothly return to the roleplay.
6. Start the conversation with: "${scenario.openingLineEn}"`;
}

export interface TurnResult {
  userTranscript: string;
  assistantReplyEn: string;
  assistantReplyTr: string;
  correction: MicroCorrection;
  newlyCompletedMissionIds: string[];
  usedTargetChunks: string[];
}

export async function handleSpeakingTurn(params: {
  scenario: Scenario;
  energyMode: EnergyMode;
  history: ChatMessage[];
  completedMissionIds: string[];
  userText?: string;
  audioBase64?: string;
  audioMimeType?: string;
}): Promise<TurnResult> {
  const ai = getGenAIClient();
  const memoryCtx = buildMemoryContext();
  const modeCfg = ENERGY_MODES[params.energyMode];

  const remainingMissions = params.scenario.missions
    .filter((m) => !params.completedMissionIds.includes(m.id))
    .map((m) => `${m.id}: ${m.textEn}`)
    .join("\n");

  const transcriptHistory = params.history
    .slice(-10)
    .map((m) => `${m.role === "user" ? "USER" : "AI"}: ${m.text}`)
    .join("\n");

  const deepTwist =
    params.energyMode === "deep" &&
    params.scenario.twistForDeepMode &&
    params.history.length >= 4
      ? `\nDEEP MODE TWIST (if not yet introduced, weave this in naturally now): ${params.scenario.twistForDeepMode}`
      : "";

  const systemInstruction = `You are both:
(1) A realistic, warm English roleplay partner (${params.scenario.aiRole})
(2) A supportive A2->B1 speaking coach for a Turkish learner.

${memoryCtx}

SCENARIO:
- Title: ${params.scenario.titleEn}
- Setting: ${params.scenario.settingTr}
- Your role: ${params.scenario.aiRole}
- User's role: ${params.scenario.userRole}
- Mode: ${modeCfg.labelTr}
- Target chunks: ${params.scenario.targetChunks.join(", ")}
- Remaining missions to detect completion for:
${remainingMissions || "(All missions already completed — wrap up warmly!)"}
${deepTwist}

RULES:
1. If audio is provided, accurately transcribe what the user actually said (in English, or mixed if they used a Turkish word) into "userTranscript".
2. Reply in character as ${params.scenario.aiRole} in "assistantReplyEn". Keep it to 1-3 short, natural A2+/B1 sentences and end with a question/prompt so the user keeps talking.
3. Provide a clear, natural Turkish translation of your reply in "assistantReplyTr".
4. In "correction":
   - Only flag ONE meaningful grammar, word-choice, or phrasing mistake (skip tiny punctuation or filler words).
   - If the user's sentence is already natural and clear for A2+/B1, set hasMistake = false and give a short encouraging Turkish note in explanationTr (e.g. "Harika ve doğal bir cümle!").
   - If hasMistake = true, put the user's exact phrase in userSaid, a clean natural B1 version in naturalVersion, a concise 1-sentence Turkish explanation in explanationTr, and a short category tag in patternTag (e.g. "Past Tense", "Prepositions", "Articles", "Polite Request").
5. Check if the user's latest turn completed any of the remaining missions. Put only newly completed mission IDs (e.g. ["m1"]) in "newlyCompletedMissionIds".
6. List any target chunks the user successfully used in "usedTargetChunks".`;

  const contents: Array<Record<string, unknown>> = [];
  const promptText = `CONVERSATION SO FAR:\n${transcriptHistory || "(Just started)"}\n\n${
    params.userText
      ? `LATEST USER MESSAGE (typed): ${params.userText}`
      : "LATEST USER MESSAGE: Listen carefully to the attached audio recording from the user."
  }`;

  const parts: Array<Record<string, unknown>> = [{ text: promptText }];
  if (params.audioBase64 && params.audioMimeType) {
    parts.push({
      inlineData: {
        mimeType: params.audioMimeType,
        data: params.audioBase64,
      },
    });
  }
  contents.push({ role: "user", parts });

  const response = await ai.models.generateContent({
    model: TEXT_MODEL,
    contents,
    config: {
      systemInstruction,
      temperature: 0.65,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          userTranscript: { type: Type.STRING },
          assistantReplyEn: { type: Type.STRING },
          assistantReplyTr: { type: Type.STRING },
          correction: {
            type: Type.OBJECT,
            properties: {
              hasMistake: { type: Type.BOOLEAN },
              userSaid: { type: Type.STRING },
              naturalVersion: { type: Type.STRING },
              explanationTr: { type: Type.STRING },
              patternTag: { type: Type.STRING },
            },
            required: ["hasMistake", "userSaid", "naturalVersion", "explanationTr"],
          },
          newlyCompletedMissionIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          usedTargetChunks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          "userTranscript",
          "assistantReplyEn",
          "assistantReplyTr",
          "correction",
          "newlyCompletedMissionIds",
          "usedTargetChunks",
        ],
      },
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini boş yanıt döndürdü.");
  }

  return JSON.parse(text) as TurnResult;
}

export async function generateSpeakingHint(params: {
  scenario: Scenario;
  history: ChatMessage[];
  completedMissionIds: string[];
}): Promise<Array<{ phraseEn: string; meaningTr: string; tipTr: string }>> {
  const ai = getGenAIClient();
  const lastMessages = params.history
    .slice(-4)
    .map((m) => `${m.role === "user" ? "User" : "Partner"}: ${m.text}`)
    .join("\n");

  const nextMission = params.scenario.missions.find(
    (m) => !params.completedMissionIds.includes(m.id)
  );

  const response = await ai.models.generateContent({
    model: TEXT_MODEL,
    contents: `Scenario: ${params.scenario.titleEn} (${params.scenario.settingTr})
Next mission for user: ${nextMission ? nextMission.textTr : "Wrap up the conversation politely"}
Recent messages:
${lastMessages || params.scenario.openingLineEn}

Give the A2->B1 Turkish learner 2 short, ready-to-say English sentences they can say RIGHT NOW to continue smoothly.`,
    config: {
      temperature: 0.5,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          hints: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                phraseEn: { type: Type.STRING },
                meaningTr: { type: Type.STRING },
                tipTr: { type: Type.STRING },
              },
              required: ["phraseEn", "meaningTr", "tipTr"],
            },
          },
        },
        required: ["hints"],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{"hints":[]}') as {
    hints: Array<{ phraseEn: string; meaningTr: string; tipTr: string }>;
  };
  return parsed.hints.slice(0, 2);
}

export async function generateCustomScenario(promptTr: string): Promise<Scenario> {
  const ai = getGenAIClient();

  const response = await ai.models.generateContent({
    model: TEXT_MODEL,
    contents: `A Turkish English learner (level A2 moving to B1) wants a custom speaking roleplay scenario.
User's request: "${promptTr}"

Create a practical, realistic roleplay scenario with 3 clear missions and 3 useful A2+/B1 speaking chunks.`,
    config: {
      temperature: 0.7,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          titleTr: { type: Type.STRING },
          titleEn: { type: Type.STRING },
          level: { type: Type.STRING, enum: ["A2", "A2+", "B1"] },
          settingTr: { type: Type.STRING },
          aiRole: { type: Type.STRING },
          userRole: { type: Type.STRING },
          openingLineEn: { type: Type.STRING },
          openingLineTr: { type: Type.STRING },
          missions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                textTr: { type: Type.STRING },
                textEn: { type: Type.STRING },
              },
              required: ["id", "textTr", "textEn"],
            },
          },
          targetChunks: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          twistForDeepMode: { type: Type.STRING },
        },
        required: [
          "titleTr",
          "titleEn",
          "level",
          "settingTr",
          "aiRole",
          "userRole",
          "openingLineEn",
          "openingLineTr",
          "missions",
          "targetChunks",
        ],
      },
    },
  });

  const data = JSON.parse(response.text || "{}") as Omit<Scenario, "id" | "category">;
  return {
    ...data,
    id: `custom_${Date.now()}`,
    category: "custom",
    missions: (data.missions || []).slice(0, 3).map((m, idx) => ({
      ...m,
      id: `m${idx + 1}`,
    })),
  };
}

export interface SessionAnalysisResult {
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
  usedPhrases: string[];
}

export async function analyzeFinishedSession(params: {
  scenario: Scenario;
  messages: ChatMessage[];
  completedMissionIds: string[];
}): Promise<SessionAnalysisResult> {
  const ai = getGenAIClient();

  const transcript = params.messages
    .map((m) => `${m.role === "user" ? "USER" : "AI"}: ${m.text}`)
    .join("\n");

  const response = await ai.models.generateContent({
    model: TEXT_MODEL,
    contents: `Analyze this English speaking practice session for an A2->B1 Turkish learner.
Scenario: ${params.scenario.titleTr} (${params.scenario.titleEn})
Missions completed: ${params.completedMissionIds.length}/${params.scenario.missions.length}
Transcript:
${transcript}

Provide a warm, motivating, concise analysis in Turkish (except English examples/phrases):
- summaryTr: 1-2 sentences summarizing what happened today (to remember tomorrow).
- strengthsTr: exactly 2 specific things the learner did well today.
- nextFocusTr: 1 concrete, tiny focus for tomorrow's session.
- newChunks: 1 to 2 practical B1 speaking chunks that would level up this conversation.
- newMistakes: 0 to 2 important recurring-type mistakes from the user's turns (skip if none).
- usedPhrases: list any phrases the user actually said well.`,
    config: {
      temperature: 0.4,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summaryTr: { type: Type.STRING },
          strengthsTr: { type: Type.ARRAY, items: { type: Type.STRING } },
          nextFocusTr: { type: Type.STRING },
          newChunks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                phrase: { type: Type.STRING },
                meaningTr: { type: Type.STRING },
                exampleEn: { type: Type.STRING },
              },
              required: ["phrase", "meaningTr", "exampleEn"],
            },
          },
          newMistakes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                pattern: { type: Type.STRING },
                wrongExample: { type: Type.STRING },
                naturalExample: { type: Type.STRING },
                explanationTr: { type: Type.STRING },
              },
              required: ["pattern", "wrongExample", "naturalExample", "explanationTr"],
            },
          },
          usedPhrases: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          "summaryTr",
          "strengthsTr",
          "nextFocusTr",
          "newChunks",
          "newMistakes",
          "usedPhrases",
        ],
      },
    },
  });

  return JSON.parse(response.text || "{}") as SessionAnalysisResult;
}
