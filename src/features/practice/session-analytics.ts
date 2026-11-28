import type { TranscriptCompletion, TranscriptEntry } from "./transcript";

const definiteFillerWords = new Set(["um", "umm", "uh", "uhh", "erm", "er"]);
const potentialFillerPhrases = [["you", "know"]] as const;
const MIN_WORDS_FOR_PACE = 3;
const MIN_LISTENING_MS_FOR_PACE = 1_000;
const MIN_WORDS_FOR_SESSION_FEEDBACK = 15;
const HIGH_FILLER_OCCURRENCES_PER_100 = 5;
const FAST_PACE_HEURISTIC_WPM = 180;

export type ResponseSpeechAnalysis = {
  responseId: string;
  promptIndex: number;
  source: TranscriptEntry["source"];
  completion: TranscriptCompletion;
  recognizedWordCount: number | null;
  estimatedSpeakingPaceWpm: number | null;
  recognizedFillerCount: number | null;
  potentialFillerPhraseCount: number | null;
  fillerOccurrencesPer100Words: number | null;
  listeningDurationMs: number | null;
};

export type SessionSpeechAnalytics = {
  responses: ResponseSpeechAnalysis[];
  recognizedWordCount: number | null;
  completedSpeechWordCount: number | null;
  estimatedSpeakingPaceWpm: number | null;
  recognizedFillerCount: number | null;
  completedSpeechFillerCount: number | null;
  potentialFillerPhraseCount: number | null;
  fillerOccurrencesPer100Words: number | null;
  completedSpeechFillerOccurrencesPer100Words: number | null;
  aggregateListeningDurationMs: number | null;
  completedResponseListeningDurationMs: number | null;
  unfinishedOrDiscardedListeningDurationMs: number | null;
  actualSessionDurationMs: number | null;
  completedResponseCount: number;
  completedSpeechResponseCount: number;
  incompleteResponseCount: number;
  typedResponseCount: number;
  spokenResponseCount: number;
  paceSampleResponseCount: number;
};

export type SessionAttempt = {
  kind: "baseline" | "retry";
  number: number;
  baselineSessionId: string;
};

export type SessionMetricName =
  | "recognizedWordCount"
  | "estimatedSpeakingPaceWpm"
  | "recognizedFillerCount"
  | "fillerOccurrencesPer100Words"
  | "aggregateListeningDurationMs";

/** Reserved for the future Compare stage; no comparison is calculated in this phase. */
export type SessionComparison = {
  baselineSessionId: string;
  retrySessionId: string;
  changes: Array<{
    metric: SessionMetricName;
    baselineValue: number | null;
    retryValue: number | null;
  }>;
};

export type PracticeSessionResult = {
  schemaVersion: 1;
  id: string;
  scenarioId: string;
  attempt: SessionAttempt;
  startedAt: number;
  completedAt: number;
  analytics: SessionSpeechAnalytics;
  transcripts: TranscriptEntry[];
  /** Undefined until the future Compare stage is implemented. */
  comparison?: SessionComparison;
};

export type SessionResultInput = {
  id: string;
  scenarioId: string;
  attempt: SessionAttempt;
  startedAt: number;
  completedAt: number;
  actualSessionDurationMs: number;
  aggregateListeningDurationMs: number;
  transcripts: readonly TranscriptEntry[];
};

export type RuleBasedSuggestion = {
  ruleId: "insufficient-speech" | "filler-frequency" | "fast-pace" | "example-structure";
  title: string;
  evidence: string;
  action: string;
};

function finiteDuration(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function finiteDurationSum(values: readonly number[]): number | null {
  let total = 0;
  for (const value of values) {
    if (!Number.isFinite(value) || value < 0) return null;
    total += value;
    if (!Number.isFinite(total)) return null;
  }
  return total;
}

function recognizedWords(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*/gu) ?? [];
}

export function countRecognizedWords(text: string): number {
  return recognizedWords(text).length;
}

