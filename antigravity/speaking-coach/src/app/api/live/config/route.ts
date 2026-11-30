import { NextRequest, NextResponse } from "next/server";
import { getGeminiApiKey } from "@/lib/env";
import { buildLiveSystemInstruction } from "@/lib/gemini";
import { EnergyMode, Scenario } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      return NextResponse.json(
        { error: "Önce Gemini API anahtarını Ayarlar'dan bağlamalısın." },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      scenario: Scenario;
      energyMode: EnergyMode;
    };

    const systemInstruction = buildLiveSystemInstruction(
      body.scenario,
      body.energyMode || "standard"
    );

    const tools = [
      {
        functionDeclarations: [
          {
            name: "mark_mission_completed",
            description:
              "Marks one of the user's roleplay missions as completed in the UI checklist.",
            parameters: {
              type: "OBJECT",
              properties: {
                missionId: {
                  type: "STRING",
                  description: 'Mission ID: "m1", "m2", or "m3"',
                },
              },
              required: ["missionId"],
            },
          },
          {
            name: "send_gentle_tip",
            description:
              "Silently displays a non-intrusive micro-correction card on screen without interrupting the voice conversation.",
            parameters: {
              type: "OBJECT",
              properties: {
                naturalPhraseEn: {
                  type: "STRING",
                  description: "The more natural A2+/B1 English phrasing",
                },
                noteTr: {
                  type: "STRING",
                  description: "A concise 1-sentence explanation in Turkish",
                },
              },
              required: ["naturalPhraseEn", "noteTr"],
            },
          },
        ],
      },
    ];

    return NextResponse.json({
      apiKey,
      model: "models/gemini-2.5-flash-native-audio-preview-12-2025",
      fallbackModel: "models/gemini-2.0-flash-live-001",
      systemInstruction,
      tools,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Canlı ses bağlantısı hazırlanamadı." },
      { status: 500 }
    );
  }
}
