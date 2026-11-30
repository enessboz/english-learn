import { NextRequest, NextResponse } from "next/server";
import { saveGeminiApiKey, getGeminiApiKey } from "@/lib/env";
import { saveProfile } from "@/lib/store";
import { LearnerProfile } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      apiKey?: string;
      profile?: Partial<LearnerProfile>;
    };

    if (body.apiKey && body.apiKey.trim().length > 10) {
      saveGeminiApiKey(body.apiKey.trim());
    }

    let updatedProfile = undefined;
    if (body.profile) {
      updatedProfile = saveProfile(body.profile);
    }

    return NextResponse.json({
      ok: true,
      hasApiKey: Boolean(getGeminiApiKey()),
      profile: updatedProfile,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Ayarlar kaydedilemedi." },
      { status: 500 }
    );
  }
}
