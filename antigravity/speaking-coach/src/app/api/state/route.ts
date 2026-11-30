import { NextResponse } from "next/server";
import { getGeminiApiKey } from "@/lib/env";
import {
  getChunks,
  getDueChunks,
  getMemoryLog,
  getMistakes,
  getProfile,
  getStreak,
  pickRecommendedScenarioId,
  todayISO,
} from "@/lib/store";
import { AppStatePayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const streak = getStreak();
  const payload: AppStatePayload = {
    hasApiKey: Boolean(getGeminiApiKey()),
    profile: getProfile(),
    streak,
    memoryLog: getMemoryLog(),
    mistakes: getMistakes(),
    chunks: getChunks(),
    dueChunks: getDueChunks(3),
    todayCompleted: streak.lastSessionDate === todayISO(),
    recommendedScenarioId: pickRecommendedScenarioId(),
  };
  return NextResponse.json(payload);
}