export function countRecognizedFillers(text: string): {
  definiteCount: number;
  potentialPhraseCount: number;
} {
  const words = recognizedWords(text);
  let definiteCount = 0;
  let potentialPhraseCount = 0;
  const potentialWordIndexes = new Set<number>();

  for (const phrase of potentialFillerPhrases) {
    for (let index = 0; index <= words.length - phrase.length; index += 1) {
      if (phrase.every((word, offset) => words[index + offset] === word)) {
        potentialPhraseCount += 1;
        phrase.forEach((_, offset) => potentialWordIndexes.add(index + offset));
      }
    }
  }

  words.forEach((word, index) => {
    if (!potentialWordIndexes.has(index) && definiteFillerWords.has(word)) definiteCount += 1;
  });

  return { definiteCount, potentialPhraseCount };
}

function availableRecognizedText(entry: TranscriptEntry): string | null {
  if (entry.source !== "speech" || typeof entry.originalText !== "string" || !entry.originalText.trim()) {
    return null;
  }
  return entry.originalText;
}

function calculatePace(wordCount: number | null, duration: number | null): number | null {
  if (wordCount === null || duration === null || wordCount < MIN_WORDS_FOR_PACE || duration < MIN_LISTENING_MS_FOR_PACE) {
    return null;
  }
  const pace = wordCount / (duration / 60_000);
  return Number.isFinite(pace) ? Math.round(pace) : null;
}

function analyzeResponse(entry: TranscriptEntry): ResponseSpeechAnalysis {
  if (entry.source === "typed") {
    return {
      responseId: entry.id,
      promptIndex: entry.promptIndex,
      source: entry.source,
      completion: entry.completion,
      recognizedWordCount: null,
      estimatedSpeakingPaceWpm: null,
      recognizedFillerCount: null,
      potentialFillerPhraseCount: null,
      fillerOccurrencesPer100Words: null,
      listeningDurationMs: null,
    };
  }

  const text = availableRecognizedText(entry);
  const duration = entry.durationUnavailable ? null : finiteDuration(entry.listeningDurationMs);
  if (text === null) {
    return {
      responseId: entry.id,
      promptIndex: entry.promptIndex,
      source: entry.source,
      completion: entry.completion,
      recognizedWordCount: null,
      estimatedSpeakingPaceWpm: null,
      recognizedFillerCount: null,
      potentialFillerPhraseCount: null,
      fillerOccurrencesPer100Words: null,
      listeningDurationMs: duration,
    };
  }

  const wordCount = countRecognizedWords(text);
  const fillers = countRecognizedFillers(text);
  const fillerRate = wordCount > 0 ? (fillers.definiteCount / wordCount) * 100 : null;
  const pace = entry.completion === "completed" ? calculatePace(wordCount, duration) : null;

  return {
    responseId: entry.id,
    promptIndex: entry.promptIndex,
    source: entry.source,
    completion: entry.completion,
    recognizedWordCount: wordCount,
    estimatedSpeakingPaceWpm: pace,
    recognizedFillerCount: fillers.definiteCount,
    potentialFillerPhraseCount: fillers.potentialPhraseCount,
    fillerOccurrencesPer100Words: fillerRate,
    listeningDurationMs: duration,
  };
}

