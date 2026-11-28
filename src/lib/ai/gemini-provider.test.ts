import { describe, expect, it, vi } from "vitest";
import type { CreateAuthTokenParameters } from "@google/genai";
import type { PracticeConfiguration } from "@/features/practice/scenarios";
import { readGeminiEnvironment } from "@/lib/ai/gemini-config";
import {
  buildGeminiSdkOptions,
  classifyGeminiProviderError,
  createGeminiProvider,
  GEMINI_REQUEST_TIMEOUT_MS,
  GEMINI_TOKEN_API_VERSION,
  GeminiProviderError,
  TOKEN_NEW_SESSION_TTL_MS,
  TOKEN_SESSION_TTL_MS,
  type GeminiClientFactory,
} from "@/lib/ai/gemini-provider";

const practiceConfiguration: PracticeConfiguration = {
  scenarioId: "technical-project",
  difficulty: "guided",
  language: "english-kannada",
  technicalAudience: "recruiter",
};

function enabledEnvironment(overrides: Record<string, string | undefined> = {}) {
  return readGeminiEnvironment({
    GEMINI_API_KEY: "fake-gemini-test-key",
    GEMINI_LIVE_ENABLED: "true",
    GEMINI_TOKEN_ISSUER_SECRET: "a".repeat(43),
    ...overrides,
  });
}

function makeProvider(tokenCreate = vi.fn().mockResolvedValue({
  name: "auth_tokens/ephemeral-test-token",
  expireTime: "2026-11-28T10:10:00.000Z",
  newSessionExpireTime: "2026-11-28T10:01:00.000Z",
})) {
  const clientFactory: GeminiClientFactory = () => ({
    authTokens: { create: tokenCreate },
  }) as unknown as ReturnType<GeminiClientFactory>;
  return { provider: createGeminiProvider(clientFactory, () => Date.parse("2026-11-28T10:00:00.000Z")), tokenCreate };
}

describe("Gemini SDK configuration", () => {
  it("uses the official Live token API version and a bounded timeout", () => {
    expect(buildGeminiSdkOptions("fake-key")).toEqual({
      apiKey: "fake-key",
      httpOptions: {
        apiVersion: GEMINI_TOKEN_API_VERSION,
        timeout: GEMINI_REQUEST_TIMEOUT_MS,
      },
    });
    expect(GEMINI_TOKEN_API_VERSION).toBe("v1alpha");
    expect(GEMINI_REQUEST_TIMEOUT_MS).toBe(8_000);
  });
});

