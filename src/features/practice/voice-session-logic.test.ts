import { describe, expect, it } from "vitest";
import {
  classifyRecognitionEnd,
  closeListeningSegment,
  createListeningClock,
  currentListeningTotal,
  isCurrentRecognitionEvent,
  isFirstRecognitionEnd,
  startListeningSegment,
  takeResponseListeningDuration,
} from "./voice-session-logic";

describe("voice session timing and asynchronous recognition endings", () => {
  it("excludes prompt and pause time and keeps aggregate equal to completed response durations", () => {
    let clock = startListeningSegment(createListeningClock(), 100);
    clock = closeListeningSegment(clock, 17_000);
    const first = takeResponseListeningDuration(clock);
    clock = first.clock;

    // The gap represents synthesized prompt playback and a user pause.
    clock = startListeningSegment(clock, 30_000);
    expect(currentListeningTotal(clock, 35_400)).toBe(22_300);
    clock = closeListeningSegment(clock, 45_400);
    const second = takeResponseListeningDuration(clock);

    expect(first.durationMs).toBe(16_900);
    expect(second.durationMs).toBe(15_400);
    expect(first.durationMs + second.durationMs).toBe(second.clock.totalMs);
  });

  it("does not add time twice when close is called after an asynchronous end callback", () => {
    const started = startListeningSegment(createListeningClock(), 500);
    const stopped = closeListeningSegment(started, 4_500);

    expect(closeListeningSegment(stopped, 8_000)).toEqual(stopped);
    expect(stopped.totalMs).toBe(4_000);
    expect(stopped.responseMs).toBe(4_000);
  });

  it("requires an explicit Done Speaking intent even when natural end has final words", () => {
    expect(classifyRecognitionEnd({
      intent: null,
      hasFinalTranscript: true,
      hasError: false,
    })).toBe("unexpected");
    expect(classifyRecognitionEnd({
      intent: "done",
      hasFinalTranscript: true,
      hasError: false,
    })).toBe("complete-response");
  });

  it("recovers instead of completing when Done Speaking has only interim text", () => {
    expect(classifyRecognitionEnd({
      intent: "done",
      hasFinalTranscript: false,
      hasError: false,
    })).toBe("recover");
    expect(classifyRecognitionEnd({
      intent: null,
      hasFinalTranscript: false,
      hasError: true,
    })).toBe("recover");
    expect(classifyRecognitionEnd({
      intent: "pause",
      hasFinalTranscript: false,
      hasError: true,
    })).toBe("recover");
  });

  it("ignores stale recognition events and duplicate end callbacks", () => {
    expect(isCurrentRecognitionEvent(8, 8)).toBe(true);
    expect(isCurrentRecognitionEvent(7, 8)).toBe(false);
    expect(isFirstRecognitionEnd(8, 8, undefined)).toBe(true);
    expect(isFirstRecognitionEnd(8, 8, 8)).toBe(false);
    expect(isFirstRecognitionEnd(7, 8, undefined)).toBe(false);
  });
});