export function analyzePracticeSession(input: {
  transcripts: readonly TranscriptEntry[];
  aggregateListeningDurationMs?: number | null;
  actualSessionDurationMs?: number | null;
  unfinishedOrDiscardedListeningDurationMs?: number | null;
}): SessionSpeechAnalytics {
  const responses = input.transcripts.map(analyzeResponse);
  const spoken = responses.filter((response) => response.source === "speech");
  const complete = responses.filter((response) => response.completion === "completed");
  const incomplete = responses.filter((response) => response.completion === "incomplete");
  const allSpeechTextAvailable = spoken.length > 0 && spoken.every((response) => response.recognizedWordCount !== null);
  const recognizedWordCount = allSpeechTextAvailable
    ? spoken.reduce((total, response) => total + (response.recognizedWordCount ?? 0), 0)
    : null;
  const allFillersAvailable = spoken.length > 0 && spoken.every((response) => response.recognizedFillerCount !== null);
  const recognizedFillerCount = allFillersAvailable
    ? spoken.reduce((total, response) => total + (response.recognizedFillerCount ?? 0), 0)
    : null;
  const potentialFillerPhraseCount = allFillersAvailable
    ? spoken.reduce((total, response) => total + (response.potentialFillerPhraseCount ?? 0), 0)
    : null;
  const fillerOccurrencesPer100Words = recognizedWordCount !== null && recognizedWordCount > 0 && recognizedFillerCount !== null
    ? (recognizedFillerCount / recognizedWordCount) * 100
    : null;
  const completedSpeech = responses.filter((response) => response.source === "speech" && response.completion === "completed");
  const completedTextAvailable = completedSpeech.length > 0 && completedSpeech.every((response) => response.recognizedWordCount !== null);
  const completedSpeechWordCount = completedTextAvailable
    ? completedSpeech.reduce((total, response) => total + (response.recognizedWordCount ?? 0), 0)
    : null;
  const completedFillerDataAvailable = completedSpeech.length > 0 && completedSpeech.every((response) => response.recognizedFillerCount !== null);
  const completedSpeechFillerCount = completedFillerDataAvailable
    ? completedSpeech.reduce((total, response) => total + (response.recognizedFillerCount ?? 0), 0)
    : null;
  const completedSpeechFillerOccurrencesPer100Words = completedSpeechWordCount !== null && completedSpeechWordCount > 0 && completedSpeechFillerCount !== null
    ? (completedSpeechFillerCount / completedSpeechWordCount) * 100
    : null;

  const paceSamples = responses.filter((response) => response.source === "speech" && response.completion === "completed" && response.estimatedSpeakingPaceWpm !== null);
  const paceSampleWordCount = paceSamples.reduce((total, response) => total + (response.recognizedWordCount ?? 0), 0);
  const paceSampleDuration = finiteDurationSum(paceSamples.map((response) => response.listeningDurationMs ?? 0));
  const estimatedSpeakingPaceWpm = calculatePace(paceSampleWordCount, paceSampleDuration);

  const completedSpeechResponses = responses.filter((response) => response.source === "speech" && response.completion === "completed");
  const incompleteSpeechResponses = responses.filter((response) => response.source === "speech" && response.completion === "incomplete");
  const completedSpeechDurations = completedSpeechResponses
    .map((response) => response.listeningDurationMs)
    .filter((duration): duration is number => duration !== null);
  const incompleteSpeechDurations = incompleteSpeechResponses
    .map((response) => response.listeningDurationMs)
    .filter((duration): duration is number => duration !== null);
  const everySpeechDurationAvailable = spoken.every((response) => response.listeningDurationMs !== null);
  const capturedSpeechDuration = everySpeechDurationAvailable
    ? finiteDurationSum(spoken.map((response) => response.listeningDurationMs ?? 0))
    : null;
  const measuredAggregate = finiteDuration(input.aggregateListeningDurationMs);
  const actualSessionDurationMs = finiteDuration(input.actualSessionDurationMs);
  const aggregateIsConsistent = measuredAggregate !== null &&
    capturedSpeechDuration !== null &&
    capturedSpeechDuration <= measuredAggregate &&
    (actualSessionDurationMs === null || measuredAggregate <= actualSessionDurationMs);
  const aggregateListeningDurationMs = aggregateIsConsistent ? measuredAggregate : null;
  const explicitUnfinished = finiteDuration(input.unfinishedOrDiscardedListeningDurationMs);
  const unassignedListening = explicitUnfinished ?? (aggregateListeningDurationMs === null
    ? null
    : capturedSpeechDuration === null ? null : Math.max(0, aggregateListeningDurationMs - capturedSpeechDuration));
  const incompleteDuration = incompleteSpeechResponses.length === incompleteSpeechDurations.length
    ? finiteDurationSum(incompleteSpeechDurations)
    : null;
  const unfinishedOrDiscardedListeningDurationMs = unassignedListening === null
    ? (incompleteSpeechResponses.length > 0 ? incompleteDuration : null)
    : incompleteDuration === null
      ? null
      : finiteDurationSum([incompleteDuration, unassignedListening]);

  return {
    responses,
    recognizedWordCount,
    completedSpeechWordCount,
    estimatedSpeakingPaceWpm,
    recognizedFillerCount,
    completedSpeechFillerCount,
    potentialFillerPhraseCount,
    fillerOccurrencesPer100Words,
    completedSpeechFillerOccurrencesPer100Words,
    aggregateListeningDurationMs,
    completedResponseListeningDurationMs: completedSpeechResponses.length > 0 && completedSpeechResponses.length === completedSpeechDurations.length
      ? finiteDurationSum(completedSpeechDurations)
      : null,
    unfinishedOrDiscardedListeningDurationMs,
    actualSessionDurationMs,
    completedResponseCount: complete.length,
    completedSpeechResponseCount: complete.filter((response) => response.source === "speech").length,
    incompleteResponseCount: incomplete.length,
    typedResponseCount: responses.filter((response) => response.source === "typed").length,
    spokenResponseCount: spoken.length,
    paceSampleResponseCount: paceSamples.length,
  };
}