describe("createGeminiProvider", () => {
  it("creates a single-use token constrained to the configured model and SpeakMate session", async () => {
    const { provider, tokenCreate } = makeProvider();
    const result = await provider.createLiveToken(practiceConfiguration, enabledEnvironment());
    const params = tokenCreate.mock.calls[0]?.[0] as CreateAuthTokenParameters;
    const config = params.config;
    const liveConfig = config?.liveConnectConstraints?.config;
    const systemInstruction = liveConfig?.systemInstruction as { parts?: Array<{ text?: string }> };

    expect(result).toEqual({
      token: "auth_tokens/ephemeral-test-token",
      model: "gemini-3.8-live",
      expireTime: "2026-11-28T10:10:00.000Z",
      newSessionExpireTime: "2026-11-28T10:01:00.000Z",
    });
    expect(config?.uses).toBe(1);
    expect(config?.expireTime).toBe(
      new Date(Date.parse("2026-11-28T10:00:00.000Z") + TOKEN_SESSION_TTL_MS).toISOString(),
    );
    expect(config?.newSessionExpireTime).toBe(
      new Date(Date.parse("2026-11-28T10:00:00.000Z") + TOKEN_NEW_SESSION_TTL_MS).toISOString(),
    );
    expect(config?.liveConnectConstraints?.model).toBe("gemini-3.8-live");
    expect(liveConfig?.responseModalities).toEqual(["AUDIO"]);
    expect(liveConfig?.inputAudioTranscription).toEqual({});
    expect(liveConfig?.outputAudioTranscription).toEqual({});
    expect(liveConfig?.sessionResumption).toEqual({});
    expect(systemInstruction.parts?.[0]?.text).toContain("Technical Project");
    expect(systemInstruction.parts?.[0]?.text).toContain("Recruiter");
    expect(systemInstruction.parts?.[0]?.text).toContain("Kannada");
    expect(JSON.stringify(result)).not.toContain("fake-gemini-test-key");
  });

  it("does not initialize or call the SDK when Live is disabled", async () => {
    const factory = vi.fn<GeminiClientFactory>();
    const provider = createGeminiProvider(factory);

    await expect(provider.createLiveToken(practiceConfiguration, enabledEnvironment({
      GEMINI_LIVE_ENABLED: "false",
    }))).rejects.toMatchObject({ code: "LIVE_DISABLED" });
    expect(factory).not.toHaveBeenCalled();
  });

  it("does not initialize the SDK when credentials are missing", async () => {
    const factory = vi.fn<GeminiClientFactory>();
    const provider = createGeminiProvider(factory);

    await expect(provider.createLiveToken(practiceConfiguration, enabledEnvironment({
      GEMINI_API_KEY: "",
    }))).rejects.toMatchObject({ code: "MISSING_CREDENTIALS" });
    expect(factory).not.toHaveBeenCalled();
  });

  it("rejects unsupported Live models before contacting the SDK", async () => {
    const factory = vi.fn<GeminiClientFactory>();
    const provider = createGeminiProvider(factory);

    await expect(provider.createLiveToken(practiceConfiguration, enabledEnvironment({
      GEMINI_LIVE_MODEL: "unapproved-model",
    }))).rejects.toMatchObject({ code: "INVALID_CONFIGURATION" });
    expect(factory).not.toHaveBeenCalled();
  });

  it("lazily creates one client per configured API key", async () => {
    const tokenCreate = vi.fn().mockResolvedValue({ name: "auth_tokens/one" });
    const clientFactory = vi.fn<GeminiClientFactory>(() => ({
      authTokens: { create: tokenCreate },
    }) as unknown as ReturnType<GeminiClientFactory>);
    const provider = createGeminiProvider(clientFactory);

    await provider.createLiveToken(practiceConfiguration, enabledEnvironment());
    await provider.createLiveToken(practiceConfiguration, enabledEnvironment());
    await provider.createLiveToken(practiceConfiguration, enabledEnvironment({ GEMINI_API_KEY: "another-fake-key" }));

    expect(clientFactory).toHaveBeenCalledTimes(2);
    expect(tokenCreate).toHaveBeenCalledTimes(3);
  });

  it("converts malformed token responses into a sanitized provider error", async () => {
    const { provider } = makeProvider(vi.fn().mockResolvedValue({ name: "AIza-fake-permanent-key" }));

    await expect(provider.createLiveToken(practiceConfiguration, enabledEnvironment()))
      .rejects.toMatchObject({ code: "UNEXPECTED_PROVIDER_RESPONSE" });
  });

  it("rejects malformed expiry fields from the provider", async () => {
    const { provider } = makeProvider(vi.fn().mockResolvedValue({
      name: "auth_tokens/ephemeral-test-token",
      expireTime: "not-a-date",
    }));

    await expect(provider.createLiveToken(practiceConfiguration, enabledEnvironment()))
      .rejects.toMatchObject({ code: "UNEXPECTED_PROVIDER_RESPONSE" });
  });
});

describe("classifyGeminiProviderError", () => {
  it.each([
    [{ status: 401, message: "private api key abc" }, "AUTHENTICATION_FAILED"],
    [{ status: 429, message: "quota exceeded" }, "QUOTA_EXHAUSTED"],
    [{ status: 404, message: "model missing" }, "MODEL_UNAVAILABLE"],
    [{ status: 403, message: "Model is not available to this project" }, "MODEL_UNAVAILABLE"],
    [{ name: "TimeoutError", message: "secret token timeout" }, "PROVIDER_TIMEOUT"],
    [{ code: "ECONNRESET", message: "private transcript network failure" }, "NETWORK_FAILURE"],
    [{ message: "private transcript unexpected response" }, "UNEXPECTED_PROVIDER_RESPONSE"],
  ] as const)("maps provider failures without retaining raw details", (providerError, code) => {
    const sanitized = classifyGeminiProviderError(providerError);

    expect(sanitized).toBeInstanceOf(GeminiProviderError);
    expect(sanitized.code).toBe(code);
    expect(sanitized.message).toBe(code);
    expect(sanitized.message).not.toMatch(/private|secret|transcript|abc/i);
  });
});
