import "server-only";

import { GoogleGenAI, Modality, type GoogleGenAIOptions } from "@google/genai";
import type { PracticeConfiguration } from "@/features/practice/scenarios";
import { readGeminiEnvironment, type GeminiEnvironment } from "@/lib/ai/gemini-config";
import { buildLiveSystemInstruction } from "@/lib/ai/live-instructions";
import { GEMINI_LIVE_API_VERSION } from "@/lib/ai/live-api-version";

export const GEMINI_TOKEN_API_VERSION = GEMINI_LIVE_API_VERSION;
export const GEMINI_REQUEST_TIMEOUT_MS = 8_000;
export const TOKEN_SESSION_TTL_MS = 10 * 60 * 1_000;
export const TOKEN_NEW_SESSION_TTL_MS = 60 * 1_000;

export type GeminiProviderErrorCode =
  | "LIVE_DISABLED"
  | "MISSING_CREDENTIALS"
  | "INVALID_CONFIGURATION"
  | "AUTHENTICATION_FAILED"
  | "QUOTA_EXHAUSTED"
  | "MODEL_UNAVAILABLE"
  | "PROVIDER_TIMEOUT"
  | "NETWORK_FAILURE"
  | "UNEXPECTED_PROVIDER_RESPONSE";

export class GeminiProviderError extends Error {
  constructor(readonly code: GeminiProviderErrorCode) {
    super(code);
    this.name = "GeminiProviderError";
  }
}

export type LiveTokenResult = {
  token: string;
  model: string;
  expireTime: string;
  newSessionExpireTime: string;
};

type TokenClient = Pick<GoogleGenAI, "authTokens">;
export type GeminiClientFactory = (apiKey: string) => TokenClient;

export function buildGeminiSdkOptions(apiKey: string): GoogleGenAIOptions {
  return {
    apiKey,
    httpOptions: {
      apiVersion: GEMINI_TOKEN_API_VERSION,
      timeout: GEMINI_REQUEST_TIMEOUT_MS,
    },
  };
}

function createSdkClient(apiKey: string): TokenClient {
  return new GoogleGenAI(buildGeminiSdkOptions(apiKey));
}

function stringField(error: unknown, field: "code" | "name" | "message"): string | undefined {
  if (typeof error !== "object" || error === null || !(field in error)) return undefined;
  const value = (error as Record<string, unknown>)[field];
  return typeof value === "string" ? value : undefined;
}

function numberField(error: unknown, field: "status" | "statusCode"): number | undefined {
  if (typeof error !== "object" || error === null || !(field in error)) return undefined;
  const value = (error as Record<string, unknown>)[field];
  return typeof value === "number" ? value : undefined;
}

export function classifyGeminiProviderError(error: unknown): GeminiProviderError {
  const status = numberField(error, "status") ?? numberField(error, "statusCode");
  const code = stringField(error, "code")?.toUpperCase() ?? "";
  const name = stringField(error, "name")?.toLowerCase() ?? "";
  const message = stringField(error, "message")?.toLowerCase() ?? "";

  const detail = `${code} ${message}`;
  if (
    status === 404 ||
    /model.{0,60}(not found|unavailable|not available|not enabled|not supported|permission)|(?:not found|unavailable).{0,40}model/.test(detail)
  ) {
    return new GeminiProviderError("MODEL_UNAVAILABLE");
  }
  if (status === 429 || /quota|resource_exhausted|rate.?limit/.test(detail)) {
    return new GeminiProviderError("QUOTA_EXHAUSTED");
  }
  if (status === 401 || status === 403 || /api.?key|unauthenticated|permission_denied|permission denied/.test(detail)) {
    return new GeminiProviderError("AUTHENTICATION_FAILED");
  }
  if (
    status === 408 || status === 504 ||
    /timeout|timed.?out|etimedout|aborterror/.test(`${name} ${code} ${message}`)
  ) {
    return new GeminiProviderError("PROVIDER_TIMEOUT");
  }
  if (
    /fetch failed|network|econnreset|econnrefused|enotfound|socket|eai_again/.test(
      `${name} ${code} ${message}`,
    ) || (status !== undefined && status >= 500)
  ) {
    return new GeminiProviderError("NETWORK_FAILURE");
  }

  return new GeminiProviderError("UNEXPECTED_PROVIDER_RESPONSE");
}

function isTokenConfigurationValid(environment: GeminiEnvironment): boolean {
  return environment.liveModelSupported;
}

export function createGeminiProvider(
  clientFactory: GeminiClientFactory = createSdkClient,
  now: () => number = Date.now,
) {
  let cachedKey: string | undefined;
  let cachedClient: TokenClient | undefined;

  function getClient(apiKey: string): TokenClient {
    if (!cachedClient || cachedKey !== apiKey) {
      cachedClient = clientFactory(apiKey);
      cachedKey = apiKey;
    }
    return cachedClient;
  }

  async function createLiveToken(
    configuration: PracticeConfiguration,
    environment: GeminiEnvironment = readGeminiEnvironment(),
  ): Promise<LiveTokenResult> {
    if (!environment.liveEnabled) throw new GeminiProviderError("LIVE_DISABLED");
    if (!environment.apiKey) throw new GeminiProviderError("MISSING_CREDENTIALS");
    if (!isTokenConfigurationValid(environment)) {
      throw new GeminiProviderError("INVALID_CONFIGURATION");
    }

    const issuedAt = now();
    const expireTime = new Date(issuedAt + TOKEN_SESSION_TTL_MS).toISOString();
    const newSessionExpireTime = new Date(issuedAt + TOKEN_NEW_SESSION_TTL_MS).toISOString();
    const systemInstruction = buildLiveSystemInstruction(configuration);

    try {
      const token = await getClient(environment.apiKey).authTokens.create({
        config: {
          uses: 1,
          expireTime,
          newSessionExpireTime,
          liveConnectConstraints: {
            model: environment.liveModel,
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              sessionResumption: {},
              systemInstruction: { parts: [{ text: systemInstruction }] },
            },
          },
        },
      });

      if (
        typeof token.name !== "string" ||
        !/^auth_tokens\/[A-Za-z0-9._-]+$/.test(token.name) ||
        (token.expireTime !== undefined && !Number.isFinite(Date.parse(token.expireTime))) ||
        (token.newSessionExpireTime !== undefined && !Number.isFinite(Date.parse(token.newSessionExpireTime)))
      ) {
        throw new GeminiProviderError("UNEXPECTED_PROVIDER_RESPONSE");
      }

      return {
        token: token.name,
        model: environment.liveModel,
        expireTime: token.expireTime ?? expireTime,
        newSessionExpireTime: token.newSessionExpireTime ?? newSessionExpireTime,
      };
    } catch (error) {
      if (error instanceof GeminiProviderError) throw error;
      throw classifyGeminiProviderError(error);
    }
  }

  return { createLiveToken };
}

export const geminiProvider = createGeminiProvider();
