import {
  validatePracticeConfiguration,
  type Difficulty,
  type LanguagePreference,
  type PracticeConfiguration,
  type ScenarioId,
  type TechnicalAudience,
} from "@/features/practice/scenarios";
import type { SessionAttempt } from "@/features/practice/session-analytics";

export const MAX_FEEDBACK_RESPONSES = 20;
export const MAX_RESPONSE_TEXT_CHARS = 2_000;
export const MAX_COACH_QUESTION_CHARS = 500;
export const MAX_TOTAL_TRANSCRIPT_CHARS = 12_000;
export const MAX_SESSION_ID_CHARS = 80;

export const COMMUNICATION_DIMENSIONS = [
  "clarity",
  "structure",
  "grammar",
  "vocabulary",
  "relevance",
  "audience-adaptation",
  "specificity",
  "conciseness",
] as const;

export type CommunicationDimension = (typeof COMMUNICATION_DIMENSIONS)[number];

export type FeedbackPracticeMode = "browser" | "gemini-live";

export type FeedbackLearnerResponse = {
  id: string;
  promptIndex: number;
  source: "speech" | "typed";
  recognitionSource?: "browser" | "gemini";
  completion: "completed" | "incomplete";
  originalText?: string;
  text: string;
  edited: boolean;
  listeningDurationMs: number | null;
  coachQuestion?: string;
};

export type FeedbackMeasurements = {
  recognizedWordCount: number | null;
  estimatedSpeakingPaceWpm: number | null;
  recognizedFillerCount: number | null;
  potentialFillerPhraseCount: number | null;
  fillerOccurrencesPer100Words: number | null;
  actualSessionDurationMs: number | null;
  aggregateListeningDurationMs: number | null;
  completedResponseCount: number;
  completedSpeechResponseCount: number;
  incompleteResponseCount: number;
  typedResponseCount: number;
  spokenResponseCount: number;
};

export type FeedbackRequestPayload = {
  sessionId: string;
  scenario: ScenarioId;
  audience?: TechnicalAudience;
  difficulty: Difficulty;
  language: LanguagePreference;
  practiceMode: FeedbackPracticeMode;
  attempt: SessionAttempt;
  responses: FeedbackLearnerResponse[];
  measurements: FeedbackMeasurements;
};

export type FeedbackObservation = {
  title: string;
  dimension: CommunicationDimension;
  evidenceQuote: string;
  responseId: string;
  explanation: string;
};

export type FeedbackTechnique = {
  name: string;
  description: string;
  whyItFits: string;
};

export type FeedbackImprovementGoal = {
  id: string;
  dimension: CommunicationDimension;
  goal: string;
  successCriteria: string;
};

export type FeedbackRetryChallenge = {
  id: string;
  prompt: string;
  focus: string;
  targetDimension: CommunicationDimension;
};

export type PersonalizedFeedback = {
  schemaVersion: 1;
  source: "gemini";
  model: string;
  assessmentKind: "ai-assessed";
  sessionId: string;
  scenarioId: ScenarioId;
  attempt: SessionAttempt;
  overallSummary: string;
  strengths: FeedbackObservation[];
  improvements: FeedbackObservation[];
  audienceAdvice: string;
  technique: FeedbackTechnique;
  improvementGoal: FeedbackImprovementGoal;
  retryChallenge: FeedbackRetryChallenge;
  limitationsNote: string;
};

export type FeedbackValidationResult =
  | { ok: true; value: FeedbackRequestPayload; configuration: PracticeConfiguration }
  | { ok: false; code: "INVALID_FEEDBACK_REQUEST" | "EMPTY_SESSION"; message: string };

