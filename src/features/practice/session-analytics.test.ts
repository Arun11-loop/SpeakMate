import { describe, expect, it } from "vitest";
import {
  analyzePracticeSession,
  countRecognizedFillers,
  countRecognizedWords,
  createPracticeSessionResult,
  selectRuleBasedSuggestion,
} from "./session-analytics";
import {
  correctTranscriptEntry,
  createSpeechTranscriptSnapshot,
  createTranscriptEntry,
} from "./transcript";

function speech(
  id: string,
  originalText: string,
  listeningDurationMs: number,
  completion: "completed" | "incomplete" = "completed",
) {
  return createSpeechTranscriptSnapshot({
    id,
    promptIndex: 0,
    prompt: "Tell me about your idea.",
    text: originalText,
    createdAt: 1,
    listeningDurationMs,
    completion,
  });
}

describe("evidence-based session analytics", () => {
  it("counts Unicode words and contractions while ignoring punctuation", () => {
    expect(countRecognizedWords("Well, I’ve built a voice-first app—today! ಕನ್ನಡ")).toBe(9);
    expect(countRecognizedWords("... !!!")).toBe(0);
  });

  it("matches definite fillers as whole words without substring false positives", () => {
    expect(countRecognizedFillers("Um, the summer demo is, uh, useful. ERM!")).toEqual({
      definiteCount: 3,
      potentialPhraseCount: 0,
    });
  });

  it("labels the multi-word phrase as potential rather than a definite filler", () => {
    expect(countRecognizedFillers("You know, I built it, you know?")).toEqual({
      definiteCount: 0,
      potentialPhraseCount: 2,
    });
  });

  it("calculates per-response and overall pace from original recognized words and measured listening", () => {
    const analytics = analyzePracticeSession({
      transcripts: [speech("a", "I built a small app for class", 3_000)],
      aggregateListeningDurationMs: 3_000,
      actualSessionDurationMs: 12_000,
    });
    expect(analytics.responses[0].recognizedWordCount).toBe(7);
    expect(analytics.responses[0].estimatedSpeakingPaceWpm).toBe(140);
    expect(analytics.estimatedSpeakingPaceWpm).toBe(140);
    expect(analytics.actualSessionDurationMs).toBe(12_000);
  });

  it("calculates definite filler frequency per 100 recognized words", () => {
    const analytics = analyzePracticeSession({
      transcripts: [speech("a", `um ${Array.from({ length: 18 }, (_, index) => `word${index}`).join(" ")} uh`, 20_000)],
      aggregateListeningDurationMs: 20_000,
    });
    expect(analytics.recognizedWordCount).toBe(20);
    expect(analytics.recognizedFillerCount).toBe(2);
    expect(analytics.fillerOccurrencesPer100Words).toBe(10);
  });

  it("returns unavailable pace for zero, missing, invalid and too-short measurements", () => {
    const zero = analyzePracticeSession({ transcripts: [speech("zero", "one two three", 0)] });
    const missing = analyzePracticeSession({
      transcripts: [speech("missing", "one two three", Number.NaN)],
      aggregateListeningDurationMs: Number.POSITIVE_INFINITY,
    });
    const veryShort = analyzePracticeSession({ transcripts: [speech("short", "one two", 900)] });

    expect(zero.responses[0].listeningDurationMs).toBe(0);
    expect(zero.responses[0].estimatedSpeakingPaceWpm).toBeNull();
    expect(missing.responses[0].listeningDurationMs).toBeNull();
    expect(missing.aggregateListeningDurationMs).toBeNull();
    expect(missing.estimatedSpeakingPaceWpm).toBeNull();
    expect(missing.unfinishedOrDiscardedListeningDurationMs).toBeNull();
    expect(veryShort.responses[0].estimatedSpeakingPaceWpm).toBeNull();
    expect(JSON.stringify([zero, missing, veryShort])).not.toMatch(/NaN|Infinity/);
  });

  it("marks empty speech as unavailable rather than inventing zero-word analytics", () => {
    const analytics = analyzePracticeSession({ transcripts: [], aggregateListeningDurationMs: 0 });
    expect(analytics.recognizedWordCount).toBeNull();
    expect(analytics.recognizedFillerCount).toBeNull();
    expect(analytics.fillerOccurrencesPer100Words).toBeNull();
    expect(analytics.estimatedSpeakingPaceWpm).toBeNull();
    expect(analytics.aggregateListeningDurationMs).toBe(0);
  });

  it("excludes typed turns from speech measures in a mixed session", () => {
    const typed = createTranscriptEntry({
      id: "typed",
      promptIndex: 1,
      prompt: "Add a detail.",
      text: "um typed words are not speech measurements",
      mode: "typed",
      createdAt: 2,
      listeningDurationMs: 40_000,
    });
    const analytics = analyzePracticeSession({
      transcripts: [speech("spoken", "I built a useful student app", 3_000), typed],
      aggregateListeningDurationMs: 3_000,
    });
    expect(analytics.recognizedWordCount).toBe(6);
    expect(analytics.typedResponseCount).toBe(1);
    expect(analytics.completedResponseCount).toBe(2);
    expect(analytics.responses[1]).toMatchObject({
      source: "typed",
      recognizedWordCount: null,
      estimatedSpeakingPaceWpm: null,
      recognizedFillerCount: null,
      listeningDurationMs: null,
    });
  });

  it("measures the original transcript, not a learner correction", () => {
    const original = speech("a", "um I built a demo", 3_000);
    const corrected = correctTranscriptEntry([original], "a", "I created a working demo")[0];
    const analytics = analyzePracticeSession({ transcripts: [corrected], aggregateListeningDurationMs: 3_000 });
    expect(corrected.originalText).toBe("um I built a demo");
    expect(corrected.text).toBe("I created a working demo");
    expect(analytics.recognizedWordCount).toBe(5);
    expect(analytics.recognizedFillerCount).toBe(1);
  });

  it("separates completed response listening from incomplete and unassigned listening", () => {
    const complete = speech("complete", "I prepared the project demo", 4_000);
    const partial = speech("partial", "I also started", 2_000, "incomplete");
    const analytics = analyzePracticeSession({
      transcripts: [complete, partial],
      aggregateListeningDurationMs: 9_000,
    });
    expect(analytics.completedResponseListeningDurationMs).toBe(4_000);
    expect(analytics.unfinishedOrDiscardedListeningDurationMs).toBe(5_000);
    expect(analytics.completedResponseCount).toBe(1);
    expect(analytics.incompleteResponseCount).toBe(1);
    expect(analytics.completedSpeechWordCount).toBe(5);
    expect(analytics.responses[1].estimatedSpeakingPaceWpm).toBeNull();
    expect(selectRuleBasedSuggestion(analytics).ruleId).toBe("insufficient-speech");
  });

  it("keeps individual durations and aggregates valid listening without NaN", () => {
    const analytics = analyzePracticeSession({
      transcripts: [speech("a", "We made a useful tool", 2_000), speech("b", "The team tested our design", 3_000)],
      aggregateListeningDurationMs: 5_000,
    });
    expect(analytics.responses.map((response) => response.listeningDurationMs)).toEqual([2_000, 3_000]);
    expect(analytics.completedResponseListeningDurationMs).toBe(5_000);
    expect(analytics.unfinishedOrDiscardedListeningDurationMs).toBe(0);
  });

  it("marks inconsistent aggregate timing unavailable instead of reporting contradictory totals", () => {
    const analytics = analyzePracticeSession({
      transcripts: [speech("a", "We made a useful tool", 5_000)],
      aggregateListeningDurationMs: 4_000,
      actualSessionDurationMs: 4_500,
    });
    expect(analytics.responses[0].listeningDurationMs).toBe(5_000);
    expect(analytics.aggregateListeningDurationMs).toBeNull();
    expect(analytics.unfinishedOrDiscardedListeningDurationMs).toBeNull();
  });

  it("returns unavailable combined timing when finite inputs overflow on summation", () => {
    const analytics = analyzePracticeSession({
      transcripts: [
        speech("large-a", "We made a useful tool", Number.MAX_VALUE),
        speech("large-b", "We made another useful tool", Number.MAX_VALUE),
      ],
      aggregateListeningDurationMs: Number.MAX_VALUE,
      actualSessionDurationMs: Number.MAX_VALUE,
    });
    expect(analytics.completedResponseListeningDurationMs).toBeNull();
    expect(analytics.aggregateListeningDurationMs).toBeNull();
    expect(analytics.unfinishedOrDiscardedListeningDurationMs).toBeNull();
    expect(Number.isFinite(analytics.responses[0].listeningDurationMs)).toBe(true);
    expect(Number.isFinite(analytics.completedResponseListeningDurationMs ?? 0)).toBe(true);
  });

  it("creates an in-memory baseline or retry result with a typed comparison placeholder", () => {
    const result = createPracticeSessionResult({
      id: "result-1",
      scenarioId: "campus-interview",
      attempt: { kind: "baseline", number: 1, baselineSessionId: "result-1" },
      startedAt: 1,
      completedAt: 20,
      actualSessionDurationMs: 19,
      aggregateListeningDurationMs: 0,
      transcripts: [],
    });
    expect(result).toMatchObject({
      schemaVersion: 1,
      scenarioId: "campus-interview",
      attempt: { kind: "baseline", number: 1 },
      analytics: { actualSessionDurationMs: 19 },
    });
    expect(result.comparison).toBeUndefined();
  });

  it("selects transparent rule-based suggestions from measured evidence", () => {
    const lowSpeech = analyzePracticeSession({ transcripts: [speech("short", "three words only", 2_000)] });
    expect(selectRuleBasedSuggestion(lowSpeech).ruleId).toBe("insufficient-speech");

    const fillerText = "um clear uh point erm detail um thought uh answer er idea pause conclusion example and outcome";
    const filler = analyzePracticeSession({ transcripts: [speech("filler", fillerText, 5_000)] });
    expect(selectRuleBasedSuggestion(filler).ruleId).toBe("filler-frequency");

    const longText = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen";
    const fast = analyzePracticeSession({ transcripts: [speech("fast", longText, 1_000)] });
    expect(selectRuleBasedSuggestion(fast).ruleId).toBe("fast-pace");

    const neutral = analyzePracticeSession({ transcripts: [speech("neutral", longText, 6_000)] });
    expect(selectRuleBasedSuggestion(neutral).ruleId).toBe("example-structure");
  });
});
