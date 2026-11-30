import { NextRequest, NextResponse } from "next/server";
import { generateCustomScenario } from "@/lib/gemini";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { promptTr: string };
    if (!body.promptTr || body.promptTr.trim().length < 5) {
      return NextResponse.json(
        { error: "Lütfen kısa da olsa bir senaryo açıklaması yaz." },
        { status: 400 }
      );
    }

    const scenario = await generateCustomScenario(body.promptTr.trim());
    return NextResponse.json({ scenario });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Özel senaryo oluşturulamadı.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
