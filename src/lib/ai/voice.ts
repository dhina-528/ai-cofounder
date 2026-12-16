export interface AgentVoiceProfile {
  agentId: string;
  geminiVoiceName: string;
  voiceLabel: string;
  rate: number;
  pitch: number;
}

const AGENT_VOICE_MAP: Record<string, AgentVoiceProfile> = {
  "vanguard-strategy": {
    agentId: "vanguard-strategy",
    geminiVoiceName: "Charon",
    voiceLabel: "Executive Baritone",
    rate: 1.02,
    pitch: 0.95,
  },
  "scout-validation": {
    agentId: "scout-validation",
    geminiVoiceName: "Kore",
    voiceLabel: "Analytical & Crisp",
    rate: 1.04,
    pitch: 1.05,
  },
  "pulse-growth": {
    agentId: "pulse-growth",
    geminiVoiceName: "Puck",
    voiceLabel: "Energetic Outbound",
    rate: 1.07,
    pitch: 1.06,
  },
  "nexus-product": {
    agentId: "nexus-product",
    geminiVoiceName: "Orus",
    voiceLabel: "Architect Steady",
    rate: 1.0,
    pitch: 0.92,
  },
  "finn-finance": {
    agentId: "finn-finance",
    geminiVoiceName: "Fenrir",
    voiceLabel: "CFO Measured",
    rate: 0.98,
    pitch: 0.9,
  },
  "legalis-ops": {
    agentId: "legalis-ops",
    geminiVoiceName: "Aoede",
    voiceLabel: "Counsel Clear",
    rate: 0.98,
    pitch: 1.0,
  },
};

export function getAgentVoiceProfile(agentId?: string | null): AgentVoiceProfile {
  if (agentId && AGENT_VOICE_MAP[agentId]) {
    return AGENT_VOICE_MAP[agentId];
  }
  return AGENT_VOICE_MAP["vanguard-strategy"];
}

export function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " code snippet omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1400);
}

/**
 * Wraps raw 16-bit signed little-endian PCM bytes in a 44-byte RIFF/WAV header.
 */
export function pcm16ToWavBuffer(
  pcmBytes: Buffer,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBytes.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM subchunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBytes.length, 40);

  return Buffer.concat([header, pcmBytes]);
}
