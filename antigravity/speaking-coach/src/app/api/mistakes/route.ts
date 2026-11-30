import { NextRequest, NextResponse } from "next/server";
import { toggleMistakeResolved } from "@/lib/store";

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as { id: string };
    if (!body.id) {
      return NextResponse.json({ error: "Hata ID eksik." }, { status: 400 });
    }
    const mistakes = toggleMistakeResolved(body.id);
    return NextResponse.json({ mistakes });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Güncellenemedi." },
      { status: 500 }
    );
  }
}