export const FEEDBACK_RESPONSE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "overallSummary",
    "strengths",
    "improvements",
    "audienceAdvice",
    "technique",
    "improvementGoal",
    "retryChallenge",
    "limitationsNote",
  ],
  properties: {
    overallSummary: {
      type: "string",
      description: "2-3 sentence constructive qualitative summary grounded in the learner's responses.",
    },
    strengths: {
      type: "array",
      minItems: 1,
      maxItems: 2,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "dimension", "evidenceQuote", "responseId", "explanation"],
        properties: {
          title: { type: "string" },
          dimension: { type: "string", enum: [...COMMUNICATION_DIMENSIONS] },
          evidenceQuote: {
            type: "string",
            description: "Exact verbatim excerpt copied from one of the learner's responses.",
          },
          responseId: { type: "string" },
          explanation: { type: "string" },
        },
      },
    },
    improvements: {
      type: "array",
      minItems: 1,
      maxItems: 2,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "dimension", "evidenceQuote", "responseId", "explanation"],
        properties: {
          title: { type: "string" },
          dimension: { type: "string", enum: [...COMMUNICATION_DIMENSIONS] },
          evidenceQuote: {
            type: "string",
            description: "Exact verbatim excerpt copied from one of the learner's responses.",
          },
          responseId: { type: "string" },
          explanation: { type: "string" },
        },
      },
    },
    audienceAdvice: { type: "string" },
    technique: {
      type: "object",
      additionalProperties: false,
      required: ["name", "description", "whyItFits"],
      properties: {
        name: { type: "string" },
        description: { type: "string" },
        whyItFits: { type: "string" },
      },
    },
    improvementGoal: {
      type: "object",
      additionalProperties: false,
      required: ["dimension", "goal", "successCriteria"],
      properties: {
        dimension: { type: "string", enum: [...COMMUNICATION_DIMENSIONS] },
        goal: { type: "string" },
        successCriteria: { type: "string" },
      },
    },
    retryChallenge: {
      type: "object",
      additionalProperties: false,
      required: ["prompt", "focus", "targetDimension"],
      properties: {
        prompt: { type: "string" },
        focus: { type: "string" },
        targetDimension: { type: "string", enum: [...COMMUNICATION_DIMENSIONS] },
      },
    },
    limitationsNote: { type: "string" },
  },
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(record: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  return Object.keys(record).every((key) => allowed.has(key));
}

function boundedString(value: unknown, maxLength: number, allowEmpty = false): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!allowEmpty && trimmed.length === 0) return undefined;
  if (value.length > maxLength) return undefined;
  return trimmed;
}

function nullableNonNegativeNumber(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return value;
}

function nonNegativeInt(value: unknown, max = 10_000): number | undefined {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > max) {
    return undefined;
  }
  return value;
}

function parseAttempt(value: unknown): SessionAttempt | undefined {
  if (!isRecord(value)) return undefined;
  if (!hasOnlyKeys(value, new Set(["kind", "number", "baselineSessionId"]))) return undefined;
  const kind = value.kind;
  if (kind !== "baseline" && kind !== "retry") return undefined;
  const number = nonNegativeInt(value.number, 1_000);
  if (number === undefined || number < 1) return undefined;
  const baselineSessionId = boundedString(value.baselineSessionId, MAX_SESSION_ID_CHARS);
  if (!baselineSessionId) return undefined;
  return { kind, number, baselineSessionId };
}

function parseLearnerResponse(value: unknown): FeedbackLearnerResponse | undefined {
  if (!isRecord(value)) return undefined;
  const allowed = new Set([
    "id",
    "promptIndex",
    "source",
    "recognitionSource",
    "completion",
    "originalText",
    "text",
    "edited",
    "listeningDurationMs",
    "coachQuestion",
  ]);
  if (!hasOnlyKeys(value, allowed)) return undefined;

  const id = boundedString(value.id, MAX_SESSION_ID_CHARS);
  const promptIndex = nonNegativeInt(value.promptIndex, 100);
  const source = value.source;
  const completion = value.completion;
  const edited = value.edited;
  const text = boundedString(value.text, MAX_RESPONSE_TEXT_CHARS, true);
  const listeningDurationMs = nullableNonNegativeNumber(value.listeningDurationMs);

  if (!id || promptIndex === undefined) return undefined;
  if (source !== "speech" && source !== "typed") return undefined;
  if (completion !== "completed") return undefined;
  if (typeof edited !== "boolean") return undefined;
  if (text === undefined || listeningDurationMs === undefined) return undefined;

  let recognitionSource: "browser" | "gemini" | undefined;
  if (value.recognitionSource !== undefined) {
    if (source !== "speech") return undefined;
    if (value.recognitionSource !== "browser" && value.recognitionSource !== "gemini") return undefined;
    recognitionSource = value.recognitionSource;
  }

  let originalText: string | undefined;
  if (value.originalText !== undefined) {
    if (source !== "speech") return undefined;
    originalText = boundedString(value.originalText, MAX_RESPONSE_TEXT_CHARS, true);
    if (originalText === undefined) return undefined;
  }

  if (source === "typed" && listeningDurationMs !== null) return undefined;
  if (source === "speech" && (originalText === undefined || recognitionSource === undefined)) return undefined;
  if (source === "speech" && !edited && originalText !== text) return undefined;

  let coachQuestion: string | undefined;
  if (value.coachQuestion !== undefined) {
    coachQuestion = boundedString(value.coachQuestion, MAX_COACH_QUESTION_CHARS, true);
    if (coachQuestion === undefined) return undefined;
    if (!coachQuestion) coachQuestion = undefined;
  }

  return {
    id,
    promptIndex,
    source,
    ...(recognitionSource ? { recognitionSource } : {}),
    completion,
    ...(originalText !== undefined ? { originalText } : {}),
    text,
    edited,
    listeningDurationMs,
    ...(coachQuestion ? { coachQuestion } : {}),
  };
}

