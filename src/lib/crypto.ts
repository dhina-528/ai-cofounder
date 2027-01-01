import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ENVELOPE_PREFIX = "enc:v1:";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function resolveKey(rawKey?: string): Buffer | null {
  const candidate = (rawKey ?? process.env.ENCRYPTION_KEY ?? "").trim();
  if (!candidate) {
    return null;
  }

  if (/^[0-9a-fA-F]{64}$/.test(candidate)) {
    return Buffer.from(candidate, "hex");
  }

  const base64Buf = Buffer.from(candidate, "base64");
  if (base64Buf.length === 32 && base64Buf.toString("base64").replace(/=+$/, "") === candidate.replace(/=+$/, "")) {
    return base64Buf;
  }

  // Enforce strong key format in production; allow SHA-256 derivation only in dev/test.
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Invalid ENCRYPTION_KEY format in production. Provide a 64-character hex string or a 32-byte base64 key."
    );
  }
  return createHash("sha256").update(candidate, "utf8").digest();
}

export function isEncryptionConfigured(keyOverride?: string): boolean {
  return resolveKey(keyOverride) !== null;
}

/**
 * Encrypts a sensitive string (e.g. Telegram bot token or Discord webhook URL) using AES-256-GCM.
 * Returns "" for empty input. Throws a descriptive error if ENCRYPTION_KEY is missing for non-empty secrets.
 */
export function encryptSecret(plaintext: string, keyOverride?: string): string {
  if (!plaintext) {
    return "";
  }

  const key = resolveKey(keyOverride);
  if (!key) {
    throw new Error(
      "ENCRYPTION_KEY is not configured. Set ENCRYPTION_KEY before persisting encrypted channel credentials."
    );
  }

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENVELOPE_PREFIX}${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

/**
 * Decrypts a secret produced by encryptSecret().
 * Gracefully returns "" when input is empty or ENCRYPTION_KEY is not configured.
 */
export function decryptSecret(payload: string, keyOverride?: string): string {
  if (!payload) {
    return "";
  }

  const key = resolveKey(keyOverride);
  if (!key) {
    return "";
  }

  if (!payload.startsWith(ENVELOPE_PREFIX)) {
    throw new Error("Invalid encrypted secret format.");
  }

  const body = payload.slice(ENVELOPE_PREFIX.length);
  const parts = body.split(":");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted secret payload.");
  }

  const [ivB64, authTagB64, ciphertextB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(authTagB64, "base64");
  const ciphertext = Buffer.from(ciphertextB64, "base64");

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error("Invalid encrypted secret parameters.");
  }

  const decipher = createDecipheriv("aes-256-gcm", key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

/**
 * Safe decryption wrapper that returns null if decryption fails, ciphertext is
 * malformed, or ENCRYPTION_KEY is absent/mismatched.
 */
export function safeDecryptSecret(
  payload: string | null | undefined,
  keyOverride?: string
): string | null {
  if (!payload) {
    return null;
  }
  if (!isEncryptionConfigured(keyOverride)) {
    return null;
  }
  try {
    return decryptSecret(payload, keyOverride);
  } catch {
    return null;
  }
}

/** Backwards-compatible alias for safeDecryptSecret(). */
export const tryDecryptSecret = safeDecryptSecret;

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function generateSecureToken(byteLength = 32): string {
  return randomBytes(byteLength).toString("hex");
}
