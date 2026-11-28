import type { PracticeConfiguration } from "@/features/practice/scenarios";
import type {
  SessionAttempt,
  SessionSpeechAnalytics,
} from "@/features/practice/session-analytics";
import type { TranscriptEntry } from "@/features/practice/transcript";
import { validateAndGroundFeedbackResponse, type FeedbackLearnerResponse, type FeedbackPracticeMode, type FeedbackRequestPayload, type PersonalizedFeedback } from "@/lib/ai/feedback-contract";

export type PublicFeedbackConfig = {
  enabled: boolean;
  available: boolean;
  model: string;
  modelSupported: boolean;
  localAuthorizationConfigured: boolean;
};

export function parsePublicFeedbackConfig(value: unknown): PublicFeedbackConfig | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const features = (value as Record<string, unknown>).features;
  if (typeof features !== "object" || features === null) return undefined;
  const gemini = (features as Record<string, unknown>).gemini;
  if (typeof gemini !== "object" || gemini === null) return undefined;
  const feedback = (gemini as Record<string, unknown>).feedback;
  if (typeof feedback !== "object" || feedback === null) return undefined;
  const record = feedback as Record<string, unknown>;
  if (
    typeof record.enabled !== "boolean" ||
    typeof record.available !== "boolean" ||
    typeof record.model !== "string" ||
    typeof record.modelSupported !== "boolean" ||
    typeof record.localAuthorizationConfigured !== "boolean"
  ) {
    return undefined;
  }
  return {
    enabled: record.enabled,
    available: record.available,
    model: record.model,
    modelSupported: record.modelSupported,
    localAuthorizationConfigured: record.localAuthorizationConfigured,
  };
}

export function extractLiveCoachQuestions(
  messages: readonly { id: string; role: "learner" | "coach"; text: string }[],
): Record<string, string> {
  const map: Record<string, string> = {};
  let lastCoachQuestion: string | undefined;

  for (const message of messages) {
    if (message.role === "coach") {
      const cleaned = message.text.trim();
      // A missing coach transcription breaks the association; do not guess.
      lastCoachQuestion = cleaned || undefined;
    } else if (message.role === "learner") {
      if (lastCoachQuestion) map[message.id] = lastCoachQuestion;
      // A coach turn may be context for the immediately following response only.
      // Do not attach stale context to later unpaired learner turns.
      lastCoachQuestion = undefined;
    }
  }

  return map;
}

export function hasCompletedFeedbackEvidence(transcripts: readonly TranscriptEntry[]): boolean {
  return transcripts.some((entry) => entry.completion === "completed" &&
    Boolean(entry.text.trim() || entry.originalText?.trim()));
}

// A new session or edited evidence must reset consent, authorization, and feedback.
// This key stays in React memory; it is not sent or persisted.
export function feedbackIsolationKey(input: {
  sessionId: string;
  practiceMode: FeedbackPracticeMode;
  configuration: PracticeConfiguration;
  attempt: SessionAttempt;
  transcripts: readonly TranscriptEntry[];
  coachQuestions?: Readonly<Record<string, string>>;
}): string {
  return JSON.stringify([input.sessionId, input.practiceMode, input.configuration,
    input.attempt, input.transcripts, input.coachQuestions ?? null]);
}

