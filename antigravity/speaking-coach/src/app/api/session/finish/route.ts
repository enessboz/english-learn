import { NextRequest, NextResponse } from "next/server";
import { analyzeFinishedSession } from "@/lib/gemini";
import {
  addOrUpdateChunks,
  appendMemoryEntry,
  recordCompletedSessionStreak,
  saveFullSession,
  todayISO,
  upsertMistakes,
} from "@/lib/store";
import {
  ChatMessage,
  EnergyMode,
  Scenario,
  SessionRecapData,
} from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      scenario: Scenario;
      energyMode: EnergyMode;
      durationMinutes: number;
      messages: ChatMessage[];
      completedMissionIds: string[];
    };

    const userTurns = body.messages.filter((m) => m.role === "user");
    const sessionId = `${todayISO()}_${Date.now().toString().slice(-5)}`;
    const safeMinutes = Math.max(1, Math.round(body.durationMinutes || 1));

    let analysis = {
      summaryTr: `${body.scenario.titleTr} senaryosunda ${userTurns.length} tur İngilizce konuşma pratiği yaptın.`,
      strengthsTr: [
        "Konuşmayı sürdürdün ve pratik yapma istikrarını korudun.",
        "İngilizce ifade etmeye cesaret ederek akıcılığını besledin.",
      ],
      nextFocusTr: "Yarın bir önceki oturumdan 1 yeni kalıbı doğal olarak kullanmayı dene.",
      newChunks: [] as Array<{ phrase: string; meaningTr: string; exampleEn: string }>,
      newMistakes: [] as Array<{
        pattern: string;
        wrongExample: string;
        naturalExample: string;
        explanationTr: string;
      }>,
      usedPhrases: [] as string[],
    };

    if (userTurns.length > 0) {
      try {
        analysis = await analyzeFinishedSession({
          scenario: body.scenario,
          messages: body.messages,
          completedMissionIds: body.completedMissionIds,
        });
      } catch {
        // Fallback summary if AI analysis fails (still saves streak & session!)
      }
    }

    // Collect any mistakes captured during PTT turns as well
    const turnMistakes = body.messages
      .filter((m) => m.role === "user" && m.correction?.hasMistake)
      .map((m) => ({
        pattern: m.correction?.patternTag || "Speaking Phrasing",
        wrongExample: m.correction?.userSaid || m.text,
        naturalExample: m.correction?.naturalVersion || "",
        explanationTr: m.correction?.explanationTr || "",
      }))
      .slice(0, 2);

    const combinedMistakes = [...(analysis.newMistakes || []), ...turnMistakes].slice(0, 3);

    const updatedStreak = recordCompletedSessionStreak(safeMinutes);

    appendMemoryEntry({
      id: sessionId,
      date: todayISO(),
      scenarioTitle: body.scenario.titleTr,
      energyMode: body.energyMode,
      durationMinutes: safeMinutes,
      summaryTr: analysis.summaryTr,
      strengthsTr: analysis.strengthsTr || [],
      nextFocusTr: analysis.nextFocusTr,
      missionsCompleted: body.completedMissionIds.length,
      missionsTotal: body.scenario.missions.length,
    });

    if (combinedMistakes.length > 0) {
      upsertMistakes(combinedMistakes);
    }

    addOrUpdateChunks(analysis.newChunks || [], analysis.usedPhrases || []);

    saveFullSession(sessionId, {
      scenarioId: body.scenario.id,
      scenarioTitleTr: body.scenario.titleTr,
      energyMode: body.energyMode,
      durationMinutes: safeMinutes,
      messages: body.messages,
      completedMissions: body.completedMissionIds,
      summaryTr: analysis.summaryTr,
    });

    const recap: SessionRecapData = {
      sessionId,
      scenarioTitleTr: body.scenario.titleTr,
      energyMode: body.energyMode,
      durationMinutes: safeMinutes,
      turnsCount: userTurns.length,
      missionsCompleted: body.completedMissionIds.length,
      missionsTotal: body.scenario.missions.length,
      summaryTr: analysis.summaryTr,
      strengthsTr: analysis.strengthsTr || [],
      nextFocusTr: analysis.nextFocusTr,
      newChunks: analysis.newChunks || [],
      newMistakes: combinedMistakes,
      updatedStreak,
    };

    return NextResponse.json(recap);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Oturum kaydedilemedi." },
      { status: 500 }
    );
  }
}
