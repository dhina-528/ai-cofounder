import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth-helpers";
import { extractByokKeysFromRequest } from "@/lib/ai/byok";
import {
  getAgentVoiceProfile,
  pcm16ToWavBuffer,
  stripMarkdownForSpeech,
} from "@/lib/ai/voice";
import { checkRateLimit } from "@/lib/rate-limit";

const ttsRequestSchema = z.object({
  text: z.string().trim().min(1, "Text is required").max(4000),
  agentId: z.string().trim().max(100).optional(),
  voiceName: z.string().trim().max(60).optional(),
});

const GEMINI_TTS_MODEL = "gemini-2.5-flash-preview-tts";

export async function POST(request: Request) {
  const user = await getSessionUser();
  const forwarded = request.headers.get("x-forwarded-for") || "anon";
  const rateKey = user ? `tts:${user.id}` : `tts:${forwarded}`;
  const rate = await checkRateLimit(rateKey, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Voice synthesis rate limit exceeded. Please wait briefly." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ttsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid TTS request." },
      { status: 400 }
    );
  }

  const profile = getAgentVoiceProfile(parsed.data.agentId);
  const voiceName = parsed.data.voiceName || profile.geminiVoiceName;
  const cleanText = stripMarkdownForSpeech(parsed.data.text);
  if (!cleanText) {
    return NextResponse.json(
      { error: "No speakable text provided." },
      { status: 400 }
    );
  }

  const byokKeys = extractByokKeysFromRequest(request);
  const apiKey =
    byokKeys.google?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    "";

  if (!apiKey) {
    return NextResponse.json({
      mode: "browser_tts",
      voiceName,
      voiceLabel: profile.voiceLabel,
      rate: profile.rate,
      pitch: profile.pitch,
      fallbackText: cleanText,
    });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: cleanText }],
            },
          ],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
          },
        }),
        signal: AbortSignal.timeout(20_000),
      }
    );

    if (!response.ok) {
      return NextResponse.json({
        mode: "browser_tts",
        voiceName,
        voiceLabel: profile.voiceLabel,
        rate: profile.rate,
        pitch: profile.pitch,
        fallbackText: cleanText,
      });
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { mimeType?: string; data?: string };
          }>;
        };
      }>;
    };

    const inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inlineData?.data) {
      return NextResponse.json({
        mode: "browser_tts",
        voiceName,
        voiceLabel: profile.voiceLabel,
        rate: profile.rate,
        pitch: profile.pitch,
        fallbackText: cleanText,
      });
    }

    const rawMime = (inlineData.mimeType || "").toLowerCase();
    let audioBase64 = inlineData.data;
    let outMime = "audio/wav";

    if (rawMime.includes("pcm") || rawMime.includes("l16") || !rawMime.includes("wav")) {
      const rateMatch = rawMime.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
      const pcmBuf = Buffer.from(inlineData.data, "base64");
      const wavBuf = pcm16ToWavBuffer(pcmBuf, sampleRate);
      audioBase64 = wavBuf.toString("base64");
      outMime = "audio/wav";
    } else {
      outMime = inlineData.mimeType || "audio/wav";
    }

    return NextResponse.json({
      mode: "gemini_tts",
      model: GEMINI_TTS_MODEL,
      voiceName,
      voiceLabel: profile.voiceLabel,
      mimeType: outMime,
      audioBase64,
    });
  } catch {
    return NextResponse.json({
      mode: "browser_tts",
      voiceName,
      voiceLabel: profile.voiceLabel,
      rate: profile.rate,
      pitch: profile.pitch,
      fallbackText: cleanText,
    });
  }
}
