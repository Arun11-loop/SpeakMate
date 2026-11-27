import { describe, expect, it } from "vitest";
import {
  correctTranscriptEntry,
  createSpeechTranscriptSnapshot,
  createTranscriptEntry,
  emptyRecognitionBuffer,
  getFinalTranscript,
  getInterimTranscript,
  mergeRecognitionSegments,
} from "./transcript";

describe("recognition transcript handling", () => {
  it("replaces interim words with one finalized segment", () => {
    let buffer = mergeRecognitionSegments(emptyRecognitionBuffer(), 0, [
      { isFinal: false, text: "I built" },
    ]);
    expect(getInterimTranscript(buffer)).toBe("I built");

    buffer = mergeRecognitionSegments(buffer, 0, [
      { isFinal: true, text: "I built a voice app" },
    ]);
    buffer = mergeRecognitionSegments(buffer, 0, [
      { isFinal: true, text: "I built a voice app" },
    ]);
    expect(getFinalTranscript(buffer)).toBe("I built a voice app");
    expect(getInterimTranscript(buffer)).toBe("");
  });

  it("preserves earlier finalized segments when the result index advances", () => {
    let buffer = mergeRecognitionSegments(emptyRecognitionBuffer(), 0, [
      { isFinal: true, text: "First point." },
      { isFinal: false, text: "Second point" },
    ]);
    buffer = mergeRecognitionSegments(buffer, 1, [
      { isFinal: true, text: "First point." },
      { isFinal: true, text: "Second point." },
    ]);
    expect(getFinalTranscript(buffer)).toBe("First point. Second point.");
  });

  it("appends a resumed recognition segment after earlier finalized words", () => {
    const earlier = mergeRecognitionSegments(emptyRecognitionBuffer(), 0, [
      { isFinal: true, text: "My first point." },
    ]);
    const resumed = mergeRecognitionSegments(earlier, 0, [
      { isFinal: true, text: "My second point." },
    ], 1);

    expect(getFinalTranscript(resumed)).toBe("My first point. My second point.");
  });

  it("clears an empty updated interim segment instead of showing stale text", () => {
    let buffer = mergeRecognitionSegments(emptyRecognitionBuffer(), 0, [
      { isFinal: false, text: "unfinished phrase" },
    ]);
    buffer = mergeRecognitionSegments(buffer, 0, [{ isFinal: false, text: "  " }]);
    expect(getInterimTranscript(buffer)).toBe("");
  });

  it("keeps original recognized words when a learner corrects them", () => {
    const speechEntry = createTranscriptEntry({
      id: "speech-1",
      promptIndex: 0,
      prompt: "Tell me about your project.",
      text: "I make a app.",
      mode: "voice",
      createdAt: 1,
      listeningDurationMs: 4200,
    });
    const corrected = correctTranscriptEntry([speechEntry], "speech-1", "I made an app.")[0];
    expect(corrected.text).toBe("I made an app.");
    expect(corrected.originalText).toBe("I make a app.");
    expect(corrected.corrected).toBe(true);
    expect(corrected.listeningDurationMs).toBe(4200);
  });

  it("snapshots measured duration before an asynchronous state updater runs", () => {
    let responseDuration = 16_900;
    const entry = createSpeechTranscriptSnapshot({
      id: "speech-delayed-1",
      promptIndex: 0,
      prompt: "Tell me about your project.",
      text: "I built an app.",
      createdAt: 1,
      listeningDurationMs: responseDuration,
    });
    responseDuration = 0;

    const delayedReactUpdater = (entries: readonly typeof entry[]) => [...entries, entry];
    expect(delayedReactUpdater([])[0].listeningDurationMs).toBe(16_900);
  });

  it("labels typed responses separately and never counts them as speech", () => {
    const typedEntry = createTranscriptEntry({
      id: "typed-1",
      promptIndex: 0,
      prompt: "Tell me about your project.",
      text: "I built an app.",
      mode: "typed",
      createdAt: 2,
      listeningDurationMs: 9999,
    });
    expect(typedEntry.source).toBe("typed");
    expect(typedEntry.listeningDurationMs).toBe(0);
    expect(typedEntry.originalText).toBeUndefined();
  });
});
