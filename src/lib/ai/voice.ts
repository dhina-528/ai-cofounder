export interface AgentVoiceProfile {
  agentId: string;
  geminiVoiceName: string;
  voiceLabel: string;
  gender: "male" | "female";
  rate: number;
  pitch: number;
}

const AGENT_VOICE_MAP: Record<string, AgentVoiceProfile> = {
  "vanguard-strategy": {
    agentId: "vanguard-strategy",
    geminiVoiceName: "Charon",
    voiceLabel: "Executive Baritone",
    gender: "male",
    rate: 1.02,
    pitch: 0.95,
  },
  alex: {
    agentId: "alex",
    geminiVoiceName: "Aoede",
    voiceLabel: "Anu · Strategy Lead",
    gender: "female",
    rate: 1.02,
    pitch: 1.04,
  },
  anu: {
    agentId: "anu",
    geminiVoiceName: "Aoede",
    voiceLabel: "Anu · Strategy Lead",
    gender: "female",
    rate: 1.02,
    pitch: 1.04,
  },
  "scout-validation": {
    agentId: "scout-validation",
    geminiVoiceName: "Kore",
    voiceLabel: "Analytical & Crisp",
    gender: "female",
    rate: 1.04,
    pitch: 1.05,
  },
  scout: {
    agentId: "scout",
    geminiVoiceName: "Orus",
    voiceLabel: "Kavin · Discovery",
    gender: "male",
    rate: 1.03,
    pitch: 0.96,
  },
  kavin: {
    agentId: "kavin",
    geminiVoiceName: "Orus",
    voiceLabel: "Kavin · Discovery",
    gender: "male",
    rate: 1.03,
    pitch: 0.96,
  },
  "pulse-growth": {
    agentId: "pulse-growth",
    geminiVoiceName: "Puck",
    voiceLabel: "Energetic Outbound",
    gender: "male",
    rate: 1.07,
    pitch: 1.06,
  },
  pulse: {
    agentId: "pulse",
    geminiVoiceName: "Kore",
    voiceLabel: "Yazhini · Growth",
    gender: "female",
    rate: 1.06,
    pitch: 1.06,
  },
  yazhini: {
    agentId: "yazhini",
    geminiVoiceName: "Kore",
    voiceLabel: "Yazhini · Growth",
    gender: "female",
    rate: 1.06,
    pitch: 1.06,
  },
  "nexus-product": {
    agentId: "nexus-product",
    geminiVoiceName: "Orus",
    voiceLabel: "Architect Steady",
    gender: "male",
    rate: 1.0,
    pitch: 0.92,
  },
  nexus: {
    agentId: "nexus",
    geminiVoiceName: "Charon",
    voiceLabel: "Arjun · Product",
    gender: "male",
    rate: 1.0,
    pitch: 0.94,
  },
  arjun: {
    agentId: "arjun",
    geminiVoiceName: "Charon",
    voiceLabel: "Arjun · Product",
    gender: "male",
    rate: 1.0,
    pitch: 0.94,
  },
  "finn-finance": {
    agentId: "finn-finance",
    geminiVoiceName: "Fenrir",
    voiceLabel: "CFO Measured",
    gender: "male",
    rate: 0.98,
    pitch: 0.9,
  },
  finn: {
    agentId: "finn",
    geminiVoiceName: "Leda",
    voiceLabel: "Nila · Finance",
    gender: "female",
    rate: 0.99,
    pitch: 1.03,
  },
  nila: {
    agentId: "nila",
    geminiVoiceName: "Leda",
    voiceLabel: "Nila · Finance",
    gender: "female",
    rate: 0.99,
    pitch: 1.03,
  },
  "legalis-ops": {
    agentId: "legalis-ops",
    geminiVoiceName: "Aoede",
    voiceLabel: "Counsel Clear",
    gender: "female",
    rate: 0.98,
    pitch: 1.0,
  },
  "legalis-legal": {
    agentId: "legalis-legal",
    geminiVoiceName: "Fenrir",
    voiceLabel: "Tamizh · Legal",
    gender: "male",
    rate: 0.98,
    pitch: 0.93,
  },
  legalis: {
    agentId: "legalis",
    geminiVoiceName: "Fenrir",
    voiceLabel: "Tamizh · Legal",
    gender: "male",
    rate: 0.98,
    pitch: 0.93,
  },
  tamizh: {
    agentId: "tamizh",
    geminiVoiceName: "Fenrir",
    voiceLabel: "Tamizh · Legal",
    gender: "male",
    rate: 0.98,
    pitch: 0.93,
  },
  jordan: {
    agentId: "jordan",
    geminiVoiceName: "Orus",
    voiceLabel: "Technical Partner",
    gender: "male",
    rate: 1.0,
    pitch: 0.96,
  },
  layla: {
    agentId: "layla",
    geminiVoiceName: "Aoede",
    voiceLabel: "Execution Partner",
    gender: "female",
    rate: 1.02,
    pitch: 1.06,
  },
  marcus: {
    agentId: "marcus",
    geminiVoiceName: "Fenrir",
    voiceLabel: "Operator CFO",
    gender: "male",
    rate: 0.97,
    pitch: 0.9,
  },
  elena: {
    agentId: "elena",
    geminiVoiceName: "Kore",
    voiceLabel: "Editorial GTM",
    gender: "female",
    rate: 1.02,
    pitch: 1.04,
  },
  devon: {
    agentId: "devon",
    geminiVoiceName: "Puck",
    voiceLabel: "Systems Architect",
    gender: "male",
    rate: 1.05,
    pitch: 0.98,
  },
  nadia: {
    agentId: "nadia",
    geminiVoiceName: "Leda",
    voiceLabel: "Discovery Lead",
    gender: "female",
    rate: 1.01,
    pitch: 1.05,
  },
};

export function getAgentVoiceProfile(agentId?: string | null): AgentVoiceProfile {
  if (agentId) {
    const normalized = agentId.trim().toLowerCase();
    if (AGENT_VOICE_MAP[normalized]) {
      return AGENT_VOICE_MAP[normalized];
    }
    if (AGENT_VOICE_MAP[agentId]) {
      return AGENT_VOICE_MAP[agentId];
    }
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
