import { NextRequest, NextResponse } from "next/server";
import { generateSpeakingHint } from "@/lib/gemini";
import { ChatMessage, Scenario } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      scenario: Scenario;
      history: ChatMessage[];
      completedMissionIds: string[];
    };

    const hints = await generateSpeakingHint(body);
    return NextResponse.json({ hints });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "İpucu üretilemedi.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