function parseMeasurements(value: unknown): FeedbackMeasurements | undefined {
  if (!isRecord(value)) return undefined;
  const allowed = new Set([
    "recognizedWordCount",
    "estimatedSpeakingPaceWpm",
    "recognizedFillerCount",
    "potentialFillerPhraseCount",
    "fillerOccurrencesPer100Words",
    "actualSessionDurationMs",
    "aggregateListeningDurationMs",
    "completedResponseCount",
    "completedSpeechResponseCount",
    "incompleteResponseCount",
    "typedResponseCount",
    "spokenResponseCount",
  ]);
  if (!hasOnlyKeys(value, allowed)) return undefined;

  const recognizedWordCount = nullableNonNegativeNumber(value.recognizedWordCount);
  const estimatedSpeakingPaceWpm = nullableNonNegativeNumber(value.estimatedSpeakingPaceWpm);
  const recognizedFillerCount = nullableNonNegativeNumber(value.recognizedFillerCount);
  const potentialFillerPhraseCount = nullableNonNegativeNumber(value.potentialFillerPhraseCount);
  const fillerOccurrencesPer100Words = nullableNonNegativeNumber(value.fillerOccurrencesPer100Words);
  const actualSessionDurationMs = nullableNonNegativeNumber(value.actualSessionDurationMs);
  const aggregateListeningDurationMs = nullableNonNegativeNumber(value.aggregateListeningDurationMs);
  const completedResponseCount = nonNegativeInt(value.completedResponseCount, MAX_FEEDBACK_RESPONSES);
  const completedSpeechResponseCount = nonNegativeInt(value.completedSpeechResponseCount, MAX_FEEDBACK_RESPONSES);
  const incompleteResponseCount = nonNegativeInt(value.incompleteResponseCount, MAX_FEEDBACK_RESPONSES);
  const typedResponseCount = nonNegativeInt(value.typedResponseCount, MAX_FEEDBACK_RESPONSES);
  const spokenResponseCount = nonNegativeInt(value.spokenResponseCount, MAX_FEEDBACK_RESPONSES);

  if (
    recognizedWordCount === undefined ||
    estimatedSpeakingPaceWpm === undefined ||
    recognizedFillerCount === undefined ||
    potentialFillerPhraseCount === undefined ||
    fillerOccurrencesPer100Words === undefined ||
    actualSessionDurationMs === undefined ||
    aggregateListeningDurationMs === undefined ||
    completedResponseCount === undefined ||
    completedSpeechResponseCount === undefined ||
    incompleteResponseCount === undefined ||
    typedResponseCount === undefined ||
    spokenResponseCount === undefined
  ) {
    return undefined;
  }

  return {
    recognizedWordCount,
    estimatedSpeakingPaceWpm,
    recognizedFillerCount,
    potentialFillerPhraseCount,
    fillerOccurrencesPer100Words,
    actualSessionDurationMs,
    aggregateListeningDurationMs,
    completedResponseCount,
    completedSpeechResponseCount,
    incompleteResponseCount,
    typedResponseCount,
    spokenResponseCount,
  };
}

export function hasUsableLearnerEvidence(responses: readonly FeedbackLearnerResponse[]): boolean {
  return responses.some((response) => response.completion === "completed" && (response.text.trim().length > 0 || (response.originalText?.trim().length ?? 0) > 0));
}

