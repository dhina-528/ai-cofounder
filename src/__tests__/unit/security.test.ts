import { describe, it, expect, beforeEach } from "vitest";
import {
  encryptSecret,
  decryptSecret,
  hashToken,
  generateSecureToken,
} from "@/lib/security/crypto";
import {
  checkRateLimit,
  resetRateLimitsForTests,
} from "@/lib/security/rate-limit";

describe("Security utilities", () => {
  beforeEach(() => {
    resetRateLimitsForTests();
  });

  it("encrypts and decrypts secrets symmetrically with AES-256-GCM", () => {
    const original = "sk-test-secret-api-key-12345";
    const encrypted = encryptSecret(original);
    expect(encrypted).not.toBe(original);
    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(original);
  });

  it("produces different ciphertexts for the same plaintext due to random IV", () => {
    const a = encryptSecret("same-secret");
    const b = encryptSecret("same-secret");
    expect(a).not.toBe(b);
  });

  it("throws on malformed encrypted payload", () => {
    expect(() => decryptSecret("not-valid")).toThrow();
  });

  it("hashes tokens deterministically with SHA-256", () => {
    const token = generateSecureToken(16);
    expect(token).toHaveLength(32);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toBe(token);
  });

  it("enforces sliding window rate limits", () => {
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit("test-key", 3, 60_000).allowed).toBe(true);
    }
    const blocked = checkRateLimit("test-key", 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });
});
