import { describe, expect, it } from "vitest";
import { isSessionActive, transitionSessionState } from "./session-machine";

describe("voice session state transitions", () => {
  it("does not advance after recognition stops until Done Speaking is selected", () => {
    let state = transitionSessionState("idle", { type: "START_VOICE" });
    state = transitionSessionState(state, { type: "PERMISSION_GRANTED", promptAvailable: true });
    state = transitionSessionState(state, { type: "PROMPT_FINISHED", mode: "voice" });
    state = transitionSessionState(state, { type: "RECOGNITION_STARTED" });
    expect(state).toBe("listening");

    // A natural pause can end Web Speech while there is still a response in progress.
    state = transitionSessionState(state, { type: "RECOGNITION_STOPPED" });
    expect(state).toBe("paused");
    state = transitionSessionState(state, { type: "DONE_SPEAKING" });
    expect(state).toBe("processing");
    state = transitionSessionState(state, {
      type: "NEXT_PROMPT",
      mode: "voice",
      hasNext: true,
      promptAvailable: true,
    });
    expect(state).toBe("speaking");
  });

  it("supports pause and resume without converting a paused response into completion", () => {
    let state = transitionSessionState("listening", { type: "PAUSE" });
    expect(state).toBe("paused");
    state = transitionSessionState(state, { type: "RESUME", mode: "voice", promptAvailable: false });
    expect(state).toBe("processing");
    state = transitionSessionState(state, { type: "RECOGNITION_STARTED" });
    expect(state).toBe("listening");
  });

  it("moves into a closing message after the final prompt and completes after speech ends", () => {
    let state = transitionSessionState("processing", {
      type: "NEXT_PROMPT",
      mode: "voice",
      hasNext: false,
      promptAvailable: true,
    });
    expect(state).toBe("closing");
    state = transitionSessionState(state, { type: "CLOSING_FINISHED" });
    expect(state).toBe("completed");
  });

  it("completes immediately when speech synthesis is unavailable", () => {
    expect(transitionSessionState("processing", {
      type: "NEXT_PROMPT",
      mode: "voice",
      hasNext: false,
      promptAvailable: false,
    })).toBe("completed");
  });

  it("treats closing speech as presentation after the practice timer has stopped", () => {
    expect(isSessionActive("speaking")).toBe(true);
    expect(isSessionActive("closing")).toBe(false);
    expect(isSessionActive("completed")).toBe(false);
  });

  it("supports typed fallback and its own multi-turn completion", () => {
    let state = transitionSessionState("idle", { type: "START_TYPED", promptAvailable: false });
    expect(state).toBe("typing");
    state = transitionSessionState(state, { type: "SUBMIT_TYPED" });
    expect(state).toBe("processing");
    state = transitionSessionState(state, {
      type: "NEXT_PROMPT",
      mode: "typed",
      hasNext: false,
      promptAvailable: true,
    });
    expect(state).toBe("closing");
    expect(transitionSessionState(state, { type: "CLOSING_FINISHED" })).toBe("completed");
  });

  it("allows recovery from errors and resets a completed practice for another session", () => {
    let state = transitionSessionState("listening", { type: "FAIL" });
    expect(state).toBe("error");
    state = transitionSessionState(state, { type: "START_TYPED", promptAvailable: false });
    expect(state).toBe("typing");
    expect(transitionSessionState("completed", { type: "START_VOICE" })).toBe("completed");
    expect(transitionSessionState("completed", { type: "RESET" })).toBe("idle");
  });
});