export function validateFeedbackRequest(body: unknown): FeedbackValidationResult {
  if (!isRecord(body)) {
    return { ok: false, code: "INVALID_FEEDBACK_REQUEST", message: "Provide a valid JSON feedback request." };
  }

  const allowed = new Set([
    "sessionId",
    "scenario",
    "audience",
    "difficulty",
    "language",
    "practiceMode",
    "attempt",
    "responses",
    "measurements",
  ]);
  if (!hasOnlyKeys(body, allowed)) {
    return { ok: false, code: "INVALID_FEEDBACK_REQUEST", message: "Unsupported fields in feedback request." };
  }

  if (body.audience !== undefined && typeof body.audience !== "string") {
    return { ok: false, code: "INVALID_FEEDBACK_REQUEST", message: "Audience must be a supported string." };
  }
  const configInput: Record<string, string | string[] | undefined> = {};
  if (typeof body.scenario === "string") configInput.scenario = body.scenario;
  if (typeof body.difficulty === "string") configInput.difficulty = body.difficulty;
  if (typeof body.language === "string") configInput.language = body.language;
  if (typeof body.audience === "string") configInput.audience = body.audience;

  const configuration = validatePracticeConfiguration(configInput);
  if (!configuration) {
    return {
      ok: false,
      code: "INVALID_FEEDBACK_REQUEST",
      message: "Provide a supported scenario, difficulty, language, and audience when required.",
    };
  }

  const sessionId = boundedString(body.sessionId, MAX_SESSION_ID_CHARS);
  const practiceMode = body.practiceMode;
  const attempt = parseAttempt(body.attempt);
  const measurements = parseMeasurements(body.measurements);

  if (!sessionId || (practiceMode !== "browser" && practiceMode !== "gemini-live") || !attempt || !measurements) {
    return {
      ok: false,
      code: "INVALID_FEEDBACK_REQUEST",
      message: "Provide valid session metadata, practice mode, and measurements.",
    };
  }

  if (!Array.isArray(body.responses) || body.responses.length > MAX_FEEDBACK_RESPONSES) {
    return {
      ok: false,
      code: "INVALID_FEEDBACK_REQUEST",
      message: `Provide between 1 and ${MAX_FEEDBACK_RESPONSES} learner responses.`,
    };
  }

  if (body.responses.length === 0) {
    return {
      ok: false,
      code: "EMPTY_SESSION",
      message: "More practice evidence is required before generating feedback.",
    };
  }

  const responses: FeedbackLearnerResponse[] = [];
  let totalChars = 0;
  const responseIds = new Set<string>();
  for (const item of body.responses) {
    const parsed = parseLearnerResponse(item);
    if (!parsed) {
      return {
        ok: false,
        code: "INVALID_FEEDBACK_REQUEST",
        message: "One or more learner responses are malformed or exceed length limits.",
      };
    }
    if (responseIds.has(parsed.id) || (parsed.source === "speech" &&
      parsed.recognitionSource !== (practiceMode === "browser" ? "browser" : "gemini")) ||
      (practiceMode === "gemini-live" && (parsed.source !== "speech" || parsed.listeningDurationMs !== null))) {
      return { ok: false, code: "INVALID_FEEDBACK_REQUEST", message: "Response IDs or sources do not match the session." };
    }
    responseIds.add(parsed.id);
    totalChars += parsed.text.length + (parsed.originalText?.length ?? 0) + (parsed.coachQuestion?.length ?? 0);
    if (totalChars > MAX_TOTAL_TRANSCRIPT_CHARS) {
      return {
        ok: false,
        code: "INVALID_FEEDBACK_REQUEST",
        message: "Combined transcript length exceeds the maximum allowed size.",
      };
    }
    responses.push(parsed);
  }

  if (!hasUsableLearnerEvidence(responses)) {
    return {
      ok: false,
      code: "EMPTY_SESSION",
      message: "More practice evidence is required before generating feedback.",
    };
  }

  return {
    ok: true,
    configuration,
    value: {
      sessionId,
      scenario: configuration.scenarioId,
      ...(configuration.technicalAudience ? { audience: configuration.technicalAudience } : {}),
      difficulty: configuration.difficulty,
      language: configuration.language,
      practiceMode,
      attempt,
      responses,
      measurements,
    },
  };
}

function isDimension(value: unknown): value is CommunicationDimension {
  return typeof value === "string" && (COMMUNICATION_DIMENSIONS as readonly string[]).includes(value);
}

