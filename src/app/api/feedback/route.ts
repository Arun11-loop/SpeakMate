import { apiError, jsonResponse } from "@/lib/api/json-response";
import {
  BoundedJsonError,
  MAX_FEEDBACK_REQUEST_BYTES,
  readBoundedJson,
} from "@/lib/api/bounded-json";
import { createFixedWindowLimiter } from "@/lib/api/fixed-window-limiter";
import { hasValidLocalBearer, isLocalSameOriginRequest } from "@/lib/api/local-token-access";
import { readGeminiEnvironment } from "@/lib/ai/gemini-config";
import { validateFeedbackRequest } from "@/lib/ai/feedback-contract";
import {
  geminiFeedbackProvider,
  GeminiFeedbackProviderError,
} from "@/lib/ai/gemini-feedback-provider";

const MAX_FEEDBACK_REQUESTS_PER_MINUTE = 10;

function providerErrorResponse(error: GeminiFeedbackProviderError): Response {
  switch (error.code) {
    case "FEEDBACK_DISABLED":
      return apiError("GEMINI_FEEDBACK_DISABLED", "Gemini personalized feedback is disabled.", 503);
    case "MISSING_CREDENTIALS":
      return apiError("GEMINI_NOT_CONFIGURED", "Gemini credentials are not configured on the server.", 503);
    case "INVALID_CONFIGURATION":
      return apiError("GEMINI_CONFIGURATION_INVALID", "Gemini feedback model configuration is invalid.", 503);
    case "AUTHENTICATION_FAILED":
      return apiError("GEMINI_AUTHENTICATION_FAILED", "Gemini rejected the server credentials.", 502);
    case "QUOTA_EXHAUSTED":
      return apiError("GEMINI_QUOTA_EXHAUSTED", "Gemini quota is unavailable for this request.", 429);
    case "MODEL_UNAVAILABLE":
      return apiError("GEMINI_MODEL_UNAVAILABLE", "The configured Gemini feedback model is unavailable to this project.", 503);
    case "PROVIDER_TIMEOUT":
      return apiError("GEMINI_TIMEOUT", "Gemini did not respond before the request timed out.", 504);
    case "NETWORK_FAILURE":
      return apiError("GEMINI_UNAVAILABLE", "Gemini could not be reached. Try again later.", 503);
    case "UNEXPECTED_PROVIDER_RESPONSE":
      return apiError("GEMINI_RESPONSE_INVALID", "Gemini returned an invalid or ungrounded feedback response.", 502);
  }
}

export function createFeedbackPostHandler(
  provider: Pick<typeof geminiFeedbackProvider, "generateFeedback"> = geminiFeedbackProvider,
  rateLimiter = createFixedWindowLimiter(MAX_FEEDBACK_REQUESTS_PER_MINUTE, 60_000),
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
    if (!environment.feedbackEnabled) {
      return apiError("GEMINI_FEEDBACK_DISABLED", "Gemini personalized feedback is disabled.", 503);
    }
    if (!environment.apiKeyConfigured) {
      return apiError("GEMINI_NOT_CONFIGURED", "Gemini credentials are not configured on the server.", 503);
    }
    if (!environment.tokenIssuerSecretValid || !environment.tokenIssuerSecret) {
      return apiError(
        "LOCAL_TOKEN_ISSUER_NOT_CONFIGURED",
        "A valid local authorization secret is required.",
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
      requestBody = await readBoundedJson(request, MAX_FEEDBACK_REQUEST_BYTES);
    } catch (error) {
      if (error instanceof BoundedJsonError && error.code === "BODY_TOO_LARGE") {
        return apiError("REQUEST_TOO_LARGE", "The feedback request body must be 32 KB or smaller.", 413);
      }
      return apiError("INVALID_JSON", "The request body must be valid UTF-8 JSON.", 400);
    }

    const validation = validateFeedbackRequest(requestBody);
    if (!validation.ok) {
      return apiError(validation.code, validation.message, 400);
    }

    const rateLimit = rateLimiter.consume("local-gemini-feedback");
    if (!rateLimit.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Too many feedback requests. Wait before trying again.",
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) },
      );
    }

    try {
      const feedback = await provider.generateFeedback(validation.value, environment);
      return jsonResponse({ feedback });
    } catch (error) {
      if (error instanceof GeminiFeedbackProviderError) {
        return providerErrorResponse(error);
      }
      return apiError("GEMINI_UNAVAILABLE", "Gemini feedback generation failed.", 503);
    }
  };
}

export const POST = createFeedbackPostHandler();
