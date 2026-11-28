import { apiError, jsonResponse } from "@/lib/api/json-response";
import { readBoundedJson, BoundedJsonError } from "@/lib/api/bounded-json";
import { createFixedWindowLimiter } from "@/lib/api/fixed-window-limiter";
import { hasValidLocalBearer, isLocalSameOriginRequest } from "@/lib/api/local-token-access";
import { readGeminiEnvironment } from "@/lib/ai/gemini-config";
import { geminiProvider, GeminiProviderError } from "@/lib/ai/gemini-provider";
import { validatePracticeConfiguration, type PracticeConfiguration } from "@/features/practice/scenarios";

const MAX_TOKENS_PER_MINUTE = 5;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePracticeConfiguration(value: unknown): PracticeConfiguration | undefined {
  if (!isRecord(value)) return undefined;
  const allowedKeys = new Set(["scenario", "difficulty", "language", "audience"]);
  const values: Record<string, string | string[] | undefined> = {};

  for (const [key, item] of Object.entries(value)) {
    if (!allowedKeys.has(key) || typeof item !== "string") return undefined;
    values[key] = item;
  }

  return validatePracticeConfiguration(values);
}

function providerErrorResponse(error: GeminiProviderError): Response {
  switch (error.code) {
    case "LIVE_DISABLED":
      return apiError("GEMINI_LIVE_DISABLED", "Gemini Live token issuance is disabled.", 503);
    case "MISSING_CREDENTIALS":
      return apiError("GEMINI_NOT_CONFIGURED", "Gemini credentials are not configured on the server.", 503);
    case "INVALID_CONFIGURATION":
      return apiError("GEMINI_CONFIGURATION_INVALID", "Gemini model configuration is invalid.", 503);
    case "AUTHENTICATION_FAILED":
      return apiError("GEMINI_AUTHENTICATION_FAILED", "Gemini rejected the server credentials.", 502);
    case "QUOTA_EXHAUSTED":
      return apiError("GEMINI_QUOTA_EXHAUSTED", "Gemini quota is unavailable for this request.", 429);
    case "MODEL_UNAVAILABLE":
      return apiError("GEMINI_MODEL_UNAVAILABLE", "The configured Gemini model is unavailable to this project.", 503);
    case "PROVIDER_TIMEOUT":
      return apiError("GEMINI_TIMEOUT", "Gemini did not respond before the request timed out.", 504);
    case "NETWORK_FAILURE":
      return apiError("GEMINI_UNAVAILABLE", "Gemini could not be reached. Try again later.", 503);
    case "UNEXPECTED_PROVIDER_RESPONSE":
      return apiError("GEMINI_RESPONSE_INVALID", "Gemini returned an unexpected response.", 502);
  }
}

export function createTokenPostHandler(
  provider: Pick<typeof geminiProvider, "createLiveToken"> = geminiProvider,
  rateLimiter = createFixedWindowLimiter(MAX_TOKENS_PER_MINUTE, 60_000),
) {
  return async function POST(request: Request): Promise<Response> {
    if (process.env.NODE_ENV !== "development") {
      return apiError("LOCAL_DEVELOPMENT_ONLY", "This endpoint is available only in local development.", 404);
    }

    if (!isLocalSameOriginRequest(request)) {
      return apiError("LOCAL_ORIGIN_REQUIRED", "Use the same-origin local development URL.", 403);
    }

    const environment = readGeminiEnvironment();
    if (environment.configurationIssues.length > 0) {
      return apiError("GEMINI_CONFIGURATION_INVALID", "Gemini configuration needs correction.", 503);
    }
    if (!environment.liveEnabled) {
      return apiError("GEMINI_LIVE_DISABLED", "Gemini Live token issuance is disabled.", 503);
    }
    if (!environment.apiKeyConfigured) {
      return apiError("GEMINI_NOT_CONFIGURED", "Gemini credentials are not configured on the server.", 503);
    }
    if (!environment.tokenIssuerSecretValid || !environment.tokenIssuerSecret) {
      return apiError(
        "LOCAL_TOKEN_ISSUER_NOT_CONFIGURED",
        "A valid local token-issuer secret is required.",
        503,
      );
    }
    if (!hasValidLocalBearer(request, environment.tokenIssuerSecret)) {
      return apiError("UNAUTHORIZED", "A valid local authorization token is required.", 401);
    }

    const contentType = request.headers.get("content-type") ?? "";
    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return apiError("UNSUPPORTED_MEDIA_TYPE", "Send a JSON request body.", 415);
    }

    let requestBody: unknown;
    try {
      requestBody = await readBoundedJson(request);
    } catch (error) {
      if (error instanceof BoundedJsonError && error.code === "BODY_TOO_LARGE") {
        return apiError("REQUEST_TOO_LARGE", "The request body must be 4 KB or smaller.", 413);
      }
      return apiError("INVALID_JSON", "The request body must be valid UTF-8 JSON.", 400);
    }

    const configuration = parsePracticeConfiguration(requestBody);
    if (!configuration) {
      return apiError(
        "INVALID_PRACTICE_CONFIGURATION",
        "Provide a supported scenario, difficulty, language, and audience when required.",
        400,
      );
    }

    const rateLimit = rateLimiter.consume("local-gemini-token-issuer");
    if (!rateLimit.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Too many local token requests. Wait before trying again.",
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) },
      );
    }

    try {
      const issued = await provider.createLiveToken(configuration, environment);
      return jsonResponse({
        token: issued.token,
        tokenType: "ephemeral",
        model: issued.model,
        expireTime: issued.expireTime,
        newSessionExpireTime: issued.newSessionExpireTime,
      });
    } catch (error) {
      if (error instanceof GeminiProviderError) return providerErrorResponse(error);
      return apiError("GEMINI_UNAVAILABLE", "Gemini token issuance failed.", 503);
    }
  };
}

export const POST = createTokenPostHandler();
