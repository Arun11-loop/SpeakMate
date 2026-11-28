import "server-only";

export const DEFAULT_LIVE_MODEL = "gemini-3.8-live";
export const DEFAULT_FEEDBACK_MODEL = "gemini-3.5-flash-lite";

export const SUPPORTED_LIVE_MODELS = [
  "gemini-3.8-live",
  "gemini-3.1-flash-live-preview",
] as const;

export const SUPPORTED_FEEDBACK_MODELS = ["gemini-3.5-flash-lite"] as const;

export type SupportedLiveModel = (typeof SUPPORTED_LIVE_MODELS)[number];
export type SupportedFeedbackModel = (typeof SUPPORTED_FEEDBACK_MODELS)[number];
export type GeminiConfigurationIssue =
  | "LIVE_MODEL_UNSUPPORTED"
  | "FEEDBACK_MODEL_UNSUPPORTED"
  | "LIVE_ENABLED_INVALID"
  | "FEEDBACK_ENABLED_INVALID"
  | "TOKEN_ISSUER_SECRET_INVALID";

export type GeminiEnvironment = {
  apiKey?: string;
  liveModel: string;
  feedbackModel: string;
  liveEnabled: boolean;
  feedbackEnabled: boolean;
  tokenIssuerSecret?: string;
  apiKeyConfigured: boolean;
  liveModelSupported: boolean;
  feedbackModelSupported: boolean;
  tokenIssuerSecretConfigured: boolean;
  tokenIssuerSecretValid: boolean;
  configurationIssues: GeminiConfigurationIssue[];
};

type EnvironmentSource = Readonly<Record<string, string | undefined>>;

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function isOneOf<const T extends readonly string[]>(value: string, options: T): value is T[number] {
  return (options as readonly string[]).includes(value);
}

export function readGeminiEnvironment(source: EnvironmentSource = process.env): GeminiEnvironment {
  const apiKey = clean(source.GEMINI_API_KEY);
  const liveModel = clean(source.GEMINI_LIVE_MODEL) ?? DEFAULT_LIVE_MODEL;
  const feedbackModel = clean(source.GEMINI_FEEDBACK_MODEL) ?? DEFAULT_FEEDBACK_MODEL;
  const liveEnabledValue = clean(source.GEMINI_LIVE_ENABLED) ?? "false";
  const liveEnabledIsValid = liveEnabledValue === "true" || liveEnabledValue === "false";
  const liveEnabled = liveEnabledValue === "true";
  const feedbackEnabledValue = clean(source.GEMINI_FEEDBACK_ENABLED) ?? "false";
  const feedbackEnabledIsValid = feedbackEnabledValue === "true" || feedbackEnabledValue === "false";
  const feedbackEnabled = feedbackEnabledValue === "true";
  const tokenIssuerSecret = clean(source.GEMINI_TOKEN_ISSUER_SECRET);
  const liveModelSupported = isOneOf(liveModel, SUPPORTED_LIVE_MODELS);
  const feedbackModelSupported = isOneOf(feedbackModel, SUPPORTED_FEEDBACK_MODELS);
  const tokenIssuerSecretConfigured = tokenIssuerSecret !== undefined;
  const tokenIssuerSecretValid =
    tokenIssuerSecret !== undefined && tokenIssuerSecret.length >= 32 && tokenIssuerSecret.length <= 256;

  const configurationIssues: GeminiConfigurationIssue[] = [];
  if (!liveModelSupported) configurationIssues.push("LIVE_MODEL_UNSUPPORTED");
  if (!feedbackModelSupported) configurationIssues.push("FEEDBACK_MODEL_UNSUPPORTED");
  if (!liveEnabledIsValid) configurationIssues.push("LIVE_ENABLED_INVALID");
  if (!feedbackEnabledIsValid) configurationIssues.push("FEEDBACK_ENABLED_INVALID");
  if (tokenIssuerSecretConfigured && !tokenIssuerSecretValid) {
    configurationIssues.push("TOKEN_ISSUER_SECRET_INVALID");
  }

  return {
    apiKey,
    liveModel,
    feedbackModel,
    liveEnabled,
    feedbackEnabled,
    tokenIssuerSecret,
    apiKeyConfigured: apiKey !== undefined,
    liveModelSupported,
    feedbackModelSupported,
    tokenIssuerSecretConfigured,
    tokenIssuerSecretValid,
    configurationIssues,
  };
}