export function createPracticeSessionResult(input: SessionResultInput): PracticeSessionResult {
  const analytics = analyzePracticeSession({
    transcripts: input.transcripts,
    aggregateListeningDurationMs: input.aggregateListeningDurationMs,
    actualSessionDurationMs: input.actualSessionDurationMs,
  });
  return {
    schemaVersion: 1,
    id: input.id,
    scenarioId: input.scenarioId,
    attempt: input.attempt,
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    analytics,
    transcripts: input.transcripts.map((entry) => ({ ...entry })),
  };
}

export function selectRuleBasedSuggestion(analytics: SessionSpeechAnalytics, recognitionSource: "browser" | "gemini" = "browser"): RuleBasedSuggestion {
  const provider = recognitionSource === "gemini" ? "Gemini transcription" : "Browser recognition";
  const wordLabel = recognitionSource === "gemini" ? "Gemini-transcribed" : "browser-recognized";
  if (analytics.completedSpeechWordCount === null || analytics.completedSpeechWordCount < MIN_WORDS_FOR_SESSION_FEEDBACK) {
    return {
      ruleId: "insufficient-speech",
      title: "Try a longer spoken response",
      evidence: analytics.completedSpeechWordCount === null
        ? "There is not enough finalized speech in a completed response for this analysis."
        : `${provider} captured ${analytics.completedSpeechWordCount} words in completed speech; this session uses ${MIN_WORDS_FOR_SESSION_FEEDBACK} words as a minimum for pace and filler feedback.`,
      action: "On your next turn, add one more supporting detail so there is more recognized speech to review.",
    };
  }

  if (analytics.completedSpeechFillerOccurrencesPer100Words !== null && analytics.completedSpeechFillerOccurrencesPer100Words >= HIGH_FILLER_OCCURRENCES_PER_100) {
    return {
      ruleId: "filler-frequency",
      title: "Experiment with intentional pauses",
      evidence: `${provider} found ${analytics.completedSpeechFillerCount ?? 0} definite filler words in ${analytics.completedSpeechWordCount} completed-response words (${analytics.completedSpeechFillerOccurrencesPer100Words.toFixed(1)} per 100).`,
      action: `Try a short breath between ideas and review what ${recognitionSource === "gemini" ? "Gemini transcription" : "browser recognition"} captures in another attempt.`,
    };
  }

  if (analytics.estimatedSpeakingPaceWpm !== null && analytics.estimatedSpeakingPaceWpm > FAST_PACE_HEURISTIC_WPM) {
    return {
      ruleId: "fast-pace",
      title: "Try a comfortable pace",
      evidence: `Completed speech responses measured about ${analytics.estimatedSpeakingPaceWpm} recognized words per minute; this prototype's ${FAST_PACE_HEURISTIC_WPM} WPM trigger is only a review heuristic.`,
      action: "Try leaving a little more room between ideas, then decide whether the change feels clearer to you.",
    };
  }

  return {
    ruleId: "example-structure",
    title: "Make one point concrete",
    evidence: `This attempt contains ${analytics.completedSpeechWordCount} ${wordLabel} words in completed responses, and the measured transcript did not trigger the other rules.`,
    action: "In another attempt, state one key point and support it with a specific example from your experience, then compare the transcript with what you intended to say.",
  };
}
