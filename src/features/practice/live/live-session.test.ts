import { describe, expect, it } from "vitest";
import { parsePublicLiveConfig, shouldOfferCredentialFreeFallback } from "./live-config";
import { CleanupScope, sanitizedLiveError, transitionLiveConnection } from "./live-session";
import { analyzePracticeSession } from "../session-analytics";
import { createSpeechTranscriptSnapshot } from "../transcript";

describe("Live session lifecycle", () => {
  it("moves through permission, connection, speaking, listening, and completion", () => {
    let state = transitionLiveConnection("idle", "start");
    state = transitionLiveConnection(state, "permission-granted");
    state = transitionLiveConnection(state, "connected");
    state = transitionLiveConnection(state, "learner-audio");
    state = transitionLiveConnection(state, "finish");
    state = transitionLiveConnection(state, "complete");

    expect(state).toBe("completed");
    expect(transitionLiveConnection("idle", "connected")).toBe("idle");
  });

  it("releases cancellation resources once in reverse creation order", () => {
    const scope = new CleanupScope();
    const calls: string[] = [];
    scope.defer(() => calls.push("microphone"));
    scope.defer(() => calls.push("audio context"));
    scope.defer(() => calls.push("socket"));

    scope.dispose();
    scope.dispose();

    expect(calls).toEqual(["socket", "audio context", "microphone"]);
  });

  it("keeps the keyless browser path available when local token issuance is disabled", () => {
    const config = parsePublicLiveConfig({ features: { gemini: { live: { tokenIssuanceConfigured: false, model: "gemini-3.8-live" } } } });

    expect(config?.tokenIssuanceConfigured).toBe(false);
    expect(shouldOfferCredentialFreeFallback(config)).toBe(true);
    expect(shouldOfferCredentialFreeFallback(undefined)).toBe(true);
    expect(shouldOfferCredentialFreeFallback({ tokenIssuanceConfigured: true, model: "gemini-3.8-live" })).toBe(false);
  });

  it("counts finalized Gemini transcription while leaving learner pace and audio duration unavailable", () => {
    const transcript = {
      ...createSpeechTranscriptSnapshot({
        id: "live-response",
        promptIndex: 0,
        prompt: "Share one idea.",
        text: "I built a useful prototype",
        createdAt: 1,
        listeningDurationMs: 0,
      }),
      recognitionSource: "gemini" as const,
      durationUnavailable: true as const,
    };
    const analytics = analyzePracticeSession({ transcripts: [transcript], aggregateListeningDurationMs: null });

    expect(analytics.recognizedWordCount).toBe(5);
    expect(analytics.responses[0]).toMatchObject({
      recognizedWordCount: 5,
      listeningDurationMs: null,
      estimatedSpeakingPaceWpm: null,
    });
    expect(analytics.aggregateListeningDurationMs).toBeNull();
    expect(analytics.estimatedSpeakingPaceWpm).toBeNull();
  });

  it("sanitizes provider errors without echoing credential-like details", () => {
    const message = sanitizedLiveError({ status: 401, message: "secret auth_tokens/do-not-leak" });
    expect(message).toContain("could not authorize");
    expect(message).not.toContain("do-not-leak");
    expect(message).not.toContain("secret");
    expect(sanitizedLiveError({ status: 429, message: "secret" })).toContain("not accepting another");
    expect(sanitizedLiveError({ status: 404, message: "private model id" })).toContain("unavailable");
    expect(sanitizedLiveError({ status: 400, message: "private config" })).toContain("configuration");
    expect(sanitizedLiveError({ status: 504, message: "private token" })).toContain("timed out");
    expect(sanitizedLiveError({ name: "TimeoutError", message: "private key" })).toContain("timed out");
  });
});
