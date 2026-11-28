import { describe, expect, it } from "vitest";
import {
  DEFAULT_FEEDBACK_MODEL,
  DEFAULT_LIVE_MODEL,
  readGeminiEnvironment,
} from "@/lib/ai/gemini-config";

describe("readGeminiEnvironment", () => {
  it("keeps the keyless default disabled and reports documented models", () => {
    const environment = readGeminiEnvironment({});

    expect(environment.apiKeyConfigured).toBe(false);
    expect(environment.liveEnabled).toBe(false);
    expect(environment.liveModel).toBe(DEFAULT_LIVE_MODEL);
    expect(environment.feedbackModel).toBe(DEFAULT_FEEDBACK_MODEL);
    expect(environment.liveModelSupported).toBe(true);
    expect(environment.feedbackModelSupported).toBe(true);
    expect(environment.configurationIssues).toEqual([]);
  });

  it("trims server credentials for internal use", () => {
    const environment = readGeminiEnvironment({
      GEMINI_API_KEY: "  fake-test-key  ",
      GEMINI_TOKEN_ISSUER_SECRET: "  a".repeat(20),
      GEMINI_LIVE_ENABLED: "true",
    });

    expect(environment.apiKey).toBe("fake-test-key");
    expect(environment.apiKeyConfigured).toBe(true);
    expect(environment.tokenIssuerSecretConfigured).toBe(true);
    expect(environment.tokenIssuerSecretValid).toBe(true);
  });

  it("treats blank values as unset", () => {
    const environment = readGeminiEnvironment({
      GEMINI_API_KEY: "  ",
      GEMINI_TOKEN_ISSUER_SECRET: " ",
    });

    expect(environment.apiKey).toBeUndefined();
    expect(environment.tokenIssuerSecretConfigured).toBe(false);
    expect(environment.tokenIssuerSecretValid).toBe(false);
  });

  it("rejects unknown models and invalid enable flags without throwing", () => {
    const environment = readGeminiEnvironment({
      GEMINI_LIVE_MODEL: "gemini-unapproved-live",
      GEMINI_FEEDBACK_MODEL: "gemini-unapproved-feedback",
      GEMINI_LIVE_ENABLED: "yes",
    });

    expect(environment.liveModelSupported).toBe(false);
    expect(environment.feedbackModelSupported).toBe(false);
    expect(environment.liveEnabled).toBe(false);
    expect(environment.configurationIssues).toEqual([
      "LIVE_MODEL_UNSUPPORTED",
      "FEEDBACK_MODEL_UNSUPPORTED",
      "LIVE_ENABLED_INVALID",
    ]);
  });

  it("rejects a configured local issuer secret that is too short", () => {
    const environment = readGeminiEnvironment({ GEMINI_TOKEN_ISSUER_SECRET: "short" });

    expect(environment.tokenIssuerSecretConfigured).toBe(true);
    expect(environment.tokenIssuerSecretValid).toBe(false);
    expect(environment.configurationIssues).toContain("TOKEN_ISSUER_SECRET_INVALID");
  });
});
