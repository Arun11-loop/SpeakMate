import { describe, expect, it } from "vitest";
import { parsePublicLiveConfig, shouldOfferCredentialFreeFallback } from "./live-config";
import {
  CleanupScope,
  configurationIsolationKey,
  createFreshLiveSessionSnapshot,
  DEFAULT_LIVE_SESSION_LIMIT_MS,
  sanitizedLiveError,
  transitionLiveConnection,
} from "./live-session";
import { buildLiveTokenRequest } from "./live-token";
import { configurationToSearchParams, type PracticeConfiguration } from "../scenarios";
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
    expect(parsePublicLiveConfig({ features: { gemini: { configured: false, live: { tokenIssuanceConfigured: false, model: "gemini-3.8-live" } } } })).toMatchObject({ apiKeyConfigured: false });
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

  it("produces distinct isolation keys whenever scenario, difficulty, language, or audience changes", () => {
    const base: PracticeConfiguration = {
      scenarioId: "technical-project",
      difficulty: "assisted",
      language: "english",
      technicalAudience: "recruiter",
    };
    const variants: PracticeConfiguration[] = [
      base,
      { ...base, scenarioId: "campus-interview", technicalAudience: undefined },
      { ...base, difficulty: "independent" },
      { ...base, language: "english-kannada" },
      { ...base, technicalAudience: "technical-interviewer" },
    ];

    const isolationKeys = new Set(variants.map(configurationIsolationKey));
    const studioRouteKeys = new Set(variants.map((config) => configurationToSearchParams(config).toString()));

    expect(isolationKeys.size).toBe(variants.length);
    expect(studioRouteKeys.size).toBe(variants.length);
  });

  it("resets transcripts, analytics, timers, consent, and secret in fresh session snapshots", () => {
    const fresh = createFreshLiveSessionSnapshot();
    const freshAnalytics = analyzePracticeSession({
      transcripts: fresh.transcripts,
      aggregateListeningDurationMs: null,
      actualSessionDurationMs: null,
    });

    expect(fresh).toEqual({
      state: "idle",
      errorMessage: null,
      notice: null,
      messages: [],
      transcripts: [],
      learnerDraft: "",
      elapsedMs: 0,
      sessionLimitMs: DEFAULT_LIVE_SESSION_LIMIT_MS,
      manualEndRequested: false,
      consentGiven: false,
      issuerSecret: "",
    });
    expect(freshAnalytics.recognizedWordCount).toBeNull();
    expect(freshAnalytics.recognizedFillerCount).toBeNull();
    expect(freshAnalytics.estimatedSpeakingPaceWpm).toBeNull();
    expect(freshAnalytics.completedSpeechResponseCount).toBe(0);
    expect(freshAnalytics.actualSessionDurationMs).toBeNull();
  });

  it("builds uncached token requests with only current configuration and no prior conversation context", () => {
    const req1 = buildLiveTokenRequest(
      { scenarioId: "campus-interview", difficulty: "assisted", language: "english" },
      "local-secret-one",
    );
    const req2 = buildLiveTokenRequest(
      { scenarioId: "campus-interview", difficulty: "assisted", language: "english" },
      "local-secret-two",
    );

    expect(req1.cache).toBe("no-store");
    expect(req2.cache).toBe("no-store");
    expect(JSON.parse(String(req1.body))).toEqual({
      scenario: "campus-interview",
      difficulty: "assisted",
      language: "english",
    });
    expect(String(req2.body)).not.toContain("local-secret");
  });
});
