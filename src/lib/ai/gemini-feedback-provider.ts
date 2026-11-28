import "server-only";

import { GoogleGenAI, type GoogleGenAIOptions } from "@google/genai";
import { readGeminiEnvironment, type GeminiEnvironment } from "@/lib/ai/gemini-config";
import { classifyGeminiProviderError, GeminiProviderError } from "@/lib/ai/gemini-provider";
import {
  FEEDBACK_RESPONSE_JSON_SCHEMA,
  validateAndGroundFeedbackResponse,
  type FeedbackRequestPayload,
  type PersonalizedFeedback,
} from "@/lib/ai/feedback-contract";
import {
  buildFeedbackSystemInstruction,
  buildFeedbackUserPrompt,
} from "@/lib/ai/feedback-instructions";

export const GEMINI_FEEDBACK_API_VERSION = "v1beta";
export const GEMINI_FEEDBACK_TIMEOUT_MS = 45_000;

export class GeminiFeedbackProviderError extends Error {
  constructor(
    readonly code:
      | "FEEDBACK_DISABLED"
      | "MISSING_CREDENTIALS"
      | "INVALID_CONFIGURATION"
      | "AUTHENTICATION_FAILED"
      | "QUOTA_EXHAUSTED"
      | "MODEL_UNAVAILABLE"
      | "PROVIDER_TIMEOUT"
      | "NETWORK_FAILURE"
      | "UNEXPECTED_PROVIDER_RESPONSE",
  ) {
    super(code);
    this.name = "GeminiFeedbackProviderError";
  }
}

type FeedbackClient = Pick<GoogleGenAI, "models">;
export type GeminiFeedbackClientFactory = (apiKey: string) => FeedbackClient;

export function buildFeedbackSdkOptions(apiKey: string): GoogleGenAIOptions {
  return {
    apiKey,
    httpOptions: {
      apiVersion: GEMINI_FEEDBACK_API_VERSION,
      timeout: GEMINI_FEEDBACK_TIMEOUT_MS,
    },
  };
}

function createFeedbackSdkClient(apiKey: string): FeedbackClient {
  return new GoogleGenAI(buildFeedbackSdkOptions(apiKey));
}

function mapSharedProviderError(error: GeminiProviderError): GeminiFeedbackProviderError {
  switch (error.code) {
    case "LIVE_DISABLED":
      return new GeminiFeedbackProviderError("FEEDBACK_DISABLED");
    default:
      return new GeminiFeedbackProviderError(error.code);
  }
}

export function createGeminiFeedbackProvider(
  clientFactory: GeminiFeedbackClientFactory = createFeedbackSdkClient,
) {
  let cachedKey: string | undefined;
  let cachedClient: FeedbackClient | undefined;

  function getClient(apiKey: string): FeedbackClient {
    if (!cachedClient || cachedKey !== apiKey) {
      cachedClient = clientFactory(apiKey);
      cachedKey = apiKey;
    }
    return cachedClient;
  }

  async function generateFeedback(
    request: FeedbackRequestPayload,
    environment: GeminiEnvironment = readGeminiEnvironment(),
  ): Promise<PersonalizedFeedback> {
    if (!environment.feedbackEnabled) {
      throw new GeminiFeedbackProviderError("FEEDBACK_DISABLED");
    }
    if (!environment.apiKey) {
      throw new GeminiFeedbackProviderError("MISSING_CREDENTIALS");
    }
    if (!environment.feedbackModelSupported) {
      throw new GeminiFeedbackProviderError("INVALID_CONFIGURATION");
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GEMINI_FEEDBACK_TIMEOUT_MS);

    try {
      const response = await getClient(environment.apiKey).models.generateContent({
        model: environment.feedbackModel,
        contents: buildFeedbackUserPrompt(request),
        config: {
          systemInstruction: buildFeedbackSystemInstruction(request),
          responseMimeType: "application/json",
          responseJsonSchema: FEEDBACK_RESPONSE_JSON_SCHEMA,
          temperature: 0.3,
          maxOutputTokens: 1_200,
          abortSignal: controller.signal,
        },
      });

      if (controller.signal.aborted) throw new GeminiFeedbackProviderError("PROVIDER_TIMEOUT");
      const rawText = response.text;
      if (typeof rawText !== "string" || !rawText.trim()) {
        throw new GeminiFeedbackProviderError("UNEXPECTED_PROVIDER_RESPONSE");
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        throw new GeminiFeedbackProviderError("UNEXPECTED_PROVIDER_RESPONSE");
      }

      const validated = validateAndGroundFeedbackResponse(
        parsedJson,
        request,
        environment.feedbackModel,
      );
      if (!validated) {
        throw new GeminiFeedbackProviderError("UNEXPECTED_PROVIDER_RESPONSE");
      }

      return validated;
    } catch (error) {
      if (controller.signal.aborted) throw new GeminiFeedbackProviderError("PROVIDER_TIMEOUT");
      if (error instanceof GeminiFeedbackProviderError) throw error;
      if (error instanceof GeminiProviderError) throw mapSharedProviderError(error);
      throw mapSharedProviderError(classifyGeminiProviderError(error));
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return { generateFeedback };
}

export const geminiFeedbackProvider = createGeminiFeedbackProvider();