export function buildFeedbackRequestPayload(input: {
  sessionId: string;
  practiceMode: FeedbackPracticeMode;
  configuration: PracticeConfiguration;
  attempt: SessionAttempt;
  transcripts: readonly TranscriptEntry[];
  analytics: SessionSpeechAnalytics;
  coachQuestions?: Readonly<Record<string, string>>;
}): FeedbackRequestPayload {
  const responses: FeedbackLearnerResponse[] = input.transcripts.filter((entry) => entry.completion === "completed").map((entry) => {
    const coachQuestion =
      input.practiceMode === "browser"
        ? entry.prompt
        : input.coachQuestions?.[entry.id];

    const recognitionSource =
      entry.source === "speech"
        ? (entry.recognitionSource ?? (input.practiceMode === "gemini-live" ? "gemini" : "browser"))
        : undefined;

    return {
      id: entry.id,
      promptIndex: entry.promptIndex,
      source: entry.source,
      ...(recognitionSource ? { recognitionSource } : {}),
      completion: entry.completion,
      ...(entry.source === "speech" && entry.originalText !== undefined
        ? { originalText: entry.originalText }
        : {}),
      text: entry.text,
      edited: entry.corrected,
      listeningDurationMs: entry.durationUnavailable || entry.source === "typed"
        ? null
        : entry.listeningDurationMs,
      ...(coachQuestion?.trim() ? { coachQuestion: coachQuestion.trim() } : {}),
    };
  });

  return {
    sessionId: input.sessionId,
    scenario: input.configuration.scenarioId,
    ...(input.configuration.technicalAudience
      ? { audience: input.configuration.technicalAudience }
      : {}),
    difficulty: input.configuration.difficulty,
    language: input.configuration.language,
    practiceMode: input.practiceMode,
    attempt: input.attempt,
    responses,
    measurements: {
      recognizedWordCount: input.analytics.recognizedWordCount,
      estimatedSpeakingPaceWpm: input.analytics.estimatedSpeakingPaceWpm,
      recognizedFillerCount: input.analytics.recognizedFillerCount,
      potentialFillerPhraseCount: input.analytics.potentialFillerPhraseCount,
      fillerOccurrencesPer100Words: input.analytics.fillerOccurrencesPer100Words,
      actualSessionDurationMs: input.analytics.actualSessionDurationMs,
      aggregateListeningDurationMs: input.analytics.aggregateListeningDurationMs,
      completedResponseCount: input.analytics.completedResponseCount,
      completedSpeechResponseCount: input.analytics.completedSpeechResponseCount,
      incompleteResponseCount: input.analytics.incompleteResponseCount,
      typedResponseCount: input.analytics.typedResponseCount,
      spokenResponseCount: input.analytics.spokenResponseCount,
    },
  };
}

export function buildFeedbackFetchInit(
  payload: FeedbackRequestPayload,
  issuerSecret: string,
  signal?: AbortSignal,
): RequestInit {
  return {
    method: "POST",
    cache: "no-store",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${issuerSecret}`,
    },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  };
}

export function parseFeedbackApiResponse(value: unknown, request: FeedbackRequestPayload): PersonalizedFeedback | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const feedback = (value as Record<string, unknown>).feedback;
  if (typeof feedback !== "object" || feedback === null || Array.isArray(feedback)) return undefined;
  const record = feedback as Record<string, unknown>;
  if (record.schemaVersion !== 1 || record.source !== "gemini" ||
      record.assessmentKind !== "ai-assessed" || record.sessionId !== request.sessionId ||
      record.scenarioId !== request.scenario || typeof record.model !== "string") return undefined;
  return validateAndGroundFeedbackResponse(record, request, record.model);
}

export function sanitizedFeedbackApiError(status: number, body: unknown): string {
  const code =
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof (body as { error?: { code?: unknown } }).error?.code === "string"
      ? (body as { error: { code: string } }).error.code
      : undefined;

  if (status === 401 || code === "UNAUTHORIZED") {
    return "The local authorization secret was rejected. Check the secret and try again, or use the rule-based coaching below.";
  }
  if (status === 429 && code === "RATE_LIMITED") {
    return "Too many local feedback requests were sent. Wait a minute before trying again, or use the rule-based coaching below.";
  }
  if (status === 429 || code === "GEMINI_QUOTA_EXHAUSTED") {
    return "Gemini free-tier quota is currently unavailable. Use the rule-based coaching below.";
  }
  if (status === 504 || code === "GEMINI_TIMEOUT") {
    return "Gemini feedback timed out. Your session review and rule-based coaching remain available below.";
  }
  if (code === "GEMINI_FEEDBACK_DISABLED" || code === "GEMINI_NOT_CONFIGURED") {
    return "Personalized Gemini feedback is disabled or not configured on the server. Use the rule-based coaching below.";
  }
  if (code === "EMPTY_SESSION") {
    return "More practice evidence is required before generating personalized feedback.";
  }
  if (status === 502 || code === "GEMINI_RESPONSE_INVALID" || code === "GEMINI_AUTHENTICATION_FAILED") {
    return "Gemini could not produce a verified feedback response. Use the rule-based coaching below.";
  }
  return "Personalized Gemini feedback is unavailable right now. Your session review and rule-based coaching remain available below.";
}
