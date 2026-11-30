import { NextRequest, NextResponse } from "next/server";
import { handleSpeakingTurn } from "@/lib/gemini";
import { ChatMessage, EnergyMode, Scenario } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      scenario: Scenario;
      energyMode: EnergyMode;
      history: ChatMessage[];
      completedMissionIds: string[];
      userText?: string;
      audioBase64?: string;
      audioMimeType?: string;
    };

    if (!body.scenario) {
      return NextResponse.json({ error: "Senaryo bilgisi eksik." }, { status: 400 });
    }
    if (!body.userText && !body.audioBase64) {
      return NextResponse.json({ error: "Ses veya metin gönderilmedi." }, { status: 400 });
    }

    const result = await handleSpeakingTurn(body);
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Beklenmeyen bir hata oluştu.";
    if (msg === "GEMINI_API_KEY_MISSING") {
      return NextResponse.json(
        { error: "Önce Google AI Studio Gemini API anahtarını bağlamalısın." },
        { status: 401 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
