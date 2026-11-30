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

    return NextResponse.json({
      apiKey,
      model: "models/gemini-2.5-flash-native-audio-preview-12-2025",
      fallbackModel: "models/gemini-2.0-flash-live-001",
      systemInstruction,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Canlı ses bağlantısı hazırlanamadı." },
      { status: 500 }
    );
  }
}