function cleanText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) return undefined;
  return trimmed;
}

export function findMatchingLearnerResponse(
  evidenceQuote: string,
  preferredResponseId: string,
  responses: readonly FeedbackLearnerResponse[],
): FeedbackLearnerResponse | undefined {
  if (evidenceQuote.trim().length < 3) return undefined;
  return responses.find((response) => response.id === preferredResponseId &&
    response.completion === "completed" &&
    [response.text, response.originalText].some((text) => text?.includes(evidenceQuote)));
}

function parseObservations(
  rawList: unknown,
  responses: readonly FeedbackLearnerResponse[],
): FeedbackObservation[] | undefined {
  if (!Array.isArray(rawList)) return undefined;
  const grounded: FeedbackObservation[] = [];

  for (const item of rawList.slice(0, 2)) {
    if (!isRecord(item)) return undefined;
    const title = cleanText(item.title, 160);
    const dimension = item.dimension;
    const evidenceQuote = cleanText(item.evidenceQuote, 400);
    const responseId = cleanText(item.responseId, MAX_SESSION_ID_CHARS) ?? "";
    const explanation = cleanText(item.explanation, 600);

    if (!title || !isDimension(dimension) || !evidenceQuote || !explanation) {
      continue;
    }

    const matched = findMatchingLearnerResponse(evidenceQuote, responseId, responses);
    if (!matched) {
      // Safely omit unsupported observations whose quote is not in supplied learner responses.
      continue;
    }

    grounded.push({
      title,
      dimension,
      evidenceQuote,
      responseId: matched.id,
      explanation,
    });
  }

  return grounded;
}

export function validateAndGroundFeedbackResponse(
  raw: unknown,
  request: FeedbackRequestPayload,
  model: string,
): PersonalizedFeedback | undefined {
  if (!isRecord(raw)) return undefined;

  const overallSummary = cleanText(raw.overallSummary, 800);
  const audienceAdvice = cleanText(raw.audienceAdvice, 600);
  const limitationsNote = cleanText(raw.limitationsNote, 600);

  if (!overallSummary || !audienceAdvice || !limitationsNote) return undefined;

  const strengths = parseObservations(raw.strengths, request.responses);
  const improvements = parseObservations(raw.improvements, request.responses);
  if (!strengths || !improvements) return undefined;
  if (strengths.length === 0 || improvements.length === 0) return undefined;

  if (!isRecord(raw.technique)) return undefined;
  const techniqueName = cleanText(raw.technique.name, 140);
  const techniqueDescription = cleanText(raw.technique.description, 500);
  const techniqueWhy = cleanText(raw.technique.whyItFits, 500);
  if (!techniqueName || !techniqueDescription || !techniqueWhy) return undefined;

  if (!isRecord(raw.improvementGoal)) return undefined;
  const goalDimension = raw.improvementGoal.dimension;
  const goalText = cleanText(raw.improvementGoal.goal, 400);
  const goalCriteria = cleanText(raw.improvementGoal.successCriteria, 400);
  if (!isDimension(goalDimension) || !goalText || !goalCriteria) return undefined;

  if (!isRecord(raw.retryChallenge)) return undefined;
  const retryPrompt = cleanText(raw.retryChallenge.prompt, 500);
  const retryFocus = cleanText(raw.retryChallenge.focus, 300);
  const retryDimension = raw.retryChallenge.targetDimension;
  if (!retryPrompt || !retryFocus || !isDimension(retryDimension)) return undefined;

  return {
    schemaVersion: 1,
    source: "gemini",
    model,
    assessmentKind: "ai-assessed",
    sessionId: request.sessionId,
    scenarioId: request.scenario,
    attempt: request.attempt,
    overallSummary,
    strengths,
    improvements,
    audienceAdvice,
    technique: {
      name: techniqueName,
      description: techniqueDescription,
      whyItFits: techniqueWhy,
    },
    improvementGoal: {
      id: `${request.sessionId}:goal`,
      dimension: goalDimension,
      goal: goalText,
      successCriteria: goalCriteria,
    },
    retryChallenge: {
      id: `${request.sessionId}:retry`,
      prompt: retryPrompt,
      focus: retryFocus,
      targetDimension: retryDimension,
    },
    limitationsNote,
  };
}
