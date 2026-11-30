import fs from "fs";
import path from "path";

const ENV_LOCAL_PATH = path.join(process.cwd(), ".env.local");

export function getGeminiApiKey(): string | null {
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here") {
    return process.env.GEMINI_API_KEY.trim();
  }

  try {
    if (fs.existsSync(ENV_LOCAL_PATH)) {
      const content = fs.readFileSync(ENV_LOCAL_PATH, "utf-8");
      const match = content.match(/^GEMINI_API_KEY=(.+)$/m);
      if (match && match[1]) {
        const val = match[1].trim().replace(/^["']|["']$/g, "");
        if (val && val !== "your_gemini_api_key_here") {
          process.env.GEMINI_API_KEY = val;
          return val;
        }
      }
    }
  } catch {
    // ignore read errors
  }

  return null;
}

export function saveGeminiApiKey(apiKey: string): void {
  const cleaned = apiKey.trim();
  let lines: string[] = [];
  if (fs.existsSync(ENV_LOCAL_PATH)) {
    lines = fs.readFileSync(ENV_LOCAL_PATH, "utf-8").split("\n");
  }

  let updated = false;
  const nextLines = lines.map((line) => {
    if (line.startsWith("GEMINI_API_KEY=")) {
      updated = true;
      return `GEMINI_API_KEY=${cleaned}`;
    }
    return line;
  });

  if (!updated) {
    nextLines.push(`GEMINI_API_KEY=${cleaned}`);
  }

  const finalContent = nextLines.filter((l, i, arr) => !(l === "" && i === arr.length - 1)).join("\n") + "\n";
  fs.writeFileSync(ENV_LOCAL_PATH, finalContent, "utf-8");
  process.env.GEMINI_API_KEY = cleaned;
}
